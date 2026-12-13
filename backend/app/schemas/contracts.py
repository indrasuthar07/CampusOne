"""Public API shapes. Input models reject fields the server must own."""

from enum import StrEnum
from typing import Annotated, Literal
from uuid import UUID

from pydantic import (
    AwareDatetime,
    BaseModel,
    ConfigDict,
    Field,
    HttpUrl,
    StringConstraints,
    model_validator,
)

Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=160)]
Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=10000)]
Revision = Annotated[int, Field(strict=True, ge=1)]


class Model(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Role(StrEnum):
    STUDENT = "student"
    STAFF = "staff"
    ADMIN = "admin"


class Category(StrEnum):
    FINANCE = "finance"
    ACADEMICS = "academics"
    HOSTEL = "hostel"
    WELLBEING = "wellbeing"
    CAREERS = "careers"
    IT_ADMIN = "it_admin"


class RequestStatus(StrEnum):
    SUBMITTED = "submitted"
    IN_PROGRESS = "in_progress"
    WAITING_ON_STUDENT = "waiting_on_student"
    RESOLVED = "resolved"
    CLOSED = "closed"
    CANCELLED = "cancelled"


class DocumentState(StrEnum):
    UPLOADED = "uploaded"
    PROCESSING = "processing"
    FAILED = "failed"
    READY_FOR_REVIEW = "ready_for_review"
    APPROVED = "approved"
    PUBLISHED = "published"
    ARCHIVED = "archived"


class Page[T](Model):
    items: list[T] = Field(max_length=100)
    limit: int = Field(ge=1, le=100)
    offset: int = Field(ge=0, le=10000)
    has_more: bool


class Membership(Model):
    department_id: UUID
    can_access_sensitive: bool = False


class User(Model):
    id: UUID
    display_name: Name
    roles: list[Role]
    memberships: list[Membership]


class DepartmentCreate(Model):
    slug: str = Field(pattern=r"^[a-z][a-z0-9-]{1,63}$")
    name: Name


class DepartmentUpdate(Model):
    expected_revision: Revision
    name: Name
    active: bool


class Department(DepartmentCreate):
    id: UUID
    active: bool
    revision: Revision


class ServiceFields(Model):
    slug: str = Field(pattern=r"^[a-z][a-z0-9-]{1,63}$")
    category: Category
    department_id: UUID | None = None
    name: Name
    description: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=4000)
    ]
    eligibility: str = Field(default="", max_length=4000)
    office_hours: str = Field(default="", max_length=500)
    contact_url: HttpUrl | None = None
    active: bool = True
    accepts_requests: bool = False

    @model_validator(mode="after")
    def validate_department(self):
        if self.accepts_requests and self.department_id is None:
            raise ValueError("A request-enabled service needs a department")
        if self.contact_url is not None and self.contact_url.scheme != "https":
            raise ValueError("Contact URLs must use HTTPS")
        return self


class ServiceUpdate(ServiceFields):
    expected_revision: Revision


class Service(ServiceFields):
    id: UUID
    revision: Revision


class RequestCreate(Model):
    service_id: UUID
    title: Title
    description: Text


class RequestSummary(Model):
    id: UUID
    display_number: str = Field(pattern=r"^CG-[0-9]{4}-[0-9]+$")
    service_id: UUID
    department_id: UUID
    title: Title
    status: RequestStatus
    revision: Revision
    created_at: AwareDatetime
    updated_at: AwareDatetime


class RequestDetail(RequestSummary):
    description: Text
    resolution: Text | None = None


class MessageCreate(Model):
    body: Text
    expected_revision: Revision


class StaffMessageCreate(MessageCreate):
    visibility: Literal["public", "internal"] = "public"


class PublicMessage(Model):
    id: UUID
    author_id: UUID | None
    body: Text
    request_revision: Revision
    created_at: AwareDatetime


class StaffMessage(PublicMessage):
    visibility: Literal["public", "internal"]


class PublicEvent(Model):
    id: UUID
    kind: Literal["submitted", "status_changed", "reassigned", "public_reply"]
    from_status: RequestStatus | None
    to_status: RequestStatus | None
    request_revision: Revision
    created_at: AwareDatetime


