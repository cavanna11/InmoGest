'use server';

import { translateDbError } from '@inmogest/shared';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { done, fail, type FormState } from '@/lib/action.ts';
import { createClient } from '@/lib/supabase/server.ts';
import { resolveActiveOrganization } from '@/lib/tenant.ts';

// Mensajes automáticos (F-20). Quién puede activarlos y en qué plan lo decide la base.

async function context() {
  const { active } = await resolveActiveOrganization();
  if (!active) redirect('/seleccionar-inmobiliaria');
  return { organizationId: active.id, supabase: await createClient() };
}

export async function setMatchNoticeAction(enabled: boolean): Promise<FormState> {
  const { organizationId, supabase } = await context();
  const { error } = await supabase.rpc('set_match_notice', { p_organization_id: organizationId, p_enabled: enabled === true });
  if (error) return fail(translateDbError(error).error.message);
  revalidatePath('/panel/automaticos');
  return done(enabled ? 'Avisos activados.' : 'Avisos desactivados. Se cancelaron los pendientes.');
}

export async function cancelNoticeAction(id: string): Promise<FormState> {
  if (!z.uuid().safeParse(id).success) return fail('No se encontró el aviso.');
  const { supabase } = await context();
  const { error } = await supabase.rpc('cancel_auto_notice', { p_id: id });
  if (error) return fail(translateDbError(error).error.message);
  revalidatePath('/panel/automaticos');
  return done('Aviso cancelado.');
}
