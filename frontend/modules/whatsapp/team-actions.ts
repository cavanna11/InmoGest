'use server';

import { translateDbError } from '@inmogest/shared';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { done, fail, type FormState } from '@/lib/action.ts';
import { createClient } from '@/lib/supabase/server.ts';
import { resolveActiveOrganization } from '@/lib/tenant.ts';
import { argentinaToIso, matchGreeting, TAG_COLORS, type TagColor } from './labels.ts';
import { queuePropertySend } from './send-property.ts';
import { INBOX_BASES } from './views.ts';

// Etiquetas, carpetas, notas, programados y envío de coincidencias (F-39, F-40, F-41). La inmobiliaria sale
// de la sesión y los permisos los valida la base (RLS y funciones).

const uuid = z.uuid();
const NOT_ALLOWED = 'No tenés permiso para hacer eso.';
const colors = Object.keys(TAG_COLORS) as [TagColor, ...TagColor[]];

async function context() {
  const { active } = await resolveActiveOrganization();
  if (!active) redirect('/seleccionar-inmobiliaria');
  return { organizationId: active.id, supabase: await createClient() };
}

function refresh() {
  for (const base of INBOX_BASES) revalidatePath(base);
}

function dbMessage(error: { code?: string; message: string }, duplicate?: string): string {
  return error.code === '23505' && duplicate ? duplicate : translateDbError(error).error.message;
}

export async function createTagAction(conversationId: string, name: string, color: string): Promise<FormState> {
  const input = z.object({ conversationId: uuid, name: z.string().trim().min(1).max(30), color: z.enum(colors) }).safeParse({ conversationId, name, color });
  if (!input.success) return fail('Escribí un nombre de hasta 30 caracteres.');
  const { organizationId, supabase } = await context();
  const { data, error } = await supabase
    .from('conversation_tags')
    .insert({ organization_id: organizationId, name: input.data.name, color: input.data.color })
    .select('id')
    .single();
  if (error || !data) return fail(error ? dbMessage(error, 'Ya existe una etiqueta con ese nombre.') : NOT_ALLOWED);
  const link = await supabase.from('conversation_tag_links').insert({ organization_id: organizationId, conversation_id: input.data.conversationId, tag_id: data.id });
  refresh();
  return link.error ? fail(dbMessage(link.error)) : done('Etiqueta creada.');
}

export async function toggleTagAction(conversationId: string, tagId: string, on: boolean): Promise<FormState> {
  if (!uuid.safeParse(conversationId).success || !uuid.safeParse(tagId).success) return fail('No se encontró la etiqueta.');
  const { organizationId, supabase } = await context();
  const { error } = on
    ? await supabase.from('conversation_tag_links').insert({ organization_id: organizationId, conversation_id: conversationId, tag_id: tagId })
    : await supabase.from('conversation_tag_links').delete().eq('organization_id', organizationId).eq('conversation_id', conversationId).eq('tag_id', tagId);
  if (error && error.code !== '23505') return fail(dbMessage(error));
  refresh();
  return done('');
}

export async function createFolderAction(conversationId: string, name: string): Promise<FormState> {
  const input = z.object({ conversationId: uuid, name: z.string().trim().min(1).max(40) }).safeParse({ conversationId, name });
  if (!input.success) return fail('Escribí un nombre de hasta 40 caracteres.');
  const { organizationId, supabase } = await context();
  const { data, error } = await supabase.from('conversation_folders').insert({ organization_id: organizationId, name: input.data.name }).select('id').single();
  if (error || !data) return fail(error ? dbMessage(error, 'Ya existe una carpeta con ese nombre.') : NOT_ALLOWED);
  return setFolderAction(input.data.conversationId, data.id);
}

export async function setFolderAction(conversationId: string, folderId: string | null): Promise<FormState> {
  if (!uuid.safeParse(conversationId).success || (folderId !== null && !uuid.safeParse(folderId).success)) return fail('No se encontró la carpeta.');
  const { supabase } = await context();
  const { error } = await supabase.rpc('set_conversation_folder', folderId ? { p_conversation_id: conversationId, p_folder_id: folderId } : { p_conversation_id: conversationId });
  if (error) return fail(dbMessage(error));
  refresh();
  return done('');
}

export async function deleteOrganizerAction(kind: 'tag' | 'folder', id: string): Promise<FormState> {
  if (!uuid.safeParse(id).success) return fail('No se encontró.');
  const { organizationId, supabase } = await context();
  const table = kind === 'tag' ? 'conversation_tags' : 'conversation_folders';
  const { data, error } = await supabase.from(table).delete().eq('organization_id', organizationId).eq('id', id).select('id');
  if (error) return fail(dbMessage(error));
  if (!data?.length) return fail('Solo el dueño puede borrarla.');
  refresh();
  return done(kind === 'tag' ? 'Etiqueta borrada.' : 'Carpeta borrada.');
}

export async function addNoteAction(conversationId: string, body: string): Promise<FormState> {
  const input = z.object({ conversationId: uuid, body: z.string().trim().min(1).max(4000) }).safeParse({ conversationId, body });
  if (!input.success) return fail('Escribí una nota de hasta 4000 caracteres.');
  const { organizationId, supabase } = await context();
  const { error } = await supabase.from('conversation_notes').insert({ organization_id: organizationId, conversation_id: input.data.conversationId, body: input.data.body });
  if (error) return fail(dbMessage(error));
  refresh();
  return done('');
}

