import 'server-only';
import { cache } from 'react';
import { createClient } from '@/lib/supabase/server.ts';

export async function getTagsAndFolders(organizationId: string) {
  const supabase = await createClient();
  const [tags, folders] = await Promise.all([
    supabase.from('conversation_tags').select('id, name, color').eq('organization_id', organizationId).order('name'),
    supabase.from('conversation_folders').select('id, name').eq('organization_id', organizationId).order('name'),
  ]);
  return { tags: tags.data ?? [], folders: folders.data ?? [] };
}

export type Organizers = Awaited<ReturnType<typeof getTagsAndFolders>>;

/** Etiquetas, notas y programados de una conversación. */
export const getConversationTeam = cache(async (organizationId: string, conversationId: string) => {
  const supabase = await createClient();
  const recent = new Date(Date.now() - 3 * 86_400_000).toISOString();
  const [links, notes, scheduled] = await Promise.all([
    supabase.from('conversation_tag_links').select('tag_id').eq('organization_id', organizationId).eq('conversation_id', conversationId),
    supabase
      .from('conversation_notes')
      .select('id, author_id, body, created_at')
      .eq('organization_id', organizationId)
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: false })
      .limit(100),
    supabase
      .from('scheduled_messages')
      .select('id, body, send_at, status, status_reason, cancel_if_reply')
      .eq('organization_id', organizationId)
      .eq('conversation_id', conversationId)
      // Los pendientes, y lo que no salió en los últimos días para que nadie crea que sí.
      .or(`status.eq.scheduled,and(status.in.(cancelled,failed),status_reason.neq.by_user,updated_at.gte.${recent})`)
      .order('send_at')
      .limit(20),
  ]);
  return { tagIds: (links.data ?? []).map((link) => link.tag_id), notes: (notes.data ?? []).reverse(), scheduled: scheduled.data ?? [] };
});

export type ConversationNote = Awaited<ReturnType<typeof getConversationTeam>>['notes'][number];
export type ScheduledMessage = Awaited<ReturnType<typeof getConversationTeam>>['scheduled'][number];

/** Qué busca el contacto y qué propiedades le sirven y todavía no recibió (la mejor primero). */
export const getContactMatches = cache(async (organizationId: string, contactId: string) => {
  const supabase = await createClient();
  const [{ data }, { data: stages }] = await Promise.all([
    supabase
      .from('client_searches')
      .select(
        'id, stage_id, operation, property_types, budget_min, budget_max, currency, min_rooms, notes, client_search_locations(name), match_results(score, status, stale, over_budget, desired_met, desired_total, missing_features, exchange_rate, properties!match_results_organization_id_property_id_fkey(id, code, title, price, currency, status, neighborhood, city, merged_into_id, property_images(storage_path, position)))',
      )
      .eq('organization_id', organizationId)
      .eq('contact_id', contactId)
      .order('updated_at', { ascending: false })
      .limit(20),
    supabase.from('pipeline_stages').select('id, name, kind').eq('organization_id', organizationId),
  ]);
  const stage = new Map((stages ?? []).map((item) => [item.id, item]));
  const searches = (data ?? []).map((search) => ({
    ...search,
    stageName: stage.get(search.stage_id)?.name ?? 'Sin etapa',
    open: stage.get(search.stage_id)?.kind === 'open',
  }));

  const candidates = searches
    .filter((search) => search.open)
    .flatMap((search) => search.match_results)
    .flatMap((match) => {
      const property = match.properties;
      if (!property || match.stale || (match.status !== 'new' && match.status !== 'seen')) return [];
      if (property.merged_into_id || (property.status !== 'available' && property.status !== 'reserved')) return [];
      return [{ ...match, property }];
    })
    .sort((a, b) => b.score - a.score);
  const seen = new Set<string>();
  const suggestions = candidates.filter((match) => !seen.has(match.property.id) && Boolean(seen.add(match.property.id)));
  return { searches, suggestions };
});

export type Suggestion = Awaited<ReturnType<typeof getContactMatches>>['suggestions'][number];

export async function getSavedReplies(organizationId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from('saved_replies').select('id, title, body').eq('organization_id', organizationId).order('title').limit(200);
  return data ?? [];
}
