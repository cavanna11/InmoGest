import { NextResponse, type NextRequest } from 'next/server';
import { hostRedirect } from './lib/host-routing.ts';
import { updateSession } from './lib/supabase/proxy.ts';

export async function proxy(request: NextRequest) {
  // Landing y panel comparten proyecto pero viven en dominios distintos (lib/host-routing.ts).
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
  const { pathname, search } = request.nextUrl;
  const target = hostRedirect(host, pathname, search);
  if (target) {
    const url = target.startsWith('/') ? new URL(target, request.url) : new URL(target);
    return NextResponse.redirect(url, 307);
  }

  return updateSession(request);
}

export const config = {
  // Excluye archivos estáticos, imágenes optimizadas y el health check.
  matcher: ['/((?!_next/static|_next/image|favicon.ico|api/health|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)'],
};
