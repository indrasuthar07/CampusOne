# Database

Apply the SQL files in `migrations/` in filename order to a development Supabase project using the Supabase migration workflow. `seed.sql` inserts a fictional six-category service directory; three services accept requests. Replaying it does not overwrite existing records. No credentials, real students or fake Auth accounts are seeded.

The migrations expect Supabase's `auth.users`, `anon` and `authenticated` roles. Every application table enables RLS and revokes client grants. There are no client access policies yet: Step 4 will add them with identity tests. Do not grant broad access just to make an unfinished UI work.

## Check migrations locally

With Docker running, from the repository root:

```sh
uv run --project backend python scripts/check_database.py
```

This runs the migrations on two fresh PostgreSQL 16/pgvector databases, repeats the seed and checks constraints and default-deny access. It uses a pinned container image, no exposed ports and no persistent volume, then removes its own container. It never connects to hosted data.

The test-only Auth table/roles are a minimal foreign-key harness, not Supabase Auth. These tests do not verify JWTs, Storage access or future user-specific RLS policies. Test those against local Supabase when Step 4 is implemented.

## Model boundaries

- Profiles reference Auth users. Roles and department memberships are separate; multiple roles are allowed.
- Requests reference an owner, service and current department. Reassignment can change the department without changing the service. Owner deletion is restricted until requests are explicitly purged or transferred according to an approved policy.
- Messages/events cascade when a request is deliberately purged. Role/membership and optional chat records cascade with a profile. Department/service deletion is restricted where history depends on them; deactivate instead.
- Documents are logical policies. Versions retain immutable source identity, validity and approval metadata. The current-version foreign key stays within the same document; only one version can have `published` state. The later publishing transaction must also ensure the pointer, state and processing completeness agree.
- Embedding profiles record model, dimensions and task settings. Chunks reference both their version's profile and matching dimensions. The schema does not choose a Gemini model before account access is known. Exact search comes first; there is no dimension-dependent approximate index yet. Do not modify a profile in use; create a new one and re-embed.
- Ingestion/outbox jobs carry leases and retry counts. One active ingestion per version prevents parallel duplicates. Lease claiming and retry logic come later.
- Feedback links an answer reference and its owner without storing a transcript. Optional saved chat requires consent and expiry; application history remains disabled.
- Request changes/events, document publishing, immutable-version enforcement, content filtering, role checks and cleanup are later transactional operations. Direct SQL by the trusted database owner can bypass application rules; it is not an application access path.

Use migrations as the only schema history. Once a migration is shared/applied, add a new migration to change it. Avoid production resets. There is no remote database provisioning or automatic destructive reset in this step.
