# CampusOne (CampusGuide)

**One campus. One place for support.**

CampusGuide is a university support portal built with **React**, **FastAPI**, **PostgreSQL (`pgvector` + `tsvector`)**, and **Gemini**. It combines two complementary workflows:

1. **AI Support Assistant & Dynamic Knowledge Portal (`/assistant` & `/knowledge-admin`):**
   - **Hybrid RAG with verifiable citations:** `pgvector` + PostgreSQL `tsvector` full-text search (RRF) with `gemini-2.5-flash` structured outputs, inspectable policy excerpts, `insufficient_evidence` abstention, and multilingual replies (`English`, `हिन्दी`, `Hinglish`).
   - **Department Representatives & Consent-Based Email/Request Drafting:** Directory of 6 campus support offices with representative email, room location, and office hours. AI drafts an editable request/email that students can copy, open in mail, or submit & track (`CG-YYYY-NNNN`).
   - **Dynamic Knowledge Base & Metadata Visibility (Admin):** Upload `.md`/`.txt`/`.pdf` or paste policies with slug-based version superseding, semantic conflict detection ($\ge 0.88$ cosine similarity), validity expiry, and metadata-only demand signals (`support_topic_signals`).
2. **Classic Directory & Multi-Department Staff Request Workflow (`/login`, `/student/*`, `/staff/*`):**
   - Demo service directory, static reading guides, and student-to-staff atomic request queues (`submitted -> in_progress -> waiting_on_student -> resolved -> closed`) backed by SQL functions in [202612120005_request_workflow.sql](supabase/migrations/202612120005_request_workflow.sql).

> **Demo boundary:** Both portals use demo/fictional identities rather than production SSO/JWT auth. Do not enter real student personal data.

---

## Run Locally

You need **Node.js 24.x** and **[uv](https://docs.astral.sh/uv/getting-started/installation/)**.

### Option A — AI Assistant + Neon (`pgvector` + Gemini)

Set `backend/.env`:

```env
APP_ENV=development
CORS_ORIGINS=["http://localhost:5173","http://localhost:4173"]
GEMINI_API_KEY=your_gemini_api_key
DATABASE_URL=postgresql://...your_neon_pooled_url...
DATABASE_URL_UNPOOLED=postgresql://...your_neon_direct_url...
```

Set `frontend/.env.local`:

```env
VITE_API_BASE_URL=http://localhost:8000
```

Sync dependencies, apply migrations & seed the 6 policy documents:

```powershell
cd backend
uv sync --locked
cd ..
uv run --project backend python scripts/apply_neon_schema.py
uv run --project backend python scripts/seed_knowledge_base.py
```

Start backend and frontend:

```powershell
# Terminal 1
cd backend
uv run uvicorn app.main:app --reload --port 8000 --no-access-log

# Terminal 2
cd frontend
npm ci
npm run dev
```

Open [http://localhost:5173](http://localhost:5173):
- **`/assistant`** — Student AI Support Assistant, Campus Directory, Consent-Based Drafts & My Requests.
- **`/knowledge-admin`** — Admin Dynamic Knowledge Base (try **Load sample v2 update**) & Visibility Dashboard.
- **`/status`** — Checks live FastAPI + Neon Postgres + `pgvector` connectivity.

### Option B — Classic Student/Staff Workflow Demo (Docker Postgres)

```powershell
uv run --project backend python scripts/demo_database.py
```

Set `DEMO_WORKFLOW_ENABLED=true` and `DATABASE_URL=postgresql://postgres@127.0.0.1:54329/campusguide` in `backend/.env`, then visit `/login` to choose Student or Finance/Academic/Hostel Staff.

---

## Checks

From `backend/`:

```sh
uv run ruff check --config pyproject.toml . ../scripts
uv run ruff format --check --config pyproject.toml . ../scripts
uv run pytest -q
uv run python ../scripts/export_openapi.py --check
```

From `frontend/`:

```sh
npm run lint
npm run typecheck
npm run build
```

Database migrations & checks: [supabase/README.md](supabase/README.md) · Design contracts: [contracts/README.md](contracts/README.md) · v2 Roadmap: [implementation-plan-v2.md](implementation-plan-v2.md).
