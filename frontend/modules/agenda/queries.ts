import 'server-only';
import { likeTerm } from '@/lib/like.ts';
import { createClient } from '@/lib/supabase/server.ts';
import { contactOption, propertyOption } from './options.ts';

// Lecturas de la agenda (F-21). onlyUserId aplica el filtro "mi agenda"; sin él, todo el equipo.

export async function getAppointments(organizationId: string, fromIso: string, toIso: string, onlyUserId: string | null) {
  const supabase = await createClient();
  let query = supabase
    .from('appointments')
    .select('id, starts_at, status, notes, assigned_user_id, contacts(id, full_name, contact_phones(phone_e164)), properties(id, code, title)')
    .eq('organization_id', organizationId)
    .gte('starts_at', fromIso)
    .lt('starts_at', toIso);
  if (onlyUserId) query = query.eq('assigned_user_id', onlyUserId);
  const { data } = await query.order('starts_at').limit(300);
  return data ?? [];
}

export async function getPendingTasks(organizationId: string, onlyUserId: string | null) {
  const supabase = await createClient();
  let query = supabase
    .from('tasks')
    .select('id, title, due_at, priority, status, assigned_user_id, contacts(id, full_name), properties(id, code)')
    .eq('organization_id', organizationId)
    .eq('status', 'pending');
  if (onlyUserId) query = query.eq('assigned_user_id', onlyUserId);
  const { data } = await query.order('due_at').limit(200);
  return data ?? [];
}

const OPTIONS_LIMIT = 500;
const SEARCH_LIMIT = 30;
const OFFERABLE = ['available', 'reserved', 'draft'] as const;

/**
 * Opciones iniciales de los selectores de visitas y tareas (el resto se encuentra buscando). Los ids
 * preseleccionados se traen siempre, aunque queden fuera de la lista inicial.
 */
export async function getAgendaOptions(organizationId: string, selected: { contactId?: string | undefined; propertyId?: string | undefined } = {}) {
  const supabase = await createClient();
  const contactsQuery = () => supabase.from('contacts').select('id, full_name').eq('organization_id', organizationId).is('merged_into_id', null);
  const propertiesQuery = () => supabase.from('properties').select('id, code, title').eq('organization_id', organizationId).is('merged_into_id', null);
  const [contacts, properties, contact, property] = await Promise.all([
    contactsQuery().order('full_name').limit(OPTIONS_LIMIT),
    propertiesQuery().in('status', OFFERABLE).order('seq', { ascending: false }).limit(OPTIONS_LIMIT),
    selected.contactId ? contactsQuery().eq('id', selected.contactId).maybeSingle() : null,
    selected.propertyId ? propertiesQuery().eq('id', selected.propertyId).maybeSingle() : null,
  ]);
  const withSelected = <T extends { id: string }>(list: T[], extra: T | null | undefined) =>
    extra && !list.some((item) => item.id === extra.id) ? [extra, ...list] : list;
  return { contacts: withSelected(contacts.data ?? [], contact?.data), properties: withSelected(properties.data ?? [], property?.data) };
}

export async function searchAgendaOptions(organizationId: string, kind: 'contacts' | 'properties', q: string) {
  const supabase = await createClient();
  if (kind === 'contacts') {
    const { data } = await supabase
      .from('contacts')
      .select('id, full_name')
      .eq('organization_id', organizationId)
      .is('merged_into_id', null)
      .ilike('full_name', likeTerm(q))
      .order('full_name')
      .limit(SEARCH_LIMIT);
    return (data ?? []).map(contactOption);
  }
  // "PRO-000123" busca por número; cualquier otra cosa, por título.
  const code = /^([a-z]{2,5}-)?0*(\d{1,9})$/i.exec(q);
  let query = supabase.from('properties').select('id, code, title').eq('organization_id', organizationId).is('merged_into_id', null).in('status', OFFERABLE);
  query = code ? query.eq('seq', Number(code[2])) : query.ilike('title', likeTerm(q));
  const { data } = await query.order('seq', { ascending: false }).limit(SEARCH_LIMIT);
  return (data ?? []).map(propertyOption);
}

export async function getContactAgenda(organizationId: string, contactId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from('appointments')
    .select('id, starts_at, status, properties(code, title)')
    .eq('organization_id', organizationId)
    .eq('contact_id', contactId)
    .order('starts_at', { ascending: false })
    .limit(10);
  return data ?? [];
}
