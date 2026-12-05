-- =============================================================================
-- Primer mensaje automático (F-20, CU-09): avisar al cliente cuando entra una propiedad que coincide
-- con su búsqueda. Cada inmobiliaria lo activa (apagado por defecto). Cumple PRD §6: cola, topes por
-- número, horario en hora de Argentina, solo a quien ya escribió y no pidió la baja, sin duplicados y
-- pausa ante un envío que falla. La salida ocurre dentro de claim_whatsapp_outbox, que el worker ya llama.
-- =============================================================================

-- Horario inicial aprobado el 04/12/2026: lunes a sábado de 9 a 20.
alter table public.platform_settings
  add column wa_auto_weekdays smallint[] not null default '{1,2,3,4,5,6}'
    check (wa_auto_weekdays <@ '{1,2,3,4,5,6,7}'::smallint[]),
  add column public_app_url text not null default 'https://app.inmopanel.seise.com.ar'
    check (public_app_url ~ '^https?://[A-Za-z0-9.:-]+$');
update public.platform_settings set wa_auto_window_start = '09:00', wa_auto_window_end = '20:00'
where wa_auto_window_start is null;

create table public.automation_settings (
  organization_id uuid primary key references public.organizations (id) on delete cascade,
  match_notice_enabled boolean not null default false,
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);

create table public.auto_notices (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  contact_id uuid not null,
  property_id uuid not null,
  conversation_id uuid not null,
  send_after timestamptz not null,
  status text not null default 'scheduled' check (status in ('scheduled', 'queued', 'cancelled')),
  -- by_user, disabled, opt_out, property_unavailable, already_sent, account_not_writable
  status_reason text check (char_length(status_reason) <= 60),
  message_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Un aviso por contacto y propiedad, para siempre (PRD §6, sin duplicados).
  unique (organization_id, contact_id, property_id),
  foreign key (organization_id, contact_id) references public.contacts (organization_id, id) on delete cascade,
  foreign key (organization_id, property_id) references public.properties (organization_id, id) on delete cascade,
  foreign key (organization_id, conversation_id) references public.conversations (organization_id, id) on delete cascade,
  foreign key (organization_id, message_id) references public.messages (organization_id, id) on delete set null (message_id)
);
create index auto_notices_due on public.auto_notices (send_after) where status = 'scheduled';
create index auto_notices_org on public.auto_notices (organization_id, created_at desc);
create trigger auto_notices_set_updated_at before update on public.auto_notices
  for each row execute function app.set_updated_at();
create trigger auto_notices_prevent_key_change before update on public.auto_notices
  for each row execute function app.prevent_tenant_key_change();
create index whatsapp_outbox_automated on public.whatsapp_outbox (connection_id, created_at desc) where kind = 'automated';

alter table public.automation_settings enable row level security;
alter table public.automation_settings force row level security;
alter table public.auto_notices enable row level security;
alter table public.auto_notices force row level security;
revoke all on public.automation_settings, public.auto_notices from anon, authenticated;
grant select on public.automation_settings, public.auto_notices to authenticated;
grant all on public.automation_settings, public.auto_notices to service_role;
create policy automation_settings_select on public.automation_settings for select to authenticated
  using (organization_id in (select app.readable_organization_ids()));
create policy auto_notices_select on public.auto_notices for select to authenticated
  using (organization_id in (select app.readable_organization_ids()));

create function app.plan_includes_automations(p_organization_id uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select p.includes_automations from public.organizations o
    join public.plans p on p.code = o.plan_code
    where o.id = p_organization_id
  ), false);
$$;

create function app.match_notice_active(p_organization_id uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.automation_settings where organization_id = p_organization_id and match_notice_enabled)
    and app.plan_includes_automations(p_organization_id)
    and app.organization_state(p_organization_id) in ('trial', 'active');
$$;

create function app.in_auto_window() returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select extract(isodow from t.local)::smallint = any (s.wa_auto_weekdays)
      and t.local::time >= s.wa_auto_window_start and t.local::time < s.wa_auto_window_end
    from public.platform_settings s
    cross join lateral (select now() at time zone 'America/Argentina/Buenos_Aires' as local) t
    where s.id
  ), false);
$$;

-- Activar o desactivar: solo el dueño. Activar reanuda los números pausados; desactivar cancela lo pendiente.
create function public.set_match_notice(p_organization_id uuid, p_enabled boolean) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not app.can_read(p_organization_id) then
    raise exception using errcode = 'P0002', message = 'organization_not_found';
  end if;
  if not (app.can_write(p_organization_id) and (app.is_owner(p_organization_id) or app.has_support_access(p_organization_id))) then
    raise exception using errcode = '42501', message = 'only_owner_can_configure';
  end if;
  if p_enabled and not app.plan_includes_automations(p_organization_id) then
    raise exception using errcode = 'IG023', message = 'automations_not_in_plan';
  end if;
  insert into public.automation_settings (organization_id, match_notice_enabled, updated_by, updated_at)
  values (p_organization_id, p_enabled, auth.uid(), now())
  on conflict (organization_id) do update
    set match_notice_enabled = excluded.match_notice_enabled, updated_by = excluded.updated_by, updated_at = now();
  if p_enabled then
    update public.whatsapp_connections set automations_paused_at = null, automations_paused_reason = null
    where organization_id = p_organization_id and automations_paused_at is not null;
  else
    update public.auto_notices set status = 'cancelled', status_reason = 'disabled'
    where organization_id = p_organization_id and status = 'scheduled';
  end if;
  perform app.audit('organization', p_organization_id,
    case when p_enabled then 'automation.match_notice_enabled' else 'automation.match_notice_disabled' end,
    'organization', p_organization_id::text);
