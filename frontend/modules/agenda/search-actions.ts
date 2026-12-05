'use server';

import { z } from 'zod';
import type { SearchOption } from '@/components/ui/search-select.tsx';
import { resolveActiveOrganization } from '@/lib/tenant.ts';
import { searchAgendaOptions } from './queries.ts';

// Búsqueda de los selectores de la agenda: con carteras grandes la lista inicial no trae todo. La
// inmobiliaria sale de la sesión, nunca del navegador, y RLS aísla además en la base.

const input = z.object({ kind: z.enum(['contacts', 'properties']), q: z.string().trim().min(2).max(100) });

export async function searchAgendaOptionsAction(kind: 'contacts' | 'properties', q: string): Promise<SearchOption[]> {
  const parsed = input.safeParse({ kind, q });
  if (!parsed.success) return [];
  const { active } = await resolveActiveOrganization();
  if (!active) return [];
  return searchAgendaOptions(active.id, parsed.data.kind, parsed.data.q);
}
