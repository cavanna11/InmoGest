-- =============================================================================
-- Bandeja de equipo, etapa 1 (F-38, ADR 0014): estado de la conversación, desde cuándo espera
-- respuesta, datos del último mensaje para la lista, vistas y contadores.
-- El estado lo mantienen triggers sobre messages: vale para el webhook, el panel y lo enviado desde
-- el teléfono. Solo agrega columnas y funciones: el código anterior sigue funcionando.
-- =============================================================================

create type public.conversation_status as enum ('open', 'pending', 'resolved');

alter table public.conversations
  add column status public.conversation_status not null default 'open',
  add column resolved_at timestamptz,
  add column resolved_by uuid references auth.users (id) on delete set null,
  add column last_inbound_at timestamptz,
  -- Primer mensaje del cliente que quedó sin respuesta; null si no espera nada.
  add column awaiting_reply_since timestamptz,
  add column last_message_direction public.message_direction,
  add column last_message_type public.message_type,
  add column last_message_status public.message_status;

create index conversations_org_status on public.conversations (organization_id, status, last_message_at desc nulls last);
create index conversations_org_waiting on public.conversations (organization_id, awaiting_reply_since)
  where awaiting_reply_since is not null;
create index messages_body_search on public.messages using gin (body extensions.gin_trgm_ops);

-- Primer entrante posterior a la última respuesta humana que no falló.
create function app.conversation_waiting_since(p_conversation_id uuid) returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select min(coalesce(m.sent_at, m.created_at))
  from public.messages m
  where m.conversation_id = p_conversation_id and m.direction = 'inbound'
    and m.created_at > coalesce((
      select max(o.created_at) from public.messages o
      where o.conversation_id = p_conversation_id and o.direction = 'outbound' and o.kind = 'human'
        and o.status not in ('failed', 'cancelled')
    ), '-infinity'::timestamptz);
$$;

create function app.messages_track_conversation() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_at timestamptz := coalesce(new.sent_at, new.created_at);
begin
  if new.direction = 'inbound' then
    update public.conversations set
      last_inbound_at = greatest(coalesce(last_inbound_at, v_at), v_at),
      -- Al reabrirse, la espera arranca en este mensaje.
      awaiting_reply_since = case when status = 'resolved' then v_at else coalesce(awaiting_reply_since, v_at) end,
      status = case when status = 'resolved' then 'open'::public.conversation_status else status end,
      resolved_at = null, resolved_by = null,
      last_message_direction = new.direction, last_message_type = new.type, last_message_status = new.status
    where id = new.conversation_id;
  else
    update public.conversations set
      awaiting_reply_since = case
        when new.kind = 'human' and new.status not in ('failed', 'cancelled') then null
        else awaiting_reply_since end,
      -- Responder desde el panel reabre; lo escrito desde el teléfono no cambia el estado.
      status = case when status = 'resolved' and new.author_user_id is not null then 'open'::public.conversation_status else status end,
      resolved_at = case when new.author_user_id is not null then null else resolved_at end,
      resolved_by = case when new.author_user_id is not null then null else resolved_by end,
      last_message_direction = new.direction, last_message_type = new.type, last_message_status = new.status
    where id = new.conversation_id;
  end if;
  return new;
end;
$$;

create trigger messages_track_conversation after insert on public.messages
  for each row execute function app.messages_track_conversation();

-- Cambios de estado de un saliente: actualiza la tilde de la lista y, si falló, la conversación
-- vuelve a quedar sin responder.
create function app.messages_track_status() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status is not distinct from old.status or new.direction <> 'outbound' then
    return new;
  end if;
  update public.conversations c set last_message_status = new.status
  where c.id = new.conversation_id
    and not exists (select 1 from public.messages m where m.conversation_id = c.id and m.created_at > new.created_at);
  if new.status in ('failed', 'cancelled') then
    update public.conversations set awaiting_reply_since = app.conversation_waiting_since(new.conversation_id)
    where id = new.conversation_id and status <> 'resolved';
  end if;
  return new;
end;
$$;

create trigger messages_track_status after update of status on public.messages
  for each row execute function app.messages_track_status();

-- Datos de lo que ya estaba guardado.
update public.conversations c set
  last_inbound_at = (select max(coalesce(m.sent_at, m.created_at)) from public.messages m
                     where m.conversation_id = c.id and m.direction = 'inbound'),
  awaiting_reply_since = app.conversation_waiting_since(c.id),
  last_message_direction = l.direction,
  last_message_type = l.type,
  last_message_status = l.status
from (
  select distinct on (conversation_id) conversation_id, direction, type, status
  from public.messages order by conversation_id, created_at desc
) l
where l.conversation_id = c.id;

