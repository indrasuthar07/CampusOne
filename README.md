# CampusGuide

A student support demo built with React, FastAPI, PostgreSQL and Gemini.
Students ask policy questions, inspect sources and save reviewed requests.
Admins update policies and see requests and support topics.

Use fictional data only. Student/Admin selection is a demo, not secure sign-in.
Saving a request does not send email. ServiceNow is not connected.

## Run

You need Node 24, uv and Docker Desktop (or a prepared Neon demo database).
From the project folder:

```powershell
Copy-Item backend/.env.example backend/.env
uv sync --project backend --locked
npm ci --prefix frontend
uv run --project backend python scripts/demo_database.py
```

If `backend/.env` exists, edit it instead of replacing it.
Keep `DEMO_PORTAL_ENABLED=true`. Add `GEMINI_API_KEY` there for chat and policy uploads.
Without a key, the directory, editable drafts and request tracking still work.

For Neon, set `DATABASE_URL_POOLED` and `DATABASE_URL_UNPOOLED` in `backend/.env`.
On a **new, dedicated demo database**, run `scripts/apply_neon_schema.py` instead
of the Docker command. Do not reset a teammate's shared database.

With Gemini configured, seed the fictional policies once:

```powershell
uv run --project backend python scripts/seed_knowledge_base.py
```

Start these in separate terminals:

```powershell
cd backend
uv run uvicorn app.main:app --reload --port 8000 --no-access-log
```

```powershell
cd frontend
npm run dev
```

Open http://localhost:5173/demo. Choose **Student** or **Admin**.
Finance, academics and hostel accept requests; the other three categories are directory previews.
Older staff screens remain at `/login` for regression tests, outside the presentation flow.

## Rehearse

1. Open `/status` and check the API and database.
2. As Student, ask about hostel fee support. Open a policy source.
3. Review a draft, edit it, save it and check its tracking number. No email is sent.
4. Switch to Admin. Show the saved request and last-seven-day topic counts.
5. Load the sample v2 policy. Review the similar-policy warning and select the policy to replace.
6. Switch back to Student and ask again. Check the new version and changed deferral period.

Use a dedicated rehearsal database. Publishing v2 changes future answers.
Similarity is not a verified contradiction or an accuracy percentage.
Confirm the official time limit and whether native ServiceNow is required.

## Check

```powershell
cd backend
uv run ruff check . ../scripts
uv run ruff format --check . ../scripts
uv run pytest -q
uv run python ../scripts/export_openapi.py --check
cd ../frontend
npm run lint
npm run typecheck
npm run build
npm run test:e2e
```

Docker must be running for database and browser tests. They use disposable databases.
For live AI review, run `uv run --project backend python scripts/evaluate_presentation.py`
from the project folder. Results go into ignored `docs/`. Compare them with
`data/evaluation/presentation.json` before claiming the AI demo is ready.
