# CampusOne

CampusGuide is a student support portal built with React and FastAPI. The demo includes sample accounts, a service directory and short support guides.

For the judge demo, open `/login` and choose a sample account. Sign out to switch accounts. Sign-in is simulated: anyone can choose a sample identity. The API checks request ownership and department membership, but real authentication is still pending. Use fictional data only.

Try this: submit a finance request as a student, switch to Finance staff, reply and resolve it, then switch back to read the update. Requests stay in the local database after reload. Academics and hostel have their own staff accounts. The other three categories are previews.

## Run locally

You need Node.js 24.15.0, [uv](https://docs.astral.sh/uv/getting-started/installation/) and Docker running. No external API keys are needed.

From the project root, start the backend:

```powershell
cd backend
Copy-Item .env.example .env
uv sync --locked
uv run python ../scripts/demo_database.py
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

Already have a backend `.env`? Add `DEMO_WORKFLOW_ENABLED=true` and the local `DATABASE_URL` from `.env.example`. The demo database is bound to localhost and uses no password. Keep it local. Production mode refuses demo identities.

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

Browser tests start both apps with a separate test database. Finish backend setup first and leave ports 8000 and 4173 free. PostgreSQL workflow tests need the demo database running.

Database migrations and checks: [supabase/README.md](supabase/README.md).
API shapes and workflow rules: [contracts/README.md](contracts/README.md). AI answers and external integrations are not connected yet.
