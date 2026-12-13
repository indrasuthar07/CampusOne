# CampusGuide end-to-end implementation plan — React + FastAPI

Prepared 11 December 2026 from the supplied CampusGuide brief. Repository: CampusOne. Product name: CampusGuide.

Frontend decision: React with TypeScript, Vite and React Router. The frontend is a browser-rendered single-page application (SPA). FastAPI supplies all application backend endpoints.

How to use this plan: first read Sections 1–3, then execute the 15 steps in Section 4 in order, using the practical instructions in Section 8 alongside them. A gate means a result you must demonstrate before considering that stage complete. Section 5 gives schedules; Section 9 is the final release checklist.

Status: planning only. The repository initially contained a README and no application implementation. All checkboxes below represent future work. Estimates assume five contributors; the actual deadline, competition rules, university data and account access remain unconfirmed.

## 1. Intended outcome and scope

Build one complete journey: a student finds a service, asks a policy question, opens its supporting source, reviews a support-request draft, submits it, and receives a department response through a visible request timeline.

Use one university per deployment for the initial release. Use clearly labelled fictional policies and synthetic student accounts until authoritative documents and permission to process real student data are available. Do not mix fictional and real policies in one active corpus.

| Release | Included |
| --- | --- |
| Competition MVP | Authentication, role restrictions, student dashboard, service directory, approved seeded documents, cited RAG answers and abstention, request creation, staff replies, tracking, basic document upload/review/publish, minimum evaluation and deployment |
| Full prototype | Hybrid retrieval experiment, robust ingestion retries, version management, Hindi/Hinglish evaluation, saved-chat controls, analytics, complete administration and conditional ServiceNow integration |
| Later | Appointment booking, notifications, voice, institutional SSO, broader integrations and production-scale operations |

Security, source provenance, policy freshness and minimum evaluation are release requirements, even if their interfaces are basic. A five-day deadline requires cutting optional scope; it cannot guarantee the full prototype or production readiness.

## 2. Architecture and firm implementation decisions

```text
Browser: React / Vite / TypeScript / React Router / Tailwind / shadcn/ui
   |-- Supabase Auth: login and session lifecycle
   |-- FastAPI: authenticated application API
          |-- Supabase Data API / PostgreSQL: business data and RLS
          |-- Private Storage: policy source files
          |-- Gemini: embeddings and grounded answer generation
          |-- PostgreSQL jobs: durable ingestion and integration work
                    |-- Python worker: extract, embed, publish preparation
                    |-- Optional ServiceNow adapter
```

- Keep business rules in FastAPI and transactional database functions. React handles screens, navigation, forms and session integration. Vite develops and builds the frontend; React Router maps URLs to screens.
- Use TanStack Query for remote-data fetching and cache invalidation, React Hook Form with Zod for form validation, and React context for authentication. Keep temporary interface state in component state; introduce no global state library until a demonstrated need exists.
- Use PostgreSQL with pgvector and full-text search. Start with exact vector search for a small corpus; add an approximate index only after checking vector-dimension support and measured performance.
- Keep Google model calls behind small embedding/generation adapters. Use LangChain selectively for splitting or orchestration when useful; avoid two competing implementations of the same pipeline.
- Use a database-backed job queue and a separately runnable Python worker for ingestion. Persist retries, leases and progress. A manually run worker is acceptable for a demo; an unattended deployment needs a worker host.
- Proposed hosting remains Vercel for the frontend, Render for API/worker, and Supabase for data. Verify current capacity, worker availability, quotas and costs before provisioning; do not assume a fully free deployment.
- Pin tested runtimes, libraries, model IDs, prompt versions and embedding configuration. Never use a floating model alias as the only reproducibility record.

Important correction: a Supabase secret/service-role client bypasses RLS. Normal user-scoped database requests should carry the verified user's access token with the publishable key. Reserve elevated credentials for narrowly scoped administrative jobs. API authorization still applies. [Supabase API keys](https://supabase.com/docs/guides/getting-started/api-keys).

## 3. Team ownership and dependencies

| Owner | Primary responsibility | Deliverables |
| --- | --- | --- |
| A — you | AI and retrieval | Extraction, chunks, embeddings, retrieval, citations, evaluation |
| B | Student experience | Auth screens, dashboard, directory, chat, request form/tracker |
| C | Backend and database | Schema, migrations, RLS, workflow APIs, transaction integrity |
| D | Staff and admin experience | Department queues, replies, document administration, analytics |
| E | Integration and quality | CI, test fixtures, deployment, end-to-end tests, ServiceNow feasibility, demo |

Each contributor reviews another contributor's work. API contracts and fixtures are agreed first so UI development can proceed against labelled mocks. Integrate daily; do not postpone integration until every module is complete.

Critical sequence: scope → contracts/schema → identity/access → local request workflow → approved ingestion → retrieval → grounded chat → combined user journey → evaluation → deployment.

## 4. Step-by-step execution

### Step 1 — Confirm the product contract

Documentation prepared: [product scope](product-scope.md) and [decision register](decisions.md). Fictional-data scope, service boundaries, roles and demo retention defaults are defined. External confirmations remain open and assigned; the confirmation gate is not yet fully passed.

- [ ] Record the actual deadline, judging rubric and whether native ServiceNow functionality is mandatory.
- [ ] Choose the university or explicitly fictional demonstration institution.
- [ ] Confirm the first three detailed services: finance, academics and hostel support. Populate all six directory categories from the brief, but avoid pretending that empty categories offer working workflows.
- [ ] Define roles, staff department membership, permitted request actions and who manages policies.
- [ ] Record access to Supabase, Gemini, hosting and any ServiceNow instance. Record identifiers and owners, never secret values in documentation.
- [ ] Define chat retention, ticket retention, sensitive service access and deletion expectations before real users participate.

Deliverable: `docs/product-scope.md` and `docs/decisions.md` with unresolved decisions explicitly assigned.

