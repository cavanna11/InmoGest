import { describe, expect, it } from 'vitest';
import { asInboxBase, inboxHref, initials, parseInboxParams, waitLabel } from './views.ts';

const ID = 'a1000000-0000-4000-a000-000000000001';

describe('parseInboxParams', () => {
  it('descarta vistas e identificadores que no existen', () => {
    expect(parseInboxParams({ v: 'cualquiera', c: 'no-es-uuid' })).toEqual({ view: 'all', search: '', conversationId: null, tagId: null, folderId: null });
  });

  it('lee vista, búsqueda recortada y conversación', () => {
    expect(parseInboxParams({ v: 'waiting', q: `  ${'a'.repeat(100)}  `, c: ID })).toEqual({ view: 'waiting', search: 'a'.repeat(80), conversationId: ID, tagId: null, folderId: null });
  });

  it('ignora parámetros repetidos', () => {
    expect(parseInboxParams({ v: ['mine', 'all'] }).view).toBe('all');
  });
});

describe('inboxHref', () => {
  const state = { view: 'all', search: '', conversationId: null, tagId: null, folderId: null } as const;

  it('no agrega parámetros por defecto', () => {
    expect(inboxHref('/panel/conversaciones', state)).toBe('/panel/conversaciones');
  });

  it('conserva lo que no cambia', () => {
    expect(inboxHref('/bandeja', { ...state, view: 'unread', search: 'ana' }, { conversationId: ID })).toBe(`/bandeja?v=unread&q=ana&c=${ID}`);
  });
});

describe('asInboxBase', () => {
  it('solo acepta las rutas de la bandeja', () => {
    expect(asInboxBase('/bandeja')).toBe('/bandeja');
    expect(asInboxBase('https://otro.example')).toBe('/panel/conversaciones');
  });
});

describe('initials', () => {
  it('toma dos iniciales y usa # para un teléfono', () => {
    expect(initials('ana maría lópez')).toBe('AM');
    expect(initials('Pam 💕')).toBe('P');
    expect(initials('+54 9 11 5555-0000')).toBe('#');
  });
});

describe('waitLabel', () => {
  const now = new Date('2026-12-04T12:00:00Z');
  it.each([
    ['2026-12-04T11:59:40Z', 'ahora'],
    ['2026-12-04T11:48:00Z', '12 min'],
    ['2026-12-04T09:00:00Z', '3 h'],
    ['2026-12-01T12:00:00Z', '3 d'],
  ])('%s → %s', (since, expected) => {
    expect(waitLabel(since, now)).toBe(expected);
  });
});

describe('filtros por etiqueta y carpeta', () => {
  it('van y vuelven por la URL', () => {
    const state = parseInboxParams({ e: ID, f: 'x' });
    expect([state.tagId, state.folderId]).toEqual([ID, null]);
    expect(inboxHref('/bandeja', state)).toBe(`/bandeja?e=${ID}`);
  });
});
