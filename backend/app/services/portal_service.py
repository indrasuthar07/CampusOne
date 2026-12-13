"""Database and Gemini services for representatives, specialized requests, and admin visibility."""

import hashlib
from datetime import UTC, datetime
from typing import Literal
from uuid import UUID

from psycopg import Connection, Error
from pydantic import BaseModel, ConfigDict, Field

from app.config import Settings
from app.rag.gemini_client import generate_structured
from app.schemas.contracts import Category, RequestStatus

DEMO_STUDENT_ID = UUID("00000000-0000-4000-8000-000000000101")
DEMO_ADMIN_ID = UUID("00000000-0000-4000-8000-000000000102")


class RepresentativeInfo(BaseModel):
    id: UUID | None = None
    full_name: str
    role_title: str
    email: str
    location: str
    office_hours: str
    phone: str = ""


class ServiceDirectoryItem(BaseModel):
    id: UUID
    slug: str
    category: Category
    name: str
    description: str
    eligibility: str
    accepts_requests: bool
    department_id: UUID
    department_name: str
    representative: RepresentativeInfo


class InputModel(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class EmailDraftRequest(InputModel):
    manual: bool = False
    summary: str = Field(min_length=3, max_length=6000)
    service_id: UUID | None = None
    student_name: str = Field(default="Maya Patel", min_length=1, max_length=120)
    language: Literal["auto", "en", "hi", "hinglish"] = "auto"


class EmailDraftResponse(BaseModel):
    service_id: UUID
    service_name: str
    department_id: UUID
    department_name: str
    representative: RepresentativeInfo
    subject: str
    email_body: str
    requires_review: Literal[True] = True


class _LLMEmailDraft(BaseModel):
    service_id: str
    subject: str = Field(min_length=4, max_length=150)
    email_body: str = Field(min_length=20, max_length=4000)


class SubmitRequestInput(InputModel):
    service_id: UUID
    title: str = Field(min_length=3, max_length=160)
    description: str = Field(min_length=5, max_length=10000)


class RequestMessageItem(BaseModel):
    id: UUID
    author_name: str
    body: str
    request_revision: int
    created_at: datetime


class RequestTimelineEvent(BaseModel):
    id: UUID
    kind: str
    from_status: str | None = None
    to_status: str | None = None
    request_revision: int
    created_at: datetime


class PortalRequestItem(BaseModel):
    id: UUID
    display_number: str
    service_id: UUID
    service_name: str
    department_id: UUID
    department_name: str
    representative: RepresentativeInfo | None = None
    student_name: str
    title: str
    description: str
    status: RequestStatus
    sensitive: bool
    resolution: str | None = None
    revision: int
    created_at: datetime
    updated_at: datetime
    messages: list[RequestMessageItem] = Field(default_factory=list)
    events: list[RequestTimelineEvent] = Field(default_factory=list)


class AdminRequestUpdateInput(InputModel):
    expected_revision: int = Field(ge=1)
    status: RequestStatus
    resolution: str | None = Field(default=None, max_length=10000)
    reply_message: str | None = Field(default=None, max_length=10000)


class TopicSignalSummary(BaseModel):
    topic_label: str
    category: str | None
    total_queries: int
    unanswered_count: int
    last_seen: datetime


class AdminOverviewResponse(BaseModel):
    requests: list[PortalRequestItem]
    counts_by_status: dict[str, int]
    counts_by_department: dict[str, int]
    topic_signals: list[TopicSignalSummary]


class DocumentVersionItem(BaseModel):
    id: UUID
    version_number: int
    file_name: str
    mime_type: str
    state: str
    chunk_count: int
    valid_from: datetime
    valid_until: datetime | None
    published_at: datetime | None
    created_at: datetime


class AdminDocumentItem(BaseModel):
    id: UUID
    slug: str | None
    title: str
    category: Category
    current_version_id: UUID | None
    revision: int
    versions: list[DocumentVersionItem]


def list_services_with_reps(conn: Connection) -> list[ServiceDirectoryItem]:
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT
                s.id,
                s.slug,
                s.category::text,
                s.name,
                s.description,
                s.eligibility,
                s.accepts_requests,
                d.id,
                d.name,
                dr.id,
                COALESCE(dr.full_name, d.name),
                COALESCE(dr.role_title, 'Department Support'),
                COALESCE(dr.email, ''),
                COALESCE(dr.location, 'Not provided'),
                COALESCE(dr.office_hours, 'Mon–Fri, 09:00–17:00'),
                COALESCE(dr.phone, '')
            FROM public.services s
            JOIN public.departments d ON d.id = s.department_id
            LEFT JOIN public.department_representatives dr
              ON dr.department_id = d.id AND dr.is_primary = true
            WHERE s.active = true AND d.active = true
            ORDER BY s.created_at ASC
            """
        )
        rows = cur.fetchall()
    return [
        ServiceDirectoryItem(
            id=r[0],
            slug=r[1],
            category=Category(r[2]),
            name=r[3],
            description=r[4],
            eligibility=r[5],
            accepts_requests=bool(r[6]),
            department_id=r[7],
            department_name=r[8],
            representative=RepresentativeInfo(
                id=r[9],
                full_name=r[10],
                role_title=r[11],
                email=r[12],
                location=r[13],
                office_hours=r[14],
                phone=r[15],
            ),
        )
        for r in rows
    ]


def draft_email_request(
    conn: Connection,
    payload: EmailDraftRequest,
    *,
    settings: Settings | None = None,
) -> EmailDraftResponse:
    services = [
        s
        for s in list_services_with_reps(conn)
        if s.accepts_requests
        and s.category in (Category.FINANCE, Category.ACADEMICS, Category.HOSTEL)
    ]
    if not services:
        raise RuntimeError("No support services are configured")

    by_id = {str(s.id): s for s in services}
    selected = by_id.get(str(payload.service_id)) if payload.service_id else None

    if payload.service_id and selected is None:
        raise ValueError("Choose an available request service from the directory.")

    catalog = "\n".join(
        f"- service_id={s.id} | {s.name} ({s.department_name}) | "
        f"Rep: {s.representative.full_name} ({s.representative.role_title})"
        for s in services
    )
    target_hint = (
        f"Use service_id={selected.id} ({selected.name} / {selected.representative.full_name})."
        if selected
        else "Pick the single best matching service_id from the list."
    )
    lang_note = {
        "auto": (
            "Write the subject and email_body in clear, respectful English "
            "(matching the student's language if non-English)."
        ),
        "en": "Write the subject and email_body in clear, respectful English.",
        "hi": (
            "Write the subject and email_body in polite Hindi/English "
            "appropriate for university staff."
        ),
        "hinglish": "Write the subject and email_body in clear, respectful English.",
    }[payload.language]

    system_instruction = (
        "You help a first-year university student draft a concise, polite, well-formatted "
        "support email to a campus department representative. "
        f"{lang_note} {target_hint} "
        "Format `email_body` with clean blank-line paragraph breaks (\\n\\n): "
        "1) Greeting line (e.g. 'Dear Dr. Arjun Mehta,'), "
        "2) Brief opening introducing Maya Patel ([Student ID]) and the situation, "
        "3) Clear bullet points ('- ...') or short paragraph stating the request, "
        "4) Polite closing + sign-off ('Best regards,\\nMaya Patel\\n[Student ID]'). "
        "Never put the entire email into one single paragraph. "
        "Do not invent student ID numbers or claim a request is already approved."
    )
    prompt = (
        "Student Name: Demo student\n"
        f"Situation / Query Summary:\n{payload.summary}\n\n"
        f"Available Services:\n{catalog}"
    )

    try:
        if payload.manual:
            raise ValueError("Manual draft requested")
        draft = generate_structured(
            prompt,
            response_schema=_LLMEmailDraft,
            system_instruction=system_instruction,
            temperature=0.2,
            settings=settings,
        )
        chosen = selected or by_id.get(draft.service_id)
        if chosen is None:
            raise ValueError("No matching service")
    except Exception:
        if selected is None:
            raise ValueError("Choose a service in the directory to write your request.") from None
        chosen = selected
        draft = _LLMEmailDraft(
            service_id=str(chosen.id),
            subject=f"Help with {chosen.name}"[:150],
            email_body=(
                f"Hello {chosen.department_name},\n\n{payload.summary}\n\nThank you,\nDemo student"
            ),
        )
    return EmailDraftResponse(
        service_id=chosen.id,
        service_name=chosen.name,
        department_id=chosen.department_id,
        department_name=chosen.department_name,
        representative=chosen.representative,
        subject=draft.subject.strip()[:160],
        email_body=draft.email_body.strip(),
    )


def create_student_request(
    conn: Connection,
    payload: SubmitRequestInput,
    *,
    idempotency_key: UUID,
    owner_id: UUID = DEMO_STUDENT_ID,
) -> PortalRequestItem:
    services = {s.id: s for s in list_services_with_reps(conn)}
    service = services.get(payload.service_id)
    if service is None:
        raise KeyError("Service not found")
    if not service.accepts_requests or service.category not in (
        Category.FINANCE,
        Category.ACADEMICS,
        Category.HOSTEL,
    ):
        raise ValueError("This service is directory-only in the demo.")
    payload_hash = hashlib.sha256(payload.model_dump_json().encode()).hexdigest()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT id FROM public.submit_request(%s, %s, %s, %s, %s, %s)",
                (
                    owner_id,
                    idempotency_key,
                    payload_hash,
                    service.id,
                    payload.title,
                    payload.description,
                ),
            )
            request_id = cur.fetchone()[0]
            cur.execute(
                "UPDATE public.support_requests SET representative_id = %s "
                "WHERE id = %s AND representative_id IS NULL",
                (service.representative.id, request_id),
            )
    except Error as exc:
        if exc.sqlstate in ("P0409", "P0422"):
            raise ValueError(
                "Request changed or service unavailable. Refresh and try again."
            ) from None
        raise
    result = _fetch_requests(conn, owner_id=owner_id, request_id=request_id)[0]
    conn.commit()
    return result


def _fetch_requests(
    conn: Connection, *, owner_id: UUID | None = None, request_id: UUID | None = None
) -> list[PortalRequestItem]:
    where = "WHERE sr.sensitive = false"
    if owner_id:
        where += " AND sr.owner_id = %s"
    params = (owner_id,) if owner_id else ()
    if request_id:
        where += " AND sr.id = %s"
        params += (request_id,)
    with conn.cursor() as cur:
        cur.execute(
            f"""
            SELECT
                sr.id,
                sr.number,
                sr.service_id,
                s.name,
                sr.department_id,
                d.name,
                dr.id,
                dr.full_name,
                dr.role_title,
                dr.email,
                dr.location,
                dr.office_hours,
                dr.phone,
                p.display_name,
                sr.title,
                sr.description,
                sr.status::text,
                sr.sensitive,
                sr.resolution,
                sr.revision,
                sr.created_at,
                sr.updated_at
            FROM public.support_requests sr
            JOIN public.services s ON s.id = sr.service_id
            JOIN public.departments d ON d.id = sr.department_id
            JOIN public.profiles p ON p.id = sr.owner_id
            LEFT JOIN public.department_representatives dr
              ON dr.id = sr.representative_id
            {where}
            ORDER BY sr.created_at DESC, sr.id DESC
            LIMIT 100
            """,
            params,
        )
        rows = cur.fetchall()
        if not rows:
            return []

        req_ids = [r[0] for r in rows]
        cur.execute(
            """
            SELECT
                rm.request_id,
                rm.id,
                COALESCE(p.display_name, 'CampusGuide'),
                rm.body,
                rm.request_revision,
                rm.created_at
            FROM public.request_messages rm
            LEFT JOIN public.profiles p ON p.id = rm.author_id
            WHERE rm.request_id = ANY(%s)
              AND rm.visibility = 'public'
            ORDER BY rm.request_revision ASC
            """,
            (req_ids,),
        )
        messages_by_req: dict[UUID, list[RequestMessageItem]] = {}
        for m in cur.fetchall():
            messages_by_req.setdefault(m[0], []).append(
                RequestMessageItem(
                    id=m[1],
                    author_name=m[2],
                    body=m[3],
                    request_revision=int(m[4]),
                    created_at=m[5],
                )
            )

        cur.execute(
            """
            SELECT
                re.request_id,
                re.id,
                re.kind::text,
                re.from_status::text,
                re.to_status::text,
                re.request_revision,
                re.created_at
            FROM public.request_events re
            WHERE re.request_id = ANY(%s)
              AND re.visibility = 'public'
            ORDER BY re.request_revision ASC
            """,
            (req_ids,),
        )
        events_by_req: dict[UUID, list[RequestTimelineEvent]] = {}
        for ev in cur.fetchall():
            events_by_req.setdefault(ev[0], []).append(
                RequestTimelineEvent(
                    id=ev[1],
                    kind=ev[2],
                    from_status=ev[3],
                    to_status=ev[4],
                    request_revision=int(ev[5]),
                    created_at=ev[6],
                )
            )

    items: list[PortalRequestItem] = []
    for r in rows:
        req_id = r[0]
        created_at = r[20]
        year = created_at.astimezone(UTC).year
        rep = (
            RepresentativeInfo(
                id=r[6],
                full_name=r[7],
                role_title=r[8],
                email=r[9],
                location=r[10],
                office_hours=r[11],
                phone=r[12] or "",
            )
            if r[6] is not None
            else None
        )
        items.append(
            PortalRequestItem(
                id=req_id,
                display_number=f"CG-{year}-{int(r[1]):04d}",
                service_id=r[2],
                service_name=r[3],
                department_id=r[4],
                department_name=r[5],
                representative=rep,
                student_name=r[13],
                title=r[14],
                description=r[15],
                status=RequestStatus(r[16]),
                sensitive=bool(r[17]),
                resolution=r[18],
                revision=int(r[19]),
                created_at=created_at,
                updated_at=r[21],
                messages=messages_by_req.get(req_id, []),
                events=events_by_req.get(req_id, []),
            )
        )
    return items


def list_student_requests(conn: Connection, *, owner_id: UUID = DEMO_STUDENT_ID):
    return _fetch_requests(conn, owner_id=owner_id)


def list_admin_overview(conn: Connection) -> AdminOverviewResponse:
    requests = _fetch_requests(conn, owner_id=None)
    counts_by_status: dict[str, int] = {}
    counts_by_department: dict[str, int] = {}
    for req in requests:
        counts_by_status[req.status.value] = counts_by_status.get(req.status.value, 0) + 1
        counts_by_department[req.department_name] = (
            counts_by_department.get(req.department_name, 0) + 1
        )

    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT
                COALESCE(initcap(replace(category::text, '_', ' ')), 'Uncovered query'),
                category::text,
                COUNT(*) AS total_queries,
                COUNT(*) FILTER (WHERE outcome <> 'answered') AS unanswered_count,
                MAX(created_at) AS last_seen
            FROM public.support_topic_signals
            WHERE created_at >= now() - interval '7 days'
            GROUP BY category
            ORDER BY total_queries DESC, last_seen DESC
            LIMIT 12
            """
        )
        signals = [
            TopicSignalSummary(
                topic_label=r[0],
                category=r[1],
                total_queries=int(r[2]),
                unanswered_count=int(r[3]),
                last_seen=r[4],
            )
            for r in cur.fetchall()
        ]

    return AdminOverviewResponse(
        requests=requests,
        counts_by_status=counts_by_status,
        counts_by_department=counts_by_department,
        topic_signals=signals,
    )


