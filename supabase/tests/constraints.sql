begin;
create function pg_temp.assert_true(value boolean, message text) returns void
language plpgsql as $$
begin
  if value is distinct from true then raise exception '%', message; end if;
end $$;

create function pg_temp.rejects(statement text, expected_state text) returns void
language plpgsql as $$
declare failed boolean := false;
begin
  begin
    execute statement;
  exception when others then
    if sqlstate <> expected_state then raise; end if;
    failed := true;
  end;
  if not failed then raise exception 'Invalid data was accepted: %', statement; end if;
end $$;

select pg_temp.assert_true((select count(*) = 6 from public.services), 'six services');
select pg_temp.assert_true((select count(*) = 3 from public.services where accepts_requests),
  'only three enabled workflows');
select pg_temp.assert_true((select bool_and(relrowsecurity) from pg_class c
  join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r'),
  'RLS must be enabled on every application table');
select pg_temp.assert_true(not exists (
  select 1 from pg_tables where schemaname = 'public' and
    (has_table_privilege('authenticated', format('%I.%I', schemaname, tablename), 'SELECT,INSERT,UPDATE,DELETE')
     or has_table_privilege('anon', format('%I.%I', schemaname, tablename), 'SELECT,INSERT,UPDATE,DELETE'))
), 'no client table grants before authorization is implemented');

insert into auth.users values
('30000000-0000-4000-8000-000000000001'), ('30000000-0000-4000-8000-000000000002');
insert into public.profiles (id, display_name) values
('30000000-0000-4000-8000-000000000001', 'Demo student A'),
('30000000-0000-4000-8000-000000000002', 'Demo student B');

insert into public.support_requests (id, owner_id, service_id, department_id, title, description)
values ('40000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001',
  '20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001',
  'Demo fee enquiry', 'Synthetic test data');
select pg_temp.rejects($q$update public.support_requests set status = 'resolved'$q$, '23514');
select pg_temp.rejects($q$update public.support_requests set title = '  '$q$, '23514');
select pg_temp.rejects($q$update public.support_requests set revision = 0$q$, '23514');
select pg_temp.rejects($q$update public.support_requests set owner_id = gen_random_uuid()$q$, '23503');
select pg_temp.rejects($q$delete from public.profiles where id =
  '30000000-0000-4000-8000-000000000001'$q$, '23503');

insert into public.request_messages (id, request_id, author_id, body, request_revision)
values ('41000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001',
  '30000000-0000-4000-8000-000000000001', 'Synthetic reply', 2);
select pg_temp.rejects($q$insert into public.integration_outbox
  (request_id, operation, request_revision) values
  ('40000000-0000-4000-8000-000000000001', 'reply', 2)$q$, '23514');
insert into public.integration_outbox (request_id, operation, message_id, request_revision)
values ('40000000-0000-4000-8000-000000000001', 'reply',
  '41000000-0000-4000-8000-000000000001', 2);
select pg_temp.rejects($q$insert into public.integration_outbox
  (request_id, operation, message_id, request_revision) values
  ('40000000-0000-4000-8000-000000000001', 'reply',
   '41000000-0000-4000-8000-000000000001', 2)$q$, '23505');

insert into public.idempotency_records (actor_id, operation, key, payload_hash, request_id)
values ('30000000-0000-4000-8000-000000000001', 'create_request',
  '50000000-0000-4000-8000-000000000001', repeat('a', 64),
  '40000000-0000-4000-8000-000000000001');
select pg_temp.rejects($q$insert into public.idempotency_records
  select * from public.idempotency_records$q$, '23505');
select pg_temp.rejects($q$insert into public.idempotency_records
  (actor_id, operation, key, payload_hash, request_id)
  values ('30000000-0000-4000-8000-000000000002', 'create_request',
    gen_random_uuid(), repeat('a', 64), '40000000-0000-4000-8000-000000000001')$q$, '23503');

insert into public.embedding_profiles (id, model, dimensions) values
('60000000-0000-4000-8000-000000000001', 'synthetic-test-model', 3);
insert into public.documents (id, title, category) values
('70000000-0000-4000-8000-000000000001', 'Fictional fee policy', 'finance'),
('70000000-0000-4000-8000-000000000002', 'Different policy', 'academics');
insert into public.document_versions
  (id, document_id, version_number, storage_key, file_name, mime_type, size_bytes,
   content_hash, valid_from, embedding_profile_id)
values ('80000000-0000-4000-8000-000000000001', '70000000-0000-4000-8000-000000000001',
  1, 'test/policy.md', 'policy.md', 'text/markdown', 10, repeat('b', 64), now(),
  '60000000-0000-4000-8000-000000000001');
select pg_temp.rejects($q$update public.document_versions set valid_until = valid_from$q$, '23514');
select pg_temp.rejects($q$update public.document_versions set state = 'published'$q$, '23514');
set constraints documents_current_version_fk immediate;
select pg_temp.rejects($q$update public.documents set current_version_id =
  '80000000-0000-4000-8000-000000000001' where id =
  '70000000-0000-4000-8000-000000000002'$q$, '23503');

insert into public.document_chunks
  (version_id, embedding_profile_id, embedding_dimensions, ordinal, content, embedding)
values ('80000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000001',
  3, 0, 'Fictional source passage.', '[0.1,0.2,0.3]');
select pg_temp.rejects($q$update public.document_chunks set embedding = '[0.1,0.2]'$q$, '23514');
select pg_temp.rejects($q$update public.document_chunks set page = 0$q$, '23514');
select pg_temp.rejects($q$update public.document_chunks
  set embedding_dimensions = 2, embedding = '[0.1,0.2]'$q$, '23503');

insert into public.document_versions
  (id, document_id, version_number, storage_key, file_name, mime_type, size_bytes,
   content_hash, valid_from, embedding_profile_id)
select '80000000-0000-4000-8000-000000000002', document_id, 2, 'test/policy-v2.md',
  file_name, mime_type, size_bytes, content_hash, valid_from, embedding_profile_id
from public.document_versions where version_number = 1;
update public.document_versions set approved_by = '30000000-0000-4000-8000-000000000001',
  approved_at = now(), state = 'approved';
update public.document_versions set state = 'published', published_at = now() where version_number = 1;
select pg_temp.rejects($q$update public.document_versions set state = 'published',
  published_at = now() where version_number = 2$q$, '23505');
select pg_temp.rejects($q$update public.document_versions set version_number = 1
  where version_number = 2$q$, '23505');

insert into public.ingestion_jobs (version_id) values ('80000000-0000-4000-8000-000000000001');
select pg_temp.rejects($q$insert into public.ingestion_jobs (version_id)
  values ('80000000-0000-4000-8000-000000000001')$q$, '23505');
select pg_temp.rejects($q$update public.ingestion_jobs set state = 'running'$q$, '23514');

insert into public.answer_records (id, owner_id, outcome, expires_at)
values ('90000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001',
  'answered', now() + interval '30 days');
select pg_temp.rejects($q$insert into public.feedback (answer_id, owner_id, helpful)
  values ('90000000-0000-4000-8000-000000000001',
  '30000000-0000-4000-8000-000000000002', true)$q$, '23503');

-- Check RLS itself independently of the revoked table privileges.
grant usage on schema public to authenticated;
grant select on public.services, public.support_requests to authenticated;
set local role authenticated;
select pg_temp.assert_true((select count(*) = 0 from public.services), 'default deny services');
select pg_temp.assert_true((select count(*) = 0 from public.support_requests), 'default deny requests');
reset role;
rollback;
