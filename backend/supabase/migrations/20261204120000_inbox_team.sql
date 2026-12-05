-- =============================================================================
-- Bandeja de equipo, etapas 2 y 4 (F-39, F-41, F-42; ADR 0014): etiquetas, carpetas y notas internas;
-- coincidencias pendientes de envío en la lista; la coincidencia queda marcada al enviar la ficha.
-- Solo agrega: el código ya publicado sigue funcionando.
-- =============================================================================

create table public.conversation_tags (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 30),
  color text not null default 'blue' check (color in ('blue', 'green', 'orange', 'red', 'violet', 'gray')),
  created_at timestamptz not null default now(),
  unique (organization_id, id)
);
create unique index conversation_tags_name on public.conversation_tags (organization_id, lower(btrim(name)));

create table public.conversation_tag_links (
  organization_id uuid not null references public.organizations (id) on delete cascade,
  conversation_id uuid not null,
  tag_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (conversation_id, tag_id),
  foreign key (organization_id, conversation_id) references public.conversations (organization_id, id) on delete cascade,
  foreign key (organization_id, tag_id) references public.conversation_tags (organization_id, id) on delete cascade
);
create index conversation_tag_links_tag on public.conversation_tag_links (organization_id, tag_id);

create table public.conversation_folders (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  created_at timestamptz not null default now(),
  unique (organization_id, id)
);
create unique index conversation_folders_name on public.conversation_folders (organization_id, lower(btrim(name)));

alter table public.conversations
  add column folder_id uuid,
  add foreign key (organization_id, folder_id)
    references public.conversation_folders (organization_id, id) on delete set null (folder_id);
create index conversations_org_folder on public.conversations (organization_id, folder_id) where folder_id is not null;

-- Notas del equipo. Tabla aparte de messages: no hay camino por el que lleguen a la cola de envío.
create table public.conversation_notes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  conversation_id uuid not null,
  author_id uuid default auth.uid() references auth.users (id) on delete set null,
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (organization_id, conversation_id) references public.conversations (organization_id, id) on delete cascade
);
create index conversation_notes_conversation on public.conversation_notes (conversation_id, created_at);
create trigger conversation_notes_set_updated_at before update on public.conversation_notes
  for each row execute function app.set_updated_at();
create trigger conversation_notes_prevent_key_change before update on public.conversation_notes
  for each row execute function app.prevent_tenant_key_change();

alter table public.conversation_tags enable row level security;
alter table public.conversation_tags force row level security;
alter table public.conversation_tag_links enable row level security;
alter table public.conversation_tag_links force row level security;
alter table public.conversation_folders enable row level security;
alter table public.conversation_folders force row level security;
alter table public.conversation_notes enable row level security;
alter table public.conversation_notes force row level security;

revoke all on public.conversation_tags, public.conversation_tag_links, public.conversation_folders,
  public.conversation_notes from anon, authenticated;
grant select, delete on public.conversation_tags, public.conversation_tag_links, public.conversation_folders,
  public.conversation_notes to authenticated;
grant insert (organization_id, name, color) on public.conversation_tags to authenticated;
grant insert (organization_id, conversation_id, tag_id) on public.conversation_tag_links to authenticated;
grant insert (organization_id, name) on public.conversation_folders to authenticated;
grant insert (organization_id, conversation_id, body) on public.conversation_notes to authenticated;
grant update (body) on public.conversation_notes to authenticated;
grant all on public.conversation_tags, public.conversation_tag_links, public.conversation_folders,
  public.conversation_notes to service_role;

create policy conversation_tags_select on public.conversation_tags for select to authenticated
  using (organization_id in (select app.readable_organization_ids()));
create policy conversation_tags_insert on public.conversation_tags for insert to authenticated
  with check (app.can_write(organization_id));
create policy conversation_tags_delete on public.conversation_tags for delete to authenticated
  using (app.can_write(organization_id) and (app.is_owner(organization_id) or app.has_support_access(organization_id)));

create policy conversation_tag_links_select on public.conversation_tag_links for select to authenticated
  using (organization_id in (select app.readable_organization_ids()));
create policy conversation_tag_links_insert on public.conversation_tag_links for insert to authenticated
  with check (app.can_write(organization_id));
