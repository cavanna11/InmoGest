import { formatDate, formatDateTime } from '@inmogest/shared';
import { CalendarPlus, Phone, SearchCheck } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Suspense } from 'react';
import { z } from 'zod';
import { Button } from '@/components/ui/button.tsx';
import { PageHeader } from '@/components/ui/page-header.tsx';
import { Alert, Badge, Card, CardTitle } from '@/components/ui/surfaces.tsx';
import { requireActiveOrganization } from '@/lib/tenant.ts';
import { activityText, SOURCES } from '@/modules/contacts/activity.ts';
import { ActivityForm, AddChannelForm, ChannelList, ContactEditForm, ReportDuplicateForm } from '@/modules/contacts/components.tsx';
import { getContactAgenda } from '@/modules/agenda/queries.ts';
import { relationshipFacts } from '@/modules/contacts/relationship.ts';
import { getActiveMembers, getActivities, getContact, getSimilarContacts } from '@/modules/contacts/queries.ts';
import { getOrganizationDetails } from '@/modules/organization/queries.ts';
import { StartConversationButton } from '@/modules/whatsapp/components.tsx';
import { budgetLabel } from '@/modules/searches/format.ts';
import { getStages, listSearches } from '@/modules/searches/queries.ts';
import { PageSkeleton } from '@/components/ui/page-skeleton.tsx';

export const metadata: Metadata = { title: 'Contacto' };

// Ficha del contacto (F-06, F-07, F-19, F-22, F-34).
export default function ContactPage({ params }: PageProps<'/panel/contactos/[id]'>) {
  return (
    <div className="grid grid-cols-1 gap-6">
      <Link href="/panel/contactos" className="text-sm text-muted-foreground hover:text-foreground">
        ← Contactos
      </Link>
      <Suspense fallback={<PageSkeleton variant="detail" label="Cargando contacto…" />}>
        <Contact params={params} />
      </Suspense>
    </div>
  );
}