-- Resolver, marcar pendiente o reabrir. Cualquier miembro (la asignación no es un permiso, PRD §6).
create function public.set_conversation_status(p_conversation_id uuid, p_status public.conversation_status)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid;
begin
  select organization_id into v_org from public.conversations where id = p_conversation_id;
  if v_org is null or not app.can_read(v_org) then
    raise exception using errcode = 'P0002', message = 'conversation_not_found';
  end if;
  if not app.can_write(v_org) then
    raise exception using errcode = '42501', message = 'account_not_writable';
  end if;
  update public.conversations set
    status = p_status,
    resolved_at = case when p_status = 'resolved' then now() end,
    resolved_by = case when p_status = 'resolved' then auth.uid() end,
    unread_count = case when p_status = 'resolved' then 0 else unread_count end,
    awaiting_reply_since = case
      when p_status = 'resolved' then null
      when status = 'resolved' then app.conversation_waiting_since(p_conversation_id)
      else awaiting_reply_since end
  where id = p_conversation_id;
end;
$$;

-- Una conversación está en la vista pedida. "Todos" y las demás excluyen lo resuelto.
create function app.conversation_in_view(p_conversation public.conversations, p_view text) returns boolean
language sql
stable
set search_path = ''
as $$
  select case p_view
    when 'resolved' then p_conversation.status = 'resolved'
    else p_conversation.status <> 'resolved' and case p_view
      when 'all' then true
      when 'mine' then p_conversation.assigned_user_id = auth.uid()
      when 'pending' then p_conversation.status = 'pending'
      when 'unread' then p_conversation.unread_count > 0
      when 'unanswered' then p_conversation.awaiting_reply_since is not null
      when 'waiting' then p_conversation.awaiting_reply_since is not null
      when 'assigned' then p_conversation.assigned_user_id is not null
      when 'unassigned' then p_conversation.assigned_user_id is null
      else false
    end
  end;
$$;

-- Lista de una vista, con búsqueda por nombre, teléfono o texto. SECURITY INVOKER: manda la RLS.
create function public.inbox_conversations(
  p_organization_id uuid,
  p_view text default 'all',
  p_search text default '',
  p_limit integer default 200
) returns table (
  id uuid, phone_e164 text, contact_id uuid, contact_name text, do_not_contact boolean,
  assigned_user_id uuid, status public.conversation_status, unread_count integer,
  last_message_at timestamptz, last_message_preview text, last_message_direction public.message_direction,
  last_message_type public.message_type, last_message_status public.message_status,
  awaiting_reply_since timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $$
  with term as (
    select nullif(btrim(left(coalesce(p_search, ''), 80)), '') as raw
  ), pattern as (
    select raw,
           '%' || replace(replace(replace(raw, '\', '\\'), '%', '\%'), '_', '\_') || '%' as like_text,
           nullif(regexp_replace(coalesce(raw, ''), '[^0-9]', '', 'g'), '') as digits
    from term
  )
  select c.id, c.phone_e164, c.contact_id, k.full_name, k.do_not_contact, c.assigned_user_id, c.status,
         c.unread_count, c.last_message_at, c.last_message_preview, c.last_message_direction,
         c.last_message_type, c.last_message_status, c.awaiting_reply_since
  from public.conversations c
  join public.contacts k on k.id = c.contact_id and k.organization_id = c.organization_id
  cross join pattern p
  where c.organization_id = p_organization_id
    and app.conversation_in_view(c, p_view)
    and (
      p.raw is null
      or k.full_name ilike p.like_text
      or (length(p.digits) >= 3 and c.phone_e164 like '%' || p.digits || '%')
      or (length(p.raw) >= 3 and exists (
            select 1 from public.messages m
            where m.conversation_id = c.id and m.organization_id = c.organization_id and m.body ilike p.like_text))
    )
  order by
    case when p_view = 'waiting' then c.awaiting_reply_since end asc nulls last,
    c.last_message_at desc nulls last
  limit least(greatest(coalesce(p_limit, 200), 1), 500);
$$;

create function public.inbox_counts(p_organization_id uuid) returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'all', count(*) filter (where app.conversation_in_view(c, 'all')),
    'mine', count(*) filter (where app.conversation_in_view(c, 'mine')),
    'pending', count(*) filter (where app.conversation_in_view(c, 'pending')),
    'unread', count(*) filter (where app.conversation_in_view(c, 'unread')),
    'unanswered', count(*) filter (where app.conversation_in_view(c, 'unanswered')),
    'waiting', count(*) filter (where app.conversation_in_view(c, 'waiting')),
    'assigned', count(*) filter (where app.conversation_in_view(c, 'assigned')),
    'unassigned', count(*) filter (where app.conversation_in_view(c, 'unassigned')),
    'resolved', count(*) filter (where app.conversation_in_view(c, 'resolved'))
  )
  from public.conversations c
  where c.organization_id = p_organization_id;
$$;

revoke all on function
  app.conversation_waiting_since(uuid), app.messages_track_conversation(), app.messages_track_status(),
  app.conversation_in_view(public.conversations, text)
from public;
grant execute on function app.conversation_in_view(public.conversations, text) to authenticated;

revoke all on function
  public.set_conversation_status(uuid, public.conversation_status),
  public.inbox_conversations(uuid, text, text, integer),
  public.inbox_counts(uuid)
from public, anon, authenticated, service_role;
grant execute on function
  public.set_conversation_status(uuid, public.conversation_status),
  public.inbox_conversations(uuid, text, text, integer),
  public.inbox_counts(uuid)
to authenticated;
