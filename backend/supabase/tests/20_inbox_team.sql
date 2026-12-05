-- Bandeja de equipo (F-39, F-40, F-41): etiquetas, carpetas, notas, coincidencias para enviar y programados.
select no_plan();

select tests.create_user('c2000000-0000-4000-a000-000000000001', 'duena@equipo.test');
select tests.create_user('c2000000-0000-4000-a000-000000000002', 'agente@equipo.test');
select tests.create_user('c2000000-0000-4000-a000-000000000009', 'intruso@equipo.test');
select tests.create_org('c2000000-0000-4000-b000-000000000001', 'equipo-uno');
select tests.create_org('c2000000-0000-4000-b000-000000000002', 'equipo-dos');
select tests.add_member('c2000000-0000-4000-b000-000000000001', 'c2000000-0000-4000-a000-000000000001', 'owner');
select tests.add_member('c2000000-0000-4000-b000-000000000001', 'c2000000-0000-4000-a000-000000000002', 'agent');
select tests.add_member('c2000000-0000-4000-b000-000000000002', 'c2000000-0000-4000-a000-000000000009', 'owner');
insert into public.pipeline_stages (organization_id, name, position, kind) values
  ('c2000000-0000-4000-b000-000000000001', 'Nuevo', 0, 'open');

create temp table ids (name text primary key, id uuid) on commit drop;
grant all on ids to authenticated, service_role;

select tests.authenticate_as('c2000000-0000-4000-a000-000000000001');
insert into ids select 'conn', id from public.create_whatsapp_connection('c2000000-0000-4000-b000-000000000001', repeat('d', 64), true);
select tests.authenticate_as_service();
select public.whatsapp_set_connection_state((select id from ids where name = 'conn'), 'connected', '+5491100008888');
select public.whatsapp_ingest_message((select id from ids where name = 'conn'), 'e1', '+5491155553333', 'Carla Prueba', false, 'text', 'Busco depto', null, null, now() - interval '1 hour');

select tests.authenticate_as('c2000000-0000-4000-a000-000000000002');
insert into ids select 'chat', id from public.conversations where phone_e164 = '+5491155553333';
insert into ids select 'carla', contact_id from public.conversations where id = (select id from ids where name = 'chat');

-- Etiquetas y carpetas
insert into public.conversation_tags (organization_id, name, color) values ('c2000000-0000-4000-b000-000000000001', 'Urgente', 'red');
insert into ids select 'tag', id from public.conversation_tags where name = 'Urgente';
select is(tests.error_of($$ insert into public.conversation_tags (organization_id, name) values ('c2000000-0000-4000-b000-000000000001', ' urgente ') $$) ->> 'sqlstate',
  '23505', 'no se repite el nombre de una etiqueta');
insert into public.conversation_tag_links (organization_id, conversation_id, tag_id)
  values ('c2000000-0000-4000-b000-000000000001', (select id from ids where name = 'chat'), (select id from ids where name = 'tag'));
select is((select count(*)::int from public.inbox_conversations('c2000000-0000-4000-b000-000000000001', 'all', '', 200, (select id from ids where name = 'tag'))), 1, 'filtra por etiqueta');
select is((select cardinality(tag_ids) from public.inbox_conversations('c2000000-0000-4000-b000-000000000001')), 1, 'la lista trae las etiquetas');
select is(tests.affected($$ delete from public.conversation_tags $$), 0::bigint, 'un agente no borra etiquetas');

insert into public.conversation_folders (organization_id, name) values ('c2000000-0000-4000-b000-000000000001', 'Alquileres');
insert into ids select 'folder', id from public.conversation_folders;
select public.set_conversation_folder((select id from ids where name = 'chat'), (select id from ids where name = 'folder'));
select is((select count(*)::int from public.inbox_conversations('c2000000-0000-4000-b000-000000000001', 'all', '', 200, null, (select id from ids where name = 'folder'))), 1, 'filtra por carpeta');

-- Notas: no son mensajes
insert into public.conversation_notes (organization_id, conversation_id, body)
  values ('c2000000-0000-4000-b000-000000000001', (select id from ids where name = 'chat'), 'Tiene garantía propietaria');
select is((select author_id from public.conversation_notes), 'c2000000-0000-4000-a000-000000000002'::uuid, 'la nota queda a nombre de quien la escribe');
select is((select count(*)::int from public.messages where conversation_id = (select id from ids where name = 'chat')), 1, 'una nota no agrega mensajes');

-- Coincidencias para enviar
select public.save_client_search('c2000000-0000-4000-b000-000000000001', null, (select id from ids where name = 'carla'),
  'sale', array['apartment']::public.property_type[], null, 100000, 'USD', null, null, null, '{}', '{}', '', null, '{}');
