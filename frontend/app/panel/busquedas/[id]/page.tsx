import { formatDateTime, formatPhone } from '@inmogest/shared';
import { Phone } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { z } from 'zod';
import { Button } from '@/components/ui/button.tsx';
import { Select } from '@/components/ui/form-controls.tsx';
import { PageHeader } from '@/components/ui/page-header.tsx';
import { Alert, Badge, Card, CardTitle } from '@/components/ui/surfaces.tsx';
import { requireActiveOrganization } from '@/lib/tenant.ts';
import { getActiveMembers } from '@/modules/contacts/queries.ts';
import { getOrganizationDetails } from '@/modules/organization/queries.ts';
import { moveStageAction, setMatchStatusAction } from '@/modules/searches/actions.ts';
import { SearchForm } from '@/modules/searches/components.tsx';
import { budgetLabel } from '@/modules/searches/format.ts';
import { MatchCard } from '@/modules/searches/match-card.tsx';
import { StartConversationButton } from '@/modules/whatsapp/components.tsx';
import { SendMatchButton } from '@/modules/whatsapp/send-match.tsx';
import { getSearch, getSearchMatches, getStageHistory, getStages } from '@/modules/searches/queries.ts';
import { PageSkeleton } from '@/components/ui/page-skeleton.tsx';

export const metadata: Metadata = { title: 'Búsqueda' };

// Ficha de una búsqueda: coincidencias con puntaje y motivo (F-12), etapa (F-13) y criterios (F-11).
export default function SearchPage({ params }: PageProps<'/panel/busquedas/[id]'>) {
  return (
    <div className="grid grid-cols-1 gap-6">
      <Link href="/panel/busquedas" className="text-sm text-muted-foreground hover:text-foreground">
        ← Búsquedas
      </Link>
      <Suspense fallback={<PageSkeleton variant="detail" label="Cargando búsqueda…" />}>
        <Search params={params} />
      </Suspense>
    </div>
  );
}