end;
$$;

create function public.cancel_auto_notice(p_id uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid;
begin
  select organization_id into v_org from public.auto_notices where id = p_id;
  if v_org is null or not app.can_read(v_org) then
    raise exception using errcode = 'P0002', message = 'notice_not_found';
  end if;
  if not app.can_write(v_org) then
    raise exception using errcode = '42501', message = 'account_not_writable';
  end if;
  update public.auto_notices set status = 'cancelled', status_reason = 'by_user' where id = p_id and status = 'scheduled';
  if not found then
    raise exception using errcode = 'IG022', message = 'scheduled_not_pending';
  end if;
end;
$$;

-- Cuando ENTRA una propiedad (se carga disponible, o pasa de borrador o pausada a disponible). Corre
-- después de properties_refresh_matches (los triggers salen en orden alfabético). Guardar una búsqueda
-- no avisa. Se espera 10 minutos: da tiempo a cargar fotos, corregir o cancelar.
create function app.properties_queue_auto_notices() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status <> 'available' or new.merged_into_id is not null
     or (tg_op = 'UPDATE' and old.status not in ('draft', 'paused'))
     or not app.match_notice_active(new.organization_id) then
    return new;
  end if;
  insert into public.auto_notices (organization_id, contact_id, property_id, conversation_id, send_after)
  select distinct on (s.contact_id) new.organization_id, s.contact_id, new.id, c.id, now() + interval '10 minutes'
  from public.match_results m
  join public.client_searches s on s.id = m.search_id and s.organization_id = m.organization_id
  join public.pipeline_stages t on t.id = s.stage_id and t.kind = 'open'
  join public.contacts k on k.id = s.contact_id and not k.do_not_contact and k.merged_into_id is null
  -- Consentimiento: solo a quien ya escribió a la inmobiliaria, por un número que siga en uso.
  join public.conversations c on c.contact_id = k.id and c.organization_id = m.organization_id and c.has_inbound
  join public.whatsapp_connections w on w.id = c.connection_id and w.removed_at is null
  where m.organization_id = new.organization_id and m.property_id = new.id and not m.stale and m.status in ('new', 'seen')
  order by s.contact_id, c.last_message_at desc nulls last
  on conflict (organization_id, contact_id, property_id) do nothing;
  return new;
end;
$$;
create trigger properties_z_auto_notices after insert or update of status on public.properties
  for each row execute function app.properties_queue_auto_notices();

-- Como mucho un aviso por número en cada pasada, dentro del horario y de los topes.
create function app.promote_auto_notices() returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_settings public.platform_settings;
  v_connection record;
  r record;
  v_reason text;
  v_name text;
  v_body text;
  v_message uuid;
begin
  if not app.in_auto_window() then
    return;
  end if;
  select * into v_settings from public.platform_settings where id;

  for v_connection in
    select w.id from public.whatsapp_connections w
    where w.status = 'connected' and w.removed_at is null and w.automations_paused_at is null
      and exists (select 1 from public.auto_notices n join public.conversations c on c.id = n.conversation_id
                  where c.connection_id = w.id and n.status = 'scheduled' and n.send_after <= now())
    for update of w skip locked
  loop
    continue when exists (
      select 1 from public.whatsapp_outbox o
      where o.connection_id = v_connection.id and o.kind = 'automated'
        and (o.status in ('queued', 'sending')
             or o.created_at > now() - make_interval(secs => v_settings.wa_auto_min_interval_seconds))
    );
    continue when (
      select count(*) from public.whatsapp_outbox o
      where o.connection_id = v_connection.id and o.kind = 'automated' and o.status <> 'cancelled'
        and o.created_at > now() - interval '1 hour'
    ) >= v_settings.wa_auto_hourly_limit;
    continue when (
      select count(*) from public.whatsapp_outbox o
      where o.connection_id = v_connection.id and o.kind = 'automated' and o.status <> 'cancelled'
        and (o.created_at at time zone 'America/Argentina/Buenos_Aires')::date
            = (now() at time zone 'America/Argentina/Buenos_Aires')::date
    ) >= v_settings.wa_auto_daily_limit;

    for r in
      select n.*, c.connection_id, k.full_name, k.do_not_contact, p.title, p.slug as property_slug,
             p.status as property_status, p.merged_into_id, g.slug as organization_slug
      from public.auto_notices n
      join public.conversations c on c.id = n.conversation_id
      join public.contacts k on k.id = n.contact_id
      join public.properties p on p.id = n.property_id
      join public.organizations g on g.id = n.organization_id
      where c.connection_id = v_connection.id and n.status = 'scheduled' and n.send_after <= now()
      order by n.send_after, n.created_at
      limit 20
      for update of n skip locked
    loop
      -- Todo se vuelve a comprobar en el momento de salir.
      v_reason := case
        when not app.match_notice_active(r.organization_id) then
          case when app.organization_state(r.organization_id) in ('trial', 'active') then 'disabled' else 'account_not_writable' end
        when r.do_not_contact then 'opt_out'
        when r.property_status <> 'available' or r.merged_into_id is not null then 'property_unavailable'
        when exists (select 1 from public.activities a where a.organization_id = r.organization_id and a.contact_id = r.contact_id
                     and a.kind = 'property_sent' and a.metadata ->> 'property_id' = r.property_id::text) then 'already_sent'
        when not exists (
          select 1 from public.match_results m
          join public.client_searches s on s.id = m.search_id
          join public.pipeline_stages t on t.id = s.stage_id and t.kind = 'open'
          where s.organization_id = r.organization_id and s.contact_id = r.contact_id and m.property_id = r.property_id
            and not m.stale and m.status in ('new', 'seen')) then 'property_unavailable'
      end;
      if v_reason is not null then
        update public.auto_notices set status = 'cancelled', status_reason = v_reason where id = r.id;
        continue;
      end if;

      v_name := split_part(btrim(r.full_name), ' ', 1);
      v_name := case when v_name ~ '^[[:alpha:]]{2,}$' then ' ' || initcap(v_name) else '' end;
      v_body := 'Hola' || v_name || ', encontramos una propiedad que puede llegar a cumplir con tus expectativas. '
        || 'Si estás de acuerdo, podés verla en este link: ' || v_settings.public_app_url || '/p/'
        || r.organization_slug || '/' || r.property_slug
        || E'\n\nSi no querés recibir más avisos, respondé BAJA.';

      insert into public.messages (organization_id, conversation_id, connection_id, direction, kind, type, body, status)
      values (r.organization_id, r.conversation_id, r.connection_id, 'outbound', 'automated', 'text', v_body, 'queued')
      returning id into v_message;
      insert into public.whatsapp_outbox (organization_id, connection_id, conversation_id, message_id, kind, origin, dedupe_key)
      values (r.organization_id, r.connection_id, r.conversation_id, v_message, 'automated', 'property',
              'match:' || r.contact_id::text || ':' || r.property_id::text);
      update public.conversations
      set last_message_at = now(), last_message_preview = app.message_preview('text', v_body)
      where id = r.conversation_id;
      insert into public.activities (organization_id, contact_id, kind, metadata)
      values (r.organization_id, r.contact_id, 'property_sent',
              jsonb_build_object('property_id', r.property_id, 'property_title', r.title,
                                 'conversation_id', r.conversation_id, 'automated', true));
      update public.auto_notices set status = 'queued', message_id = v_message where id = r.id;
      exit;
    end loop;
  end loop;
end;
$$;

-- Un automático que falla después de los reintentos pausa los automáticos de ese número y avisa.
create function app.outbox_pause_automations() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.whatsapp_connections
  set automations_paused_at = now(), automations_paused_reason = left(coalesce(new.last_error, 'send_failed'), 200)
  where id = new.connection_id and automations_paused_at is null;
  if found then
    insert into public.notifications (organization_id, user_id, kind, title, body, link, dedupe_key)
    select new.organization_id, m.user_id, 'whatsapp_disconnected', 'Se pausaron los mensajes automáticos',
           'Un aviso automático no se pudo enviar. Revisá el número y volvé a activarlos.',
           '/panel/automaticos', 'automations_paused:' || new.connection_id::text
    from public.memberships m
    where m.organization_id = new.organization_id and m.status = 'active' and m.role = 'owner'
    on conflict (organization_id, user_id, dedupe_key) do update set read_at = null, created_at = now();
  end if;
  return new;
end;
$$;
create trigger whatsapp_outbox_pause_automations after update of status on public.whatsapp_outbox
  for each row when (new.kind = 'automated' and new.status = 'failed' and old.status <> 'failed')
  execute function app.outbox_pause_automations();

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
  perform app.promote_auto_notices();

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
      where o.status = 'queued' and o.scheduled_for <= now()
        and (o.kind = 'human'
             -- Un reintento automático tampoco sale fuera de horario ni con el número pausado.
             or (o.kind = 'automated' and c.automations_paused_at is null and app.in_auto_window()))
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

revoke all on function
  app.plan_includes_automations(uuid), app.match_notice_active(uuid), app.in_auto_window(),
  app.properties_queue_auto_notices(), app.promote_auto_notices(), app.outbox_pause_automations()
from public;
revoke all on function public.set_match_notice(uuid, boolean), public.cancel_auto_notice(uuid)
from public, anon, authenticated, service_role;
grant execute on function public.set_match_notice(uuid, boolean), public.cancel_auto_notice(uuid) to authenticated;
