import { formatMoney, fromDbNumeric, isCurrency } from '@inmogest/shared';
import { FEATURES, isFeature, OPERATION_LABELS, TYPE_LABELS, type PropertyOperation, type PropertyType } from '../properties/labels.ts';

// Explica una coincidencia ya calculada por la base (app.evaluate_match): no la vuelve a decidir. Una
// coincidencia vigente cumple todos los obligatorios; lo único que puede quedar "con reparo" es un
// precio por encima del máximo pero dentro de la tolerancia.

export type BreakdownSearch = {
  operation: PropertyOperation;
  budget_min: number | null;
  budget_max: number | null;
  currency: string;
  min_rooms: number | null;
  min_bedrooms: number | null;
  required_features: string[];
  desired_features: string[];
  client_search_locations: Array<{ name: string }>;
};

export type BreakdownProperty = {
  property_type: PropertyType;
  price: number | null;
  currency: string;
  rooms: number | null;
  bedrooms: number | null;
  neighborhood: string;
  city: string;
};

export type BreakdownMatch = { missing_features: string[]; over_budget: boolean; exchange_rate: number | null };

export type Criterion = { label: string; met: boolean };

export type BudgetNote = { over: boolean; text: string; rate: number | null };

const featureName = (key: string) => (isFeature(key) ? FEATURES[key] : key);

/** Precio de la propiedad en la moneda de la búsqueda (misma cuenta que la base, pesos por dólar). */
function inSearchCurrency(search: BreakdownSearch, property: BreakdownProperty, rate: number | null): number | null {
  if (property.price === null) return null;
  if (property.currency === search.currency) return property.price;
  if (rate === null || rate <= 0) return null;
  return property.currency === 'USD' ? property.price * rate : property.price / rate;
}

export function budgetNote(search: BreakdownSearch, property: BreakdownProperty, match: BreakdownMatch): BudgetNote | null {
  const currency = search.currency;
  if (!isCurrency(currency) || (search.budget_min === null && search.budget_max === null)) return null;
  const price = inSearchCurrency(search, property, match.exchange_rate);
  const rate = property.currency === search.currency ? null : match.exchange_rate;
  if (!match.over_budget) return { over: false, text: 'Dentro del presupuesto', rate };
  if (price === null || search.budget_max === null || price <= search.budget_max) {
    return { over: true, text: 'Por encima del máximo, dentro de la tolerancia', rate };
  }
  const difference = price - search.budget_max;
  const percent = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 1 }).format((difference / search.budget_max) * 100);
  const amount = formatMoney(fromDbNumeric(Math.round(difference * 100) / 100, currency));
  return { over: true, text: `${amount} sobre el máximo (+${percent} %)`, rate };
}

export function matchBreakdown(search: BreakdownSearch, property: BreakdownProperty, match: BreakdownMatch) {
  const mandatory: Criterion[] = [
    { label: `${TYPE_LABELS[property.property_type]} en ${OPERATION_LABELS[search.operation].toLowerCase()}`, met: true },
  ];
  if (search.client_search_locations.length > 0) {
    mandatory.push({ label: `Zona: ${property.neighborhood || property.city || 'pedida'}`, met: true });
  }
  if (search.min_rooms !== null && property.rooms !== null) {
    mandatory.push({ label: `${property.rooms} amb. (pide ${search.min_rooms} o más)`, met: true });
  }
  if (search.min_bedrooms !== null && property.bedrooms !== null) {
    mandatory.push({ label: `${property.bedrooms} dorm. (pide ${search.min_bedrooms} o más)`, met: true });
  }
  mandatory.push(...search.required_features.map((key) => ({ label: featureName(key), met: true })));

  const missing = new Set(match.missing_features);
  const desired: Criterion[] = search.desired_features
    .map((key) => ({ label: featureName(key), met: !missing.has(key) }))
    // Primero lo que cumple.
    .sort((a, b) => Number(b.met) - Number(a.met));

  return { mandatory, desired, budget: budgetNote(search, property, match) };
}
