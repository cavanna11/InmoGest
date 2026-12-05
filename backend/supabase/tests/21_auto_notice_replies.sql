-- Aviso automático de coincidencia (F-20) y respuestas guardadas (F-40).
select no_plan();

select tests.create_user('d2100000-0000-4000-a000-000000000001', 'duena@auto.test');
select tests.create_user('d2100000-0000-4000-a000-000000000002', 'agente@auto.test');
select tests.create_user('d2100000-0000-4000-a000-000000000009', 'intruso@auto.test');
select tests.create_org('d2100000-0000-4000-b000-000000000001', 'auto-uno');
select tests.create_org('d2100000-0000-4000-b000-000000000002', 'auto-inicial', 'initial', now() - interval '1 day', now() + interval '30 days');
select tests.add_member('d2100000-0000-4000-b000-000000000001', 'd2100000-0000-4000-a000-000000000001', 'owner');
select tests.add_member('d2100000-0000-4000-b000-000000000001', 'd2100000-0000-4000-a000-000000000002', 'agent');
select tests.add_member('d2100000-0000-4000-b000-000000000002', 'd2100000-0000-4000-a000-000000000009', 'owner');
insert into public.pipeline_stages (organization_id, name, position, kind) values
  ('d2100000-0000-4000-b000-000000000001', 'Nuevo', 0, 'open');
-- El test no depende del día ni de la hora en que corre.
update public.platform_settings set wa_auto_weekdays = '{1,2,3,4,5,6,7}', wa_auto_window_start = '00:00', wa_auto_window_end = '23:59:59.999';

create temp table ids (name text primary key, id uuid) on commit drop;
grant all on ids to authenticated, service_role;

create function pg_temp.prop(p_name text) returns void language sql as $$
  with p as (
    insert into public.properties (organization_id, title, operation, property_type, status, price, currency)
    values ('d2100000-0000-4000-b000-000000000001', p_name, 'sale', 'apartment', 'available', 90000, 'USD') returning id
  ) insert into ids select p_name, id from p;
$$;

select tests.authenticate_as('d2100000-0000-4000-a000-000000000001');
insert into ids select 'conn', id from public.create_whatsapp_connection('d2100000-0000-4000-b000-000000000001', repeat('e', 64), true);
select tests.authenticate_as_service();
select public.whatsapp_set_connection_state((select id from ids where name = 'conn'), 'connected', '+5491100007777');
select public.whatsapp_ingest_message((select id from ids where name = 'conn'), 'a1', '+5491155554444', 'dora prueba', false, 'text', 'Busco', null, null, now());

select tests.authenticate_as('d2100000-0000-4000-a000-000000000001');
insert into ids select 'dora', contact_id from public.conversations where phone_e164 = '+5491155554444';
select public.save_client_search('d2100000-0000-4000-b000-000000000001', null, (select id from ids where name = 'dora'),
  'sale', array['apartment']::public.property_type[], null, 100000, 'USD', null, null, null, '{}', '{}', '', null, '{}');

select pg_temp.prop('apagado');
select is((select count(*)::int from public.auto_notices), 0, 'apagado por defecto: no avisa');

select tests.authenticate_as('d2100000-0000-4000-a000-000000000002');
select is(tests.error_of($$ select public.set_match_notice('d2100000-0000-4000-b000-000000000001', true) $$) ->> 'sqlstate', '42501', 'un agente no lo activa');
select tests.authenticate_as('d2100000-0000-4000-a000-000000000009');
select is(tests.error_of($$ select public.set_match_notice('d2100000-0000-4000-b000-000000000002', true) $$) ->> 'sqlstate', 'IG023', 'el plan Inicial no lo activa');
select is(tests.error_of($$ select public.set_match_notice('d2100000-0000-4000-b000-000000000001', true) $$) ->> 'sqlstate', 'P0002', 'otra inmobiliaria tampoco');

select tests.authenticate_as('d2100000-0000-4000-a000-000000000001');
select public.set_match_notice('d2100000-0000-4000-b000-000000000001', true);
select pg_temp.prop('nueva');
select is((select count(*)::int from public.auto_notices where status = 'scheduled'), 1, 'una propiedad que entra programa el aviso');