class StatusUpdate(Model):
    expected_revision: Revision
    status: RequestStatus
    resolution: Text | None = None

    @model_validator(mode="after")
    def require_resolution(self):
        if self.status in (RequestStatus.RESOLVED, RequestStatus.CLOSED) and not self.resolution:
            raise ValueError("A resolution is required to resolve or close a request")
        if self.status == RequestStatus.SUBMITTED:
            raise ValueError("Requests cannot return to submitted")
        return self


class AssignmentUpdate(Model):
    department_id: UUID
    expected_revision: Revision


class DocumentCreate(Model):
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
    category: Category
    audience: Literal["all", "staff"] = "all"


class DocumentUpdate(DocumentCreate):
    expected_revision: Revision


class Document(DocumentCreate):
    id: UUID
    current_version_id: UUID | None
    revision: Revision
    created_at: AwareDatetime


class Version(Model):
    id: UUID
    document_id: UUID
    version_number: int = Field(ge=1)
    file_name: str
    mime_type: Literal["application/pdf", "text/plain", "text/markdown"]
    size_bytes: int = Field(ge=1, le=20 * 1024 * 1024)
    state: DocumentState
    valid_from: AwareDatetime
    valid_until: AwareDatetime | None
    revision: Revision
    approved_at: AwareDatetime | None
    published_at: AwareDatetime | None


class VersionAction(Model):
    expected_revision: Revision


class Job(Model):
    id: UUID
    version_id: UUID
    state: Literal["queued", "running", "succeeded", "failed"]
    attempts: int = Field(ge=0)
    error_code: str | None
    created_at: AwareDatetime


class ChunkPreview(Model):
    id: UUID
    ordinal: int = Field(ge=0)
    page: int | None = Field(default=None, ge=1)
    section: str | None
    content: str


class Resource(Model):
    document_id: UUID
    version_id: UUID
    title: str
    category: Category
    valid_from: AwareDatetime
    valid_until: AwareDatetime | None


class Source(Model):
    url: HttpUrl
    expires_at: AwareDatetime
    version_id: UUID
    superseded: bool


class HistoryMessage(Model):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=4000)


class ChatInput(Model):
    question: str = Field(min_length=1, max_length=4000)
    language: Literal["en", "hi", "hinglish"] = "en"
    history: list[HistoryMessage] = Field(default_factory=list, max_length=10)

    @model_validator(mode="after")
    def limit_context(self):
        if sum(len(message.content) for message in self.history) + len(self.question) > 20000:
            raise ValueError("Conversation context exceeds 20000 characters")
        return self


class Citation(Model):
    id: str = Field(min_length=1, max_length=40)
    document_version_id: UUID
    chunk_id: UUID
    title: str
    page: int | None = Field(default=None, ge=1)
    section: str | None = None
    excerpt: str = Field(min_length=1, max_length=2000)


class NextStep(Model):
    text: str = Field(min_length=1, max_length=2000)
    citation_ids: list[str] = Field(min_length=1, max_length=10)


class ChatAnswer(Model):
    answer_id: UUID
    outcome: Literal[
        "answered", "insufficient_evidence", "conflicting_sources", "service_unavailable"
    ]
    answer: Text
    citations: list[Citation] = Field(max_length=20)
    next_steps: list[NextStep] = Field(max_length=20)
    recommended_service_ids: list[UUID] = Field(max_length=6)

    @model_validator(mode="after")
    def check_references(self):
        ids = {citation.id for citation in self.citations}
        if len(ids) != len(self.citations):
            raise ValueError("Citation IDs must be unique")
        if self.outcome == "answered" and not ids:
            raise ValueError("A policy answer needs evidence")
        if any(ref not in ids for step in self.next_steps for ref in step.citation_ids):
            raise ValueError("Next steps must reference returned citations")
        return self


class DraftInput(Model):
    summary: Text
    service_id: UUID | None = None


class Draft(Model):
    service_id: UUID | None
    title: Title
    description: Text
    requires_review: Literal[True] = True


class FeedbackCreate(Model):
    answer_id: UUID
    helpful: bool


class Feedback(FeedbackCreate):
    id: UUID


class RoleAssignment(Model):
    role: Role


class Analytics(Model):
    from_time: AwareDatetime
    to_time: AwareDatetime
    requests_by_status: dict[RequestStatus, Annotated[int, Field(ge=0)]]
    answers: int = Field(ge=0)
    abstentions: int = Field(ge=0)
    feedback_count: int = Field(ge=0)