with p as (
  insert into public.properties (organization_id, title, operation, property_type, status, price, currency)
  values ('c2000000-0000-4000-b000-000000000001', 'Depto prueba', 'sale', 'apartment', 'available', 90000, 'USD') returning id
) insert into ids select 'prop', id from p;
select is((select pending_matches from public.inbox_conversations('c2000000-0000-4000-b000-000000000001')), 1, 'la lista cuenta lo que hay para enviar');
select is((public.inbox_counts('c2000000-0000-4000-b000-000000000001') ->> 'matches')::int, 1, 'vista Para enviar');
select public.send_property_whatsapp((select id from ids where name = 'chat'), (select id from ids where name = 'prop'), 'Mirá esta');
select is((select status::text from public.match_results where property_id = (select id from ids where name = 'prop')), 'sent', 'enviar marca la coincidencia');
select is((public.inbox_counts('c2000000-0000-4000-b000-000000000001') ->> 'matches')::int, 0, 'y deja de sugerirse');

-- Programados
select is(tests.error_of($$ select public.schedule_whatsapp_message((select id from ids where name = 'chat'), 'ya', now()) $$) ->> 'sqlstate',
  'IG020', 'la hora tiene que ser futura');
insert into ids select 'prog', public.schedule_whatsapp_message((select id from ids where name = 'chat'), 'Seguimos mañana', now() + interval '1 day', false);
insert into ids select 'prog-cancel', public.schedule_whatsapp_message((select id from ids where name = 'chat'), 'Si no contestás', now() + interval '1 day');
select public.schedule_whatsapp_message((select id from ids where name = 'chat'), 'n', now() + interval '2 days') from generate_series(1, 3);
select is(tests.error_of($$ select public.schedule_whatsapp_message((select id from ids where name = 'chat'), 'sexto', now() + interval '2 days') $$) ->> 'sqlstate',
  'IG021', 'máximo cinco pendientes');
select tests.authenticate_as_service();
select public.whatsapp_ingest_message((select id from ids where name = 'conn'), 'e2', '+5491155553333', 'Carla Prueba', false, 'text', 'Hola de nuevo', null, null, now());
select is((select status_reason from public.scheduled_messages where id = (select id from ids where name = 'prog-cancel')), 'client_replied', 'se cancela si el cliente escribe');
select is((select status from public.scheduled_messages where id = (select id from ids where name = 'prog')), 'scheduled', 'salvo que se haya desactivado');
select tests.clear_authentication();
update public.scheduled_messages set send_at = now() - interval '1 minute' where id = (select id from ids where name = 'prog');
select tests.authenticate_as_service();
select ok(exists (select 1 from public.claim_whatsapp_outbox(20) where body = 'Seguimos mañana'), 'a su hora sale por la cola');
select is((select status from public.scheduled_messages where id = (select id from ids where name = 'prog')), 'queued', 'queda como encolado');
select is((select author_user_id from public.messages where body = 'Seguimos mañana'), 'c2000000-0000-4000-a000-000000000002'::uuid, 'a nombre de quien lo programó');

select tests.authenticate_as('c2000000-0000-4000-a000-000000000002');
insert into ids select 'prog-baja', public.schedule_whatsapp_message((select id from ids where name = 'chat'), 'Más tarde', now() + interval '1 day', false);
select tests.authenticate_as_service();
select public.whatsapp_ingest_message((select id from ids where name = 'conn'), 'e3', '+5491155553333', 'Carla Prueba', false, 'text', 'BAJA', null, null, now());
select is((select status_reason from public.scheduled_messages where id = (select id from ids where name = 'prog-baja')), 'opt_out', 'la baja cancela lo programado');

-- Aislamiento
select tests.authenticate_as('c2000000-0000-4000-a000-000000000009');
select is((select count(*)::int from public.conversation_tags) + (select count(*)::int from public.conversation_notes)
  + (select count(*)::int from public.scheduled_messages) + (select count(*)::int from public.conversation_folders), 0, 'otra inmobiliaria no ve nada');
select is(tests.error_of($$ insert into public.conversation_notes (organization_id, conversation_id, body)
  values ('c2000000-0000-4000-b000-000000000001', (select id from ids where name = 'chat'), 'x') $$) ->> 'sqlstate', '42501', 'ni escribe notas');
select is(tests.error_of($$ select public.set_conversation_folder((select id from ids where name = 'chat')) $$) ->> 'sqlstate', 'P0002', 'ni mueve chats');

select tests.authenticate_as('c2000000-0000-4000-a000-000000000001');
select is(tests.affected($$ delete from public.conversation_tags $$), 1::bigint, 'la dueña borra etiquetas');
select tests.clear_authentication();
select * from finish();
