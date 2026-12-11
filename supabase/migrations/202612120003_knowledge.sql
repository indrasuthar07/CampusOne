begin;

create type public.document_state as enum (
  'uploaded', 'processing', 'failed', 'ready_for_review', 'approved', 'published', 'archived'
);
create type public.document_audience as enum ('all', 'staff');
create type public.job_state as enum ('queued', 'running', 'succeeded', 'failed');

create table public.embedding_profiles (
  id uuid primary key default gen_random_uuid(),
  model text not null check (char_length(btrim(model)) between 1 and 200),
  dimensions integer not null check (dimensions between 1 and 4096),
  configuration jsonb not null default '{}' check (jsonb_typeof(configuration) = 'object'),
  created_at timestamptz not null default now(),
  unique (id, dimensions),
  unique (model, dimensions, configuration)
);

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 200),
  category public.service_category not null,
  audience public.document_audience not null default 'all',
  current_version_id uuid,
  revision integer not null default 1 check (revision > 0),
  created_at timestamptz not null default now()
);

create table public.document_versions (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete restrict,
  version_number integer not null check (version_number > 0),
  storage_key text not null unique check (char_length(storage_key) between 1 and 500),
  file_name text not null check (char_length(file_name) between 1 and 200),
  mime_type text not null check (mime_type in ('application/pdf', 'text/plain', 'text/markdown')),
  size_bytes bigint not null check (size_bytes between 1 and 20971520),
  content_hash text not null check (content_hash ~ '^[a-f0-9]{64}$'),
  state public.document_state not null default 'uploaded',
  valid_from timestamptz not null,
  valid_until timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  approved_by uuid references public.profiles(id) on delete restrict,
  approved_at timestamptz,
  published_at timestamptz,
  embedding_profile_id uuid references public.embedding_profiles(id) on delete restrict,
  extraction_config jsonb not null default '{}' check (jsonb_typeof(extraction_config) = 'object'),
  revision integer not null default 1 check (revision > 0),
  created_at timestamptz not null default now(),
  unique (document_id, version_number),
  unique (document_id, id),
  unique (id, embedding_profile_id),
  check (valid_until is null or valid_until > valid_from),
  check ((approved_by is null) = (approved_at is null)),
  check (state not in ('approved', 'published') or approved_at is not null),
  check (state <> 'published' or (published_at is not null and embedding_profile_id is not null))
);
-- A pointer cannot accidentally refer to another policy's version.
alter table public.documents add constraint documents_current_version_fk
  foreign key (id, current_version_id)
  references public.document_versions(document_id, id) deferrable initially deferred;
create unique index one_published_version_per_document
  on public.document_versions(document_id) where state = 'published';

create table public.document_chunks (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null,
  embedding_profile_id uuid not null,
  embedding_dimensions integer not null,
  ordinal integer not null check (ordinal >= 0),
  page integer check (page > 0),
  section text check (char_length(section) <= 500),
  content text not null check (char_length(btrim(content)) between 1 and 20000),
  embedding extensions.vector not null,
  search_text tsvector generated always as (to_tsvector('simple', content)) stored,
  foreign key (version_id, embedding_profile_id)
    references public.document_versions(id, embedding_profile_id) on delete cascade,
  foreign key (embedding_profile_id, embedding_dimensions)
    references public.embedding_profiles(id, dimensions) on delete restrict,
  unique (version_id, ordinal),
  check (extensions.vector_dims(embedding) = embedding_dimensions)
);
create index chunks_search_idx on public.document_chunks using gin(search_text);

create table public.ingestion_jobs (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null references public.document_versions(id) on delete cascade,
  state public.job_state not null default 'queued',
  attempts integer not null default 0 check (attempts >= 0),
  lease_token uuid,
  lease_expires_at timestamptz,
  available_at timestamptz not null default now(),
  error_code text check (char_length(error_code) <= 100),
  created_at timestamptz not null default now(),
  check ((lease_token is null) = (lease_expires_at is null)),
  check ((state = 'running') = (lease_token is not null))
);
create unique index one_active_ingestion_per_version on public.ingestion_jobs(version_id)
  where state in ('queued', 'running');
create index ingestion_claim_idx on public.ingestion_jobs(state, available_at);

alter table public.embedding_profiles enable row level security;
alter table public.documents enable row level security;
alter table public.document_versions enable row level security;
alter table public.document_chunks enable row level security;
alter table public.ingestion_jobs enable row level security;
revoke all on public.embedding_profiles, public.documents, public.document_versions,
  public.document_chunks, public.ingestion_jobs from public, anon, authenticated;

commit;
