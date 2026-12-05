import 'server-only';
import { createClient } from '@/lib/supabase/server.ts';

const NOTICE_FIELDS = 'id, status, status_reason, send_after, updated_at, conversation_id, contacts(full_name), properties(title), messages(status)';

export async function getMatchNotice(organizationId: string) {
  const supabase = await createClient();
  const [organization, plans, settings, connections, pending, history] = await Promise.all([
    supabase.from('organizations').select('plan_code').eq('id', organizationId).maybeSingle(),
    supabase.from('plans').select('code, includes_automations'),
    supabase.from('automation_settings').select('match_notice_enabled').eq('organization_id', organizationId).maybeSingle(),
    supabase.from('whatsapp_connections').select('id, status, automations_paused_at').eq('organization_id', organizationId).is('removed_at', null),
    supabase.from('auto_notices').select(NOTICE_FIELDS).eq('organization_id', organizationId).eq('status', 'scheduled').order('send_after').limit(50),
    supabase.from('auto_notices').select(NOTICE_FIELDS).eq('organization_id', organizationId).neq('status', 'scheduled').order('updated_at', { ascending: false }).limit(30),
  ]);
  return {
    included: Boolean(plans.data?.find((plan) => plan.code === organization.data?.plan_code)?.includes_automations),
    enabled: Boolean(settings.data?.match_notice_enabled),
    connected: (connections.data ?? []).some((connection) => connection.status === 'connected'),
    paused: (connections.data ?? []).some((connection) => connection.automations_paused_at),
    pending: pending.data ?? [],
    history: history.data ?? [],
  };
}

export type Notice = Awaited<ReturnType<typeof getMatchNotice>>['pending'][number];
