-- Migration 0005: Department representatives, document slugs for dynamic versioning,
-- metadata-only demand signals, and demo Student/Admin accounts.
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

-- Seed demo identities (Student + Admin) idempotently.
insert into auth.users (id) values
  ('00000000-0000-4000-8000-000000000101'),
  ('00000000-0000-4000-8000-000000000102')
on conflict (id) do nothing;

insert into public.profiles (id, display_name) values
  ('00000000-0000-4000-8000-000000000101', 'Maya Patel (1st-Year Undergrad)'),
  ('00000000-0000-4000-8000-000000000102', 'CampusGuide Admin')
on conflict (id) do nothing;

insert into public.user_roles (user_id, role) values
  ('00000000-0000-4000-8000-000000000101', 'student'),
  ('00000000-0000-4000-8000-000000000102', 'admin')
on conflict do nothing;

-- Ensure all 6 departments exist so every support track has a representative.
insert into public.departments (id, slug, name) values
  ('10000000-0000-4000-8000-000000000004', 'wellbeing', 'Student Wellbeing & Counselling'),
  ('10000000-0000-4000-8000-000000000005', 'careers', 'Careers & Placements Office'),
  ('10000000-0000-4000-8000-000000000006', 'it-admin', 'IT & Student Administration')
on conflict do nothing;

update public.services
set department_id = '10000000-0000-4000-8000-000000000004',
    accepts_requests = true,
    description = 'Confidential wellbeing triage, peer support, and urgent counselling referrals.',
    eligibility = 'All enrolled students. Urgent cases are prioritised within 24 hours.'
where slug = 'mental-wellbeing';

update public.services
set department_id = '10000000-0000-4000-8000-000000000005',
    accepts_requests = true,
    description = 'Internship guidance, CV reviews, and part-time campus job support.',
    eligibility = 'All enrolled undergraduate and postgraduate students.'
where slug = 'career-support';

update public.services
set department_id = '10000000-0000-4000-8000-000000000006',
    accepts_requests = true,
    description = 'Campus ID cards, portal access, transcripts, and enrolment verification.',
    eligibility = 'All active students.'
where slug = 'it-administration';

-- Seed Department Representatives (Name, Role, Email, Location, Office Hours).
insert into public.department_representatives
  (id, department_id, full_name, role_title, email, location, office_hours, phone, is_primary)
values
  ('30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001',
   'Priya Nair', 'Student Financial Aid & Hardship Advisor', 'finaid@campusguide.edu',
   'Student Services Hub, Block A, Room 204', 'Mon–Fri, 09:00–17:00', '+1 (555) 201-4100', true),
  ('30000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002',
   'Dr. Arjun Mehta', 'First-Year Academic & Extenuating Circumstances Lead', 'academics@campusguide.edu',
   'Founders Hall, Ground Floor, Room 108', 'Mon–Fri, 09:30–16:30', '+1 (555) 201-4200', true),
  ('30000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000003',
   'Rohan Kulkarni', 'Residential Life & Hostel Warden', 'hostel.warden@campusguide.edu',
   'North Campus Residences, Warden Office 12', 'Mon–Sat, 08:30–18:00', '+1 (555) 201-4300', true),
  ('30000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000004',
   'Dr. Elena Vance', 'Wellbeing Triage & Counselling Coordinator', 'wellbeing@campusguide.edu',
   'Wellness Centre, Cedar Building, Suite 301', 'Mon–Fri, 08:00–19:00 (24/7 crisis line)', '+1 (555) 201-4400', true),
  ('30000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000005',
   'Sana Kapoor', 'Career & Student Employment Advisor', 'careers@campusguide.edu',
   'Innovation Wing, Level 2, Desk 14', 'Mon–Fri, 10:00–17:00', '+1 (555) 201-4500', true),
  ('30000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000006',
   'Vikram Rao', 'Student Records & IT Helpdesk Lead', 'helpdesk@campusguide.edu',
   'Central Library Concourse, Tech Desk 1', 'Mon–Sat, 08:30–20:00', '+1 (555) 201-4600', true)
on conflict (department_id, email) do nothing;

-- Seed default Gemini embedding profile (3072 dims for gemini-embedding-001).
insert into public.embedding_profiles (id, model, dimensions, configuration) values
  ('40000000-0000-4000-8000-000000000001', 'gemini-embedding-001', 3072, '{"task_type": "RETRIEVAL_DOCUMENT"}'::jsonb)
on conflict do nothing;

commit;
