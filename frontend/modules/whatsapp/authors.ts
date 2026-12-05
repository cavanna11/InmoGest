/** Nombre de quien escribió algo. Soporte de SEISE no figura en el equipo: a sí mismo se ve como «Vos». */
export function authorName(members: Array<{ userId: string; name: string }>, authorId: string | null, viewerId: string): string {
  const member = members.find((item) => item.userId === authorId);
  if (member) return member.name;
  return authorId === viewerId ? 'Vos' : 'Ex integrante';
}
