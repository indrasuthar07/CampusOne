begin;

create type public.request_status as enum (
  'submitted', 'in_progress', 'waiting_on_student', 'resolved', 'closed', 'cancelled'
);
create type public.message_visibility as enum ('public', 'internal');
create type public.event_kind as enum (
  'submitted', 'status_changed', 'reassigned', 'public_reply', 'internal_note'
);

create sequence public.request_number_seq;
create table public.support_requests (
  id uuid primary key default gen_random_uuid(),
  number bigint not null unique default nextval('public.request_number_seq') check (number > 0),
  owner_id uuid not null references public.profiles(id) on delete restrict,
  service_id uuid not null references public.services(id) on delete restrict,
  department_id uuid not null references public.departments(id) on delete restrict,
  title text not null check (char_length(btrim(title)) between 1 and 160),
  description text not null check (char_length(btrim(description)) between 1 and 10000),
  status public.request_status not null default 'submitted',
  sensitive boolean not null default false,
  resolution text check (char_length(btrim(resolution)) between 1 and 10000),
  revision integer not null default 1 check (revision > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, owner_id),
  check (status not in ('resolved', 'closed') or resolution is not null),
  check (updated_at >= created_at)
);
alter sequence public.request_number_seq owned by public.support_requests.number;
create index requests_owner_idx on public.support_requests(owner_id, created_at desc, id);
create index requests_queue_idx on public.support_requests(department_id, status, created_at, id);

create table public.request_messages (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.support_requests(id) on delete cascade,
  author_id uuid references public.profiles(id) on delete set null,
  visibility public.message_visibility not null default 'public',
  body text not null check (char_length(btrim(body)) between 1 and 10000),
  request_revision integer not null check (request_revision > 0),
  created_at timestamptz not null default now(),
  unique (id, request_id),
  unique (request_id, request_revision)
);

create table public.request_events (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.support_requests(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  kind public.event_kind not null,
  visibility public.message_visibility not null default 'public',
  from_status public.request_status,
  to_status public.request_status,
  request_revision integer not null check (request_revision > 0),
  created_at timestamptz not null default now(),
  unique (request_id, request_revision),
  check (kind <> 'status_changed' or
    (from_status is not null and to_status is not null and from_status <> to_status)),
  check (kind <> 'internal_note' or visibility = 'internal')
);

-- Store the resource reference, not a duplicate copy of the student's request body.
create table public.idempotency_records (
  actor_id uuid not null references public.profiles(id) on delete cascade,
  operation text not null check (char_length(operation) between 1 and 100),
  key uuid not null,
  payload_hash text not null check (payload_hash ~ '^[a-f0-9]{64}$'),
  request_id uuid not null,
  created_at timestamptz not null default now(),
  foreign key (request_id, actor_id) references public.support_requests(id, owner_id) on delete cascade,
  primary key (actor_id, operation, key)
);

alter table public.support_requests enable row level security;
alter table public.request_messages enable row level security;
alter table public.request_events enable row level security;
alter table public.idempotency_records enable row level security;
revoke all on public.support_requests, public.request_messages, public.request_events,
  public.idempotency_records from public, anon, authenticated;
revoke all on sequence public.request_number_seq from public, anon, authenticated;

commit;
