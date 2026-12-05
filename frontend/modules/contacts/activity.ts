// Texto de cada entrada del historial: el mismo en la ficha del contacto y en "Hoy".

export const SOURCES: Record<string, string> = { manual: 'Carga manual', whatsapp: 'WhatsApp', import: 'Importación' };

export function activityText(activity: { kind: string; body: string; metadata: unknown }, names: Map<string, string>): string {
  const meta = (activity.metadata ?? {}) as Record<string, unknown>;
  switch (activity.kind) {
    case 'contact_created':
      return `Contacto creado (${SOURCES[String(meta.source)] ?? 'carga manual'}).`;
    case 'assigned':
      return meta.to ? `Asignado a ${names.get(String(meta.to)) ?? 'un miembro del equipo'}.` : 'Quedó sin asignar.';
    case 'do_not_contact':
      return meta.value ? 'Marcado como "no contactar".' : 'Se quitó la marca "no contactar".';
    case 'search_created':
      return 'Se cargó una búsqueda.';
    case 'stage_changed':
      return `Búsqueda movida a "${String(meta.stage ?? 'otra etapa')}".`;
    case 'appointment':
      return meta.status === 'done' ? 'Visita realizada.' : meta.status === 'cancelled' ? 'Visita cancelada.' : meta.status === 'no_show' ? 'No asistió a la visita.' : 'Visita agendada.';
    case 'property_sent':
      return `Se le envió por WhatsApp la ficha de "${String(meta.property_title ?? 'una propiedad')}".`;
    case 'contact_merged':
      return `Se unificó con "${String(meta.merged_name ?? 'otro contacto')}".`;
    default:
      return activity.body;
  }
}
