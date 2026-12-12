# CampusOne

CampusGuide is a student support portal built with React and FastAPI. The demo includes sample accounts, a service directory and short support guides.

For the judge demo, open `/login` and choose a sample student, staff or admin account. Each gets its own workspace. Sign out to switch accounts. This is browser-only simulated authentication, not a security boundary; real authentication and backend authorization are still pending. Do not use real student data.

As a student, browse Services, find Financial assistance and select Begin a request. You can review a sample enquiry without API keys. Nothing is sent or saved; staff delivery and tracking come next. Three categories are previews only, and university contact details are not configured.

## Run locally

You need Node.js 24.15.0 and [uv](https://docs.astral.sh/uv/getting-started/installation/). No API keys are needed yet.

From the project root, start the backend:

```powershell
cd backend
Copy-Item .env.example .env
uv sync --locked
uv run uvicorn app.main:app --reload --port 8000 --no-access-log
```

In another terminal, start the frontend from the project root:

```powershell
cd frontend
Copy-Item .env.example .env.local
npm ci
npm run dev
```

Open [localhost:5173](http://localhost:5173). Use the setup page to check the API connection. API docs are at [localhost:8000/docs](http://localhost:8000/docs).

These commands use PowerShell. On macOS or Linux, use `cp` instead of `Copy-Item`. Copy the environment files only on first setup.

## Checks

From `backend/`:

```sh
uv run ruff check .
uv run ruff format --check .
uv run pytest -q
```

From `frontend/`:

```sh
npm run lint
npm run typecheck
npm run build
npx playwright install chromium
npm run test:e2e
```

Browser tests start both apps. Finish backend setup first and leave ports 8000 and 4173 free.

Database migrations and checks: [supabase/README.md](supabase/README.md).
API shapes and generated types: [contracts/README.md](contracts/README.md). These define the next stages; business endpoints are not live yet.