create policy conversation_tag_links_delete on public.conversation_tag_links for delete to authenticated
  using (app.can_write(organization_id));

create policy conversation_folders_select on public.conversation_folders for select to authenticated
  using (organization_id in (select app.readable_organization_ids()));
create policy conversation_folders_insert on public.conversation_folders for insert to authenticated
  with check (app.can_write(organization_id));
create policy conversation_folders_delete on public.conversation_folders for delete to authenticated
  using (app.can_write(organization_id) and (app.is_owner(organization_id) or app.has_support_access(organization_id)));

create policy conversation_notes_select on public.conversation_notes for select to authenticated
  using (organization_id in (select app.readable_organization_ids()));
create policy conversation_notes_insert on public.conversation_notes for insert to authenticated
  with check (app.can_write(organization_id) and author_id = auth.uid());
create policy conversation_notes_update on public.conversation_notes for update to authenticated
  using (app.can_write(organization_id)
         and (author_id = auth.uid() or app.is_owner(organization_id) or app.has_support_access(organization_id)))
  with check (app.can_write(organization_id));
create policy conversation_notes_delete on public.conversation_notes for delete to authenticated
  using (app.can_write(organization_id)
         and (author_id = auth.uid() or app.is_owner(organization_id) or app.has_support_access(organization_id)));

-- Una conversación está en una sola carpeta (null = ninguna).
create function public.set_conversation_folder(p_conversation_id uuid, p_folder_id uuid default null)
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
  if p_folder_id is not null and not exists (
    select 1 from public.conversation_folders where id = p_folder_id and organization_id = v_org
  ) then
    raise exception using errcode = 'P0002', message = 'folder_not_found';
  end if;
  update public.conversations set folder_id = p_folder_id where id = p_conversation_id;
end;
$$;

-- Propiedades que le sirven a un contacto y todavía no se le mandaron ni se descartaron.
create function app.contact_pending_matches(p_organization_id uuid, p_contact_id uuid) returns integer
language sql
stable
security invoker
set search_path = ''
as $$
  select count(distinct m.property_id)::integer
  from public.client_searches s
  join public.pipeline_stages t on t.id = s.stage_id and t.organization_id = s.organization_id and t.kind = 'open'
  join public.match_results m on m.search_id = s.id and m.organization_id = s.organization_id
    and not m.stale and m.status in ('new', 'seen')
  join public.properties p on p.id = m.property_id and p.organization_id = m.organization_id
    and p.status in ('available', 'reserved') and p.merged_into_id is null
  where s.organization_id = p_organization_id and s.contact_id = p_contact_id;
$$;

-- Al enviar una ficha (desde donde sea), las coincidencias de ese contacto con esa propiedad quedan
-- como enviadas: no se vuelven a sugerir.
create function app.activities_mark_match_sent() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.match_results m set status = 'sent'
  from public.client_searches s
  where s.id = m.search_id and s.organization_id = m.organization_id
    and m.organization_id = new.organization_id and s.contact_id = new.contact_id
    and m.property_id = (new.metadata ->> 'property_id')::uuid and m.status <> 'sent';
  return new;
end;
$$;
create trigger activities_mark_match_sent after insert on public.activities
  for each row when (new.kind = 'property_sent') execute function app.activities_mark_match_sent();

update public.match_results m set status = 'sent'
from public.client_searches s
join public.activities a on a.organization_id = s.organization_id and a.contact_id = s.contact_id and a.kind = 'property_sent'
where s.id = m.search_id and s.organization_id = m.organization_id
  and m.property_id::text = a.metadata ->> 'property_id' and m.status <> 'sent';

