# CampusGuide Implementation Plan v2 — Focused 2-Role Portal (Neon + Gemini RAG)

**Product:** CampusGuide (`CampusOne`)  
**Target Track:** Track 04 — Self-Service Support Portal (*"Make finding support simple and human"*)  
**Primary User:** First-year university student navigating fragmented campus support  
**Roles:** `Student` (self-service hero journey) and `Admin` (knowledge lifecycle & central visibility)

---

## 1. Strategic Pivot from v1 (`implementation-plan.md`)

The original plan ([implementation-plan.md](implementation-plan.md)) targeted a 5-contributor, 15–20 day build with 3 roles (`student`, `staff`, `admin`), Supabase Auth/Storage/RLS, 40+ endpoints, a separate lease-based worker, and full ServiceNow sync before AI features.

**v2 aligns the architecture with Track 04 ("One track. One user.") and a fast MVP:**
1. **Two roles only (`Student` + `Admin`):** Faculty/staff logins are replaced by a **Department Representatives Directory** (name, role, official email, campus room/location, office hours) paired with **consent-based AI email & request drafting**. In production, logged requests feed into ServiceNow or existing department email workflows without forcing 12 departments to adopt a new portal.
2. **Neon PostgreSQL + `pgvector` + `tsvector`:** Zero local Docker RAM overhead, full `pgvector` dense retrieval + PostgreSQL `tsvector` full-text search via Reciprocal Rank Fusion (RRF), and pooled/unpooled connection handling via `psycopg` + `psycopg_pool`.
3. **Lifecycle-aware Dynamic RAG (instead of blind overwrites):**
   - **Slug-based version superseding:** Uploading a new version of an existing policy (`slug` match) atomically archives the prior `published` version and embeds the new version into `pgvector`.
   - **Semantic conflict detection:** Uploading a new document whose mean embedding has $\ge 0.88$ cosine similarity with an active policy pauses publication and prompts Admin to **Supersede & Archive** the existing version or **Keep as Separate Policy**.
   - **Time-bound freshness (`valid_from` / `valid_until`):** Retrieval filters strictly to `state = 'published'` and non-expired validity intervals.
4. **Metadata-only university visibility:** `support_topic_signals` records topic labels, categories, and RAG outcomes (`answered` vs `insufficient_evidence`) without retaining private student chat transcripts, giving Admin real-time visibility into demand spikes and coverage gaps.

---

## 2. Current v2 Implementation Status

### Completed & Verified
- **Database & Seed ([supabase/migrations/](supabase/migrations/), [scripts/apply_neon_schema.py](scripts/apply_neon_schema.py), [scripts/seed_knowledge_base.py](scripts/seed_knowledge_base.py)):**
  - Applied migrations `0001`–`0005` to Neon Postgres (`neondb`), adding `department_representatives` (6 departments), `documents.slug`, `support_topic_signals`, and demo `Student` (`Maya Patel`) / `Admin` profiles.
  - Seeded 6 university support policy documents ([data/sample_documents/](data/sample_documents/), 23 embedded `pgvector` chunks at 3072 dims using `gemini-embedding-001`), plus a live demo update file ([data/sample_documents/updates/hostel-fee-and-hardship-policy-v2.md](data/sample_documents/updates/hostel-fee-and-hardship-policy-v2.md)).
- **Backend API ([backend/app/](backend/app/)):**
  - `GET /health/live` & `GET /health/db` — liveness plus live Neon Postgres & `pgvector` readiness.
  - `GET /api/v1/services` — 6 active support services joined with primary department representatives.
  - `POST /api/v1/chat` — Hybrid RAG (`pgvector` + `tsvector` RRF) with `gemini-2.5-flash` structured output (`ChatAnswer`), server-side citation verification, `insufficient_evidence` abstention, multilingual support (`en`, `hi`, `hinglish`), and matched representative lookup.
  - `POST /api/v1/request-drafts` — Consent-based AI email & request draft matched to the right department representative.
  - `POST /api/v1/requests` & `GET /api/v1/requests/me` — Transactional submission (`CG-YYYY-NNNN` display numbers + timeline events) and student request tracking.
  - `GET /api/v1/admin/requests` & `PATCH /api/v1/admin/requests/{id}` — Admin visibility dashboard (department counts, metadata demand signals, status updates, and public replies).
  - `GET /api/v1/admin/documents`, `POST /api/v1/admin/documents/ingest`, `POST /api/v1/admin/documents/{doc_id}/versions/{ver_id}/archive` — Dynamic policy ingestion (`.md`, `.txt`, `.pdf`, or pasted text) with semantic conflict detection and version archiving.
