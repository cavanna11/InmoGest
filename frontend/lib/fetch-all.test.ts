import { describe, expect, it, vi } from 'vitest';
import { fetchAll, FetchAllError } from './fetch-all.ts';

/** Servidor de mentira: nunca devuelve más de `cap` filas por pedido, como `max_rows` en PostgREST. */
function server(total: number, cap = 1000) {
  const rows = Array.from({ length: total }, (_, index) => index);
  return vi.fn(async (from: number, to: number) => ({ data: rows.slice(from, Math.min(to + 1, from + cap)), error: null }));
}

describe('fetchAll', () => {
  it('trae todas las filas cuando hay más que el tope por respuesta', async () => {
    const rows = await fetchAll(server(2500));
    expect(rows).toHaveLength(2500);
    expect(rows.at(-1)).toBe(2499);
  });

  it('no pierde filas si el servidor tiene un tope menor que el tramo pedido', async () => {
    expect(await fetchAll(server(1200, 500))).toHaveLength(1200);
  });

  it('sin filas devuelve una lista vacía', async () => {
    expect(await fetchAll(server(0))).toEqual([]);
  });

  it('si un tramo falla, falla entero en vez de devolver una parte', async () => {
    const page = vi.fn(async (from: number) => (from === 0 ? { data: [1], error: null } : { data: null, error: { message: 'caída' } }));
    await expect(fetchAll(page)).rejects.toBeInstanceOf(FetchAllError);
  });

  it('corta con error al superar el máximo pedido', async () => {
    await expect(fetchAll(server(3000), 2000)).rejects.toThrow('too_many_rows');
  });
});
