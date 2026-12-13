# API contract

`openapi.json` is generated from the Pydantic models and design-time FastAPI routes in `backend/app/`. `frontend/src/types/api.generated.ts` is generated from that file.

Health and the opt-in local request workflow are implemented. Other routes are planned. The contract router is not mounted in `app.main`; implemented request routes live in `app/api/requests.py`. The generated contract marks them `demo-only` because identity is still simulated.

## Regenerate

From the repository root:

```sh
uv run --project backend python scripts/export_openapi.py
npm ci --prefix contracts
```

Then from `frontend/`:

```sh
npm run types:api
```

Commit both generated files. CI checks them for drift. Do not edit them by hand.

The generator has its own locked dependencies because its TypeScript peer range is 5.x;
the Vite application keeps its existing TypeScript 7 toolchain.

## Rules shared by endpoints

- Real deployment requires verified bearer tokens. The local demo instead accepts fixed, public sample selectors such as `demo-student` and `demo-staff`. This is not authentication. Demo routes require `DEMO_WORKFLOW_ENABLED=true` and refuse production mode. Roles and memberships are read from the database, never from submitted request JSON.
- Students see their own requests. Staff need the staff role and membership in the assigned department. Sensitive requests additionally require `can_access_sensitive`. Admins do not automatically get request-body access. For this demo, staff in the current office may transfer an open request to another active office; access moves with the request, including internal notes.
- Admin-prefixed routes require admin. All signed-in roles may read permitted resources and ask questions. Request creation/drafting and `/requests/me` require student.
- `/requests/{id}/messages` and `/events` contain public entries only. Internal notes use the staff message routes; public event schemas cannot represent an internal note.
- Lists use `limit` (1–100, default 20), `offset` (0–10000, default 0) and `has_more`. Requests sort by `(created_at DESC, id DESC)`; messages/events by `request_revision ASC`; directory/admin lists by `(created_at ASC, id ASC)`; versions by version number descending. Offset pagination may shift as records are added; refresh lists after mutations. It is not a snapshot cursor.
- Timestamps include timezone offsets and are stored as PostgreSQL `timestamptz`. UUIDs identify records. Request display numbers use `CG-<UTC creation year>-<sequence number padded to at least four digits>`; sequence numbers do not reset each year and may have gaps.
- Request creation requires a UUID `Idempotency-Key`. Scope it to actor and operation; hash canonical validated input. Same key and payload returns the original resource with 201, different payload returns 409. Keep the mapping for the lifetime of the request. Creation and mapping must commit atomically. Message POSTs are not retry-safe; clients must not automatically retry them.
- Status, assignment and metadata updates require `expected_revision`. Stale revisions return 409. Successful mutations increment revision inside the transaction. Every request message also increments its request revision and records that revision on both the message and timeline event. This provides stable ordering and identifies the exact reply for an integration job. Internal notes are never exported to student-facing integrations.
- Only owners cancel active requests or reopen resolved requests. Staff start review, request information, resume and resolve; staff close resolved requests. Closed/cancelled cases are terminal. `x-request-transitions` in OpenAPI records the exact map. Resolution text is required for resolve/close. Replies never silently change status. Status changes and timeline events commit together.
- Inputs reject extra JSON fields. Request text is at most 10000 characters, titles 160, questions 4000 and combined question/history 20000. History allows at most 10 messages. File uploads are at most 20 MiB, PDF/TXT/Markdown; enforce byte limits and file validation server-side. Validity is `[valid_from, valid_until)`; a non-null end must be after the start.
- Document metadata creation and binary version upload are separate operations. Only successful ingestion and approval allow publishing. Publishing atomically switches the document pointer and archives the prior published version. Archive removes retrieval eligibility immediately; storage purge follows retention rules. Policy versions and evidence must be rechecked for current applicability and access before answering.
- Resource source links are short-lived and authorized against the exact version. Superseded sources may open with a notice; revoked audience access still denies opening. Storage keys are never part of public response models.
- Chat is ephemeral. `answer_records` stores only owner/outcome/time/expiry for feedback, not prompts or answers. Feedback upserts the owner's rating while its answer reference is valid. Saved chat tables are reserved and have no public endpoints yet.
- Draft generation never submits a request. Every source ID/service ID in AI output must be checked against authorized retrieval/directory data; schema validation alone does not establish grounding.
- Errors use `{ "error": { "code", "message", "request_id" } }`. Responses carry `X-Request-ID`. Use 401 for identity failure, 403 for forbidden actions, 404 for absent/inaccessible records, 409 for conflicts, 413 for excessive size, 422 for field validation, 429 with `Retry-After` for throttling and 503 for dependency outages. Never echo raw provider errors or submitted sensitive content.

Department/service PATCH operations replace the editable metadata fields in their models; they are not arbitrary JSON merge patches. Role grants and removals are idempotent, audited and must protect the last active admin. Membership updates cannot create a staff role implicitly. Admin analytics uses a positive date interval of at most 366 days and metadata-only counts.

ServiceNow transport, saved chat history, deletion/purge scheduling and authorization policies are intentionally implemented in later stages. The tables and contract do not claim these features are available.