def update_admin_request(
    conn: Connection,
    request_id: UUID,
    payload: AdminRequestUpdateInput,
    *,
    actor_id: UUID = DEMO_ADMIN_ID,
) -> PortalRequestItem:
    if payload.status in (RequestStatus.RESOLVED, RequestStatus.CLOSED) and not (
        payload.resolution and payload.resolution.strip()
    ):
        raise ValueError("A resolution summary is required to resolve or close a request.")

    with conn.cursor() as cur:
        cur.execute(
            "SELECT status::text, revision, resolution "
            "FROM public.support_requests WHERE id = %s AND sensitive = false FOR UPDATE",
            (request_id,),
        )
        row = cur.fetchone()
        if not row:
            raise KeyError("Request not found")
        current_status, current_rev, existing_resolution = row[0], int(row[1]), row[2]
        if payload.expected_revision != current_rev:
            raise ValueError("This request changed. Refresh before saving again.")
        transitions = {
            "submitted": {"in_progress", "waiting_on_student", "resolved", "cancelled"},
            "in_progress": {"waiting_on_student", "resolved", "cancelled"},
            "waiting_on_student": {"in_progress", "resolved", "cancelled"},
            "resolved": {"in_progress", "closed"},
            "closed": set(),
            "cancelled": set(),
        }
        if current_status in ("closed", "cancelled"):
            raise ValueError("This request is finished.")
        if (
            payload.status.value != current_status
            and payload.status.value not in transitions[current_status]
        ):
            raise ValueError("That status change is not available.")
        if payload.status.value == current_status and not payload.reply_message:
            raise ValueError("Add a reply or change the status.")
        next_rev = current_rev + 1
        next_resolution = (
            payload.resolution.strip()
            if payload.resolution and payload.resolution.strip()
            else existing_resolution
        )
        if payload.status not in (RequestStatus.RESOLVED, RequestStatus.CLOSED):
            next_resolution = None
        cur.execute(
            """
            UPDATE public.support_requests
            SET status = %s::public.request_status,
                resolution = %s,
                revision = %s,
                updated_at = now()
            WHERE id = %s
            """,
            (payload.status.value, next_resolution, next_rev, request_id),
        )
        if payload.status.value != current_status:
            cur.execute(
                """
                INSERT INTO public.request_events (
                    request_id, actor_id, kind, visibility,
                    from_status, to_status, request_revision
                )
                VALUES (
                    %s, %s, 'status_changed', 'public',
                    %s::public.request_status, %s::public.request_status, %s
                )
                """,
                (request_id, actor_id, current_status, payload.status.value, next_rev),
            )
            event_rev_used = True
        else:
            event_rev_used = False

        if payload.reply_message and payload.reply_message.strip():
            msg_rev = next_rev + 1 if event_rev_used else next_rev
            if event_rev_used:
                cur.execute(
                    "UPDATE public.support_requests SET revision = %s WHERE id = %s",
                    (msg_rev, request_id),
                )
            cur.execute(
                """
                INSERT INTO public.request_messages (
                    request_id, author_id, visibility, body, request_revision
                )
                VALUES (%s, %s, 'public', %s, %s)
                """,
                (request_id, actor_id, payload.reply_message.strip(), msg_rev),
            )
            cur.execute(
                """
                INSERT INTO public.request_events (
                    request_id, actor_id, kind, visibility, from_status, to_status, request_revision
                )
                VALUES (%s, %s, 'public_reply', 'public', NULL, NULL, %s)
                """,
                (request_id, actor_id, msg_rev),
            )
    conn.commit()
    items = _fetch_requests(conn, request_id=request_id)
    for item in items:
        if item.id == request_id:
            return item
    raise KeyError("Request not found after update")


