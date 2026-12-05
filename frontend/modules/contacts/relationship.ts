import { formatDate, formatDateTime } from '@inmogest/shared';

// Resumen de la relación con un contacto: se arma solo con lo que ya está registrado.

type Appointment = { starts_at: string; status: string; properties: { code: string | null; title: string } | null };

/** La visita agendada más cercana que todavía no pasó. */
export function nextAppointment<T extends { starts_at: string; status: string }>(appointments: T[], now: Date = new Date()): T | null {
  return (
    appointments
      .filter((appointment) => appointment.status === 'scheduled' && new Date(appointment.starts_at) >= now)
      .sort((a, b) => a.starts_at.localeCompare(b.starts_at))[0] ?? null
  );
}

export function relationshipFacts(input: {
  agent: string | null;
  searches: number;
  matches: number;
  appointments: Appointment[];
  lastActivityAt: string | null;
  now?: Date;
}) {
  const next = nextAppointment(input.appointments, input.now);
  const count = (value: number, one: string, many: string) => `${value} ${value === 1 ? one : many}`;
  return [
    { label: 'Agente a cargo', value: input.agent ?? 'Sin asignar', detail: null },
    {
      label: 'Búsquedas',
      value: input.searches === 0 ? 'Ninguna' : count(input.searches, 'búsqueda', 'búsquedas'),
      detail: input.searches === 0 ? null : count(input.matches, 'propiedad le sirve', 'propiedades le sirven'),
    },
    {
      label: 'Próxima visita',
      value: next ? formatDateTime(next.starts_at) : 'Sin visitas agendadas',
      detail: next?.properties ? [next.properties.code, next.properties.title].filter(Boolean).join(' · ') : null,
    },
    { label: 'Último movimiento', value: input.lastActivityAt ? formatDate(input.lastActivityAt) : 'Sin movimientos', detail: null },
  ];
}