export async function deleteNoteAction(noteId: string): Promise<FormState> {
  if (!uuid.safeParse(noteId).success) return fail('No se encontró la nota.');
  const { organizationId, supabase } = await context();
  const { data, error } = await supabase.from('conversation_notes').delete().eq('organization_id', organizationId).eq('id', noteId).select('id');
  if (error) return fail(dbMessage(error));
  if (!data?.length) return fail('Solo quien la escribió o el dueño pueden borrarla.');
  refresh();
  return done('Nota borrada.');
}

export async function scheduleMessageAction(input: { conversationId: string; body: string; sendAt: string; cancelIfReply: boolean }): Promise<FormState> {
  const id = uuid.safeParse(input.conversationId);
  const body = z.string().trim().min(1).max(4000).safeParse(input.body);
  const sendAt = argentinaToIso(input.sendAt);
  if (!id.success) return fail('No se encontró la conversación.');
  if (!body.success) return fail('Escribí un mensaje de hasta 4000 caracteres.');
  if (!sendAt) return fail('Elegí el día y la hora.');
  const { supabase } = await context();
  const { error } = await supabase.rpc('schedule_whatsapp_message', {
    p_conversation_id: id.data,
    p_body: body.data,
    p_send_at: sendAt,
    p_cancel_if_reply: Boolean(input.cancelIfReply),
  });
  if (error) return fail(dbMessage(error));
  refresh();
  return done('Mensaje programado.');
}

export async function cancelScheduledAction(id: string): Promise<FormState> {
  if (!uuid.safeParse(id).success) return fail('No se encontró el mensaje.');
  const { supabase } = await context();
  const { error } = await supabase.rpc('cancel_scheduled_message', { p_id: id });
  if (error) return fail(dbMessage(error));
  refresh();
  return done('Mensaje programado cancelado.');
}

export async function saveReplyAction(input: { id: string | null; title: string; body: string }): Promise<FormState> {
  const parsed = z.object({ id: uuid.nullable(), title: z.string().trim().min(1).max(40), body: z.string().trim().min(1).max(2000) }).safeParse(input);
  if (!parsed.success) return fail('Completá un nombre (hasta 40 caracteres) y el mensaje (hasta 2000).');
  const { organizationId, supabase } = await context();
  const { id, title, body } = parsed.data;
  const { data, error } = id
    ? await supabase.from('saved_replies').update({ title, body }).eq('organization_id', organizationId).eq('id', id).select('id')
    : await supabase.from('saved_replies').insert({ organization_id: organizationId, title, body }).select('id');
  if (error) return fail(dbMessage(error, 'Ya hay una respuesta con ese nombre.'));
  if (!data?.length) return fail(NOT_ALLOWED);
  refresh();
  return done('Respuesta guardada.');
}

export async function deleteReplyAction(id: string): Promise<FormState> {
  if (!uuid.safeParse(id).success) return fail('No se encontró la respuesta.');
  const { organizationId, supabase } = await context();
  const { data, error } = await supabase.from('saved_replies').delete().eq('organization_id', organizationId).eq('id', id).select('id');
  if (error) return fail(dbMessage(error));
  if (!data?.length) return fail('Solo el dueño puede borrarla.');
  refresh();
  return done('Respuesta borrada.');
}

async function contactSearchIds(organizationId: string, contactId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from('client_searches').select('id').eq('organization_id', organizationId).eq('contact_id', contactId);
  return (data ?? []).map((search) => search.id);
}

/** Manda una propiedad que coincide, con saludo. Si ya figura como enviada no la repite. */
export async function sendMatchAction(contactId: string, propertyId: string): Promise<FormState> {
  if (!uuid.safeParse(contactId).success || !uuid.safeParse(propertyId).success) return fail('No se encontró la coincidencia.');
  const { organizationId, supabase } = await context();
  const searches = await contactSearchIds(organizationId, contactId);
  const { data: matches } = await supabase.from('match_results').select('status').eq('organization_id', organizationId).eq('property_id', propertyId).in('search_id', searches);
  if (matches?.some((match) => match.status === 'sent')) return fail('A este cliente ya se le envió esa propiedad.');
  const result = await queuePropertySend(organizationId, contactId, propertyId, matchGreeting);
  if ('error' in result) return fail(result.error);
  refresh();
  revalidatePath('/panel/busquedas/[id]', 'page');
  revalidatePath('/panel/propiedades/[id]', 'page');
  return done('Propiedad enviada.');
}

export async function dismissMatchAction(contactId: string, propertyId: string): Promise<FormState> {
  if (!uuid.safeParse(contactId).success || !uuid.safeParse(propertyId).success) return fail('No se encontró la coincidencia.');
  const { organizationId, supabase } = await context();
  const searches = await contactSearchIds(organizationId, contactId);
  const { error } = await supabase.from('match_results').update({ status: 'dismissed' }).eq('organization_id', organizationId).eq('property_id', propertyId).in('search_id', searches);
  if (error) return fail(dbMessage(error));
  refresh();
  return done('No se la vamos a volver a sugerir.');
}
