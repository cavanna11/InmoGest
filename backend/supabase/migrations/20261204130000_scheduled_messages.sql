-- =============================================================================
-- Mensajes programados (F-40, ADR 0014). Los escribe un agente: son envíos humanos. Viven en su
-- tabla y recién a su hora pasan a la cola, dentro de claim_whatsapp_outbox, que el worker ya llama
-- (no hace falta redesplegarlo).
-- =============================================================================

create table public.scheduled_messages (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  conversation_id uuid not null,
  author_id uuid references auth.users (id) on delete set null,
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  send_at timestamptz not null,
  cancel_if_reply boolean not null default true,
  status text not null default 'scheduled' check (status in ('scheduled', 'queued', 'cancelled', 'failed')),
  -- by_user, client_replied, opt_out, account_not_writable, connection_unavailable
  status_reason text check (char_length(status_reason) <= 60),
  message_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (organization_id, conversation_id) references public.conversations (organization_id, id) on delete cascade,
  foreign key (organization_id, message_id) references public.messages (organization_id, id) on delete set null (message_id)
);
create index scheduled_messages_conversation on public.scheduled_messages (conversation_id, send_at);
create index scheduled_messages_due on public.scheduled_messages (send_at) where status = 'scheduled';
create trigger scheduled_messages_set_updated_at before update on public.scheduled_messages
  for each row execute function app.set_updated_at();
create trigger scheduled_messages_prevent_key_change before update on public.scheduled_messages
  for each row execute function app.prevent_tenant_key_change();

alter table public.scheduled_messages enable row level security;
alter table public.scheduled_messages force row level security;
revoke all on public.scheduled_messages from anon, authenticated;
grant select on public.scheduled_messages to authenticated;
grant all on public.scheduled_messages to service_role;
create policy scheduled_messages_select on public.scheduled_messages for select to authenticated
  using (organization_id in (select app.readable_organization_ids()));

