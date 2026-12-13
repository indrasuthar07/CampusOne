"""Live Student & Admin portal API routes (/api/v1)."""

from datetime import datetime
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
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

router = APIRouter(prefix="/api/v1/portal", tags=["portal"])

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
def get_services() -> list[ServiceDirectoryItem]:
    with get_connection() as conn:
        return list_services_with_reps(conn)


@router.post("/chat", response_model=EnrichedChatResponse)
def post_chat(payload: PortalChatInput) -> EnrichedChatResponse:
    with get_connection() as conn:
        return answer_student_question(conn, payload)


@router.post("/request-drafts", response_model=EmailDraftResponse)
def post_request_draft(payload: EmailDraftRequest) -> EmailDraftResponse:
    with get_connection() as conn:
        return draft_email_request(conn, payload)


@router.post("/requests", response_model=PortalRequestItem, status_code=201)
def post_request(payload: SubmitRequestInput) -> PortalRequestItem:
    try:
        with get_connection() as conn:
            return create_student_request(conn, payload)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.get("/requests/me", response_model=list[PortalRequestItem])
def get_my_requests() -> list[PortalRequestItem]:
    with get_connection() as conn:
        return list_student_requests(conn)


@router.get("/admin/requests", response_model=AdminOverviewResponse)
def get_admin_requests() -> AdminOverviewResponse:
    with get_connection() as conn:
        return list_admin_overview(conn)


@router.patch("/admin/requests/{request_id}", response_model=PortalRequestItem)
def patch_admin_request(request_id: UUID, payload: AdminRequestUpdateInput) -> PortalRequestItem:
    try:
        with get_connection() as conn:
            return update_admin_request(conn, request_id, payload)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.get("/admin/documents", response_model=list[AdminDocumentItem])
def get_admin_documents() -> list[AdminDocumentItem]:
    with get_connection() as conn:
        return list_admin_documents(conn)


@router.post("/admin/documents/ingest", response_model=IngestResponse)
async def post_ingest_document(
    title: Annotated[str, Form(min_length=2, max_length=200)],
    category: Annotated[Category, Form()],
    slug: Annotated[str | None, Form()] = None,
    valid_until: Annotated[datetime | None, Form()] = None,
    supersede_document_id: Annotated[UUID | None, Form()] = None,
    force_create_separate: Annotated[bool, Form()] = False,
    content_text: Annotated[str | None, Form()] = None,
    file: Annotated[UploadFile | None, File()] = None,
) -> IngestResponse:
    if file is not None:
        raw_bytes = await file.read()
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

    try:
        with get_connection() as conn:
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
def post_archive_version(document_id: UUID, version_id: UUID) -> dict[str, str]:
    try:
        with get_connection() as conn:
            archive_document_version(conn, document_id, version_id)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return {"status": "archived"}
