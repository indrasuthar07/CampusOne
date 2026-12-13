"""Live Student & Admin portal API routes (/api/v1)."""

from datetime import datetime
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, Header, HTTPException, Request, UploadFile
from pydantic import BaseModel

from app.db import get_connection
from app.rag.chat import EnrichedChatResponse, PortalChatInput, answer_student_question
from app.rag.ingest import IngestResult, ingest_policy_document
from app.schemas.contracts import Category
from app.services.portal_service import (
    AdminDocumentItem,
    AdminOverviewResponse,
    AdminRequestUpdateInput,
    EmailDraftRequest,
    EmailDraftResponse,
    PortalRequestItem,
    ServiceDirectoryItem,
    SubmitRequestInput,
    archive_document_version,
    create_student_request,
    draft_email_request,
    list_admin_documents,
    list_admin_overview,
    list_services_with_reps,
    list_student_requests,
    update_admin_request,
)


def require_demo_role(request: Request, authorization: str | None = Header(default=None)):
    # Public selectors, not authentication credentials. Use only with fictional data.
    role = {"Bearer demo-student": "student", "Bearer demo-admin": "admin"}.get(authorization)
    if role is None:
        raise HTTPException(401, "Choose a Student or Admin demo account.")
    required = "admin" if "/admin/" in request.url.path else "student"
    if role != required:
        raise HTTPException(403, "This demo account cannot use that workspace.")


router = APIRouter(
    prefix="/api/v1/portal", tags=["portal"], dependencies=[Depends(require_demo_role)]
)

MAX_UPLOAD_BYTES = 20 * 1024 * 1024


class ConflictCandidateOut(BaseModel):
    document_id: UUID
    title: str
    slug: str | None
    category: str
    current_version_number: int
    similarity: float


class IngestResponse(BaseModel):
    status: str
    action: str
    document_id: UUID | None = None
    version_id: UUID | None = None
    version_number: int | None = None
    title: str | None = None
    chunk_count: int = 0
    superseded_version_number: int | None = None
    conflicts: list[ConflictCandidateOut] = []


@router.get("/services", response_model=list[ServiceDirectoryItem])
def get_services(request: Request) -> list[ServiceDirectoryItem]:
    with get_connection(request.app.state.settings) as conn:
        return list_services_with_reps(conn)


@router.post("/chat", response_model=EnrichedChatResponse)
def post_chat(request: Request, payload: PortalChatInput) -> EnrichedChatResponse:
    with get_connection(request.app.state.settings) as conn:
        return answer_student_question(conn, payload, settings=request.app.state.settings)


@router.post("/request-drafts", response_model=EmailDraftResponse)
def post_request_draft(request: Request, payload: EmailDraftRequest) -> EmailDraftResponse:
    try:
        with get_connection(request.app.state.settings) as conn:
            return draft_email_request(conn, payload, settings=request.app.state.settings)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc


@router.post("/requests", response_model=PortalRequestItem, status_code=201)
def post_request(
    request: Request, payload: SubmitRequestInput, idempotency_key: Annotated[UUID, Header()]
) -> PortalRequestItem:
    try:
        with get_connection(request.app.state.settings) as conn:
            return create_student_request(conn, payload, idempotency_key=idempotency_key)
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.get("/requests/me", response_model=list[PortalRequestItem])
def get_my_requests(request: Request) -> list[PortalRequestItem]:
    with get_connection(request.app.state.settings) as conn:
        return list_student_requests(conn)


@router.get("/admin/requests", response_model=AdminOverviewResponse)
def get_admin_requests(request: Request) -> AdminOverviewResponse:
    with get_connection(request.app.state.settings) as conn:
        return list_admin_overview(conn)


@router.patch("/admin/requests/{request_id}", response_model=PortalRequestItem)
def patch_admin_request(
    request: Request, request_id: UUID, payload: AdminRequestUpdateInput
) -> PortalRequestItem:
    try:
        with get_connection(request.app.state.settings) as conn:
            return update_admin_request(conn, request_id, payload)
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.get("/admin/documents", response_model=list[AdminDocumentItem])
def get_admin_documents(request: Request) -> list[AdminDocumentItem]:
    with get_connection(request.app.state.settings) as conn:
        return list_admin_documents(conn)


