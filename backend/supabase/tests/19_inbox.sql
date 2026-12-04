-- Bandeja de equipo, etapa 1 (F-38): estado, espera de respuesta, vistas, contadores y búsqueda.
select no_plan();

select tests.create_user('b1000000-0000-4000-a000-000000000001', 'duena@bandeja.test');
select tests.create_user('b1000000-0000-4000-a000-000000000002', 'agente@bandeja.test');
select tests.create_user('b1000000-0000-4000-a000-000000000009', 'intruso@bandeja.test');
select tests.create_org('b1000000-0000-4000-b000-000000000001', 'bandeja-uno');
select tests.create_org('b1000000-0000-4000-b000-000000000002', 'bandeja-dos');
select tests.add_member('b1000000-0000-4000-b000-000000000001', 'b1000000-0000-4000-a000-000000000001', 'owner');
select tests.add_member('b1000000-0000-4000-b000-000000000001', 'b1000000-0000-4000-a000-000000000002', 'agent');
select tests.add_member('b1000000-0000-4000-b000-000000000002', 'b1000000-0000-4000-a000-000000000009', 'owner');

create temp table ids (name text primary key, id uuid) on commit drop;
grant all on ids to authenticated, service_role;

select tests.authenticate_as('b1000000-0000-4000-a000-000000000001');
insert into ids select 'conn', id from public.create_whatsapp_connection('b1000000-0000-4000-b000-000000000001', repeat('c', 64), true);
select tests.authenticate_as_service();
select public.whatsapp_set_connection_state((select id from ids where name = 'conn'), 'connected', '+5491100009999');
select public.whatsapp_ingest_message((select id from ids where name = 'conn'), 'm1', '+5491155551111', 'Ana 100% Prueba', false, 'text', 'Busco un departamento', null, null, now() - interval '2 hours');
select public.whatsapp_ingest_message((select id from ids where name = 'conn'), 'm2', '+5491155552222', 'Beto Prueba', false, 'text', 'Hola, quiero una cochera', null, null, now() - interval '1 hour');

select tests.authenticate_as('b1000000-0000-4000-a000-000000000002');
insert into ids select 'ana', id from public.conversations where phone_e164 = '+5491155551111';
insert into ids select 'beto', id from public.conversations where phone_e164 = '+5491155552222';

select is((select status::text from public.conversations where id = (select id from ids where name = 'ana')), 'open', 'una conversación nueva está abierta');
select isnt((select awaiting_reply_since from public.conversations where id = (select id from ids where name = 'ana')), null, 'un entrante deja la conversación sin responder');
select is((public.inbox_counts('b1000000-0000-4000-b000-000000000001') ->> 'unanswered')::int, 2, 'dos sin responder');
select is((public.inbox_counts('b1000000-0000-4000-b000-000000000001') ->> 'unread')::int, 2, 'dos sin leer');
select is((select id from public.inbox_conversations('b1000000-0000-4000-b000-000000000001', 'waiting') limit 1),
  (select id from ids where name = 'ana'), 'mayor tiempo de espera primero');
select is((select id from public.inbox_conversations('b1000000-0000-4000-b000-000000000001', 'unanswered') limit 1),
  (select id from ids where name = 'beto'), 'sin responder ordena por lo más reciente');

-- Búsqueda
select is((select count(*)::int from public.inbox_conversations('b1000000-0000-4000-b000-000000000001', 'all', 'cochera')), 1, 'busca en el texto de los mensajes');
select is((select count(*)::int from public.inbox_conversations('b1000000-0000-4000-b000-000000000001', 'all', '5555-2222')), 1, 'busca por teléfono ignorando separadores');
select is((select count(*)::int from public.inbox_conversations('b1000000-0000-4000-b000-000000000001', 'all', '100%')), 1, 'los comodines se buscan como texto');
select is((select count(*)::int from public.inbox_conversations('b1000000-0000-4000-b000-000000000001', 'all', 'zzzz')), 0, 'sin resultados');
select is((select count(*)::int from public.inbox_conversations('b1000000-0000-4000-b000-000000000001', 'cualquiera')), 0, 'una vista desconocida no devuelve nada');

