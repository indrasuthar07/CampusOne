# CampusOne

CampusGuide is a university support portal built with React, TypeScript, Vite and FastAPI. This repository currently contains the development foundation: a routed frontend, API connection check, liveness endpoint, safe error handling and CI.

Authentication, database schemas, support workflows and the Gemini RAG pipeline are future stages. The demonstration institution is fictional. No external account or API key is needed to run this foundation.

## Prerequisites

- Git
- Node.js 24.15.0 (see `.node-version`) with npm
- [uv](https://docs.astral.sh/uv/getting-started/installation/) 0.11.23 or a compatible release; it installs Python 3.12 automatically during sync

Commands below assume a terminal at the repository root after cloning. The examples use Windows PowerShell; on macOS/Linux, replace `Copy-Item` with `cp`. Run frontend and backend in separate terminals.

## Start the backend

```powershell
Set-Location backend
Copy-Item .env.example .env
uv sync --locked
uv run uvicorn app.main:app --reload --port 8000 --no-access-log
```

Open `http://localhost:8000/health/live` for `{"status":"ok","service":"campusguide-api"}`. API documentation is at `http://localhost:8000/docs`.

`--no-access-log` prevents Uvicorn from separately logging raw URLs/query strings. The application logs only method, route template, status, generated request ID and duration. Errors omit request bodies, validation input and exception details. Do not enable debug request-body or token logging. CORS preflights are handled separately by CORS middleware and are not application request log entries.

## Start the frontend

In a second terminal at the repository root:

```powershell
Set-Location frontend
Copy-Item .env.example .env.local
npm ci
npm run dev
```

Open `http://localhost:5173`, follow **Check development setup**, then click **Check API connection**. The page should report that the API is running. If port 5173 is busy, stop the other server; Vite intentionally does not silently switch ports.

`VITE_API_BASE_URL` is the backend origin (`http://localhost:8000`), without `/api/v1`, for this foundation. Future feature endpoints will use that prefix in their API paths. All `VITE_*` values are public browser configuration. Never put credentials in them. Restart Vite after changing configuration. Supabase example values remain blank until authentication is implemented.

## Run the checks

Frontend, from `frontend/`:

```powershell
npm run lint
npm run typecheck
npm run build
npx playwright install chromium
npm run test:e2e
```

The browser tests start the real backend on port 8000 and preview the built frontend on port 4173, then stop both. Stop any existing backend on port 8000 before testing. Run `uv sync --locked` in `backend/` first. Tests cover browser-to-API success, unavailable API, nested-route refresh and mobile not-found navigation. They need no external service credentials.

Backend, from `backend/`:

```powershell
uv run ruff check .
uv run ruff format --check .
uv run pytest -q
```

GitHub Actions runs these checks on pull requests and feature-branch pushes. Local checks can run before publishing; remote CI runs only after pushing. No database migration check is claimed yet because there are no migrations.

## Repository layout

| Path | Purpose |
| --- | --- |
| `frontend/` | Vite React app, React Router, Tailwind, shadcn button and browser tests |
| `backend/app/` | FastAPI routes, settings, error schemas and planned service modules |
| `backend/tests/` | Liveness, errors, CORS and log-privacy checks |
| `supabase/migrations/` | Placeholder for reviewed SQL migrations |
| `data/sample_documents/`, `data/evaluation/` | Placeholders for fictional policy fixtures and evaluation data |
| `scripts/` | Placeholder for future seed/evaluation utilities |
| `.github/` | CI and pull-request template |

Commit `package-lock.json` and `backend/uv.lock`; use locked installs for reproducibility. Local environments, dependency folders, build outputs and `docs/` are ignored. Planning documents in `docs/` are local only by request; everything required to run the foundation is in tracked files.

See [CONTRIBUTING.md](CONTRIBUTING.md) for branch, review and daily demo conventions. `main` is the shared integration branch; work on an agreed feature branch and merge through review.

## Deployment notes

The React build outputs `frontend/dist`. `frontend/vercel.json` provides SPA fallback for nested routes. Deploy FastAPI separately, using a host-specific port and `--no-access-log`, with explicit `CORS_ORIGINS`. No hosting resources are provisioned by this setup. Liveness only checks the running process; it does not imply database or AI readiness.
