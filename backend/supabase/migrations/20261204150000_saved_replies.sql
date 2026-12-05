-- =============================================================================
-- Respuestas guardadas del equipo (F-40): se insertan escribiendo "/" en el cuadro de mensaje.
-- =============================================================================

create table public.saved_replies (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 40),
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index saved_replies_title on public.saved_replies (organization_id, lower(btrim(title)));
create trigger saved_replies_set_updated_at before update on public.saved_replies
  for each row execute function app.set_updated_at();
create trigger saved_replies_prevent_key_change before update on public.saved_replies
  for each row execute function app.prevent_tenant_key_change();

alter table public.saved_replies enable row level security;
alter table public.saved_replies force row level security;
revoke all on public.saved_replies from anon, authenticated;
grant select, delete on public.saved_replies to authenticated;
grant insert (organization_id, title, body) on public.saved_replies to authenticated;
grant update (title, body) on public.saved_replies to authenticated;
grant all on public.saved_replies to service_role;

create policy saved_replies_select on public.saved_replies for select to authenticated
  using (organization_id in (select app.readable_organization_ids()));
create policy saved_replies_insert on public.saved_replies for insert to authenticated
  with check (app.can_write(organization_id));
create policy saved_replies_update on public.saved_replies for update to authenticated
  using (app.can_write(organization_id)) with check (app.can_write(organization_id));
create policy saved_replies_delete on public.saved_replies for delete to authenticated
  using (app.can_write(organization_id) and (app.is_owner(organization_id) or app.has_support_access(organization_id)));