-- Responder
select public.send_whatsapp_message((select id from ids where name = 'ana'), 'Te paso opciones');
select is((select awaiting_reply_since from public.conversations where id = (select id from ids where name = 'ana')), null, 'responder saca de sin responder');
select is((select last_message_direction::text from public.conversations where id = (select id from ids where name = 'ana')), 'outbound', 'queda el sentido del último mensaje');
select tests.clear_authentication();
update public.messages set status = 'failed' where conversation_id = (select id from ids where name = 'ana') and direction = 'outbound';
select tests.authenticate_as('b1000000-0000-4000-a000-000000000002');
select isnt((select awaiting_reply_since from public.conversations where id = (select id from ids where name = 'ana')), null, 'si el envío falla vuelve a estar sin responder');
select is((select last_message_status::text from public.conversations where id = (select id from ids where name = 'ana')), 'failed', 'la lista muestra el fallo');

-- Estados
select public.set_conversation_status((select id from ids where name = 'beto'), 'pending');
select is((public.inbox_counts('b1000000-0000-4000-b000-000000000001') ->> 'pending')::int, 1, 'marcar pendiente');
select public.set_conversation_status((select id from ids where name = 'beto'), 'resolved');
select is((select resolved_by from public.conversations where id = (select id from ids where name = 'beto')),
  'b1000000-0000-4000-a000-000000000002'::uuid, 'queda quién la resolvió');
select is((select unread_count from public.conversations where id = (select id from ids where name = 'beto')), 0, 'resolver marca leído');
select is((public.inbox_counts('b1000000-0000-4000-b000-000000000001') ->> 'all')::int, 1, 'lo resuelto sale de Todos');
select is((public.inbox_counts('b1000000-0000-4000-b000-000000000001') ->> 'resolved')::int, 1, 'y entra en Resueltos');

select tests.authenticate_as_service();
select public.whatsapp_ingest_message((select id from ids where name = 'conn'), 'm3', '+5491155552222', 'Beto Prueba', true, 'text', 'Saludo desde el teléfono', null, null, now());
select is((select status::text from public.conversations where id = (select id from ids where name = 'beto')), 'resolved', 'escribir desde el teléfono no reabre');
select public.whatsapp_ingest_message((select id from ids where name = 'conn'), 'm4', '+5491155552222', 'Beto Prueba', false, 'text', 'Una consulta más', null, null, now());
select is((select status::text from public.conversations where id = (select id from ids where name = 'beto')), 'open', 'un mensaje del cliente la reabre');

select tests.authenticate_as('b1000000-0000-4000-a000-000000000002');
select public.set_conversation_status((select id from ids where name = 'ana'), 'resolved');
select public.send_whatsapp_message((select id from ids where name = 'ana'), 'Me olvidaba');
select is((select status::text from public.conversations where id = (select id from ids where name = 'ana')), 'open', 'responder desde el panel la reabre');

-- Aislamiento
select tests.authenticate_as('b1000000-0000-4000-a000-000000000009');
select is((select count(*)::int from public.inbox_conversations('b1000000-0000-4000-b000-000000000001')), 0, 'otra inmobiliaria no lista');
select is((public.inbox_counts('b1000000-0000-4000-b000-000000000001') ->> 'all')::int, 0, 'ni cuenta');
select is(tests.error_of($$ select public.set_conversation_status((select id from ids where name = 'ana'), 'resolved') $$) ->> 'sqlstate',
  'P0002', 'ni resuelve');
select tests.authenticate_as_anon();
select is(tests.error_of($$ select public.inbox_counts('b1000000-0000-4000-b000-000000000001') $$) ->> 'sqlstate', '42501', 'anon no cuenta');

-- Solo lectura
select tests.clear_authentication();
update public.organizations set trial_ends_at = now() - interval '1 day' where id = 'b1000000-0000-4000-b000-000000000001';
select tests.authenticate_as('b1000000-0000-4000-a000-000000000002');
select is(tests.error_of($$ select public.set_conversation_status((select id from ids where name = 'ana'), 'resolved') $$) ->> 'sqlstate',
  '42501', 'en solo lectura no se cambia el estado');
select is((public.inbox_counts('b1000000-0000-4000-b000-000000000001') ->> 'all')::int, 2, 'pero se sigue consultando');

select * from finish();