- **Frontend ([frontend/src/](frontend/src/)):**
  - Warm editorial monochrome workspace shell with persistent left sidebar and 1-click `Student` ↔ `Admin` role switching.
  - **Student Workspace:** Chat-first Support Assistant, formatted Markdown rendering ([MarkdownText.tsx](frontend/src/components/MarkdownText.tsx)), Immediate Action Plan, slide-over Source Evidence Inspector, Campus Directory, Consent-based Request/Email Draft modal (`Copy`, `mailto:`, `Submit & Track`), and My Requests tracker.
  - **Admin Workspace:** Dynamic Knowledge Base uploader with conflict-resolution flow + sample v2 loader, and Visibility & Requests inbox.

---

## 3. Architecture Overview

```text
Browser (React 19 + Vite + TypeScript + Tailwind CSS)
  ├── Student Workspace (/student/dashboard)
  │     ├── Support Assistant (Hybrid RAG + Citations + Action Plan)
  │     ├── Campus Directory (6 Offices + Rep Emails/Locations/Hours)
  │     ├── Consent-Based Draft Modal (Copy / mailto: / Submit & Track)
  │     └── My Requests Tracker (CG-YYYY-NNNN + Admin updates)
  └── Admin Workspace (/admin/dashboard)
        ├── Dynamic Knowledge Base (Upload/Paste -> Conflict Gate -> pgvector)
        └── University Visibility (Topic Demand Signals + Request Inbox)
         │
         ▼
FastAPI Backend (Python 3.12 + uv + psycopg_pool)
  ├── Gemini API (gemini-2.5-flash structured output + gemini-embedding-001)
  └── Neon PostgreSQL 16/17 (pgvector + tsvector GIN hybrid search)
```

---

## 4. Next Phases (Post-MVP Roadmap)

### Phase A — Pitch Readiness & Corpus Expansion
- [ ] Rehearse the 4-minute live walkthrough: Student hostel-fee query → Source inspection → Draft & Submit request → Admin v2 upload (93% conflict detection → Supersede v1) & request reply → Student re-query showing updated 30-day deferral & `$750` grant.
- [ ] Warm Neon (`localhost:5173` → `/status`) 1 minute before live demos to avoid scale-to-zero cold-start latency.
- [ ] Format backend Python files (`uv run ruff format`) and align [supabase/tests/constraints.sql](supabase/tests/constraints.sql) + RLS on new tables before merging `feat/pitch-mvp` into `main`.

### Phase B — Production Authentication & Row-Level Security
- [ ] Replace the session-storage demo role switcher with verified JWT authentication (Supabase Auth or Neon Auth) and server-side `/api/v1/me` role resolution.
- [ ] Enable RLS policies across `support_requests`, `request_messages`, `request_events`, `department_representatives`, and `support_topic_signals`.
- [ ] Add per-user rate limiting, `Idempotency-Key` enforcement on `POST /api/v1/requests`, and `expected_revision` optimistic locking on updates.

### Phase C — RAG Evaluation & Async Ingestion
- [ ] Build a 40–50 question benchmark in `data/evaluation/` covering direct lookups, multi-policy synthesis, abstention (`insufficient_evidence`), English/Hindi/Hinglish queries, and version freshness.
- [ ] Move large-PDF extraction and OCR fallback into an asynchronous worker backed by `public.ingestion_jobs` so web requests never block on multi-page PDFs.

### Phase D — ServiceNow Integration
- [ ] Wire `public.integration_outbox` and `public.external_request_links` to a verified ServiceNow Table/Catalog API so student-submitted requests (`CG-YYYY-NNNN`) automatically open and sync with institutional department queues.
