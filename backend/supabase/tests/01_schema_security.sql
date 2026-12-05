-- Garantías estructurales: RLS forzada en todo, permisos mínimos para anon y funciones seguras.
select no_plan();

select is_empty(
  $$ select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind in ('r', 'p')
       and not (c.relrowsecurity and c.relforcerowsecurity) $$,
  'todas las tablas de public tienen RLS habilitada y forzada'
);

select is_empty(
  $$ select table_name || ':' || privilege_type from information_schema.role_table_grants
     where grantee = 'anon' and table_schema = 'public'
       and not (table_name = 'legal_documents' and privilege_type = 'SELECT') $$,
  'anon solo puede leer documentos legales'
);

select is_empty(
  $$ select table_name || ':' || privilege_type from information_schema.role_table_grants
     where grantee = 'authenticated' and table_schema = 'public'
       and table_name in ('jobs', 'rate_limits') $$,
  'authenticated no tiene acceso a jobs ni rate_limits'
);

select ok(
  (select r.rolbypassrls from pg_roles r
   where r.oid = (select proowner from pg_proc where oid = 'app.is_member(uuid)'::regprocedure)),
  'el dueño de las funciones de permisos tiene BYPASSRLS (sin recursión en las políticas)'
);

select is_empty(
  $$ select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname in ('public', 'app') and p.prosecdef
       and not exists (select 1 from unnest(coalesce(p.proconfig, '{}'::text[])) c where c like 'search_path=%') $$,
  'toda función SECURITY DEFINER fija search_path'
);

select results_eq(
  $$ select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')
     order by 1 $$,
  $$ values ('health()'), ('invitation_preview(text)'), ('public_property(text,text)'), ('registration_legal_documents()'), ('resolve_organization_slug(text)') $$,
  'anon solo puede ejecutar health() y las RPC públicas previstas'
);

select set_eq(
  $$ select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and has_function_privilege('authenticated', p.oid, 'execute') $$,
  array[
    'set_conversation_status(uuid,conversation_status)', 'inbox_conversations(uuid,text,text,integer,uuid,uuid)', 'inbox_counts(uuid)',
    'set_conversation_folder(uuid,uuid)', 'set_match_notice(uuid,boolean)', 'cancel_auto_notice(uuid)', 'schedule_whatsapp_message(uuid,text,timestamp with time zone,boolean)', 'cancel_scheduled_message(uuid)',
    'current_support_organization()', 'end_support_session()', 'health()', 'my_organizations()',
    'registration_legal_documents()', 'resolve_organization_slug(text)', 'start_support_session(uuid)',
    'accept_invitation(text)', 'create_organization(text,text,uuid[])', 'invitation_preview(text)',
    'organization_members(uuid)',
    'create_contact(uuid,text,text[],text[],text,boolean,boolean,uuid,contact_source)', 'merge_contacts(uuid,uuid)',
    'merge_properties(uuid,uuid)', 'public_property(text,text)',
    'property_duplicate_candidates(uuid,text,property_operation,property_type,uuid[],uuid)',
    'save_client_search(uuid,uuid,uuid,property_operation,property_type[],numeric,numeric,text,numeric,smallint,smallint,text[],text[],text,uuid,text[])',
    'move_search_stage(uuid,uuid)', 'pipeline_metrics(uuid)', 'sync_my_reminders(uuid)',
    'log_import(uuid,text,integer,integer)',
    'payment_instructions()', 'organization_usage(uuid)', 'platform_organizations()',
    'approve_payment(uuid,text)', 'reject_payment(uuid,text)',
    'platform_find_user(text)', 'platform_create_organization(text,text,uuid,text,integer)',
    'platform_organization_owner(uuid)', 'platform_set_deleted(uuid,boolean)', 'platform_delete_organization(uuid,text)',
    'platform_activity(integer)', 'platform_team()', 'platform_add_admin(uuid,boolean)', 'platform_remove_admin(uuid)',
    'platform_set_admin_level(uuid,boolean)',
    'create_whatsapp_connection(uuid,text,boolean)', 'remove_whatsapp_connection(uuid)', 'open_whatsapp_conversation(uuid)',
    'assign_whatsapp_conversation(uuid,uuid)', 'start_whatsapp_conversation(uuid,uuid)',
    'send_whatsapp_message(uuid,text,message_type,text,text,text)', 'send_property_whatsapp(uuid,uuid,text,text[])',
    'request_whatsapp_official_api(uuid,text)', 'platform_whatsapp_api_requests()', 'platform_resolve_whatsapp_api_request(uuid)',
    'set_property_listing_link(uuid,listing_channel,text)', 'remove_mercadolibre_connection(uuid)',
    'prepare_mercadolibre_listing(uuid,jsonb)', 'unlink_mercadolibre_listing(uuid)',
    'create_api_token(uuid,text,text,text)', 'revoke_api_token(uuid)'
  ],
  'authenticated solo ejecuta las RPC previstas'
);

select set_eq(
  $$ select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and has_function_privilege('service_role', p.oid, 'execute')
       and p.proname in ('claim_jobs', 'complete_job', 'fail_job', 'enqueue_job', 'hit_rate_limit') $$,
  array[
    'claim_jobs(text,integer,integer)', 'complete_job(uuid,text)', 'enqueue_job(text,jsonb,uuid,text,timestamp with time zone,integer)',
    'fail_job(uuid,text,text,integer)', 'hit_rate_limit(text,integer,integer)'
  ],
  'service_role ejecuta las RPC de jobs y rate limiting'
);

select is(
  (select count(*)::int from public.platform_settings), 1,
  'platform_settings tiene una sola fila'
);

select results_eq(
  $$ select code, max_users, max_properties, max_whatsapp_numbers, includes_automations
     from public.plans order by sort_order $$,
  $$ values ('initial', 2, 100, 1, false), ('professional', 5, 500, 1, true), ('enterprise', 10, 1500, null::int, true) $$,
  'planes iniciales según PRD §6'
);

select * from finish();
