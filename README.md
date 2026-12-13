# CampusOne (CampusGuide)

**One campus. One place for support.**

CampusGuide is an intelligent university self-service support portal built with **React**, **FastAPI**, **Neon PostgreSQL (`pgvector` + `tsvector`)**, and **Gemini**. It helps first-year students navigate fragmented campus support through policy-grounded answers, inspectable citations, immediate action plans, and consent-based specialized requests routed to department representatives.

> **Demo boundary:** The current prototype uses a simulated 2-role switcher (`Student` and `Admin`) stored in `sessionStorage` so you can walk through both sides without auth friction. Production JWT verification, RLS access policies, and live ServiceNow queue sync are scoped for post-MVP hardening (see [implementation-plan-v2.md](implementation-plan-v2.md)). Do not enter real student personal data.

---

## Key Capabilities

- **Hybrid RAG with Verifiable Citations:** Combines `pgvector` cosine similarity and PostgreSQL `tsvector` full-text search via Reciprocal Rank Fusion (RRF), answering with `gemini-2.5-flash` structured outputs, server-side citation verification, and `insufficient_evidence` abstention when policies don't cover a question.
- **Multilingual Replies:** Supports **English**, **हिन्दी (Hindi)**, and **Hinglish** from the chat composer.
- **Dynamic Lifecycle-Aware Knowledge Base (Admin):**
  - Supports `.md`, `.txt`, `.pdf`, or pasted Markdown policy uploads.
  - **Slug-based version superseding** atomically archives prior versions and embeds new chunks.
  - **Semantic conflict detection** flags high-overlap uploads ($\ge 0.88$ cosine similarity) so admins choose *Supersede & Archive* or *Keep Separate* rather than silently overwriting policies.
  - Filters retrieval to `published` and non-expired (`valid_until`) policy versions.
- **Department Representatives & Consent-Based Request Drafting:**
  - Directory of 6 campus support offices with representative name, role, email, room location, and office hours.
  - AI drafts an editable email/request matched to the right office—students can **Copy Email**, **Open in Mail (`mailto:`)**, or **Submit & Track (`CG-YYYY-NNNN`)** inside **My Requests**.
- **University Visibility (Admin):** Aggregates metadata-only topic demand and coverage-gap signals (`support_topic_signals`) alongside incoming routed student requests without retaining private chat transcripts.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 8, React Router 8, Tailwind CSS 4
- **Backend:** Python 3.12 (`uv`), FastAPI, Pydantic v2, `google-genai` (`gemini-2.5-flash`, `gemini-embedding-001`), `psycopg` + `psycopg_pool`, `pypdf`
- **Database:** Neon PostgreSQL (`pgvector` + GIN `tsvector` full-text search)

---

## Local Setup & Run

You need **Node.js 24.x**, **[uv](https://docs.astral.sh/uv/getting-started/installation/)**, a **Neon PostgreSQL** connection string, and a **Gemini API key**.

### 1. Configure Environment Variables

In `backend/.env`:

```env
APP_ENV=development
CORS_ORIGINS=["http://localhost:5173","http://localhost:4173"]
GEMINI_API_KEY=your_gemini_api_key
DATABASE_URL=postgresql://...your_neon_pooled_url...
DATABASE_URL_UNPOOLED=postgresql://...your_neon_direct_url...
```

In `frontend/.env.local`:

```env
VITE_API_BASE_URL=http://localhost:8000
```

### 2. Install Dependencies, Apply Schema & Seed Knowledge Base

From the repository root (`CampusOne/`):

```powershell
cd backend
uv sync --locked
cd ..
uv run --project backend python scripts/apply_neon_schema.py
uv run --project backend python scripts/seed_knowledge_base.py
```

And install frontend dependencies:

```powershell
cd frontend
npm ci
```

### 3. Run Both Apps

**Terminal 1 — Backend (`http://localhost:8000`):**
```powershell
cd backend
uv run uvicorn app.main:app --reload --port 8000 --no-access-log
```

**Terminal 2 — Frontend (`http://localhost:5173`):**
```powershell
cd frontend
npm run dev
```

Open [http://localhost:5173](http://localhost:5173):
- **`/student/dashboard`** — Student Support Assistant, Campus Directory, Consent-Based Request/Email Drafts, and My Requests tracker.
- **`/admin/dashboard`** — Dynamic Knowledge Base (try **Load sample v2 update** with [hostel-fee-and-hardship-policy-v2.md](data/sample_documents/updates/hostel-fee-and-hardship-policy-v2.md) to demo live conflict detection & version superseding) and Visibility & Requests.
- **`/status`** — Verifies live FastAPI + Neon Postgres + `pgvector` connectivity (`/health/live` and `/health/db`).

---

## Checks

From `backend/`:

```sh
uv run ruff check . ../scripts
uv run ruff format --check . ../scripts
uv run pytest -q
```

From `frontend/`:

```sh
npm run lint
npm run typecheck
npm run build
```

---

## Project Documentation

- Current roadmap & architecture: [implementation-plan-v2.md](implementation-plan-v2.md)
- Original multi-team engineering plan: [implementation-plan.md](implementation-plan.md)
- Database notes & schema: [supabase/README.md](supabase/README.md)
- Design-time OpenAPI contract spec: [contracts/README.md](contracts/README.md)
