begin;

-- These functions are backend-only. Demo identity is resolved by the API, never
-- by SQL parameters sent directly from a browser. No Supabase client grants.
create function public.request_staff(p_actor uuid, p_request public.support_requests)
returns boolean language sql stable set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.user_roles r
    join public.department_memberships m on m.user_id = r.user_id
    where r.user_id = p_actor and r.role = 'staff'
      and m.department_id = p_request.department_id
      and (not p_request.sensitive or m.can_access_sensitive)
  );
$$;

create function public.request_visible(p_actor uuid, p_request public.support_requests)
returns boolean language sql stable set search_path = public, pg_temp as $$
  select p_request.owner_id = p_actor or public.request_staff(p_actor, p_request);
$$;

create function public.submit_request(
  p_actor uuid, p_key uuid, p_hash text, p_service uuid, p_title text, p_description text
) returns public.support_requests
language plpgsql set search_path = public, pg_temp as $$
declare
  existing public.idempotency_records;
  result public.support_requests;
  service public.services;
begin
  if not exists (select 1 from public.user_roles where user_id = p_actor and role = 'student') then
    raise exception using errcode = 'P0403', message = 'Student account required';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_actor::text || p_key::text, 0));
  select * into existing from public.idempotency_records
    where actor_id = p_actor and operation = 'create_request' and key = p_key;
  if found then
    if existing.payload_hash <> p_hash then
      raise exception using errcode = 'P0409', message = 'Idempotency conflict';
    end if;
    select * into result from public.support_requests where id = existing.request_id;
    return result;
  end if;
  select s.* into service from public.services s join public.departments d on d.id = s.department_id
    where s.id = p_service and s.active and s.accepts_requests and d.active for share of s, d;
  if not found then
    raise exception using errcode = 'P0422', message = 'Service unavailable';
  end if;
  insert into public.support_requests(owner_id, service_id, department_id, title, description)
    values (p_actor, service.id, service.department_id, btrim(p_title), btrim(p_description))
    returning * into result;
  insert into public.request_events(request_id, actor_id, kind, to_status, request_revision)
    values (result.id, p_actor, 'submitted', 'submitted', 1);
  insert into public.idempotency_records(actor_id, operation, key, payload_hash, request_id)
    values (p_actor, 'create_request', p_key, p_hash, result.id);
  return result;
end;
$$;

create function public.change_request(p_actor uuid, p_id uuid, p_revision integer, p_action text, p_data jsonb)
returns public.support_requests language plpgsql set search_path = public, pg_temp as $$
declare
  result public.support_requests;
  staff boolean;
  next_status public.request_status;
  old_status public.request_status;
  event public.event_kind;
  visibility public.message_visibility := 'public';
  target uuid;
begin
  select * into result from public.support_requests where id = p_id for update;
  if not found or not public.request_visible(p_actor, result) then
    raise exception using errcode = 'P0404', message = 'Request not found';
  end if;
  staff := public.request_staff(p_actor, result);
  if result.revision <> p_revision then
    raise exception using errcode = 'P0409', message = 'Revision conflict';
  end if;
  old_status := result.status;
  if p_action = 'message' then
    if result.status in ('resolved', 'closed', 'cancelled') then
      raise exception using errcode = 'P0409', message = 'Request is not open';
    end if;
    visibility := coalesce(p_data->>'visibility', 'public')::public.message_visibility;
    if visibility = 'internal' and not staff then
      raise exception using errcode = 'P0403', message = 'Staff account required';
    end if;
    event := case when visibility = 'internal' then 'internal_note' else 'public_reply' end;
  elsif p_action = 'status' then
    next_status := (p_data->>'status')::public.request_status;
    if not (
      (staff and ((result.status = 'submitted' and next_status = 'in_progress')
        or (result.status = 'in_progress' and next_status in ('waiting_on_student', 'resolved'))
        or (result.status = 'waiting_on_student' and next_status = 'in_progress')
        or (result.status = 'resolved' and next_status = 'closed')))
      or (result.owner_id = p_actor and (
        (result.status in ('submitted', 'in_progress', 'waiting_on_student') and next_status = 'cancelled')
        or (result.status = 'resolved' and next_status = 'in_progress')))
    ) then
      raise exception using errcode = 'P0409', message = 'Transition not allowed';
    end if;
    if next_status = 'resolved' then
      if nullif(btrim(p_data->>'resolution'), '') is null then
        raise exception using errcode = 'P0422', message = 'Resolution required';
      end if;
      result.resolution := btrim(p_data->>'resolution');
    elsif next_status = 'closed' then
      if result.resolution is null or result.resolution <> p_data->>'resolution' then
        raise exception using errcode = 'P0409', message = 'Use recorded resolution';
      end if;
    elsif result.status = 'resolved' then
      result.resolution := null;
    end if;
    result.status := next_status;
    event := 'status_changed';
  elsif p_action = 'assignment' then
    if not staff then
      raise exception using errcode = 'P0403', message = 'Staff account required';
    end if;
    target := (p_data->>'department_id')::uuid;
    if result.status in ('resolved', 'closed', 'cancelled') or target = result.department_id then
      raise exception using errcode = 'P0409', message = 'Assignment not allowed';
    end if;
    if not exists (select 1 from public.departments where id = target and active) then
      raise exception using errcode = 'P0422', message = 'Department unavailable';
    end if;
    result.department_id := target;
    event := 'reassigned';
  else
    raise exception using errcode = 'P0422', message = 'Unknown action';
  end if;
  update public.support_requests set status = result.status, resolution = result.resolution,
    department_id = result.department_id, revision = revision + 1, updated_at = clock_timestamp()
    where id = p_id returning * into result;
  if p_action = 'message' then
    insert into public.request_messages(request_id, author_id, visibility, body, request_revision)
      values (p_id, p_actor, visibility, btrim(p_data->>'body'), result.revision);
  end if;
  insert into public.request_events(request_id, actor_id, kind, visibility, from_status, to_status, request_revision)
    values (p_id, p_actor, event, visibility, old_status, result.status, result.revision);
  return result;
end;
$$;

revoke all on function public.request_staff(uuid, public.support_requests),
  public.request_visible(uuid, public.support_requests),
  public.submit_request(uuid, uuid, text, uuid, text, text),
  public.change_request(uuid, uuid, integer, text, jsonb) from public, anon, authenticated;
commit;
