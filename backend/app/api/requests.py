"""Local demo workflow. Bearer selectors are public sample identities, not credentials."""

import hashlib
import json
from typing import Annotated
from uuid import UUID

import psycopg
from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

from app.schemas import contracts as s

router = APIRouter(prefix="/api/v1", tags=["Demo requests"])
ACTORS = {
    "demo-student": "30000000-0000-4000-8000-000000000001",
    "demo-student-other": "30000000-0000-4000-8000-000000000002",
    "demo-staff": "30000000-0000-4000-8000-000000000003",
    "demo-staff-academics": "30000000-0000-4000-8000-000000000004",
    "demo-staff-hostel": "30000000-0000-4000-8000-000000000005",
    "demo-admin": "30000000-0000-4000-8000-000000000006",
}


def actor(authorization: Annotated[str | None, Header()] = None) -> UUID:
    identity = ACTORS.get((authorization or "").removeprefix("Bearer "))
    if not authorization or not authorization.startswith("Bearer ") or not identity:
        raise HTTPException(401)
    return UUID(identity)


def database(request: Request):
    try:
        with psycopg.connect(
            request.app.state.settings.database_url,
            row_factory=dict_row,
            autocommit=True,
            connect_timeout=3,
            options="-c statement_timeout=5000 -c lock_timeout=3000 -c timezone=UTC",
        ) as connection:
            yield connection
    except psycopg.Error as exc:
        code = {"P0403": 403, "P0404": 404, "P0409": 409, "P0422": 422}.get(exc.sqlstate)
        if code:
            raise HTTPException(code) from None
        if isinstance(exc, psycopg.OperationalError) or exc.sqlstate in ("57014", "55P03"):
            raise HTTPException(503) from None
        raise


Actor = Annotated[UUID, Depends(actor)]
Database = Annotated[psycopg.Connection, Depends(database)]
Limit = Annotated[int, Query(ge=1, le=100)]
Offset = Annotated[int, Query(ge=0, le=10000)]


def detail(row):
    fields = s.RequestDetail.model_fields
    data = {key: value for key, value in row.items() if key in fields}
    data["display_number"] = f"CG-{row['created_at'].year}-{row['number']:04d}"
    return s.RequestDetail(**data)


def visible(db, user, request_id, staff=False):
    row = db.execute(
        "select r.*, public.request_staff(%s, r) as staff "
        "from public.support_requests r where id = %s and public.request_visible(%s, r)",
        (user, request_id, user),
    ).fetchone()
    if not row or (staff and not row["staff"]):
        raise HTTPException(404)
    return row


def page(items, limit, offset):
    return {
        "items": items[:limit],
        "limit": limit,
        "offset": offset,
        "has_more": len(items) > limit,
    }


def summaries(rows):
    return [detail(row).model_dump(include=set(s.RequestSummary.model_fields)) for row in rows]


@router.post("/requests", response_model=s.RequestDetail, status_code=201)
def submit(
    body: s.RequestCreate, idempotency_key: Annotated[UUID, Header()], user: Actor, db: Database
):
    payload = json.dumps(body.model_dump(mode="json"), sort_keys=True, separators=(",", ":"))
    row = db.execute(
        "select * from public.submit_request(%s, %s, %s, %s, %s, %s)",
        (
            user,
            idempotency_key,
            hashlib.sha256(payload.encode()).hexdigest(),
            body.service_id,
            body.title,
            body.description,
        ),
    ).fetchone()
    return detail(row)


@router.get("/requests/me", response_model=s.Page[s.RequestSummary])
def mine(
    user: Actor,
    db: Database,
    limit: Limit = 20,
    offset: Offset = 0,
    status: s.RequestStatus | None = None,
):
    if not db.execute(
        "select 1 from public.user_roles where user_id = %s and role = 'student'", (user,)
    ).fetchone():
        raise HTTPException(403)
    rows = db.execute(
        "select * from public.support_requests where owner_id = %s "
        "and (%s::text is null or status::text = %s) order by created_at desc, id desc "
        "limit %s offset %s",
        (user, status, status, limit + 1, offset),
    ).fetchall()
    return page(summaries(rows), limit, offset)


