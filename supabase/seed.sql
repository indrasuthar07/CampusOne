-- Fictional directory only. Replaying seeds never overwrites admin changes.
begin;
insert into public.departments (id, slug, name) values
('10000000-0000-4000-8000-000000000001', 'finance', 'Finance Office'),
('10000000-0000-4000-8000-000000000002', 'academics', 'Academic Office'),
('10000000-0000-4000-8000-000000000003', 'hostel', 'Hostel Office')
on conflict do nothing;

insert into public.services
  (id, slug, category, department_id, name, description, eligibility, accepts_requests)
values
('20000000-0000-4000-8000-000000000001', 'financial-assistance', 'finance',
 '10000000-0000-4000-8000-000000000001', 'Financial assistance',
 'Fictional demo: ask the Finance Office for guidance on fee payment difficulties.',
 'Demo students only. A request does not approve a fee extension.', true),
('20000000-0000-4000-8000-000000000002', 'academic-support', 'academics',
 '10000000-0000-4000-8000-000000000002', 'Academic support',
 'Fictional demo: request guidance on attendance or medical leave.',
 'Demo students only. Staff must review any application separately.', true),
('20000000-0000-4000-8000-000000000003', 'hostel-support', 'hostel',
 '10000000-0000-4000-8000-000000000003', 'Hostel and housing',
 'Fictional demo: ask about maintenance or a room change.',
 'Demo residents only. Submission does not approve a room change.', true),
('20000000-0000-4000-8000-000000000004', 'mental-wellbeing', 'wellbeing', null,
 'Mental wellbeing', 'Directory preview only. Counselling and urgent support are not connected.',
 'No sensitive enquiries or appointments accepted in this demo.', false),
('20000000-0000-4000-8000-000000000005', 'career-support', 'careers', null,
 'Career support', 'Directory preview only. Placement guidance will be added later.', '', false),
('20000000-0000-4000-8000-000000000006', 'it-administration', 'it_admin', null,
 'IT and administration', 'Directory preview only. Account support is not connected.', '', false)
on conflict do nothing;
commit;
