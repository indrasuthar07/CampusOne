begin;

create schema if not exists extensions;
create extension if not exists vector with schema extensions;

create type public.app_role as enum ('student', 'staff', 'admin');
create type public.service_category as enum (
  'finance', 'academics', 'hostel', 'wellbeing', 'careers', 'it_admin'
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 120),
  created_at timestamptz not null default now()
);

create table public.user_roles (
  user_id uuid not null references public.profiles(id) on delete cascade,
  role public.app_role not null,
  primary key (user_id, role)
);

create table public.departments (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z][a-z0-9-]{1,63}$'),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  active boolean not null default true,
  revision integer not null default 1 check (revision > 0),
  created_at timestamptz not null default now()
);

create table public.department_memberships (
  user_id uuid not null references public.profiles(id) on delete cascade,
  department_id uuid not null references public.departments(id) on delete restrict,
  can_access_sensitive boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (user_id, department_id)
);

create table public.services (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z][a-z0-9-]{1,63}$'),
  category public.service_category not null,
  department_id uuid references public.departments(id) on delete restrict,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  description text not null check (char_length(btrim(description)) between 1 and 4000),
  eligibility text not null default '' check (char_length(eligibility) <= 4000),
  office_hours text not null default '' check (char_length(office_hours) <= 500),
  contact_url text check (contact_url ~ '^https://[^[:space:]]+$'),
  active boolean not null default true,
  accepts_requests boolean not null default false,
  revision integer not null default 1 check (revision > 0),
  created_at timestamptz not null default now(),
  check (not accepts_requests or department_id is not null)
);
create index services_department_idx on public.services(department_id);
create index memberships_department_idx on public.department_memberships(department_id, user_id);

-- Step 3 is schema only. Step 4 adds reviewed grants and role-specific policies.
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.departments enable row level security;
alter table public.department_memberships enable row level security;
alter table public.services enable row level security;
revoke all on public.profiles, public.user_roles, public.departments,
  public.department_memberships, public.services from public, anon, authenticated;

commit;