@router.get("/staff/requests", response_model=s.Page[s.RequestSummary])
def queue(
    user: Actor,
    db: Database,
    limit: Limit = 20,
    offset: Offset = 0,
    status: s.RequestStatus | None = None,
    department_id: UUID | None = None,
):
    if not db.execute(
        "select 1 from public.user_roles where user_id = %s and role = 'staff'", (user,)
    ).fetchone():
        raise HTTPException(403)
    rows = db.execute(
        "select r.* from public.support_requests r where public.request_staff(%s, r) "
        "and (%s::text is null or status::text = %s) "
        "and (%s::uuid is null or department_id = %s) "
        "order by created_at desc, id desc limit %s offset %s",
        (user, status, status, department_id, department_id, limit + 1, offset),
    ).fetchall()
    return page(summaries(rows), limit, offset)


@router.get("/requests/{request_id}", response_model=s.RequestDetail)
def get_request(request_id: UUID, user: Actor, db: Database):
    return detail(visible(db, user, request_id))


@router.get("/requests/{request_id}/messages", response_model=s.Page[s.PublicMessage])
def messages(request_id: UUID, user: Actor, db: Database, limit: Limit = 20, offset: Offset = 0):
    visible(db, user, request_id)
    rows = db.execute(
        "select id, author_id, body, request_revision, created_at from public.request_messages "
        "where request_id = %s and visibility = 'public' "
        "and exists (select 1 from public.support_requests r "
        "where r.id = request_id and public.request_visible(%s, r)) "
        "order by request_revision limit %s offset %s",
        (request_id, user, limit + 1, offset),
    ).fetchall()
    return page(rows, limit, offset)


@router.get("/staff/requests/{request_id}/messages", response_model=s.Page[s.StaffMessage])
def staff_messages(
    request_id: UUID, user: Actor, db: Database, limit: Limit = 20, offset: Offset = 0
):
    visible(db, user, request_id, staff=True)
    rows = db.execute(
        "select id, author_id, body, visibility, request_revision, created_at "
        "from public.request_messages where request_id = %s "
        "and exists (select 1 from public.support_requests r "
        "where r.id = request_id and public.request_staff(%s, r)) "
        "order by request_revision limit %s offset %s",
        (request_id, user, limit + 1, offset),
    ).fetchall()
    return page(rows, limit, offset)


@router.get("/requests/{request_id}/events", response_model=s.Page[s.PublicEvent])
def events(request_id: UUID, user: Actor, db: Database, limit: Limit = 20, offset: Offset = 0):
    visible(db, user, request_id)
    rows = db.execute(
        "select id, kind, from_status, to_status, request_revision, created_at "
        "from public.request_events where request_id = %s and visibility = 'public' "
        "and exists (select 1 from public.support_requests r "
        "where r.id = request_id and public.request_visible(%s, r)) "
        "order by request_revision limit %s offset %s",
        (request_id, user, limit + 1, offset),
    ).fetchall()
    return page(rows, limit, offset)


def change(db, user, request_id, action, body):
    return db.execute(
        "select * from public.change_request(%s, %s, %s, %s, %s)",
        (user, request_id, body.expected_revision, action, Jsonb(body.model_dump(mode="json"))),
    ).fetchone()


def add_message(db, user, request_id, body):
    row = change(db, user, request_id, "message", body)
    return db.execute(
        "select id, author_id, body, visibility, request_revision, created_at "
        "from public.request_messages where request_id = %s and request_revision = %s",
        (request_id, row["revision"]),
    ).fetchone()


@router.post("/requests/{request_id}/messages", response_model=s.PublicMessage, status_code=201)
def reply(request_id: UUID, body: s.MessageCreate, user: Actor, db: Database):
    row = visible(db, user, request_id)
    if row["owner_id"] != user:
        raise HTTPException(403)
    result = add_message(db, user, request_id, body)
    result.pop("visibility")
    return result


@router.post(
    "/staff/requests/{request_id}/messages", response_model=s.StaffMessage, status_code=201
)
def staff_reply(request_id: UUID, body: s.StaffMessageCreate, user: Actor, db: Database):
    visible(db, user, request_id, staff=True)
    return add_message(db, user, request_id, body)


@router.patch("/requests/{request_id}/status", response_model=s.RequestDetail)
def status(request_id: UUID, body: s.StatusUpdate, user: Actor, db: Database):
    return detail(change(db, user, request_id, "status", body))


@router.patch("/requests/{request_id}/assignment", response_model=s.RequestDetail)
def assignment(request_id: UUID, body: s.AssignmentUpdate, user: Actor, db: Database):
    return detail(change(db, user, request_id, "assignment", body))
