/**
 * Separación por dominio entre la landing y el panel (docs/DEPLOYMENT.md, "Dominio y subdominios").
 * Los dos dominios apuntan al mismo proyecto de Vercel; esta regla decide qué se muestra en cada uno:
 * - `inmopanel.seise.com.ar` es la landing: las rutas del panel y de acceso se redirigen al dominio de la app.
 * - `app.inmopanel.seise.com.ar` es el panel: su raíz lleva directo al panel en lugar de mostrar la landing.
 * Cualquier otro host (localhost, `*.vercel.app`, previews) queda sin cambios, para no afectar la beta ni el desarrollo.
 */
export const LANDING_HOST = 'inmopanel.seise.com.ar';
export const APP_HOST = 'app.inmopanel.seise.com.ar';

/** Rutas que pertenecen a la app y no se sirven en el dominio de la landing. */
const APP_PREFIXES = [
  '/panel',
  '/bandeja',
  '/plataforma',
  '/ingresar',
  '/registro',
  '/crear-inmobiliaria',
  '/recuperar',
  '/restablecer',
  '/seleccionar-inmobiliaria',
  '/aceptar-terminos',
  '/invitacion',
  '/auth',
];

function isAppPath(pathname: string): boolean {
  return APP_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

/** Host sin puerto y en minúsculas. */
export function normalizeHost(raw: string | null | undefined): string {
  return (raw ?? '').split(',')[0]!.trim().toLowerCase().replace(/:\d+$/, '');
}

/**
 * URL a la que hay que redirigir, o `null` si el pedido se sirve tal cual.
 * Devuelve una ruta relativa (mismo host) o una URL absoluta (otro host).
 */
export function hostRedirect(rawHost: string | null | undefined, pathname: string, search: string): string | null {
  const host = normalizeHost(rawHost);

  if (host === APP_HOST && pathname === '/') return `/panel${search}`;

  if (host === LANDING_HOST && isAppPath(pathname)) return `https://${APP_HOST}${pathname}${search}`;

  return null;
}
