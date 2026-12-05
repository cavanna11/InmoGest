import { describe, expect, it } from 'vitest';
import { argentinaToIso, matchGreeting } from './labels.ts';

describe('matchGreeting', () => {
  it('saluda por el nombre solo cuando parece un nombre', () => {
    expect(matchGreeting('ANA lópez')).toBe('Hola Ana, tenemos una propiedad que puede servirte:');
    expect(matchGreeting('+54 9 11 5555-0000')).toBe('Hola, tenemos una propiedad que puede servirte:');
    expect(matchGreeting('✨ J')).toBe('Hola, tenemos una propiedad que puede servirte:');
  });
});

describe('argentinaToIso', () => {
  it('interpreta la hora como argentina', () => {
    expect(argentinaToIso('2026-12-05T09:30')).toBe('2026-12-05T12:30:00.000Z');
    expect(argentinaToIso('mañana')).toBeNull();
  });
});
