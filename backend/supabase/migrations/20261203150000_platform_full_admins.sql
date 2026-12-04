-- =============================================================================
-- Administradores completos del súper panel (ADR 0013, pedido del 03/12/2026).
--
-- Hasta ahora había un único superadministrador principal que hacía cambios e «Ingresar como»; el
-- resto del equipo de plataforma solo miraba. Ahora el principal puede sumar administradores
-- completos que hacen lo mismo que él: cambios en la plataforma, «Ingresar como» y gestión del
-- equipo. El principal sigue siendo único y nadie lo puede quitar ni cambiar de nivel.
--
-- app.is_principal() pasa a significar «puede gestionar la plataforma» (principal o administrador
-- completo): todas las políticas y RPC que ya lo usan quedan habilitadas para los administradores
-- completos sin reescribirlas. El principal de verdad se distingue con la columna is_principal.
-- =============================================================================

alter table public.platform_admins add column can_manage boolean not null default false;

comment on column public.platform_admins.can_manage is
  'Administrador completo: hace lo mismo que el principal (cambios, «Ingresar como», equipo). El principal no necesita esta marca.';

-- Puede gestionar la plataforma: principal o administrador completo.
create or replace function app.is_principal() returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.platform_admins
    where user_id = auth.uid() and (is_principal or can_manage)
  );
$$;

-- Sesión de soporte abierta («Ingresar como») de quien puede gestionar la plataforma (o null).
create or replace function app.support_organization_id() returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select s.organization_id
  from public.support_sessions s
  join public.platform_admins pa on pa.user_id = s.user_id and (pa.is_principal or pa.can_manage)
  where s.user_id = auth.uid() and s.ended_at is null;
$$;

-- Equipo de plataforma, ahora con el nivel de cada uno.
drop function public.platform_team();
create function public.platform_team()
returns table (user_id uuid, email text, full_name text, is_principal boolean, can_manage boolean, created_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not app.is_platform_admin() then
    raise exception using errcode = 'IG004', message = 'platform_only';
  end if;
  return query
  select a.user_id, u.email::text, p.full_name, a.is_principal, (a.is_principal or a.can_manage), a.created_at
  from public.platform_admins a
  join auth.users u on u.id = a.user_id
  left join public.profiles p on p.id = a.user_id
  order by a.is_principal desc, a.can_manage desc, a.created_at;
end;
$$;

-- Alta con nivel: solo ver (por defecto) o administrador completo. Si ya era del equipo, se actualiza
-- el nivel (salvo el del principal, que no cambia).
drop function public.platform_add_admin(uuid);
create function public.platform_add_admin(p_user_id uuid, p_can_manage boolean default false) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not app.is_principal() then
    raise exception using errcode = 'IG004', message = 'platform_only';
  end if;
  insert into public.platform_admins (user_id, can_manage) values (p_user_id, coalesce(p_can_manage, false))
  on conflict (user_id) do update set can_manage = excluded.can_manage
  where not public.platform_admins.is_principal;
  perform app.audit('platform', null, 'platform_admin.added', 'user', p_user_id::text,
    jsonb_build_object('can_manage', coalesce(p_can_manage, false)));
end;
$$;

-- Cambio de nivel de alguien del equipo. El principal no cambia de nivel.
create function public.platform_set_admin_level(p_user_id uuid, p_can_manage boolean) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not app.is_principal() then
    raise exception using errcode = 'IG004', message = 'platform_only';
  end if;
  if exists (select 1 from public.platform_admins where user_id = p_user_id and is_principal) then
    raise exception using errcode = 'IG004', message = 'cannot_change_principal';
  end if;
  update public.platform_admins set can_manage = coalesce(p_can_manage, false) where user_id = p_user_id;
  if not found then
    raise exception using errcode = 'P0002', message = 'platform_admin_not_found';
  end if;
  perform app.audit('platform', null, 'platform_admin.level_changed', 'user', p_user_id::text,
    jsonb_build_object('can_manage', coalesce(p_can_manage, false)));
end;
$$;

revoke all on function public.platform_team() from public, anon;
revoke all on function public.platform_add_admin(uuid, boolean) from public, anon;
revoke all on function public.platform_set_admin_level(uuid, boolean) from public, anon;
grant execute on function public.platform_team(), public.platform_add_admin(uuid, boolean),
  public.platform_set_admin_level(uuid, boolean) to authenticated;
