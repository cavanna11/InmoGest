import { describe, expect, it } from 'vitest';
import { budgetNote, matchBreakdown, type BreakdownProperty, type BreakdownSearch } from './match-breakdown.ts';

const search: BreakdownSearch = {
  operation: 'sale',
  budget_min: 80000,
  budget_max: 125000,
  currency: 'USD',
  min_rooms: 3,
  min_bedrooms: null,
  required_features: ['balcony'],
  desired_features: ['garage', 'elevator'],
  client_search_locations: [{ name: 'Belgrano' }],
};

const property: BreakdownProperty = {
  property_type: 'apartment',
  price: 128000,
  currency: 'USD',
  rooms: 3,
  bedrooms: 2,
  neighborhood: 'Belgrano',
  city: 'CABA',
};

const match = { missing_features: ['garage'], over_budget: true, exchange_rate: null };

describe('matchBreakdown', () => {
  it('lista los obligatorios que cumple', () => {
    const { mandatory } = matchBreakdown(search, property, match);
    expect(mandatory.map((item) => item.label)).toEqual(['Departamento en venta', 'Zona: Belgrano', '3 amb. (pide 3 o más)', 'Balcón']);
    expect(mandatory.every((item) => item.met)).toBe(true);
  });

  it('separa los deseables cumplidos de los que faltan, con los cumplidos primero', () => {
    const { desired } = matchBreakdown(search, property, match);
    expect(desired.map((item) => item.met)).toEqual([true, false]);
    expect(desired[1]?.label).toMatch(/cochera/i);
  });

  it('sin zonas ni mínimos no inventa criterios', () => {
    const open = { ...search, client_search_locations: [], min_rooms: null, required_features: [], desired_features: [] };
    const result = matchBreakdown(open, property, match);
    expect(result.mandatory).toHaveLength(1);
    expect(result.desired).toEqual([]);
  });
});

describe('budgetNote', () => {
  it('dice cuánto supera el máximo', () => {
    expect(budgetNote(search, property, match)).toEqual({ over: true, text: 'USD 3.000 sobre el máximo (+2,4 %)', rate: null });
  });

  it('dentro del presupuesto', () => {
    expect(budgetNote(search, { ...property, price: 100000 }, { ...match, over_budget: false })?.text).toBe('Dentro del presupuesto');
  });

  it('compara en la moneda de la búsqueda con la cotización usada', () => {
    const pesos = { ...property, price: 130_000_000, currency: 'ARS' };
    expect(budgetNote(search, pesos, { ...match, exchange_rate: 1000 })).toEqual({ over: true, text: 'USD 5.000 sobre el máximo (+4 %)', rate: 1000 });
  });

  it('sin presupuesto no dice nada', () => {
    expect(budgetNote({ ...search, budget_min: null, budget_max: null }, property, match)).toBeNull();
  });
});
