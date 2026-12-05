// PostgREST corta cada respuesta en `max_rows` (1.000 por defecto) sin avisar. Cuando una operación
// necesita todas las filas (exportar, detectar duplicados, contar sobre toda la cartera), se leen por
// tramos hasta que no quede nada. La consulta tiene que tener un orden estable (terminar en `id`).

const PAGE_SIZE = 1000;

type Page<T> = { data: T[] | null; error: { message: string } | null };

export class FetchAllError extends Error {}

export async function fetchAll<T>(page: (from: number, to: number) => PromiseLike<Page<T>>, maxRows = 100_000): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await page(rows.length, rows.length + PAGE_SIZE - 1);
    // Nunca se devuelve una lista parcial como si estuviera completa.
    if (error) throw new FetchAllError(error.message);
    // Se avanza por lo recibido y se corta recién con un tramo vacío: así funciona aunque el servidor
    // tenga un tope menor que el tramo pedido.
    if (!data || data.length === 0) return rows;
    rows.push(...data);
    if (rows.length > maxRows) throw new FetchAllError('too_many_rows');
  }
}
