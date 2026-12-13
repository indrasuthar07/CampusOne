-- Local demo harness only. Never apply these sample identities to a real institution.
begin;
insert into auth.users(id)
select ('30000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
from generate_series(1, 6) n on conflict do nothing;
insert into public.profiles(id, display_name) values
('30000000-0000-4000-8000-000000000001', 'Demo student'),
('30000000-0000-4000-8000-000000000002', 'Other demo student'),
('30000000-0000-4000-8000-000000000003', 'Finance staff'),
('30000000-0000-4000-8000-000000000004', 'Academic staff'),
('30000000-0000-4000-8000-000000000005', 'Hostel staff'),
('30000000-0000-4000-8000-000000000006', 'Demo administrator') on conflict do nothing;
insert into public.user_roles(user_id, role)
select id, case when right(id::text, 1)::int <= 2 then 'student'::public.app_role
  when right(id::text, 1)::int <= 5 then 'staff'::public.app_role else 'admin'::public.app_role end
from public.profiles where id::text like '30000000-0000-4000-8000-00000000000_'
on conflict do nothing;
insert into public.department_memberships(user_id, department_id) values
('30000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001'),
('30000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000002'),
('30000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000003')
on conflict do nothing;

-- AI Portal demo identities (Maya Patel student + CampusGuide Admin).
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
commit;
