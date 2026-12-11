"""Design-time routes for OpenAPI generation; never mounted in the live API.

Step 4+ will replace these signatures with authorized implementations. All
handlers deliberately fail if called, rather than returning fabricated data.
"""

from typing import Annotated, NoReturn
from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, Header, Query, UploadFile
from fastapi.security import HTTPBearer
from pydantic import AwareDatetime

from app.schemas import contracts as s
from app.schemas.errors import ErrorResponse

ERRORS = {
    code: {"model": ErrorResponse, "description": description}
    for code, description in {
        401: "Missing or invalid access token",
        403: "Action not allowed",
        404: "Record absent or not visible to this user",
        409: "Revision, state or idempotency conflict",
        413: "Request exceeds the size limit",
        422: "Invalid request fields",
        429: "Rate limit exceeded; see Retry-After",
        500: "Unexpected server error",
        503: "Required dependency unavailable",
    }.items()
}
router = APIRouter(prefix="/api/v1", dependencies=[Depends(HTTPBearer())], responses=ERRORS)
Limit = Annotated[int, Query(ge=1, le=100)]
Offset = Annotated[int, Query(ge=0, le=10000)]
IdempotencyKey = Annotated[UUID, Header(alias="Idempotency-Key")]


def contract_only() -> NoReturn:
    raise NotImplementedError("Design-time API contract; no live implementation yet")


@router.get("/me", response_model=s.User, tags=["Identity"])
def me():
    contract_only()


@router.get("/services", response_model=s.Page[s.Service], tags=["Directory"])
def services(limit: Limit = 20, offset: Offset = 0, category: s.Category | None = None):
    contract_only()


@router.get("/services/{service_id}", response_model=s.Service, tags=["Directory"])
def service(service_id: UUID):
    contract_only()


@router.get("/resources", response_model=s.Page[s.Resource], tags=["Directory"])
def resources(limit: Limit = 20, offset: Offset = 0, category: s.Category | None = None):
    contract_only()


@router.get("/resources/{version_id}/source", response_model=s.Source, tags=["Directory"])
def source(version_id: UUID):
    contract_only()


@router.post("/requests", response_model=s.RequestDetail, status_code=201, tags=["Requests"])
def create_request(body: s.RequestCreate, idempotency_key: IdempotencyKey):
    """Student: derive owner and department server-side; repeated key returns original resource."""
    contract_only()


@router.get("/requests/me", response_model=s.Page[s.RequestSummary], tags=["Requests"])
def my_requests(limit: Limit = 20, offset: Offset = 0, status: s.RequestStatus | None = None):
    contract_only()


@router.get("/requests/{request_id}", response_model=s.RequestDetail, tags=["Requests"])
def request_detail(request_id: UUID):
    contract_only()


@router.get(
    "/requests/{request_id}/messages", response_model=s.Page[s.PublicMessage], tags=["Requests"]
)
def public_messages(request_id: UUID, limit: Limit = 20, offset: Offset = 0):
    """Only public replies. Internal notes are not serialized by this endpoint."""
    contract_only()


@router.post(
    "/requests/{request_id}/messages",
    response_model=s.PublicMessage,
    status_code=201,
    tags=["Requests"],
)
def reply(request_id: UUID, body: s.MessageCreate):
    contract_only()


@router.get(
    "/requests/{request_id}/events", response_model=s.Page[s.PublicEvent], tags=["Requests"]
)
def events(request_id: UUID, limit: Limit = 20, offset: Offset = 0):
    contract_only()


@router.patch("/requests/{request_id}/status", response_model=s.RequestDetail, tags=["Requests"])
def update_status(request_id: UUID, body: s.StatusUpdate):
    """Check actor, allowed transition and expected_revision atomically; stale revision is 409."""
    contract_only()


@router.patch("/requests/{request_id}/assignment", response_model=s.RequestDetail, tags=["Staff"])
def reassign(request_id: UUID, body: s.AssignmentUpdate):
    """Admin with case access only; audit the transfer and enforce the expected revision."""
    contract_only()


@router.get("/staff/requests", response_model=s.Page[s.RequestSummary], tags=["Staff"])
def staff_requests(
    limit: Limit = 20,
    offset: Offset = 0,
    status: s.RequestStatus | None = None,
    department_id: UUID | None = None,
):
    """The department filter can narrow authorized memberships, never extend them."""
    contract_only()


@router.get(
    "/staff/requests/{request_id}/messages", response_model=s.Page[s.StaffMessage], tags=["Staff"]
)
def staff_messages(request_id: UUID, limit: Limit = 20, offset: Offset = 0):
    contract_only()


@router.post(
    "/staff/requests/{request_id}/messages",
    response_model=s.StaffMessage,
    status_code=201,
    tags=["Staff"],
)
def staff_reply(request_id: UUID, body: s.StaffMessageCreate):
    contract_only()


@router.post("/chat", response_model=s.ChatAnswer, tags=["Assistant"])
def chat(body: s.ChatInput):
    """Ephemeral conversation. Persist only non-content answer metadata for feedback."""
    contract_only()


@router.post("/request-drafts", response_model=s.Draft, tags=["Assistant"])
def draft(body: s.DraftInput):
    """Student only. Prepare editable content; this endpoint never creates a support request."""
    contract_only()


@router.post("/feedback", response_model=s.Feedback, tags=["Assistant"])
def feedback(body: s.FeedbackCreate):
    """Upsert the caller's feedback after verifying answer ownership and expiry."""
    contract_only()