async function Search({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const { user, organization } = await requireActiveOrganization(`/panel/busquedas/${id}`);
  const search = await getSearch(organization.id, id);
  if (!search) notFound();

  const [matches, stages, history, members, details] = await Promise.all([
    getSearchMatches(organization.id, id),
    getStages(organization.id),
    getStageHistory(organization.id, id),
    getActiveMembers(organization.id),
    getOrganizationDetails(organization.id),
  ]);
  const stageMap = new Map(stages.map((stage) => [stage.id, stage]));
  const stage = stageMap.get(search.stage_id);
  const names = new Map(members.map((member) => [member.userId, member.name]));
  const canWrite = organization.canWrite;
  const active = matches.filter((match) => !match.stale && match.status !== 'dismissed');
  const archived = matches.filter((match) => match.stale || match.status === 'dismissed');
  const contactName = search.contacts?.full_name ?? 'este cliente';
  const phone = search.contacts?.contact_phones[0]?.phone_e164 ?? null;
  const reachable = !search.contacts?.do_not_contact;

  return (
    <>
      <PageHeader
        section="busquedas"
        title={
          <Link href={`/panel/contactos/${search.contact_id}`} className="hover:text-primary">
            {search.contacts?.full_name ?? 'Contacto'}
          </Link>
        }
        description={budgetLabel(search.budget_min, search.budget_max, search.currency)}
        badge={stage ? <Badge variant={stage.kind === 'won' ? 'success' : stage.kind === 'lost' ? 'default' : 'brand'}>{stage.name}</Badge> : null}
      />
      {!canWrite ? <Alert variant="warning">La cuenta está en solo lectura: podés consultar, pero no modificar.</Alert> : null}
      {stage && stage.kind !== 'open' ? <Alert>Esta búsqueda está cerrada: no genera coincidencias nuevas. Las anteriores se conservan.</Alert> : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="grid min-w-0 grid-cols-1 content-start gap-6">
          <section aria-labelledby="coincidencias" className="grid grid-cols-1 gap-3">
            <header className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="coincidencias" className="text-lg font-semibold tracking-tight">
                Coincidencias
                {active.length > 0 ? <span className="ml-2 text-sm font-medium text-muted-foreground tabular-nums">{active.length}</span> : null}
              </h2>
              {active.length > 0 ? <p className="text-xs text-muted-foreground">El porcentaje mide cuántos deseables cumple cada propiedad.</p> : null}
            </header>
            {active.length === 0 ? (
              <Card>
                <p className="text-sm text-muted-foreground">Todavía no hay propiedades que cumplan. Cuando entre una, te avisamos.</p>
              </Card>
            ) : (
              <ul className="grid grid-cols-1 gap-3">
                {active.map((match) => {
                  const property = match.properties;
                  if (!property) return null;
                  const sendable = canWrite && reachable && match.status !== 'sent' && (property.status === 'available' || property.status === 'reserved');
                  return (
                    <li key={match.id}>
                      <MatchCard
                        search={search}
                        match={match}
                        property={property}
                        actions={
                          canWrite ? (
                            <>
                              {sendable ? (
                                <SendMatchButton contactId={search.contact_id} propertyId={property.id} contactName={contactName} label="Enviar ficha por WhatsApp" />
                              ) : null}
                              <span className="ml-auto flex flex-wrap items-center gap-1">
                                {[
                                  match.status === 'new' ? { value: 'seen', label: 'Marcar vista' } : null,
                                  match.status !== 'sent' ? { value: 'sent', label: 'Marcar enviada' } : null,
                                  { value: 'dismissed', label: 'Descartar' },
                                ]
                                  .filter((option) => option !== null)
                                  .map((option) => (
                                    <form key={option.value} action={setMatchStatusAction}>
                                      <input type="hidden" name="matchId" value={match.id} />
                                      <input type="hidden" name="searchId" value={search.id} />
                                      <input type="hidden" name="status" value={option.value} />
                                      <Button type="submit" variant="ghost" size="sm">
                                        {option.label}
                                      </Button>
                                    </form>
                                  ))}
                              </span>
                            </>
                          ) : null
                        }
                      />
                    </li>
                  );
                })}
              </ul>
            )}
            {archived.length > 0 ? (
              <details className="text-sm">
                <summary className="cursor-pointer text-muted-foreground">Historial: {archived.length} que ya no aplican o se descartaron</summary>
                <ul className="mt-2 grid gap-1">
                  {archived.map((match) => (
                    <li key={match.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted px-3 py-2">
                      <Link href={`/panel/propiedades/${match.properties?.id}`} className="hover:text-primary">
                        {match.properties?.code} · {match.properties?.title}
                      </Link>
                      {canWrite && match.status === 'dismissed' && !match.stale ? (
                        <form action={setMatchStatusAction}>
                          <input type="hidden" name="matchId" value={match.id} />
                          <input type="hidden" name="searchId" value={search.id} />
                          <input type="hidden" name="status" value="seen" />
                          <Button type="submit" variant="ghost" size="sm">
                            Recuperar
                          </Button>
                        </form>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </details>
            ) : null}
          </section>

          <Card>
            <CardTitle>Criterios</CardTitle>
            <div className="mt-4">
              {canWrite ? (
                <SearchForm
                  values={{
                    id: search.id,
                    contactId: search.contact_id,
                    operation: search.operation,
                    propertyTypes: search.property_types,
                    budgetMin: search.budget_min,
                    budgetMax: search.budget_max,
                    currency: search.currency,
                    tolerance: search.budget_tolerance_pct,
                    minRooms: search.min_rooms,
                    minBedrooms: search.min_bedrooms,
                    locations: search.client_search_locations.map((zone) => zone.name).join(', '),
                    required: search.required_features,
                    desired: search.desired_features,
                    notes: search.notes,
                    assignedUserId: search.assigned_user_id,
                  }}
                  members={members}
                  canReassign={organization.isOwner || Boolean(details?.agents_can_reassign)}
                  currentUserId={user.id}
                />
              ) : (
                <p className="text-sm text-muted-foreground">Disponibles cuando la cuenta vuelva a estar activa.</p>
              )}
            </div>
          </Card>
        </div>

        <div className="grid min-w-0 grid-cols-1 content-start gap-6 max-lg:order-first">
          <Card>
            <CardTitle>Cliente interesado</CardTitle>
            <p className="mt-3">
              <Link href={`/panel/contactos/${search.contact_id}`} className="font-semibold hover:text-primary hover:underline">
                {contactName}
              </Link>
              {phone ? <span className="block text-sm text-muted-foreground tabular-nums">{formatPhone(phone)}</span> : null}
            </p>
            <dl className="mt-3 grid gap-0.5 text-sm">
              <dt className="text-muted-foreground">Agente a cargo</dt>
              <dd className="font-medium">{search.assigned_user_id ? (names.get(search.assigned_user_id) ?? 'Ex miembro del equipo') : 'Sin asignar'}</dd>
            </dl>
            {!reachable ? (
              <p className="mt-3">
                <Badge variant="destructive">No contactar</Badge>
              </p>
            ) : phone ? (
              <div className="mt-4 flex flex-wrap items-start gap-2">
                {canWrite ? <StartConversationButton contactId={search.contact_id} /> : null}
                <Button asChild variant="outline" size="sm">
                  <a href={`tel:${phone}`}>
                    <Phone aria-hidden="true" />
                    Llamar
                  </a>
                </Button>
              </div>
            ) : null}
          </Card>

          <Card>
            <CardTitle>Etapa del embudo</CardTitle>
            {canWrite ? (
              <form action={moveStageAction} className="mt-3 flex gap-2">
                <input type="hidden" name="searchId" value={search.id} />
                <label htmlFor="stageId" className="sr-only">
                  Etapa
                </label>
                <Select id="stageId" name="stageId" defaultValue={search.stage_id}>
                  {stages
                    .filter((option) => option.is_active || option.id === search.stage_id)
                    .map((option) => (
                      <option key={option.id} value={option.id} disabled={!option.is_active}>
                        {option.name}
                      </option>
                    ))}
                </Select>
                <Button type="submit" variant="outline">
                  Mover
                </Button>
              </form>
            ) : null}
            <ol className="mt-4 grid gap-3 border-l-2 border-primary-soft pl-5">
              {history.map((change) => (
                <li key={change.id} className="relative">
                  <span aria-hidden="true" className="absolute top-1.5 -left-[1.6rem] size-2.5 rounded-full bg-primary" />
                  <p className="text-xs text-muted-foreground">
                    {formatDateTime(change.created_at)}
                    {change.author_id ? ` · ${names.get(change.author_id) ?? 'Ex miembro del equipo'}` : ''}
                  </p>
                  <p className="text-sm">{stageMap.get(change.to_stage_id)?.name ?? 'Etapa'}</p>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>
    </>
  );
}
