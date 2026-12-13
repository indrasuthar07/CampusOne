-- Migration 0006: Department representatives, document slugs for dynamic versioning,
-- and metadata-only demand signals (pure DDL; seed data lives in supabase/seed.sql).
begin;

alter table public.documents
  add column if not exists slug text;

create unique index if not exists documents_slug_unique_idx
  on public.documents(slug) where slug is not null;

create table if not exists public.department_representatives (
  id uuid primary key default gen_random_uuid(),
  department_id uuid not null references public.departments(id) on delete cascade,
  full_name text not null check (char_length(btrim(full_name)) between 1 and 120),
  role_title text not null check (char_length(btrim(role_title)) between 1 and 160),
  email text not null check (char_length(btrim(email)) between 3 and 200),
  location text not null check (char_length(btrim(location)) between 1 and 200),
  office_hours text not null default 'Mon–Fri, 09:00–17:00',
  phone text not null default '',
  is_primary boolean not null default true,
  created_at timestamptz not null default now(),
  unique (department_id, email)
);

alter table public.support_requests
  add column if not exists representative_id uuid references public.department_representatives(id) on delete set null;

create table if not exists public.support_topic_signals (
  id uuid primary key default gen_random_uuid(),
  category public.service_category,
  topic_label text not null check (char_length(btrim(topic_label)) between 1 and 120),
  outcome text not null check (outcome in ('answered', 'insufficient_evidence', 'conflicting_sources', 'service_unavailable')),
  created_at timestamptz not null default now()
);
create index if not exists support_topic_signals_created_idx
  on public.support_topic_signals(created_at desc);

-- Keep default-deny RLS consistent with migrations 0001-0004 and constraints.sql.
alter table public.department_representatives enable row level security;
alter table public.support_topic_signals enable row level security;
revoke all on public.department_representatives, public.support_topic_signals
  from public, anon, authenticated;

commit;