@router.get("/admin/documents", response_model=s.Page[s.Document], tags=["Knowledge admin"])
def documents(limit: Limit = 20, offset: Offset = 0):
    contract_only()


@router.post(
    "/admin/documents", response_model=s.Document, status_code=201, tags=["Knowledge admin"]
)
def create_document(body: s.DocumentCreate):
    contract_only()


@router.get("/admin/documents/{document_id}", response_model=s.Document, tags=["Knowledge admin"])
def document(document_id: UUID):
    contract_only()


@router.patch("/admin/documents/{document_id}", response_model=s.Document, tags=["Knowledge admin"])
def update_document(document_id: UUID, body: s.DocumentUpdate):
    contract_only()


@router.get(
    "/admin/documents/{document_id}/versions",
    response_model=s.Page[s.Version],
    tags=["Knowledge admin"],
)
def versions(document_id: UUID, limit: Limit = 20, offset: Offset = 0):
    contract_only()


@router.post(
    "/admin/documents/{document_id}/versions",
    response_model=s.Version,
    status_code=201,
    tags=["Knowledge admin"],
)
def upload_version(
    document_id: UUID,
    file: Annotated[
        UploadFile, File(description="PDF/TXT/Markdown; maximum 20 MiB, checked server-side")
    ],
    valid_from: Annotated[AwareDatetime, Form()],
    valid_until: Annotated[AwareDatetime | None, Form()] = None,
):
    """Allocate version number server-side; validate file content and validity interval."""
    contract_only()


@router.post(
    "/admin/versions/{version_id}/ingest",
    response_model=s.Job,
    status_code=202,
    tags=["Knowledge admin"],
)
def ingest(version_id: UUID, body: s.VersionAction):
    """Return existing active job on a repeat; a stale revision without that job returns 409."""
    contract_only()


@router.get("/admin/jobs/{job_id}", response_model=s.Job, tags=["Knowledge admin"])
def job(job_id: UUID):
    contract_only()


@router.get(
    "/admin/versions/{version_id}/chunks",
    response_model=s.Page[s.ChunkPreview],
    tags=["Knowledge admin"],
)
def preview_chunks(version_id: UUID, limit: Limit = 20, offset: Offset = 0):
    """Preview extracted source passages before approval. Never expose vectors."""
    contract_only()


@router.post(
    "/admin/versions/{version_id}/approve", response_model=s.Version, tags=["Knowledge admin"]
)
def approve(version_id: UUID, body: s.VersionAction):
    contract_only()


@router.post(
    "/admin/versions/{version_id}/publish", response_model=s.Version, tags=["Knowledge admin"]
)
def publish(version_id: UUID, body: s.VersionAction):
    """Lock document; atomically replace current published version and exclude its predecessor."""
    contract_only()


@router.post(
    "/admin/versions/{version_id}/archive", response_model=s.Version, tags=["Knowledge admin"]
)
def archive(version_id: UUID, body: s.VersionAction):
    """Unpublish immediately; physical deletion follows the retention policy."""
    contract_only()


@router.get("/admin/departments", response_model=s.Page[s.Department], tags=["Administration"])
def departments(limit: Limit = 20, offset: Offset = 0):
    contract_only()


@router.post(
    "/admin/departments", response_model=s.Department, status_code=201, tags=["Administration"]
)
def create_department(body: s.DepartmentCreate):
    contract_only()


@router.patch(
    "/admin/departments/{department_id}", response_model=s.Department, tags=["Administration"]
)
def update_department(department_id: UUID, body: s.DepartmentUpdate):
    contract_only()


@router.get("/admin/services", response_model=s.Page[s.Service], tags=["Administration"])
def admin_services(limit: Limit = 20, offset: Offset = 0):
    contract_only()


@router.post("/admin/services", response_model=s.Service, status_code=201, tags=["Administration"])
def create_service(body: s.ServiceFields):
    contract_only()


@router.patch("/admin/services/{service_id}", response_model=s.Service, tags=["Administration"])
def update_service(service_id: UUID, body: s.ServiceUpdate):
    contract_only()


@router.get("/admin/users", response_model=s.Page[s.User], tags=["Administration"])
def users(limit: Limit = 20, offset: Offset = 0):
    contract_only()


@router.post("/admin/users/{user_id}/roles", response_model=s.User, tags=["Administration"])
def assign_role(user_id: UUID, body: s.RoleAssignment):
    """Idempotent role grant; audit it and prevent removal of the final active admin elsewhere."""
    contract_only()


@router.delete(
    "/admin/users/{user_id}/roles/{role}", response_model=s.User, tags=["Administration"]
)
def remove_role(user_id: UUID, role: s.Role):
    contract_only()


@router.post("/admin/users/{user_id}/memberships", response_model=s.User, tags=["Administration"])
def assign_membership(user_id: UUID, body: s.Membership):
    contract_only()


@router.delete(
    "/admin/users/{user_id}/memberships/{department_id}",
    response_model=s.User,
    tags=["Administration"],
)
def remove_membership(user_id: UUID, department_id: UUID):
    contract_only()


@router.get("/admin/analytics", response_model=s.Analytics, tags=["Administration"])
def analytics(from_time: AwareDatetime, to_time: AwareDatetime):
    """Require a positive interval of at most 366 days. Counts contain no transcripts."""
    contract_only()
