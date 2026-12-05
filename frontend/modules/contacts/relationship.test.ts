import { describe, expect, it } from 'vitest';
import { nextAppointment, relationshipFacts } from './relationship.ts';

const now = new Date('2026-12-04T12:00:00Z');
const visit = (starts_at: string, status = 'scheduled') => ({ starts_at, status, properties: { code: 'PRO-000001', title: 'Casa' } });

describe('nextAppointment', () => {
  it('elige la agendada más cercana que no pasó', () => {
    const list = [visit('2026-12-20T12:00:00Z'), visit('2026-12-01T12:00:00Z'), visit('2026-12-06T12:00:00Z'), visit('2026-12-05T12:00:00Z', 'cancelled')];
    expect(nextAppointment(list, now)?.starts_at).toBe('2026-12-06T12:00:00Z');
  });

  it('sin visitas futuras no devuelve nada', () => {
    expect(nextAppointment([visit('2026-11-01T12:00:00Z')], now)).toBeNull();
  });
});

describe('relationshipFacts', () => {
  it('no inventa datos cuando no hay nada registrado', () => {
    const facts = relationshipFacts({ agent: null, searches: 0, matches: 0, appointments: [], lastActivityAt: null, now });
    expect(facts.map((fact) => fact.value)).toEqual(['Sin asignar', 'Ninguna', 'Sin visitas agendadas', 'Sin movimientos']);
  });

  it('resume búsquedas y próxima visita', () => {
    const facts = relationshipFacts({ agent: 'Valeria', searches: 1, matches: 2, appointments: [visit('2026-12-06T12:00:00Z')], lastActivityAt: now.toISOString(), now });
    expect(facts[1]).toMatchObject({ value: '1 búsqueda', detail: '2 propiedades le sirven' });
    expect(facts[2]?.detail).toBe('PRO-000001 · Casa');
  });
});
