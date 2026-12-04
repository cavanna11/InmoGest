import { describe, expect, it } from 'vitest';
import { APP_HOST, LANDING_HOST, hostRedirect, normalizeHost } from './host-routing.ts';

describe('normalizeHost', () => {
  it('quita el puerto, pasa a minúsculas y toma el primer valor', () => {
    expect(normalizeHost('App.InmoPanel.seise.com.ar:443')).toBe('app.inmopanel.seise.com.ar');
    expect(normalizeHost('a.test, b.test')).toBe('a.test');
    expect(normalizeHost(null)).toBe('');
  });
});

describe('hostRedirect en el dominio de la app', () => {
  it('lleva la raíz al panel y conserva la consulta', () => {
    expect(hostRedirect(APP_HOST, '/', '')).toBe('/panel');
    expect(hostRedirect(APP_HOST, '/', '?x=1')).toBe('/panel?x=1');
  });

  it.each(['/panel', '/ingresar', '/p/inmo/casa', '/api/health', '/legal/terminos'])('no toca %s', (path) => {
    expect(hostRedirect(APP_HOST, path, '')).toBeNull();
  });
});

describe('hostRedirect en el dominio de la landing', () => {
  it('no toca la landing ni las páginas públicas', () => {
    for (const path of ['/', '/legal/terminos', '/p/inmo/casa', '/api/health', '/api/webhooks/evolution/x', '/sitemap.xml']) {
      expect(hostRedirect(LANDING_HOST, path, '')).toBeNull();
    }
  });

  it.each(['/panel', '/bandeja', '/panel/contactos', '/plataforma', '/ingresar', '/registro', '/invitacion/abc', '/auth/confirm', '/restablecer'])(
    'redirige %s al dominio de la app',
    (path) => {
      expect(hostRedirect(LANDING_HOST, path, '?next=%2Fpanel')).toBe(`https://${APP_HOST}${path}?next=%2Fpanel`);
    },
  );

  it('no confunde rutas que solo empiezan parecido', () => {
    expect(hostRedirect(LANDING_HOST, '/panelista', '')).toBeNull();
    expect(hostRedirect(LANDING_HOST, '/ingresar-ahora', '')).toBeNull();
  });
});

describe('hostRedirect en otros hosts', () => {
  it.each(['localhost:3000', 'inmopanel-beta.vercel.app', 'seise.com.ar', '', null, undefined])('no cambia nada en %j', (host) => {
    expect(hostRedirect(host, '/', '')).toBeNull();
    expect(hostRedirect(host, '/panel', '')).toBeNull();
  });
});