@router.post("/admin/documents/ingest", response_model=IngestResponse)
async def post_ingest_document(
    request: Request,
    title: Annotated[str, Form(min_length=2, max_length=200)],
    category: Annotated[Category, Form()],
    slug: Annotated[str | None, Form()] = None,
    valid_until: Annotated[datetime | None, Form()] = None,
    supersede_document_id: Annotated[UUID | None, Form()] = None,
    force_create_separate: Annotated[bool, Form()] = False,
    expected_revision: Annotated[int | None, Form(ge=1)] = None,
    content_text: Annotated[str | None, Form()] = None,
    file: Annotated[UploadFile | None, File()] = None,
) -> IngestResponse:
    if file is not None:
        raw_bytes = await file.read(MAX_UPLOAD_BYTES + 1)
        if len(raw_bytes) > MAX_UPLOAD_BYTES:
            raise HTTPException(status_code=413, detail="File exceeds 20 MiB limit")
        file_name = file.filename or "policy.md"
        lower = file_name.lower()
        if lower.endswith(".pdf") or file.content_type == "application/pdf":
            mime_type = "application/pdf"
        elif lower.endswith(".txt") or file.content_type == "text/plain":
            mime_type = "text/plain"
        else:
            mime_type = "text/markdown"
    elif content_text and content_text.strip():
        raw_bytes = content_text.strip().encode("utf-8")
        file_name = f"{slug or 'policy'}.md"
        mime_type = "text/markdown"
    else:
        raise HTTPException(
            status_code=422, detail="Provide either a policy file or pasted content."
        )

    if len(raw_bytes) > MAX_UPLOAD_BYTES:
        raise HTTPException(413, "Content exceeds 20 MiB limit")

    try:
        with get_connection(request.app.state.settings) as conn:
            result: IngestResult = ingest_policy_document(
                conn,
                title=title.strip(),
                category=category.value,
                file_name=file_name,
                mime_type=mime_type,
                raw_bytes=raw_bytes,
                slug=slug.strip() if slug and slug.strip() else None,
                valid_until=valid_until,
                supersede_document_id=supersede_document_id,
                force_create_separate=force_create_separate,
                expected_revision=expected_revision,
                settings=request.app.state.settings,
            )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    return IngestResponse(
        status=result.status,
        action=result.action,
        document_id=result.document_id,
        version_id=result.version_id,
        version_number=result.version_number,
        title=result.title,
        chunk_count=result.chunk_count,
        superseded_version_number=result.superseded_version_number,
        conflicts=[
            ConflictCandidateOut(
                document_id=c.document_id,
                title=c.title,
                slug=c.slug,
                category=c.category,
                current_version_number=c.current_version_number,
                similarity=c.similarity,
            )
            for c in (result.conflicts or [])
        ],
    )


@router.post("/admin/documents/{document_id}/versions/{version_id}/archive")
def post_archive_version(request: Request, document_id: UUID, version_id: UUID) -> dict[str, str]:
    try:
        with get_connection(request.app.state.settings) as conn:
            archive_document_version(conn, document_id, version_id)
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return {"status": "archived"}


@router.get("/sources/{version_id}")
def get_source_status(request: Request, version_id: UUID) -> dict:
    with get_connection(request.app.state.settings) as conn:
        row = conn.execute(
            "SELECT dv.state::text, dv.version_number, "
            "(d.current_version_id = dv.id AND dv.state = 'published' "
            "AND dv.valid_from <= now() AND (dv.valid_until IS NULL OR dv.valid_until > now())) "
            "FROM public.document_versions dv JOIN public.documents d ON d.id = dv.document_id "
            "WHERE dv.id = %s AND d.audience = 'all'",
            (version_id,),
        ).fetchone()
        if row is None:
            raise HTTPException(404, "Source unavailable")
        return {"state": row[0], "version_number": row[1], "current": bool(row[2])}