async function Contact({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const { user, organization } = await requireActiveOrganization(`/panel/contactos/${id}`);
  const contact = await getContact(organization.id, id);
  if (!contact) notFound();
  // Un contacto unificado lleva al que lo absorbió.
  if (contact.merged_into_id) redirect(`/panel/contactos/${contact.merged_into_id}`);

  const [members, activities, details, similar, { searches }, stages, appointments] = await Promise.all([
    getActiveMembers(organization.id),
    getActivities(organization.id, id),
    getOrganizationDetails(organization.id),
    getSimilarContacts(organization.id, id, contact.full_name),
    listSearches(organization.id, user.id, { contactId: id }),
    getStages(organization.id),
    getContactAgenda(organization.id, id),
  ]);
  const names = new Map(members.map((member) => [member.userId, member.name]));
  const canWrite = organization.canWrite;
  const canReassign = organization.isOwner || Boolean(details?.agents_can_reassign);
  const mainPhone = contact.contact_phones[0]?.phone_e164 ?? null;
  const reachable = !contact.do_not_contact;
  const facts = relationshipFacts({
    agent: contact.assigned_user_id ? (names.get(contact.assigned_user_id) ?? 'Ex miembro del equipo') : null,
    searches: searches.length,
    matches: searches.reduce((total, search) => total + search.match_results.filter((match) => !match.stale && match.status !== 'dismissed').length, 0),
    appointments,
    lastActivityAt: activities[0]?.created_at ?? null,
  });

  return (
    <>
      <PageHeader
        section="contactos"
        title={contact.full_name}
        description={`${SOURCES[contact.source] ?? 'Carga manual'} · creado el ${formatDate(contact.created_at)}`}
        badge={
          <span className="flex flex-wrap gap-1">
            {contact.is_prospect ? <Badge variant="brand">Interesado</Badge> : null}
            {contact.is_owner ? <Badge variant="highlight">Propietario</Badge> : null}
            {contact.do_not_contact ? <Badge variant="destructive">No contactar</Badge> : null}
          </span>
        }
      />
      {!canWrite ? <Alert variant="warning">La cuenta está en solo lectura: podés consultar, pero no modificar.</Alert> : null}
      {canWrite || mainPhone ? (
        <div className="flex flex-wrap items-start gap-2">
          {canWrite && reachable && mainPhone ? <StartConversationButton contactId={contact.id} /> : null}
          {reachable && mainPhone ? (
            <Button asChild variant="outline" size="sm">
              <a href={`tel:${mainPhone}`}>
                <Phone aria-hidden="true" />
                Llamar
              </a>
            </Button>
          ) : null}
          {canWrite ? (
            <>
              <Button asChild variant="outline" size="sm">
                <Link href={`/panel/agenda?agendar=1&contacto=${contact.id}`}>
                  <CalendarPlus aria-hidden="true" />
                  Agendar visita
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link href={`/panel/busquedas/nueva?contacto=${contact.id}`}>
                  <SearchCheck aria-hidden="true" />
                  Cargar qué busca
                </Link>
              </Button>
            </>
          ) : null}
        </div>
      ) : null}

      <dl aria-label="Resumen de la relación" className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-border bg-border shadow-(--shadow-card) sm:grid-cols-2 lg:grid-cols-4">
        {facts.map((fact) => (
          <div key={fact.label} className="min-w-0 bg-surface p-4">
            <dt className="text-xs font-medium text-muted-foreground">{fact.label}</dt>
            <dd className="mt-1 font-semibold tabular-nums">{fact.value}</dd>
            {fact.detail ? <dd className="truncate text-xs text-muted-foreground">{fact.detail}</dd> : null}
          </div>
        ))}
      </dl>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="grid min-w-0 grid-cols-1 content-start gap-6">
          <Card id="historial" className="scroll-mt-20">
            <CardTitle>Historial</CardTitle>
            {canWrite ? (
              <div className="mt-4">
                <ActivityForm contactId={contact.id} />
              </div>
            ) : null}
            <ol className="mt-6 grid gap-4 border-l-2 border-primary-soft pl-5">
              {activities.map((activity) => (
                <li key={activity.id} className="relative">
                  <span
                    aria-hidden="true"
                    className={`absolute top-1.5 -left-[1.6rem] size-2.5 rounded-full ${activity.kind === 'note' || activity.kind === 'call' ? 'bg-highlight' : 'bg-primary'}`}
                  />
                  <p className="text-xs text-muted-foreground">
                    {formatDateTime(activity.created_at)}
                    {activity.author_id ? ` · ${names.get(activity.author_id) ?? 'Ex miembro del equipo'}` : ''}
                    {activity.kind === 'call' ? ' · Llamada' : activity.kind === 'note' ? ' · Nota' : ''}
                  </p>
                  <p className="mt-0.5 text-sm whitespace-pre-line">{activityText(activity, names)}</p>
                </li>
              ))}
            </ol>
          </Card>

          <Card>
            <CardTitle>Datos</CardTitle>
            <div className="mt-4">
              {canWrite ? (
                <ContactEditForm contact={contact} members={members} canReassign={canReassign} />
              ) : (
                <dl className="grid gap-2 text-sm">
                  <dt className="text-muted-foreground">Asignado a</dt>
                  <dd>{contact.assigned_user_id ? names.get(contact.assigned_user_id) : 'Sin asignar'}</dd>
                  <dt className="text-muted-foreground">Notas</dt>
                  <dd className="whitespace-pre-line">{contact.notes || '—'}</dd>
                </dl>
              )}
            </div>
          </Card>
        </div>

        <div className="grid min-w-0 grid-cols-1 content-start gap-6">
          <Card>
            <div className="flex items-center justify-between gap-2">
              <CardTitle>Búsquedas</CardTitle>
              {canWrite ? (
                <Button asChild size="sm" variant="secondary">
                  <Link href={`/panel/busquedas/nueva?contacto=${contact.id}`}>Nueva</Link>
                </Button>
              ) : null}
            </div>
            <ul className="mt-3 grid gap-2">
              {searches.length === 0 ? <li className="text-sm text-muted-foreground">Todavía no tiene búsquedas.</li> : null}
              {searches.map((search) => {
                const matches = search.match_results.filter((match) => !match.stale && match.status !== 'dismissed').length;
                return (
                  <li key={search.id}>
                    <Link href={`/panel/busquedas/${search.id}`} className="grid gap-1 rounded-md bg-muted px-3 py-2 text-sm hover:bg-primary-soft">
                      <span className="font-medium">{budgetLabel(search.budget_min, search.budget_max, search.currency)}</span>
                      <span className="text-xs text-muted-foreground">
                        {stages.find((stage) => stage.id === search.stage_id)?.name} · {matches === 1 ? '1 coincidencia' : `${matches} coincidencias`}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Card>

          <Card>
            <CardTitle>Teléfonos</CardTitle>
            <div className="mt-3">
              <ChannelList contactId={contact.id} kind="phone" items={contact.contact_phones.map((phone) => ({ id: phone.id, value: phone.phone_e164 }))} canWrite={canWrite} />
            </div>
            {canWrite ? (
              <div className="mt-3">
                <AddChannelForm contactId={contact.id} kind="phone" />
              </div>
            ) : null}
          </Card>

          <Card>
            <CardTitle>Emails</CardTitle>
            <div className="mt-3">
              <ChannelList contactId={contact.id} kind="email" items={contact.contact_emails.map((email) => ({ id: email.id, value: email.email }))} canWrite={canWrite} />
            </div>
            {canWrite ? (
              <div className="mt-3">
                <AddChannelForm contactId={contact.id} kind="email" />
              </div>
            ) : null}
          </Card>

          {canWrite ? (
            <Card>
              <CardTitle>¿Está repetido?</CardTitle>
              <p className="mt-1 text-sm text-muted-foreground">
                Reportalo y el dueño decide si se unifican. Nunca se unifican solos.
              </p>
              <div className="mt-4">
                <ReportDuplicateForm contactId={contact.id} candidates={similar} />
              </div>
            </Card>
          ) : null}
        </div>
      </div>

      {canWrite && reachable && mainPhone ? (
        <>
          {/* En el celular, escribir, llamar y agendar quedan siempre a mano. */}
          <div aria-hidden="true" className="h-16 md:hidden" />
          <nav aria-label="Acciones rápidas del contacto" className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-20 border-t border-border bg-surface/95 px-3 py-2 backdrop-blur md:hidden">
            <div className="grid grid-cols-2 gap-2">
              <Button asChild variant="outline" size="sm" className="h-10">
                <a href={`tel:${mainPhone}`}>
                  <Phone aria-hidden="true" />
                  Llamar
                </a>
              </Button>
              <Button asChild size="sm" className="h-10">
                <Link href={`/panel/agenda?agendar=1&contacto=${contact.id}`}>
                  <CalendarPlus aria-hidden="true" />
                  Agendar visita
                </Link>
              </Button>
            </div>
          </nav>
        </>
      ) : null}
    </>
  );
}