-- Abrir solo escribe si cambia algo: sin esto cada apertura disparaba un refresco de toda la bandeja.
create or replace function public.open_whatsapp_conversation(p_conversation_id uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_conversation public.conversations;
  v_is_member boolean;
begin
  select * into v_conversation from public.conversations where id = p_conversation_id;
  if v_conversation.id is null or not app.can_read(v_conversation.organization_id) then
    raise exception using errcode = 'P0002', message = 'conversation_not_found';
  end if;
  v_is_member := exists (
    select 1 from public.memberships
    where organization_id = v_conversation.organization_id and user_id = auth.uid() and status = 'active'
  );
  if not app.can_write(v_conversation.organization_id) or not v_is_member then
    return;
  end if;

  update public.conversations set
    unread_count = 0,
    assigned_user_id = coalesce(assigned_user_id, auth.uid()),
    assigned_at = case when assigned_user_id is null then now() else assigned_at end
  where id = p_conversation_id and (unread_count > 0 or assigned_user_id is null);
end;
$$;

-- Lista y contadores: se suman la vista "Para enviar", el filtro por etiqueta y carpeta, y en cada
-- fila sus etiquetas y cuántas propiedades hay para mandarle.
create or replace function app.conversation_in_view(p_conversation public.conversations, p_view text) returns boolean
language sql
stable
set search_path = ''
as $$
  select case p_view
    when 'resolved' then p_conversation.status = 'resolved'
    else p_conversation.status <> 'resolved' and case p_view
      when 'all' then true
      when 'mine' then p_conversation.assigned_user_id = auth.uid()
      when 'matches' then app.contact_pending_matches(p_conversation.organization_id, p_conversation.contact_id) > 0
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

drop function public.inbox_conversations(uuid, text, text, integer);
create function public.inbox_conversations(
  p_organization_id uuid,
  p_view text default 'all',
  p_search text default '',
  p_limit integer default 200,
  p_tag_id uuid default null,
  p_folder_id uuid default null
) returns table (
  id uuid, phone_e164 text, contact_id uuid, contact_name text, do_not_contact boolean,
  assigned_user_id uuid, status public.conversation_status, unread_count integer,
  last_message_at timestamptz, last_message_preview text, last_message_direction public.message_direction,
  last_message_type public.message_type, last_message_status public.message_status,
  awaiting_reply_since timestamptz, folder_id uuid, tag_ids uuid[], pending_matches integer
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
  ), found as (
    select c.id, c.phone_e164, c.contact_id, k.full_name, k.do_not_contact, c.assigned_user_id, c.status,
           c.unread_count, c.last_message_at, c.last_message_preview, c.last_message_direction,
           c.last_message_type, c.last_message_status, c.awaiting_reply_since, c.folder_id, c.organization_id
    from public.conversations c
    join public.contacts k on k.id = c.contact_id and k.organization_id = c.organization_id
    cross join pattern p
    where c.organization_id = p_organization_id
      and app.conversation_in_view(c, p_view)
      and (p_folder_id is null or c.folder_id = p_folder_id)
      and (p_tag_id is null or exists (
            select 1 from public.conversation_tag_links l where l.conversation_id = c.id and l.tag_id = p_tag_id))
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
    limit least(greatest(coalesce(p_limit, 200), 1), 500)
  )
  select f.id, f.phone_e164, f.contact_id, f.full_name, f.do_not_contact, f.assigned_user_id, f.status,
         f.unread_count, f.last_message_at, f.last_message_preview, f.last_message_direction,
         f.last_message_type, f.last_message_status, f.awaiting_reply_since, f.folder_id,
         array(select l.tag_id from public.conversation_tag_links l where l.conversation_id = f.id order by l.created_at),
         app.contact_pending_matches(f.organization_id, f.contact_id)
  from found f
  order by
    case when p_view = 'waiting' then f.awaiting_reply_since end asc nulls last,
    f.last_message_at desc nulls last;
$$;

create or replace function public.inbox_counts(p_organization_id uuid) returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'all', count(*) filter (where app.conversation_in_view(c, 'all')),
    'mine', count(*) filter (where app.conversation_in_view(c, 'mine')),
    'matches', count(*) filter (where app.conversation_in_view(c, 'matches')),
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

revoke all on function app.contact_pending_matches(uuid, uuid), app.activities_mark_match_sent() from public;
grant execute on function app.contact_pending_matches(uuid, uuid) to authenticated;
revoke all on function
  public.set_conversation_folder(uuid, uuid),
  public.inbox_conversations(uuid, text, text, integer, uuid, uuid)
from public, anon, authenticated, service_role;
grant execute on function
  public.set_conversation_folder(uuid, uuid),
  public.inbox_conversations(uuid, text, text, integer, uuid, uuid)
to authenticated;