create function public.schedule_whatsapp_message(
  p_conversation_id uuid,
  p_body text,
  p_send_at timestamptz,
  p_cancel_if_reply boolean default true
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_conversation public.conversations := app.conversation_for_send(p_conversation_id);
  v_id uuid;
begin
  if coalesce(btrim(p_body), '') = '' then
    raise exception using errcode = '23514', message = 'empty_message';
  end if;
  if p_send_at is null or p_send_at < now() + interval '1 minute' or p_send_at > now() + interval '60 days' then
    raise exception using errcode = 'IG020', message = 'invalid_schedule_time';
  end if;
  if exists (select 1 from public.contacts where id = v_conversation.contact_id and do_not_contact) then
    raise exception using errcode = 'IG016', message = 'contact_do_not_contact';
  end if;
  -- Bloquea la conversación para que dos pedidos a la vez no superen el máximo.
  perform 1 from public.conversations where id = p_conversation_id for update;
  if (select count(*) from public.scheduled_messages
      where conversation_id = p_conversation_id and status = 'scheduled') >= 5 then
    raise exception using errcode = 'IG021', message = 'too_many_scheduled';
  end if;
  insert into public.scheduled_messages (organization_id, conversation_id, author_id, body, send_at, cancel_if_reply)
  values (v_conversation.organization_id, p_conversation_id, auth.uid(), p_body, p_send_at, coalesce(p_cancel_if_reply, true))
  returning id into v_id;
  return v_id;
end;
$$;

create function public.cancel_scheduled_message(p_id uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid;
begin
  select organization_id into v_org from public.scheduled_messages where id = p_id;
  if v_org is null or not app.can_read(v_org) then
    raise exception using errcode = 'P0002', message = 'scheduled_not_found';
  end if;
  if not app.can_write(v_org) then
    raise exception using errcode = '42501', message = 'account_not_writable';
  end if;
  update public.scheduled_messages set status = 'cancelled', status_reason = 'by_user'
  where id = p_id and status = 'scheduled';
  if not found then
    raise exception using errcode = 'IG022', message = 'scheduled_not_pending';
  end if;
end;
$$;

create function app.scheduled_cancel_on_reply() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.scheduled_messages set status = 'cancelled', status_reason = 'client_replied'
  where conversation_id = new.conversation_id and status = 'scheduled' and cancel_if_reply
    -- Un mensaje viejo que llega tarde (reintento del proveedor) no cancela lo programado después.
    and coalesce(new.sent_at, new.created_at) >= created_at;
  return new;
end;
$$;
create trigger messages_cancel_scheduled after insert on public.messages
  for each row when (new.direction = 'inbound') execute function app.scheduled_cancel_on_reply();

create function app.scheduled_cancel_on_opt_out() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.scheduled_messages s set status = 'cancelled', status_reason = 'opt_out'
  from public.conversations c
  where c.id = s.conversation_id and c.contact_id = new.id and s.status = 'scheduled';
  return new;
end;
$$;
create trigger contacts_cancel_scheduled after update of do_not_contact on public.contacts
  for each row when (new.do_not_contact and not old.do_not_contact)
  execute function app.scheduled_cancel_on_opt_out();

-- Pasa a la cola lo que llegó a su hora.
create function app.promote_scheduled_messages() returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  v_message uuid;
begin
  for r in
    select s.*, c.connection_id, k.do_not_contact, w.status as connection_status, w.removed_at
    from public.scheduled_messages s
    join public.conversations c on c.id = s.conversation_id
    join public.contacts k on k.id = c.contact_id
    join public.whatsapp_connections w on w.id = c.connection_id
    where s.status = 'scheduled' and s.send_at <= now()
    order by s.send_at
    limit 50
    for update of s skip locked
  loop
    if r.do_not_contact then
      update public.scheduled_messages set status = 'cancelled', status_reason = 'opt_out' where id = r.id;
    elsif app.organization_state(r.organization_id) not in ('trial', 'active') then
      update public.scheduled_messages set status = 'cancelled', status_reason = 'account_not_writable' where id = r.id;
    elsif r.removed_at is not null or r.connection_status <> 'connected' then
      -- Se espera una hora a que el número vuelva; después se da por fallido, a la vista del agente.
      if r.removed_at is not null or r.send_at < now() - interval '1 hour' then
        update public.scheduled_messages set status = 'failed', status_reason = 'connection_unavailable' where id = r.id;
      end if;
    else
      insert into public.messages (organization_id, conversation_id, connection_id, direction, kind, author_user_id, type, body, status)
      values (r.organization_id, r.conversation_id, r.connection_id, 'outbound', 'human', r.author_id, 'text', r.body, 'queued')
      returning id into v_message;
      insert into public.whatsapp_outbox (organization_id, connection_id, conversation_id, message_id, origin)
      values (r.organization_id, r.connection_id, r.conversation_id, v_message, 'reply');
      update public.conversations
      set last_message_at = now(), last_message_preview = app.message_preview('text', r.body)
      where id = r.conversation_id;
      update public.scheduled_messages set status = 'queued', message_id = v_message where id = r.id;
    end if;
  end loop;
end;
$$;

-- Igual que antes, más la promoción de lo programado al principio.
create or replace function public.claim_whatsapp_outbox(p_limit integer default 10)
returns table (
  id uuid, organization_id uuid, connection_id uuid, instance_name text, message_id uuid,
  phone_e164 text, type public.message_type, body text, media_path text, media_url text,
  media_mime text, media_name text, attempts integer
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform app.promote_scheduled_messages();

  update public.whatsapp_outbox o set status = 'queued', locked_at = null
  where o.status = 'sending' and o.locked_at < now() - interval '5 minutes';

  with stale as (
    update public.whatsapp_outbox o set status = 'failed', last_error = 'connection_unavailable'
    from public.whatsapp_connections c
    where c.id = o.connection_id and o.status = 'queued' and c.status <> 'connected'
      and o.scheduled_for < now() - interval '1 hour'
    returning o.message_id
  )
  update public.messages m set status = 'failed', error_code = 'connection_unavailable'
  from stale where m.id = stale.message_id;

  return query
    with picked as (
      select o.id from public.whatsapp_outbox o
      join public.whatsapp_connections c on c.id = o.connection_id
      where o.status = 'queued' and o.kind = 'human' and o.scheduled_for <= now()
        and c.status = 'connected' and c.removed_at is null
      order by o.scheduled_for, o.created_at
      limit greatest(p_limit, 0)
      for update of o skip locked
    ), updated as (
      update public.whatsapp_outbox o
      set status = 'sending', locked_at = now(), attempts = o.attempts + 1
      from picked where o.id = picked.id
      returning o.*
    ), marked as (
      update public.messages m set status = 'sending'
      from updated u where m.id = u.message_id
      returning m.*
    )
    select u.id, u.organization_id, u.connection_id, c.instance_name, u.message_id,
           cv.phone_e164, m.type, m.body, m.media_path, m.media_url, m.media_mime, m.media_name, u.attempts
    from updated u
    join marked m on m.id = u.message_id
    join public.whatsapp_connections c on c.id = u.connection_id
    join public.conversations cv on cv.id = u.conversation_id
    order by u.scheduled_for, u.created_at;
end;
$$;

revoke all on function app.scheduled_cancel_on_reply(), app.scheduled_cancel_on_opt_out(), app.promote_scheduled_messages() from public;
revoke all on function
  public.schedule_whatsapp_message(uuid, text, timestamptz, boolean),
  public.cancel_scheduled_message(uuid)
from public, anon, authenticated, service_role;
grant execute on function
  public.schedule_whatsapp_message(uuid, text, timestamptz, boolean),
  public.cancel_scheduled_message(uuid)
to authenticated;
