const BASE = 'http://interno.invalid';

/** Tabulaciones, saltos de línea y demás caracteres de control. */
const CONTROL_CHARACTERS = /\p{Cc}/u;

/**
 * Valida un destino de redirección recibido por parámetro (`next`). Solo rutas internas: evita
 * redirecciones abiertas a otros sitios (ej. "//evil.test" o "https://evil.test").
 */
export function safeNext(value: unknown, fallback = '/panel'): string {
  if (typeof value !== 'string' || value.length === 0 || value.length > 500) return fallback;
  if (!value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return fallback;
  // El navegador descarta las tabulaciones y los saltos de línea al resolver una URL: una ruta con
  // una tabulación entre las dos primeras barras termina en otro dominio.
  if (CONTROL_CHARACTERS.test(value)) return fallback;
  // Segunda barrera: resuelta contra un origen cualquiera, la ruta tiene que quedarse en él.
  if (new URL(value, BASE).origin !== BASE) return fallback;
  return value;
}
