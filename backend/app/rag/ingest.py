"""Dynamic document ingestion with version-superseding and semantic conflict detection."""

import hashlib
import re
from dataclasses import dataclass
from datetime import UTC, datetime
from uuid import UUID, uuid4

from psycopg import Connection

from app.config import Settings
from app.rag.chunker import extract_text_and_chunks
from app.rag.gemini_client import (
    DEFAULT_EMBEDDING_PROFILE_ID,
    EMBEDDING_DIMENSIONS,
    embed_texts,
)

DEMO_ADMIN_ID = UUID("00000000-0000-4000-8000-000000000102")
SIMILARITY_CONFLICT_THRESHOLD = 0.88


def _vector_literal(values: list[float]) -> str:
    return "[" + ",".join(f"{v:.7f}" for v in values) + "]"


def _mean_vector(vectors: list[list[float]]) -> list[float]:
    count = len(vectors)
    dims = len(vectors[0])
    mean = [sum(vec[i] for vec in vectors) / count for i in range(dims)]
    norm = sum(x * x for x in mean) ** 0.5
    if norm > 0:
        mean = [x / norm for x in mean]
    return mean


def slugify(text: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")
    if not slug or not slug[0].isalpha():
        slug = f"doc-{slug or 'policy'}"
    return slug[:64]


@dataclass(frozen=True)
class ConflictCandidate:
    document_id: UUID
    title: str
    slug: str | None
    category: str
    current_version_number: int
    similarity: float


@dataclass(frozen=True)
class IngestResult:
    status: str  # "published" | "conflict_detected"
    action: str  # "created_new" | "superseded_existing" | "needs_resolution"
    document_id: UUID | None = None
    version_id: UUID | None = None
    version_number: int | None = None
    title: str | None = None
    chunk_count: int = 0
    superseded_version_number: int | None = None
    conflicts: list[ConflictCandidate] | None = None


def ingest_policy_document(
    conn: Connection,
    *,
    title: str,
    category: str,
    file_name: str,
    mime_type: str,
    raw_bytes: bytes,
    slug: str | None = None,
    valid_from: datetime | None = None,
    valid_until: datetime | None = None,
    supersede_document_id: UUID | None = None,
    force_create_separate: bool = False,
    expected_revision: int | None = None,
    actor_id: UUID = DEMO_ADMIN_ID,
    settings: Settings | None = None,
) -> IngestResult:
    """Chunk, embed, check semantic conflicts, and publish/supersede into Neon pgvector."""
    now = datetime.now(UTC)
    if valid_until and (valid_until.tzinfo is None or valid_until <= now):
        raise ValueError("Expiry must be a future date with a timezone.")
    if valid_from and (valid_from.tzinfo is None or valid_from > now):
        raise ValueError("Scheduled publication is not supported in this demo.")
    if not title.strip() or not raw_bytes.strip():
        raise ValueError("Provide a title and policy content.")
    chunks = extract_text_and_chunks(raw_bytes, mime_type=mime_type)
    embeddings = embed_texts(
        [c.content for c in chunks],
        task_type="RETRIEVAL_DOCUMENT",
        settings=settings,
    )
    if not chunks or len(embeddings) != len(chunks):
        raise ValueError("Could not embed every policy section. Nothing was published.")
    content_hash = hashlib.sha256(raw_bytes).hexdigest()
    now = datetime.now(UTC)
    effective_from = valid_from or now
    derived_slug = slug or slugify(title)

    with conn.cursor() as cur:
        cur.execute("SELECT pg_advisory_xact_lock(hashtextextended(%s, 0))", (derived_slug,))
        target_doc_id: UUID | None = supersede_document_id

        # 1. Match by slug if no explicit supersede target was supplied.
        if target_doc_id is None:
            cur.execute(
                "SELECT id FROM public.documents WHERE slug = %s",
                (derived_slug,),
            )
            row = cur.fetchone()
            if row:
                target_doc_id = row[0]

        if target_doc_id is not None:
            cur.execute(
                "SELECT revision FROM public.documents WHERE id = %s FOR UPDATE", (target_doc_id,)
            )
            target = cur.fetchone()
            if target is None:
                raise ValueError("The selected document no longer exists.")
            if expected_revision != target[0]:
                raise ValueError(
                    "Policy changed or replacement not confirmed. Refresh and select it again."
                )

        # 2. Check semantic overlap against active chunks if this looks like a new document.
        if target_doc_id is None and not force_create_separate:
            probe = _vector_literal(_mean_vector(embeddings))
            cur.execute(
                """
                SELECT
                    d.id,
                    d.title,
                    d.slug,
                    d.category::text,
                    dv.version_number,
                    MAX(
                        1 - (dc.embedding OPERATOR(extensions.<=>) %s::extensions.vector)
                    ) AS max_sim
                FROM public.document_chunks dc
                JOIN public.document_versions dv ON dv.id = dc.version_id
                JOIN public.documents d ON d.id = dv.document_id
                WHERE dv.state = 'published'
                  AND d.current_version_id = dv.id AND d.audience = 'all'
                  AND dv.valid_from <= now()
                  AND (dv.valid_until IS NULL OR dv.valid_until > now())
                GROUP BY d.id, d.title, d.slug, d.category, dv.version_number
                HAVING MAX(
                    1 - (dc.embedding OPERATOR(extensions.<=>) %s::extensions.vector)
                ) >= %s
                ORDER BY max_sim DESC
                LIMIT 3
                """,
                (probe, probe, SIMILARITY_CONFLICT_THRESHOLD),
            )
            conflict_rows = cur.fetchall()
            if conflict_rows:
                return IngestResult(
                    status="conflict_detected",
                    action="needs_resolution",
                    title=title,
                    chunk_count=len(chunks),
                    conflicts=[
                        ConflictCandidate(
                            document_id=r[0],
                            title=r[1],
                            slug=r[2],
                            category=r[3],
                            current_version_number=int(r[4]),
                            similarity=round(float(r[5]), 3),
                        )
                        for r in conflict_rows
                    ],
                )

        # 3. Execute atomic creation or version-superseding transaction.
        superseded_version: int | None = None
        if target_doc_id is None:
            target_doc_id = uuid4()
            cur.execute(
                """
                INSERT INTO public.documents (id, title, slug, category, audience)
                VALUES (%s, %s, %s, %s::public.service_category, 'all')
                """,
                (target_doc_id, title, derived_slug, category),
            )
            next_version = 1
            action = "created_new"
        else:
            cur.execute(
                """
                SELECT COALESCE(MAX(version_number), 0)
                FROM public.document_versions
                WHERE document_id = %s
                """,
                (target_doc_id,),
            )
            prev_max = int(cur.fetchone()[0])
            cur.execute(
                """
                UPDATE public.document_versions
                SET state = 'archived', revision = revision + 1
                WHERE document_id = %s AND state = 'published'
                RETURNING version_number
                """,
                (target_doc_id,),
            )
            archived = cur.fetchone()
            superseded_version = int(archived[0]) if archived else None
            next_version = prev_max + 1
            action = "superseded_existing"
            cur.execute(
                """
                UPDATE public.documents
                SET title = %s, category = %s::public.service_category, revision = revision + 1
                WHERE id = %s
                """,
                (title, category, target_doc_id),
            )

        version_id = uuid4()
        storage_key = f"local/{target_doc_id}/v{next_version}/{file_name}"
        cur.execute(
            """
            INSERT INTO public.document_versions (
                id, document_id, version_number, storage_key, file_name, mime_type,
                size_bytes, content_hash, state, valid_from, valid_until,
                created_by, approved_by, approved_at, published_at, embedding_profile_id
            )
            VALUES (
                %s, %s, %s, %s, %s, %s,
                %s, %s, 'published', %s, %s,
                %s, %s, %s, %s, %s
            )
            """,
            (
                version_id,
                target_doc_id,
                next_version,
                storage_key,
                file_name,
                mime_type,
                len(raw_bytes),
                content_hash,
                effective_from,
                valid_until,
                actor_id,
                actor_id,
                now,
                now,
                UUID(DEFAULT_EMBEDDING_PROFILE_ID),
            ),
        )

        for chunk, vec in zip(chunks, embeddings, strict=True):
            cur.execute(
                """
                INSERT INTO public.document_chunks (
                    version_id, embedding_profile_id, embedding_dimensions,
                    ordinal, page, section, content, embedding
                )
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s::extensions.vector)
                """,
                (
                    version_id,
                    UUID(DEFAULT_EMBEDDING_PROFILE_ID),
                    EMBEDDING_DIMENSIONS,
                    chunk.ordinal,
                    chunk.page,
                    chunk.section,
                    chunk.content,
                    _vector_literal(vec),
                ),
            )

        cur.execute(
            """
            UPDATE public.documents
            SET current_version_id = %s
            WHERE id = %s
            """,
            (version_id, target_doc_id),
        )

    conn.commit()
    return IngestResult(
        status="published",
        action=action,
        document_id=target_doc_id,
        version_id=version_id,
        version_number=next_version,
        title=title,
        chunk_count=len(chunks),
        superseded_version_number=superseded_version,
    )
