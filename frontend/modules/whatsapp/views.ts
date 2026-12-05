// Vistas de la bandeja y URLs (F-38). Sin dependencias de servidor: lo usan páginas, componentes y tests.

export const INBOX_VIEWS = [
  { value: 'all', label: 'Todos', empty: 'Cuando alguien le escriba al número conectado, la conversación aparece acá.' },
  { value: 'mine', label: 'Mis chats', empty: 'No tenés conversaciones asignadas.' },
  { value: 'matches', label: 'Para enviar', empty: 'Cuando una propiedad le sirva a alguien que te escribió, aparece acá.' },
  { value: 'pending', label: 'Pendientes', empty: 'Marcá como pendiente un chat en el que quedó algo por hacer.' },
  { value: 'unread', label: 'No leídos', empty: 'Leíste todo.' },
  { value: 'unanswered', label: 'Sin responder', empty: 'No hay clientes esperando respuesta.' },
  { value: 'waiting', label: 'Mayor tiempo de espera', empty: 'No hay clientes esperando respuesta.' },
  { value: 'assigned', label: 'Asignados', empty: 'No hay conversaciones asignadas.' },
  { value: 'unassigned', label: 'Sin asignar', empty: 'Todas las conversaciones tienen quien las atienda.' },
  { value: 'resolved', label: 'Resueltos', empty: 'Las conversaciones que resuelvas quedan acá.' },
] as const;

export type InboxView = (typeof INBOX_VIEWS)[number]['value'];
export type InboxCounts = Record<InboxView, number>;

/** La bandeja se ve dentro del panel o a pantalla completa. */
export const INBOX_BASES = ['/panel/conversaciones', '/bandeja'] as const;
export type InboxBase = (typeof INBOX_BASES)[number];

export type InboxState = { view: InboxView; search: string; conversationId: string | null; tagId: string | null; folderId: string | null };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function first(value: string | string[] | undefined): string {
  return typeof value === 'string' ? value : '';
}

export function parseInboxParams(params: Record<string, string | string[] | undefined>): InboxState {
  const view = INBOX_VIEWS.find((item) => item.value === first(params.v))?.value ?? 'all';
  const conversation = first(params.c);
  const uuidOrNull = (value: string) => (UUID.test(value) ? value : null);
  return { view, search: first(params.q).trim().slice(0, 80), conversationId: uuidOrNull(conversation), tagId: uuidOrNull(first(params.e)), folderId: uuidOrNull(first(params.f)) };
}

export function inboxHref(base: InboxBase, state: InboxState, changes: Partial<InboxState> = {}): string {
  const next = { ...state, ...changes };
  const query = new URLSearchParams();
  if (next.view !== 'all') query.set('v', next.view);
  if (next.search) query.set('q', next.search);
  if (next.tagId) query.set('e', next.tagId);
  if (next.folderId) query.set('f', next.folderId);
  if (next.conversationId) query.set('c', next.conversationId);
  const text = query.toString();
  return text ? `${base}?${text}` : base;
}

export function asInboxBase(value: unknown): InboxBase {
  return INBOX_BASES.find((base) => base === value) ?? '/panel/conversaciones';
}

export function initials(name: string): string {
  const letters = name
    .replace(/^\+/, '')
    .split(/\s+/)
    .filter((part) => /^\p{L}/u.test(part))
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
  return letters || '#';
}

/** "ahora", "12 min", "3 h", "2 d": cuánto hace que el cliente espera respuesta. */
export function waitLabel(since: string, now: Date): string {
  const minutes = Math.max(0, Math.floor((now.getTime() - new Date(since).getTime()) / 60_000));
  if (minutes < 1) return 'ahora';
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? `${hours} h` : `${Math.floor(hours / 24)} d`;
}
