-- Fictional directory only. Replaying seeds never overwrites admin changes.
begin;
insert into public.departments (id, slug, name) values
('10000000-0000-4000-8000-000000000001', 'finance', 'Finance Office'),
('10000000-0000-4000-8000-000000000002', 'academics', 'Academic Office'),
('10000000-0000-4000-8000-000000000003', 'hostel', 'Hostel Office'),
('10000000-0000-4000-8000-000000000004', 'wellbeing', 'Student Wellbeing & Counselling'),
('10000000-0000-4000-8000-000000000005', 'careers', 'Careers & Placements Office'),
('10000000-0000-4000-8000-000000000006', 'it-admin', 'IT & Student Administration')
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
('20000000-0000-4000-8000-000000000004', 'mental-wellbeing', 'wellbeing',
 '10000000-0000-4000-8000-000000000004',
 'Mental wellbeing', 'Directory preview only. Counselling and urgent support are not connected.',
 'No sensitive enquiries or appointments accepted in this demo.', false),
('20000000-0000-4000-8000-000000000005', 'career-support', 'careers',
 '10000000-0000-4000-8000-000000000005',
 'Career support', 'Directory preview only. Placement guidance will be added later.', '', false),
('20000000-0000-4000-8000-000000000006', 'it-administration', 'it_admin',
 '10000000-0000-4000-8000-000000000006',
 'IT and administration', 'Directory preview only. Account support is not connected.', '', false)
on conflict do nothing;

insert into public.department_representatives
  (id, department_id, full_name, role_title, email, location, office_hours, phone, is_primary)
values
('30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001',
 'Priya Nair', 'Student Financial Aid & Hardship Advisor', 'finaid@campusguide.example',
 'Student Services Hub, Block A, Room 204', 'Mon–Fri, 09:00–17:00', '+1 (555) 201-4100', true),
('30000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002',
 'Dr. Arjun Mehta', 'First-Year Academic & Extenuating Circumstances Lead', 'academics@campusguide.example',
 'Founders Hall, Ground Floor, Room 108', 'Mon–Fri, 09:30–16:30', '+1 (555) 201-4200', true),
('30000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000003',
 'Rohan Kulkarni', 'Residential Life & Hostel Warden', 'hostel.warden@campusguide.example',
 'North Campus Residences, Warden Office 12', 'Mon–Sat, 08:30–18:00', '+1 (555) 201-4300', true),
('30000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000004',
 'Dr. Elena Vance', 'Wellbeing Triage & Counselling Coordinator', 'wellbeing@campusguide.example',
 'Wellness Centre, Cedar Building, Suite 301', 'Mon–Fri, 08:00–19:00', '+1 (555) 201-4400', true),
('30000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000005',
 'Sana Kapoor', 'Career & Student Employment Advisor', 'careers@campusguide.example',
 'Innovation Wing, Level 2, Desk 14', 'Mon–Fri, 10:00–17:00', '+1 (555) 201-4500', true),
('30000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000006',
 'Vikram Rao', 'Student Records & IT Helpdesk Lead', 'helpdesk@campusguide.example',
 'Central Library Concourse, Tech Desk 1', 'Mon–Sat, 08:30–20:00', '+1 (555) 201-4600', true)
on conflict do nothing;

insert into public.embedding_profiles (id, model, dimensions, configuration) values
('40000000-0000-4000-8000-000000000001', 'gemini-embedding-001', 3072, '{"task_type": "RETRIEVAL_DOCUMENT"}'::jsonb)
on conflict do nothing;
commit;