select tests.authenticate_as_service();
select is((select count(*)::int from public.claim_whatsapp_outbox(20)), 0, 'espera 10 minutos');
select tests.clear_authentication();
update public.auto_notices set send_after = now() - interval '1 minute';
update public.platform_settings set wa_auto_weekdays = '{}';
select tests.authenticate_as_service();
select is((select count(*)::int from public.claim_whatsapp_outbox(20)), 0, 'fuera de horario no sale');
select tests.clear_authentication();
update public.platform_settings set wa_auto_weekdays = '{1,2,3,4,5,6,7}';
select tests.authenticate_as_service();
create temp table claimed on commit drop as select * from public.claim_whatsapp_outbox(20);
select is((select count(*)::int from claimed), 1, 'en horario sale');
select ok((select body from claimed) like 'Hola Dora, encontramos una propiedad que puede llegar a cumplir con tus expectativas.%/p/auto-uno/%respondé BAJA.', 'texto con nombre, link y baja');
select is((select kind::text from public.messages where id = (select message_id from claimed)), 'automated', 'queda marcado como automático');
select is((select status::text from public.match_results where property_id = (select id from ids where name = 'nueva')), 'sent', 'la coincidencia queda enviada');

-- Pausa ante un fallo definitivo
select tests.clear_authentication();
update public.whatsapp_outbox set status = 'failed', last_error = 'boom' where kind = 'automated';
select isnt((select automations_paused_at from public.whatsapp_connections where id = (select id from ids where name = 'conn')), null, 'un fallo pausa el número');

select tests.authenticate_as('d2100000-0000-4000-a000-000000000001');
select public.set_match_notice('d2100000-0000-4000-b000-000000000001', true);
select is((select automations_paused_at from public.whatsapp_connections where id = (select id from ids where name = 'conn')), null, 'reactivar lo reanuda');

-- Tope por hora y baja
select pg_temp.prop('tope');
select tests.clear_authentication();
update public.auto_notices set send_after = now() - interval '1 minute' where status = 'scheduled';
update public.platform_settings set wa_auto_hourly_limit = 1, wa_auto_min_interval_seconds = 0;
select tests.authenticate_as_service();
select is((select count(*)::int from public.claim_whatsapp_outbox(20)), 0, 'respeta el tope por hora');
select tests.clear_authentication();
update public.platform_settings set wa_auto_hourly_limit = 10;
select tests.authenticate_as_service();
select public.whatsapp_ingest_message((select id from ids where name = 'conn'), 'a2', '+5491155554444', 'dora prueba', false, 'text', 'BAJA', null, null, now());
select is((select count(*)::int from public.claim_whatsapp_outbox(20)), 0, 'con baja no sale');
select is((select status_reason from public.auto_notices where property_id = (select id from ids where name = 'tope')), 'opt_out', 'queda el motivo');

-- Desactivar cancela lo pendiente
select tests.clear_authentication();
update public.contacts set do_not_contact = false where id = (select id from ids where name = 'dora');
select tests.authenticate_as('d2100000-0000-4000-a000-000000000001');
select pg_temp.prop('pendiente');
select public.set_match_notice('d2100000-0000-4000-b000-000000000001', false);
select is((select status_reason from public.auto_notices where property_id = (select id from ids where name = 'pendiente')), 'disabled', 'desactivar cancela');

-- Respuestas guardadas
select tests.authenticate_as('d2100000-0000-4000-a000-000000000002');
insert into public.saved_replies (organization_id, title, body) values ('d2100000-0000-4000-b000-000000000001', 'Horario', 'Atendemos de 9 a 18');
select is(tests.affected($$ update public.saved_replies set body = 'De 9 a 19' $$), 1::bigint, 'un agente crea y edita');
select is(tests.affected($$ delete from public.saved_replies $$), 0::bigint, 'pero no borra');
select tests.authenticate_as('d2100000-0000-4000-a000-000000000009');
select is((select count(*)::int from public.saved_replies) + (select count(*)::int from public.auto_notices), 0, 'otra inmobiliaria no ve nada');
select tests.authenticate_as('d2100000-0000-4000-a000-000000000001');
select is(tests.affected($$ delete from public.saved_replies $$), 1::bigint, 'la dueña borra');
select tests.clear_authentication();
select * from finish();
