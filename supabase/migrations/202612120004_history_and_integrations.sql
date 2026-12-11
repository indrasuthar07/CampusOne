begin;

-- Optional history remains disabled at the application layer. Explicit consent
-- and an expiry are required even when a trusted writer creates a session.
create table public.chat_sessions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  consented_at timestamptz not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  check (expires_at > created_at)
);
create index chat_owner_idx on public.chat_sessions(owner_id, created_at desc, id);
create table public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.chat_sessions(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null check (char_length(btrim(content)) between 1 and 20000),
  citations jsonb not null default '[]' check (jsonb_typeof(citations) = 'array'),
  created_at timestamptz not null default now()
);
create index chat_messages_session_idx on public.chat_messages(session_id, created_at, id);

-- Feedback does not require storing questions or answers.
create table public.answer_records (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  outcome text not null check (outcome in (
    'answered', 'insufficient_evidence', 'conflicting_sources', 'service_unavailable'
  )),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  unique (id, owner_id),
  check (expires_at > created_at)
);
create table public.feedback (
  id uuid primary key default gen_random_uuid(),
  answer_id uuid not null,
  owner_id uuid not null,
  helpful boolean not null,
  created_at timestamptz not null default now(),
  foreign key (answer_id, owner_id) references public.answer_records(id, owner_id) on delete cascade,
  unique (answer_id, owner_id)
);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null check (action ~ '^[a-z][a-z0-9_.]{1,99}$'),
  entity_type text not null check (char_length(entity_type) between 1 and 100),
  entity_id uuid,
  created_at timestamptz not null default now()
);
create index audit_created_idx on public.audit_logs(created_at);

create table public.external_request_links (
  request_id uuid not null references public.support_requests(id) on delete cascade,
  provider text not null check (provider = 'servicenow'),
  external_id text not null check (char_length(external_id) between 1 and 200),
  synced_at timestamptz,
  primary key (request_id, provider),
  unique (provider, external_id)
);
create table public.integration_outbox (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.support_requests(id) on delete cascade,
  operation text not null check (operation in ('create', 'update_status', 'reply')),
  message_id uuid,
  request_revision integer not null check (request_revision > 0),
  state public.job_state not null default 'queued',
  attempts integer not null default 0 check (attempts >= 0),
  lease_token uuid,
  lease_expires_at timestamptz,
  available_at timestamptz not null default now(),
  error_code text check (char_length(error_code) <= 100),
  created_at timestamptz not null default now(),
  foreign key (message_id, request_id)
    references public.request_messages(id, request_id) on delete cascade,
  unique (request_id, operation, request_revision),
  check ((operation = 'reply') = (message_id is not null)),
  check ((lease_token is null) = (lease_expires_at is null)),
  check ((state = 'running') = (lease_token is not null))
);
create index outbox_claim_idx on public.integration_outbox(state, available_at);

alter table public.chat_sessions enable row level security;
alter table public.chat_messages enable row level security;
alter table public.answer_records enable row level security;
alter table public.feedback enable row level security;
alter table public.audit_logs enable row level security;
alter table public.external_request_links enable row level security;
alter table public.integration_outbox enable row level security;
revoke all on public.chat_sessions, public.chat_messages, public.answer_records,
  public.feedback, public.audit_logs, public.external_request_links,
  public.integration_outbox from public, anon, authenticated;

commit;
