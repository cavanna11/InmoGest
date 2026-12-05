/** Patrón "contiene" para LIKE/ILIKE, escapando los comodines que escriba la persona. */
export function likeTerm(value: string): string {
  return `%${value.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
}
