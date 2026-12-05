// Texto de las opciones de los selectores de la agenda: el mismo en la lista inicial y en la búsqueda.

export const contactOption = (contact: { id: string; full_name: string }) => ({ value: contact.id, label: contact.full_name });

export const propertyOption = (property: { id: string; code: string | null; title: string }) => ({
  value: property.id,
  label: `${property.code ? `${property.code} · ` : ''}${property.title}`,
});
