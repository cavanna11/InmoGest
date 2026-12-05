// Respuestas guardadas (F-40): se buscan escribiendo "/" en el cuadro de mensaje.

export type SavedReply = { id: string; title: string; body: string };

/** Nombre de pila para saludar, o vacío si lo guardado no parece un nombre (un número, un apodo raro). */
export function greetingName(fullName: string): string {
  const first = fullName.trim().split(/\s+/)[0] ?? '';
  return /^\p{L}{2,}$/u.test(first) ? `${first.charAt(0).toUpperCase()}${first.slice(1).toLowerCase()}` : '';
}

/** El "/palabra" que se está escribiendo justo antes del cursor, al principio o después de un espacio. */
export function findSlashQuery(text: string, caret: number): { start: number; query: string } | null {
  const match = /(?:^|\s)\/([^\s/]{0,40})$/.exec(text.slice(0, caret));
  if (!match) return null;
  const query = match[1] ?? '';
  return { start: caret - query.length - 1, query };
}

const plain = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Primero las que empiezan así, después las que lo contienen en el nombre o en el texto. */
export function filterReplies<T extends SavedReply>(replies: T[], query: string): T[] {
  const wanted = plain(query);
  const rank = (reply: T) => {
    const title = plain(reply.title);
    if (title.startsWith(wanted)) return 0;
    if (title.includes(wanted)) return 1;
    return plain(reply.body).includes(wanted) ? 2 : 3;
  };
  return replies
    .map((reply) => ({ reply, rank: rank(reply) }))
    .filter((item) => item.rank < 3)
    .sort((a, b) => a.rank - b.rank)
    .map((item) => item.reply);
}

/** Reemplaza {nombre} por el nombre del cliente; sin nombre, no deja el hueco. */
export function fillReply(body: string, contactName: string): string {
  const name = greetingName(contactName);
  return name ? body.replace(/\{nombre\}/gi, name) : body.replace(/ ?\{nombre\}/gi, '');
}