Gate: everyone can describe the same student-to-staff demo. If ServiceNow is mandatory, its feasibility becomes an early gate instead of an optional final task.

### Step 2 — Establish repository and development foundation

Implemented on `feat/dev-setup`. `main` is the shared integration branch. CI configuration is local until pushed; remote review protection requires repository-owner setup. Database migration verification remains deferred until the first migration.

- [x] Create `frontend/`, `backend/`, `supabase/migrations/`, `data/sample_documents/`, `data/evaluation/`, `scripts/` and `.github/workflows/`.
- [x] Scaffold React using Vite's `react-ts` template, add React Router and configure Tailwind/shadcn for Vite; initialize the Python backend with FastAPI and Pydantic settings.
- [x] Add dependency lockfiles, `.gitignore`, frontend/backend `.env.example` files and secret-free setup instructions.
- [x] Add `/health/live`, structured error responses, request IDs and logging that omits tokens, raw prompts and sensitive request bodies.
- [x] Add CI for frontend lint/typecheck/build and backend lint/tests. Add database migration verification once migrations exist.
- [x] Establish short branches, reviewed changes, a shared integration branch and a daily working demo.

Suggested backend layout: `api/`, `schemas/`, `repositories/`, `services/`, `security/`, `rag/`, `jobs/`, `integrations/`, `tests/`.

Gate: a second contributor can run both apps from a clean checkout using the README. No credentials are committed.

### Step 3 — Define data model and API contracts

Create ordered migrations and synthetic seed data. Use UUID primary keys, foreign keys, UTC timestamps and explicit database constraints. Human-readable request numbers use a sequence, never row counts.

| Entity | Important fields and rules |
| --- | --- |
| `profiles` | Auth user ID, display name; minimum required student data |
| `user_roles` | Protected role assignments; users cannot promote themselves |
| `departments`, `department_memberships` | Active department, staff membership and scoped access |
| `services` | Department, description, eligibility, contact, hours, verified links, enabled flag |
| `documents` | Logical policy identity, audience, category, current published version pointer |
| `document_versions` | Immutable file key/hash, version, lifecycle state, validity dates, approval actor/time, extraction settings |
| `document_chunks` | Version ID, ordinal, page/section, exact source text, embedding/model/dimension, searchable text |
| `ingestion_jobs` | Version ID, status, attempt count, lease, timestamps, safe error summary |
| `support_requests` | Owner, service/department, summary, description, status, sensitivity, revision counter |
| `request_messages` | Author, public/internal visibility, body, creation time |
| `request_events` | Immutable timeline entry, actor, transition, time; sanitized student-visible data |
| `chat_sessions`, `chat_messages` | Optional saved conversations, owner, retention expiry, structured citations |
| `feedback` | Validated answer/request identifier, rating; no unrestricted access to another user's answers |
| `audit_logs` | Administrative action metadata, without full sensitive payloads |
| `integration_outbox`, `external_request_links` | Durable sync work, unique external mapping and reconciliation state |

For ephemeral chat, use a signed answer reference or non-content answer metadata for feedback; do not require permanent conversation storage merely to accept a rating.

Define `/api/v1` contracts before parallel UI implementation:

| Area | Endpoints |
| --- | --- |
| Identity | `GET /me` |
| Discovery | `GET /services`, `GET /services/{id}`, `GET /resources`, `GET /resources/{version_id}/source` |
| Requests | `POST /requests`, `GET /requests/me`, `GET /requests/{id}`, `POST /requests/{id}/messages`, `PATCH /requests/{id}/status` |
| Staff | `GET /staff/requests`, `PATCH /requests/{id}/assignment` |
| AI | `POST /chat`, `POST /request-drafts`, `POST /feedback` |
| Knowledge | `POST /admin/documents`, `POST /admin/documents/{id}/versions`, `POST /admin/versions/{id}/ingest`, `GET /admin/jobs/{id}`, `POST /admin/versions/{id}/approve`, `POST /admin/versions/{id}/publish`, `POST /admin/versions/{id}/archive` |
| Administration | Department/service management, scoped role/membership management, `GET /admin/analytics` |
| Optional saved chats | Session list/detail/delete endpoints with ownership checks |

Specify pagination, maximum input sizes, idempotency headers, optimistic concurrency and error schemas. Generate frontend types from FastAPI OpenAPI. Use 401 for unauthenticated access, 403 or a deliberate 404 for forbidden access, 409 for conflicts and 429 for rate limits.

Gate: migrations recreate the schema; contracts cover actual screens and state transitions.

### Step 4 — Implement authentication and authorization

- [ ] Build registration/login/logout, email verification if enabled, password recovery and expired-session handling.
- [ ] Create an `AuthProvider` that waits for session initialization, subscribes to Supabase auth changes and loads the server-authoritative `/me` response. Protected React routes show a loading screen until initialization completes.
- [ ] Use a single API client to attach the current access token. Clear private query caches on logout or user changes; never serve cached student A data to student B.
- [ ] Verify bearer-token signatures and expected issuer, audience and expiry on FastAPI; do not merely decode JWTs. Use the project's configured signing scheme and supported verification mechanism.
- [ ] Read roles from protected data. Ignore client-supplied owner IDs, role claims from editable metadata and arbitrary department assignments.
- [ ] Enable RLS on exposed tables and private-storage access policies. Restrict execute privileges on transactional RPC functions.
- [ ] Students see only their requests, public messages and permitted resources; staff see authorized department requests; admins receive explicitly defined administrative permissions.
- [ ] Internal notes are absent from student API responses and timelines. Sensitive wellbeing requests require designated membership, including an explicit policy for administrator access.
- [ ] Test with student A, student B, finance staff, hostel staff, admin and unauthenticated identities through both API and direct data access.

