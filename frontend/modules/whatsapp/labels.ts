import { formatDate, formatTime } from '@inmogest/shared';
import { greetingName } from './replies.ts';

export const CONNECTION_STATUS = {
  connecting: { label: 'Esperando escaneo', variant: 'warning', help: 'Escaneá el código con el WhatsApp del número: Dispositivos vinculados → Vincular un dispositivo.' },
  connected: { label: 'Conectado', variant: 'success', help: 'Los mensajes entran a la bandeja y se puede responder desde el panel.' },
  disconnected: { label: 'Desconectado', variant: 'destructive', help: 'No entran mensajes nuevos ni se puede responder. Lo guardado se conserva.' },
  needs_qr: { label: 'Hay que volver a escanear', variant: 'destructive', help: 'WhatsApp cerró la sesión. Escaneá el código de nuevo para reconectar.' },
} as const;

export const MESSAGE_STATUS: Record<string, string> = {
  queued: 'En cola',
  sending: 'Enviando',
  sent: 'Enviado',
  failed: 'No se pudo enviar',
  cancelled: 'Cancelado',
};

/** Adjuntos que se pueden enviar desde el panel, con su tipo de mensaje y extensión. */
export const ATTACHMENT_TYPES: Record<string, { type: 'image' | 'audio' | 'document' | 'video'; extension: string }> = {
  'image/jpeg': { type: 'image', extension: 'jpg' },
  'image/png': { type: 'image', extension: 'png' },
  'image/webp': { type: 'image', extension: 'webp' },
  'audio/ogg': { type: 'audio', extension: 'ogg' },
  'audio/mpeg': { type: 'audio', extension: 'mp3' },
  'audio/mp4': { type: 'audio', extension: 'm4a' },
  'video/mp4': { type: 'video', extension: 'mp4' },
  'application/pdf': { type: 'document', extension: 'pdf' },
  'application/msword': { type: 'document', extension: 'doc' },
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': { type: 'document', extension: 'docx' },
  'application/vnd.ms-excel': { type: 'document', extension: 'xls' },
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': { type: 'document', extension: 'xlsx' },
};

export const ATTACHMENT_MAX_BYTES = 16 * 1024 * 1024;
export const MEDIA_BUCKET = 'whatsapp-media';

export function conversationTime(iso: string): string {
  const date = new Date(iso);
  return formatDate(iso) === formatDate(new Date().toISOString()) ? formatTime(date.toISOString()) : formatDate(iso);
}

/** Texto de la ficha de una propiedad para WhatsApp (CU-08): sin datos que no estén en la página pública. */
export function propertyMessage(input: { title: string; price: string | null; location: string | null; url: string }): string {
  return [input.title, input.price, input.location, `Fotos y detalles: ${input.url}`].filter(Boolean).join('\n');
}

/** Saludo de una propiedad que coincide con la búsqueda: usa el nombre solo si parece un nombre. */
export function matchGreeting(fullName: string): string {
  const first = greetingName(fullName);
  const name = first ? ` ${first}` : '';
  return `Hola${name}, tenemos una propiedad que puede servirte:`;
}

export const TAG_COLORS = {
  blue: { label: 'Azul', dot: 'bg-blue-700', chip: 'bg-blue-700 text-white' },
  green: { label: 'Verde', dot: 'bg-green-800', chip: 'bg-green-800 text-white' },
  orange: { label: 'Naranja', dot: 'bg-orange-700', chip: 'bg-orange-700 text-white' },
  red: { label: 'Rojo', dot: 'bg-red-700', chip: 'bg-red-700 text-white' },
  violet: { label: 'Violeta', dot: 'bg-violet-700', chip: 'bg-violet-700 text-white' },
  gray: { label: 'Gris', dot: 'bg-gray-600', chip: 'bg-gray-600 text-white' },
} as const;
export type TagColor = keyof typeof TAG_COLORS;

export const tagChip = (color: string) => (color in TAG_COLORS ? TAG_COLORS[color as TagColor] : TAG_COLORS.gray).chip;

export const SCHEDULED_REASONS: Record<string, string> = {
  client_replied: 'Se canceló porque el cliente escribió antes.',
  opt_out: 'Se canceló porque el cliente pidió la baja.',
  account_not_writable: 'Se canceló porque la cuenta no estaba activa.',
  connection_unavailable: 'No salió: el número no estaba conectado.',
};

/** "2026-12-05T09:30" escrito en hora de Argentina (UTC-3, sin horario de verano) → ISO. */
export function argentinaToIso(local: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local)) return null;
  const date = new Date(`${local}:00-03:00`);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}