def list_admin_documents(conn: Connection) -> list[AdminDocumentItem]:
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT id, slug, title, category::text, current_version_id, revision
            FROM public.documents
            ORDER BY created_at DESC
            """
        )
        docs = cur.fetchall()
        if not docs:
            return []

        cur.execute(
            """
            SELECT
                dv.document_id,
                dv.id,
                dv.version_number,
                dv.file_name,
                dv.mime_type,
                dv.state::text,
                (SELECT COUNT(*) FROM public.document_chunks dc WHERE dc.version_id = dv.id),
                dv.valid_from,
                dv.valid_until,
                dv.published_at,
                dv.created_at
            FROM public.document_versions dv
            ORDER BY dv.version_number DESC
            """
        )
        versions_by_doc: dict[UUID, list[DocumentVersionItem]] = {}
        for v in cur.fetchall():
            versions_by_doc.setdefault(v[0], []).append(
                DocumentVersionItem(
                    id=v[1],
                    version_number=int(v[2]),
                    file_name=v[3],
                    mime_type=v[4],
                    state=v[5],
                    chunk_count=int(v[6]),
                    valid_from=v[7],
                    valid_until=v[8],
                    published_at=v[9],
                    created_at=v[10],
                )
            )

    return [
        AdminDocumentItem(
            id=d[0],
            slug=d[1],
            title=d[2],
            category=Category(d[3]),
            current_version_id=d[4],
            revision=int(d[5]),
            versions=versions_by_doc.get(d[0], []),
        )
        for d in docs
    ]


def archive_document_version(conn: Connection, document_id: UUID, version_id: UUID) -> None:
    with conn.cursor() as cur:
        cur.execute("SELECT id FROM public.documents WHERE id = %s FOR UPDATE", (document_id,))
        cur.execute(
            """
            UPDATE public.document_versions
            SET state = 'archived', revision = revision + 1
            WHERE id = %s AND document_id = %s AND state = 'published'
            """,
            (version_id, document_id),
        )
        if cur.rowcount == 0:
            raise KeyError("Published version not found")
        cur.execute(
            """
            UPDATE public.documents
            SET current_version_id = NULL, revision = revision + 1
            WHERE id = %s AND current_version_id = %s
            """,
            (document_id, version_id),
        )
    conn.commit()
