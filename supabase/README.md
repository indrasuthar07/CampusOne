# Database

Apply the SQL files in `migrations/` in filename order to a development Supabase project using the Supabase migration workflow. `seed.sql` inserts a fictional six-category service directory; three services accept requests. Replaying it does not overwrite existing records. No credentials, real students or fake Auth accounts are seeded.

The migrations expect Supabase's `auth.users`, `anon` and `authenticated` roles. Every application table enables RLS and revokes client grants. Real Supabase authentication and client access policies remain deferred while the project uses demo identities. Do not grant broad client access.

For the local demo, run `uv run --project backend python scripts/demo_database.py`. It starts `campusguide-demo-db` on `127.0.0.1:54329`, applies pending migrations and loads the separately maintained sample accounts from `data/demo_accounts.sql`. Re-running keeps existing requests. Data stays in that container across restarts; removing the container removes its demo data. No hosted database is contacted. Stop it with `docker stop campusguide-demo-db` when finished.

The demo API connects as the trusted local database owner. Submission and mutation functions are revoked from `PUBLIC`, `anon` and `authenticated`. Each function checks the supplied demo actor against stored roles and memberships; this does not verify a real person's identity. A production backend role and real identity verification are still required before live use.

## Check migrations locally

With Docker running, from the repository root:

```sh
uv run --project backend python scripts/check_database.py
```

This runs the migrations on two fresh PostgreSQL 16/pgvector databases, repeats the seed and checks constraints and default-deny access. It uses a pinned container image, no exposed ports and no persistent volume, then removes its own container. It never connects to hosted data.

The test-only Auth table/roles are a minimal foreign-key harness, not Supabase Auth. These tests do not verify JWTs, Storage access or future user-specific RLS policies. Those need separate tests when real authentication is implemented.

## Model boundaries

- Profiles reference Auth users. Roles and department memberships are separate; multiple roles are allowed.
- Requests reference an owner, service and current department. Reassignment can change the department without changing the service. Owner deletion is restricted until requests are explicitly purged or transferred according to an approved policy.
- Messages/events cascade when a request is deliberately purged. Role/membership and optional chat records cascade with a profile. Department/service deletion is restricted where history depends on them; deactivate instead.
- Documents are logical policies. Versions retain immutable source identity, validity and approval metadata. The current-version foreign key stays within the same document; only one version can have `published` state. The later publishing transaction must also ensure the pointer, state and processing completeness agree.
- Embedding profiles record model, dimensions and task settings. Chunks reference both their version's profile and matching dimensions. The schema does not choose a Gemini model before account access is known. Exact search comes first; there is no dimension-dependent approximate index yet. Do not modify a profile in use; create a new one and re-embed.
- Ingestion/outbox jobs carry leases and retry counts. One active ingestion per version prevents parallel duplicates. Lease claiming and retry logic come later.
- Feedback links an answer reference and its owner without storing a transcript. Optional saved chat requires consent and expiry; application history remains disabled.
- Request changes and timeline events now commit together through workflow functions with revision checks. Document publishing, immutable-version enforcement and cleanup remain later work. Direct SQL by the trusted database owner can bypass application rules; it is not a browser access path.

Use migrations as the only schema history. Once a migration is shared/applied, add a new migration to change it. Avoid production resets. There is no remote database provisioning or automatic destructive reset in this step.