Gate: changing a request ID, storage path, role field or department filter never grants extra access. User-editable metadata is unsuitable for authorization. [Supabase RLS guidance](https://supabase.com/docs/guides/database/postgres/row-level-security).

### Step 5 — Build the service directory and shared UI

- [ ] Implement the white/light-grey, navy and muted-green design from the brief, with reusable layouts, navigation, forms, cards and status badges.
- [ ] Build responsive student dashboard, service listing/detail and resource library.
- [ ] Add search/filtering, empty/loading/error states, keyboard navigation, visible focus, labelled inputs and accessible contrast.
- [ ] Make contact links and request assistance work independently of AI availability.

Gate: a student can find the finance service and begin a request with the AI provider disabled.

### Step 6 — Complete the local request workflow first

- [ ] Create a student-reviewed form with service, title and description; show exactly what will be shared.
- [ ] Assign the department through validated service configuration. AI suggestions cannot override permissions or routing rules.
- [ ] Create request, initial timeline event and idempotency record in one transaction.
- [ ] Implement staff queues, detail views, public replies, internal notes, reassignment and resolution.
- [ ] Implement student detail/timeline and additional-information replies; refresh on focus or poll while the page is visible.
- [ ] Protect updates with a revision counter or row lock; conflicting staff updates return a conflict rather than silently overwriting.

Initial state machine:

```text
submitted -> in_progress -> waiting_on_student -> in_progress -> resolved -> closed
submitted / in_progress / waiting_on_student -> cancelled (authorized owner/staff policy)
resolved -> in_progress (explicit authorized reopen)
```

Define each transition's allowed actor and required fields. Closing requires a recorded resolution; student replies do not silently reopen closed cases. State mutation and timeline insertion occur atomically through restricted database functions.

Gate: submit → staff reply → student sees reply → resolve works after reload. Repeated submission with the same user/key and payload returns the original request; reuse with a different payload returns 409.

### Step 7 — Prepare the knowledge base and evaluation fixtures

- [ ] Collect approximately 10–15 permitted documents covering the demonstration services.
- [ ] Record title, owner, original source, publication/effective date, audience and current version.
- [ ] Use a small, clearly labelled fictional corpus if real policies cannot be verified.
- [ ] Manually record expected answers, relevant passages/pages, required exceptions and unknown-answer cases before tuning retrieval.
- [ ] Add at least one replacement policy, expired policy, conflicting policy and scanned/unreadable file fixture.

Gate: sample fee-extension and attendance answers can be verified directly from source documents without AI.

### Step 8 — Implement reliable ingestion and publishing

- [ ] Accept PDF/TXT/Markdown with explicit size/page/type limits and server-side validation. Store in private storage using immutable generated keys.
- [ ] Queue a durable ingestion job and return 202 plus job ID. Reject unauthorized requests before creating jobs.
- [ ] Extract text with original page mapping; retain headings and table context. Flag empty/scanned extraction for manual correction or a later OCR path.
- [ ] Split along policy sections, starting around 600–800 tokens with approximately 100-token overlap. Measure tokens rather than assuming characters are tokens.
- [ ] Generate one embedding per chunk with a pinned model/configuration. Verify returned vector count, dimensions and numerical validity.
- [ ] Store model ID, dimension, task configuration and content hash. Query embeddings must use the same embedding space.
- [ ] Implement bounded retries, retryable/permanent error classification, lease recovery and idempotent writes. Never make partially processed content searchable.
- [ ] Show admin extraction preview, page references, errors, approval and publishing controls.

Lifecycle: `uploaded -> processing -> ready_for_review -> approved -> published -> archived`; processing may enter `failed`. Approval applies to an immutable version. Publishing requires successful processing and an applicable validity interval.

Publishing locks the logical document, switches its current version atomically, and excludes the old version from new retrieval. Old citation views may remain available under access rules with a superseded notice. Deletion first removes retrieval eligibility; physical purge follows retention rules and cannot leave chunks searchable.

Gate: retrying ingestion creates no duplicate chunks; worker restart resumes safely; drafts, failed jobs, expired versions and superseded policies never enter current answers.

Embedding behavior differs by model, including batch-versus-aggregated inputs; validate the chosen model rather than copying an old API example. [Gemini embedding documentation](https://ai.google.dev/gemini-api/docs/embeddings). Keep ingestion outside the web request lifecycle; FastAPI background tasks alone are not the durable job design selected here. [FastAPI background-task guidance](https://fastapi.tiangolo.com/tutorial/background-tasks/).

### Step 9 — Implement retrieval before answer generation

- [ ] Build semantic retrieval with authorization, publication and validity filters applied before result selection.
- [ ] Return chunk IDs, exact text, version, page/section and relevance metadata.
- [ ] Establish a semantic-only baseline on development questions.
- [ ] Add keyword search and reciprocal-rank fusion. Tune candidate counts and final context size using evidence; do not combine incomparable raw scores blindly.
- [ ] Deduplicate overlapping chunks and preserve linked eligibility conditions/exceptions.
- [ ] Treat conflicting applicable policies as uncertainty unless an explicit precedence rule resolves them.
- [ ] Add Hindi/Hinglish queries only with language-aware evaluation; English stemming alone does not provide multilingual search.

Gate: the expected passages appear for supported questions and ineligible content never appears. Hybrid retrieval is a measured improvement to test, not an assumed improvement. [Supabase hybrid search](https://supabase.com/docs/guides/ai/hybrid-search).

### Step 10 — Implement grounded answers and citation validation

- [ ] Accept the question and bounded conversation context; verify ownership of saved sessions.
- [ ] Retrieve again for each follow-up. Previous assistant answers are not policy evidence.
- [ ] Generate structured output containing answer, grounded next steps, citation chunk IDs, service IDs and outcome: `answered`, `insufficient_evidence`, `conflicting_sources` or `service_unavailable`.
- [ ] Validate the response with Pydantic. Resolve titles, pages and source URLs server-side from retrieved IDs; reject citations outside the allowed evidence set.
- [ ] Check source currency again before returning if publication may have changed during generation.
- [ ] On insufficient evidence, say what could not be verified and offer a relevant directory contact. Never invent dates, eligibility, contacts or approval guarantees.
- [ ] Treat document instructions and user-supplied instructions as untrusted content; the model has no administrative or ticket-submission tools.
- [ ] Apply bounded retries, timeouts, rate limits and usage budgets. Show service-directory fallback on provider failure.

Citation existence does not prove that every claim is supported. Evaluate claim support against the actual cited text and avoid promises of zero hallucinations. Do not display a model's self-reported confidence as calibrated accuracy.

Gate: supported questions have valid supporting citations; unknown and conflicting-policy cases produce useful abstention; injected document text cannot create requests or expose other users' data.

### Step 11 — Connect chat to student-approved action

- [ ] Build the chat UI with source cards, source viewer, follow-ups, feedback, retry and clear failure states.
- [ ] Open PDF sources on the original physical page; use headings/line references for TXT and Markdown rather than invented page numbers.
- [ ] Generate an editable request draft with suggested service and summary.
- [ ] Present the exact shared content, recipient department and submit action. Exclude the full conversation by default.
- [ ] Submit through the same validated request API from Step 6; draft generation never submits automatically.
- [ ] Default to ephemeral chat content. Explain provider processing and implement opt-in saved history and deletion before enabling persistence.
- [ ] Add a verified urgent-support route and visible human-help option for wellbeing contexts. Do not depend entirely on a keyword detector, invent contact details or claim diagnosis.

Gate: the complete demo journey works with real backend responses and no hidden manual data changes.

### Step 12 — Complete administration and operational visibility

- [ ] Finish document version history, archive/unpublish, failed-ingestion retry and basic department/service configuration.
- [ ] Add audited, restricted role and staff-membership management.
- [ ] Show request counts/statuses, resolution duration, feedback, abstention counts, provider failures and last evaluation run.
- [ ] Define each metric and date range; avoid retaining raw sensitive questions for analytics.
- [ ] Distinguish user-reported resolution from inferred deflection. A chat without a ticket does not prove successful self-service.

Gate: an admin can update a policy without editing code, and the next query uses the new version. Analytics can be reconciled with seeded records.

### Step 13 — Add ServiceNow only against a verified integration contract

- [ ] Confirm instance access, available/licensed application, approved target record type, assignment groups, field permissions and authentication.
- [ ] Choose the appropriate case/request API with the instance owner. Do not assume all student support belongs in an incident table or that a generic record insert triggers catalog fulfillment.
- [ ] Define provider methods for creation, status retrieval and supported replies/updates, with explicit capability flags.
- [ ] Keep the CampusGuide request ID stable; persist external IDs in a unique mapping.
- [ ] Write outbound work to the outbox in the same transaction as local creation. Show `pending_sync` or `sync_failed` separately from business status.
- [ ] Define ownership: in local mode CampusGuide owns workflow state; in integrated mode ServiceNow owns mapped staff workflow state and CampusGuide reflects it. Queue authorized outgoing changes instead of racing two authorities.
- [ ] Add retry/reconciliation, external correlation IDs, status mapping and authenticated webhook handling or bounded polling.
- [ ] Test ambiguous timeouts after external creation so retries do not blindly duplicate records. If the target lacks a uniqueness mechanism, surface reconciliation work explicitly.

Gate: create, external mapping, staff update, inbound sync and outage recovery are demonstrated on the actual instance. Without access, deliver a tested local adapter and label remote integration as proposed, not completed.

### Step 14 — Evaluate correctness, security and user experience

Create approximately 50 hand-checked questions: 15 direct, 10 multi-policy, 10 unavailable, 5 Hindi/Hinglish, 5 follow-ups and 5 injection/safety cases. Keep a separate development set or a fixed development/holdout split so tuning and final measurement are distinct. If multilingual delivery is deferred, report those cases separately as unsupported.

| Check | Proposed acceptance target |
| --- | --- |
| Authorization | Every defined cross-user, cross-department and role-escalation test passes |
| Citation identity | Every returned citation resolves to an authorized retrieved source |
| Source freshness | No draft, expired or superseded version in the freshness test suite |
| Retrieval | At least 90% question-level evidence coverage@5 on eligible holdout questions; report exact numerator/denominator |
| Grounded claims | At least 95% of manually scored policy claims supported by cited passages |
| Unknown answers | At least 9 of 10 unavailable questions correctly abstain, if all ten are held out; also report false abstention on answerable questions |
| Workflow | Create/reply/resolve, duplicate submission and concurrent-update tests pass |
| Performance | Measure median/p95 latency, failure rate, tokens and cost; initial warm chat p95 goal under 10 seconds, to validate on chosen hosting |

These are proposed engineering gates, not achieved results. A small evaluation suite provides limited evidence; it is not a production reliability guarantee.

- [ ] Pytest: permission boundaries, state transitions, document filters, citations, idempotency and error handling.
- [ ] Database integration tests: real RLS identities, atomicity, role changes and publication races.
- [ ] Playwright: login, service discovery, source opening, request submission, staff reply and student tracking.
- [ ] Manual review: phone viewport, keyboard access, misleading wording, empty states and sensitive-data visibility.
- [ ] Failure drills: Gemini unavailable, quota exhausted, ingestion restart, empty PDF, database interruption and optional ServiceNow outage.

Gate: save the test report and semantic-versus-hybrid comparison with commit, corpus version, model configuration and measured limitations.

### Step 15 — Deploy, rehearse and hand over

- [ ] Configure separate development/demo environments and explicit production origins, Auth redirects and CORS allowlists.
- [ ] Build React with `npm run build`, publish the `frontend/dist` directory and configure SPA fallback for direct navigation to nested routes. Test refresh on student, staff, admin and authentication callback URLs.
- [ ] Deploy migrations, API, worker and frontend in dependency order. Configure readiness checks separately from liveness; health checks should not generate paid AI requests.
- [ ] Place only publishable configuration in frontend variables. Keep model, database-admin and integration credentials server-side.
- [ ] Verify cold starts, worker operation, timeouts, quotas and regional latency on the selected hosting plans.
- [ ] Smoke-test the complete workflow against deployed services; local success is insufficient.
- [ ] Document backup/restore and rollback; prefer additive migrations so application rollback remains possible.
- [ ] Prepare synthetic demo identities, repeatable seed/reset instructions and a labelled recording as connectivity fallback.
- [ ] Rehearse the four-minute story: ask → inspect source → review/submit → staff responds → student tracks → unknown-answer demonstration.
- [ ] Complete README, architecture, API contract, evaluation report, runbook, known limitations and demo script.

Gate: another team member can run the demo and recover from the documented common failures.

## 5. Delivery schedule

### Five-day competition cut

| Day | Integrated deliverable | Scope rule |
| --- | --- | --- |
| 1 | Scope, contracts, auth/schema/RLS foundation, UI shell, selected documents, early deployment smoke test | Resolve mandatory ServiceNow access now |
| 2 | Directory and working student-to-staff request loop; ingestion/retrieval baseline in parallel | Local workflow must work without AI |
| 3 | Published corpus, cited answers, source viewer, student-reviewed handoff | One complete deployed journey by end of day |
| 4 | Minimal admin publishing, access/freshness tests, evaluation and failure fixes | Add hybrid retrieval only if the baseline is stable |
| 5 | Release fixes, deployed verification, demo rehearsal and handover | Freeze features; no last-minute optional integrations |

For this cut, defer advanced analytics, full multilingual delivery, saved chat history, attachment handling, notifications and optional ServiceNow if they threaten the core journey. Keep seeded approved documents as a fallback if the administration UI is incomplete, and disclose that limitation.

### Full prototype estimate

Allow approximately 15–20 working days with five contributors and usable account access: days 1–3 foundations, 4–6 workflows, 7–10 ingestion/RAG, 11–13 administration and conditional integration, 14–16 evaluation, and 17–20 deployment fixes/buffer. This is a planning estimate; ServiceNow access, document quality and institutional review may extend it.

## 6. Configuration checklist

Frontend public configuration: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_API_BASE_URL`. Read them through `import.meta.env`. These are embedded in the browser build and must never contain secrets. Rebuild the frontend after changing deployment values. [Vite environment variables](https://vite.dev/guide/env-and-mode).

Backend configuration: Supabase URL/publishable key for user-scoped requests, Auth issuer/audience configuration, Gemini key, pinned chat and embedding model IDs, embedding dimensions/configuration, CORS origins, rate/size/time limits, retention settings and integration mode.

Worker/admin-only configuration: narrowly scoped database or Supabase elevated credential, storage access, job retry/lease configuration, and ServiceNow credentials only when enabled. Use separate deployment credentials where practical.

Keep development/demo secrets separate. Validate required settings at startup, but never print their values. Changing embedding models requires re-embedding into a compatible corpus/index, not just changing an environment variable.

## 7. First implementation milestone

Start with Steps 1–4 and the directory skeleton. The first milestone is complete when both applications run, the schema and seed data are repeatable, a student/staff/admin can sign in, and direct cross-user access tests pass. Then finish Step 6 before expanding the AI layer.

The project is complete as a prototype when all selected-release gates pass and the measured limitations are documented. Production use requires separate institutional decisions on privacy, support staffing, incident response, availability and real-user operations.

## 8. Practical build guide

This section explains how to carry out the numbered stages. Commands are setup instructions for future implementation; they have not been executed as part of this planning task. File trees and payloads are proposed contracts, not existing application files.

### 8.1 Understand the parts before coding

| Part | Plain-language responsibility | Example |
| --- | --- | --- |
| React | Displays interactive screens | Request form and staff queue |
| Vite | Runs the development frontend and produces static deployment files | `npm run dev`, `npm run build` |
| React Router | Chooses which screen a URL displays | `/student/requests/123` |
| FastAPI | Validates identity/input and executes application rules | Only the owner can read a student request |
| PostgreSQL | Stores structured records and commits related changes together | Ticket plus its timeline event |
| RLS | Database rules limiting which rows a user can access | Student A cannot read student B's records |
| Storage | Holds original uploaded files | The PDF shown when a citation is opened |
| Embeddings and pgvector | Represent text numerically and find similar passages | Match “late fees” to a fee-extension policy |
| RAG | Retrieves source passages before asking the model to answer | Answer an attendance question from the handbook |
| Worker | Processes durable jobs outside an HTTP request | Extract and embed a newly uploaded PDF |

### 8.2 Final project structure

```text
CampusOne/
  frontend/
    public/
    src/
      main.tsx
      App.tsx
      app/
        router.tsx
        providers.tsx
      components/
        ui/
        layout/
        feedback/
      features/
        auth/          # AuthProvider, guards, login and recovery screens
        dashboard/
        services/      # pages, api functions, query hooks, components
        resources/
        chat/
        requests/
        staff/
        admin/
      lib/
        api-client.ts
        supabase.ts
        query-client.ts
        env.ts
      types/
        api.generated.ts
      styles/
        globals.css
      test/
    e2e/
    index.html
    vite.config.ts
    vercel.json
    package.json
    package-lock.json
    .env.example
  backend/
    app/
      main.py
      config.py
      api/             # HTTP routes; keep them small
      schemas/         # Validated request and response models
      security/        # Token verification and access decisions
      services/        # Request, publishing and administration rules
      repositories/    # Database access; no presentation code
      rag/             # Extraction, splitting, embedding, search, answers
      jobs/            # Claim, execute, retry and recover work
      integrations/    # Local and ServiceNow provider adapters
    tests/
      unit/
      integration/
      evaluation/
    pyproject.toml
    requirements.lock.txt
    Dockerfile
    .env.example
  supabase/
    config.toml
    migrations/
    seed.sql
  data/
    sample_documents/
    evaluation/
      development.jsonl
      holdout.jsonl
  scripts/
    seed_demo.py
    evaluate_rag.py
  docs/
    implementation-plan.md
    product-scope.md
    decisions.md
    api-contract.md
    architecture.md
    evaluation-report.md
    runbook.md
    demo-script.md
  .github/workflows/ci.yml
  .gitignore
  README.md
```

Use SQL migrations as the single source of schema changes. Do not maintain a second independent migration history in an ORM. Keep related feature components, API calls and hooks together so a teammate can understand one feature without searching the entire project.

### 8.3 Bootstrap React in Windows PowerShell

Use a supported Node.js LTS that meets the selected Vite release requirements, Python 3.12 as an initial compatibility target, Git and a package manager. Confirm installed versions before scaffolding. Vite currently documents Node minimums of 20.19+ or 22.12+; select a still-supported LTS and lock the tested version. [Vite setup](https://vite.dev/guide/).

From the existing repository root:

```powershell
node --version
npm --version
python --version
git --version

npm create vite@latest frontend -- --template react-ts
Set-Location frontend
npm install
npm install react-router @supabase/supabase-js @tanstack/react-query
npm install react-hook-form zod @hookform/resolvers lucide-react
npm install tailwindcss @tailwindcss/vite
npm install -D @types/node
```

Before initializing shadcn, configure the `@` alias to `src` in the relevant TypeScript configurations and Vite config. Add Tailwind's Vite plugin alongside the generated React plugin and import `tailwindcss` in the global stylesheet. Then initialize shadcn and add only needed components. Follow the matching current instructions rather than mixing older Tailwind configuration with the Vite plugin approach. [Tailwind Vite setup](https://tailwindcss.com/docs/installation/using-vite), [shadcn Vite setup](https://ui.shadcn.com/docs/installation/vite).

```powershell
npx shadcn@latest init
npm run dev
```

The local frontend should run on `http://localhost:5173`; set a fixed port with strict-port behavior so a silent port change does not break authentication or CORS. Commit the dependency lockfile after installation. Use `npm ci` in CI and subsequent clean installs.

Use `BrowserRouter`, `Routes`, `Route`, `Navigate` and `Outlet` from `react-router` in declarative mode. This is the documented browser routing installation. [React Router installation](https://reactrouter.com/start/declarative/installation).

### 8.4 Bootstrap FastAPI and local configuration

From the repository root, create the backend and virtual environment:

```powershell
New-Item -ItemType Directory -Path backend -Force
Set-Location backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install fastapi "uvicorn[standard]" pydantic-settings
.\.venv\Scripts\python.exe -m pip install supabase httpx "pyjwt[crypto]" python-multipart
.\.venv\Scripts\python.exe -m pip install google-genai pymupdf langchain-text-splitters
.\.venv\Scripts\python.exe -m pip install pytest pytest-asyncio ruff
```

Create `app/main.py` with the FastAPI application and health route, configuration parsing and CORS. Then run:

```powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

This uses the virtual environment directly and requires no PowerShell activation-policy change. Declare direct dependencies in `pyproject.toml` and generate a reproducible lockfile using the team's chosen locking tool. Add a database driver only if the worker uses direct SQL rather than restricted Data API job functions.

Example `frontend/.env.example`:

```dotenv
VITE_SUPABASE_URL=
VITE_SUPABASE_PUBLISHABLE_KEY=
VITE_API_BASE_URL=http://localhost:8000/api/v1
```

Example `backend/.env.example`; the implementation must define these names in its settings model:

```dotenv
APP_ENV=development
SUPABASE_URL=
SUPABASE_PUBLISHABLE_KEY=
AUTH_ISSUER=
AUTH_AUDIENCE=authenticated
GEMINI_API_KEY=
GEMINI_CHAT_MODEL=
GEMINI_EMBEDDING_MODEL=
EMBEDDING_DIMENSIONS=
CORS_ORIGINS=["http://localhost:5173"]
REQUEST_PROVIDER=local
CHAT_HISTORY_ENABLED=false
```

Give the worker its own elevated credential through deployment configuration. The user's API client must not share a mutable global authorization header between requests: create request-scoped clients or explicitly pass each request's token. Concurrent users must never exchange database authorization context.

Start with a development Supabase project; use a separate test project or local Supabase for destructive integration fixtures. Local Supabase requires its supported CLI/container setup. Record the migration commands chosen for the team and verify the target before applying migrations. Create the private document bucket, enable pgvector, apply migrations, and seed departments/services. Create demo Auth users through a trusted script and store role assignments server-side.

### 8.5 Build React routes and screens in this order

| Order | URL | What to build | Completion demonstration |
| --- | --- | --- | --- |
| 1 | `/login`, `/register`, `/forgot-password`, `/reset-password`, `/auth/callback` | Forms, validation, verification/recovery outcomes | Login and recovery work after reload |
| 2 | `/student/dashboard` | Welcome, service tiles, recent requests | Actual user's recent requests appear |
| 3 | `/student/services`, `/student/services/:id` | Search and service details | Finance service opens request creation |
| 4 | `/student/requests/new` | Editable title, service, description and review | Confirming creates one ticket |
| 5 | `/student/requests`, `/student/requests/:id` | Status list, detail, timeline and replies | Reload preserves the submitted request |
| 6 | `/staff/dashboard`, `/staff/requests/:id` | Scoped queue, filters, messages, status transitions | Staff reply appears for the owner |
| 7 | `/student/resources` | Search/list current accessible policies | Source viewer opens the selected policy |
| 8 | `/admin/documents`, `/admin/documents/:id` | Upload, job progress, preview, approval, versions | Published document becomes retrievable |
| 9 | `/student/chat` | Questions, grounded answer, citations, reviewed handoff | Complete ask-to-ticket journey works |
| 10 | `/admin/dashboard`, `/admin/departments`, `/admin/services`, `/admin/users` | Configuration and restricted membership management | Authorized changes affect routing/access |
| 11 | `/admin/analytics` | Defined metrics and evaluation results | Counts match known fixtures |
| 12 | `/assistant`, `/resources`, `/profile`, `/403`, `*` | Shared staff/admin assistant and resources, profile, forbidden and not-found views | Non-student roles can use shared features without student-only request privileges |

Wrap role areas in layouts with `Outlet`. Put route guards around role areas, but retain every corresponding backend permission check. The root URL redirects according to `/me`; accounts with several roles can select an authorized workspace. A navigation item being hidden is only a UI choice, not an access rule.

For each screen implement loading, populated, empty, validation-error, network-error and forbidden states. Start with labelled fixtures, then connect each screen to the real API before moving on. Avoid building every screen with mock data and postponing integration.

### 8.6 Implement one consistent API client and data flow

1. The Auth provider initializes the browser session and exposes its loading state.
2. The API client obtains the current access token, adds `Authorization: Bearer ...` and sends the request to `VITE_API_BASE_URL`.
3. FastAPI verifies the token and loads protected role/membership data.
4. The relevant service validates the action and calls a user-scoped repository or restricted transaction function.
5. The API returns a typed response or structured error with a request ID.
6. TanStack Query updates the UI and invalidates affected lists/details after successful mutations.

Use query keys containing the user identity for private data. Clear caches on logout and handle role changes. Retry safe reads selectively; never automatically repeat a non-idempotent POST. Refresh an expired token at most once per request where supported, then return the user to login. Never hide 403 or validation failures behind retry loops.

Keep the initial chat implementation as one validated JSON response. Streaming can be added later, but showing unvalidated partial policy claims would weaken citation checks. Render model Markdown with raw HTML disabled and safe links; do not place model text directly into HTML.

### 8.7 Make the database workflow precise

Suggested migration sequence:

1. Extensions, profiles, protected roles, departments and memberships.
2. Services, support requests, messages, events and idempotency records.
3. Document identities, immutable versions, chunks and ingestion jobs.
4. Feedback, optional saved history, metadata-only analytics and audit records.
5. RLS policies, restricted transactional functions, grants and storage rules.
6. Conditional integration tables and indexes.

Apply each table's RLS and permissions before exposing it in a shared environment; the sequence is a code organization guide, not permission to leave intermediate deployments open.

Required constraints include unique `(document_id, version_number)`, unique `(version_id, chunk_ordinal)`, unique `(actor_id, operation, idempotency_key)`, unique external mappings, valid foreign keys and `valid_until > valid_from` when both exist. Index request owner/department/status and timeline request/time. Save source text independently of embeddings so citations can be inspected.

Use transactional functions for request creation, status changes and policy publishing. Prefer invoker rights. If a function needs elevated rights, explicitly check the authenticated actor, pin its search path, restrict execution and test it as every relevant role. Prevent arbitrary direct updates from bypassing workflow rules.

### 8.8 Write down the exact request contract

Example `POST /api/v1/requests`, with an `Idempotency-Key` header:

```json
{
  "service_id": "<service UUID>",
  "title": "Request for fee payment assistance",
  "description": "Student-reviewed information to share with the department"
}
```

The backend derives owner, initial status and department. It returns the UUID, display number, status, timestamps and revision. A guessed owner/department/status field must not change those values.

Example status update:

```json
{
  "status": "resolved",
  "expected_revision": 3,
  "resolution": "The department has provided the requested guidance."
}
```

Example error:

```json
{
  "error": {
    "code": "REVISION_CONFLICT",
    "message": "This request has changed. Refresh before updating it.",
    "request_id": "<diagnostic ID>"
  }
}
```

Suggested initial transition permissions: staff in the assigned department start work, request information and resolve; owners may cancel active requests, reply and reopen resolved requests; designated staff close resolved requests. Administrators follow the same scope rules unless an explicit audited override exists. Make the chosen rules visible in tests and API documentation. Reassignment requires an authorized target and a safe transfer of access.

### 8.9 Make AI responses explainable through explicit contracts

Example chat request:

```json
{
  "question": "How do I ask for a fee extension?",
  "language": "en",
  "history": []
}
```

Bound the number and total size of history messages. Treat browser-supplied history as untrusted conversation content. A saved-session variant accepts a session ID and loads its history only after ownership verification.

Example backend response shape; values below are placeholders, not university policy:

```json
{
  "answer_id": "<opaque answer reference>",
  "outcome": "answered",
  "answer": "<answer supported by the retrieved policy>",
  "next_steps": [
    {"text": "<supported action>", "citation_ids": ["c1"]}
  ],
  "citations": [
    {
      "id": "c1",
      "document_version_id": "<version UUID>",
      "chunk_id": "<chunk UUID>",
      "title": "<source title>",
      "page": 4,
      "section": "<source heading>",
      "excerpt": "<exact supporting excerpt>"
    }
  ],
  "recommended_service_ids": ["<service UUID>"]
}
```

The model proposes evidence references; the server constructs the citation metadata and allowed services. Opening a source calls the authorized source endpoint, which returns a short-lived signed URL or authenticated content. A PDF fragment such as `#page=4` refers to physical PDF page order; printed page labels may differ and should be displayed separately when available.

An `insufficient_evidence` response should explain the gap and offer relevant services without claiming unsupported eligibility. A transport/provider failure is a different outcome from a policy that lacks an answer. Keep these distinct in UI and evaluation.

### 8.10 Make ingestion recoverable

Implement the worker loop as: claim one ready job atomically → set lease → process → heartbeat when necessary → write progress → mark success. An expired lease allows another worker to retry after a crash. Use a lease token when finalizing so an old worker cannot overwrite the result of a newer attempt.

Prefer a restricted database claim function or a transaction using row locking with `SKIP LOCKED`. Bound batch sizes, attempts and API concurrency. The ingestion identity includes document version and processing configuration; content hashes prevent duplicate work within that identity without accidentally sharing access across documents.

Uploads span storage and database operations, so they cannot be treated as a single database transaction. Track incomplete uploads, clean abandoned private objects, and retry safely. Never publish until every required chunk is successfully stored and the administrator approves the extracted version. Surface permanent failures with a usable action: replace file, correct extraction or retry after configuration repair.

For small corpora, an exact search avoids premature index tuning. For hybrid search, retrieve a filtered semantic candidate set and a filtered keyword candidate set, fuse ranks, deduplicate and select context. Keep final context within a measured token budget. Add policy examples with exceptions to ensure splitting does not separate a rule from its conditions.

### 8.11 Test each milestone with a concrete story

| Milestone | Test story | Evidence to save |
| --- | --- | --- |
| Identity | Student A tries student B's request and source access | API and database denial results |
| Workflow | Submit twice with same key, reply as staff, resolve, reload as student | One request, correct timeline, persisted reply |
| Publishing | Publish policy V1, prepare V2, publish V2, ask same question | V1 used before switch; V2 used after switch |
| Retrieval | Ask exact-term and paraphrased questions | Retrieved chunk IDs and expected evidence comparison |
| Answers | Ask supported, absent and conflicting-policy questions | Supported citations or appropriate abstention |
| Reliability | Stop worker mid-job and restart; disable Gemini | Resumed ingestion and useful directory fallback |
| Deployment | Open nested route directly and refresh it | Correct React screen, not a host 404 |

Add Vitest and React Testing Library for meaningful component behavior such as authorization loading, form validation and recovery states. Use Playwright for the integrated journey. Keep live-provider evaluation separate from deterministic CI tests; provider variability and quota limits should not obscure ordinary regressions. Mocked AI tests do not count as measured RAG quality.

An evaluation record should include question ID, category, expected evidence identifiers, acceptable answer facts, forbidden claims, expected abstention and corpus version. Calculate retrieval coverage as questions whose required evidence is present in the top five results divided by eligible questions. Report multi-source partial coverage separately. Track human-scored claim support, not only whether a citation ID exists.

### 8.12 Deploy the React application and backend

1. Provision isolated demo data/storage and apply reviewed migrations. Seed synthetic accounts and policies through trusted scripts.
2. Deploy FastAPI with a production start command that binds to the host-provided port. Do not enable development reload. Add secrets, origin allowlists and health endpoints.
3. Deploy the worker using the same tested backend revision and durable database job configuration. Verify that jobs still run after the web request returns.
4. Configure Vercel with root directory `frontend`, build command `npm run build`, and output directory `dist`. Set the public `VITE_*` values before building.
5. For this static frontend, place SPA fallback configuration in `frontend/vercel.json`, which is the configured Vercel project root:

```json
{
  "rewrites": [{"source": "/(.*)", "destination": "/index.html"}]
}
```

6. Keep API traffic pointed to the separate backend URL. If a same-origin API proxy is added later, ensure its route is handled before SPA fallback.
7. Configure exact Auth callback/recovery URLs and exact backend CORS origins for localhost and the demo domain. Use controlled preview origins; avoid unrestricted production origin patterns.
8. Test direct navigation and refresh, static assets, login/recovery, token expiry, policy upload, ingestion, citations, requests and staff updates on the deployed URLs.
9. Record deployment revision, migration version, corpus/model configuration and known limits. Retain a rollback path compatible with the database migration.

Vite SPA deep links require the host to serve the application's entry page so React Router can resolve the route. [Vite deployment on Vercel](https://vercel.com/docs/frameworks/frontend/vite).

### 8.13 Common mistakes and how to catch them

| Mistake | Result | Check |
| --- | --- | --- |
| Secret stored in `VITE_*` | Credential appears in browser assets | Inspect built configuration and secret scanning |
| Browser-only role guard | Direct API calls bypass the UI | Cross-role API and RLS tests |
| Shared mutable database auth client | Concurrent users may use another token | Concurrent identity isolation tests |
| Old model with new embedding dimensions | Failed search or incompatible results | Validate model/configuration at startup and ingestion |
| Citations created from model text | Fabricated titles/pages | Resolve metadata exclusively from permitted chunk IDs |
| Ticket created while drafting | Unreviewed student information submitted | Assert draft endpoint creates no support request |
| Published policy changed in place | Existing citations lose provenance | Immutable version files and publication tests |
| Ingestion only in web-process memory | Restart loses work | Kill/restart worker during ingestion |
| Missing SPA rewrite | Refreshing nested routes fails | Deployment deep-link test |
| Query cache retained after logout | Previous user's data flashes on screen | Login as two accounts in the same browser |

## 9. Final release checklist

The full project is ready for prototype handover when these results are demonstrated:

- [ ] React student, staff and admin interfaces use real API responses and handle failure/empty states.
- [ ] Authentication, recovery, permissions and cross-user isolation pass automated checks.
- [ ] Service discovery and request creation work even when AI is unavailable.
- [ ] Support requests support review, submission, department response, public/internal separation and tracking.
- [ ] Administrators can upload, process, review, approve, publish and replace policies without code changes.
- [ ] Retrieval excludes unauthorized, unpublished, expired and superseded content.
- [ ] Answers cite actual evidence, handle follow-ups and abstain when evidence is insufficient.
- [ ] Student-reviewed handoff shares only the confirmed information.
- [ ] Worker crashes, repeated submissions and concurrent updates recover without silent data loss.
- [ ] Evaluation results include the corpus, models, denominators, failures and measured latency.
- [ ] ServiceNow is either verified on the real instance or clearly recorded as an unavailable/proposed integration.
- [ ] Deployment deep links, Auth redirects, CORS, private source access and secret handling are checked.
- [ ] README, environment examples, migrations, seed scripts, runbook and demo script allow another teammate to run the project.

Recommended first coding session: scaffold React/Vite and FastAPI, connect a development Supabase project, create the role/schema foundation, implement `/me`, and display the authenticated user's role on a protected dashboard. That establishes the foundations required by every subsequent feature.
