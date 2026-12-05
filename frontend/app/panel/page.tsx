import { formatPhone, formatTime, TIME_ZONE } from '@inmogest/shared';
import { Building2, CalendarCheck, CalendarDays, ChevronDown, History, ListTodo, MessageCircle, Sparkles, Store, Target, UserPlus, UserRoundSearch } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Suspense } from 'react';
import { Button } from '@/components/ui/button.tsx';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible.tsx';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty.tsx';
import { PageHeader } from '@/components/ui/page-header.tsx';
import { PageSkeleton } from '@/components/ui/page-skeleton.tsx';
import { Panel, panelRowLink, PanelRows } from '@/components/ui/panel.tsx';
import { PropertyCode } from '@/components/ui/property-code.tsx';
import { ScoreRing } from '@/components/ui/score-ring.tsx';
import { StatStrip } from '@/components/ui/stat.tsx';
import { Badge } from '@/components/ui/surfaces.tsx';
import { requireActiveOrganization, type ActiveOrganization } from '@/lib/tenant.ts';
import { cn } from '@/lib/utils.ts';
import { activityText } from '@/modules/contacts/activity.ts';
import { getActiveMembers } from '@/modules/contacts/queries.ts';
import { getMercadoLibreConnection } from '@/modules/integrations/queries.ts';
import { setOnboardingStepAction } from '@/modules/onboarding/actions.ts';
import { getOnboardingProgress, type OnboardingStep } from '@/modules/organization/queries.ts';
import {
  getContactsToFollowUp,
  getDueTasks,
  getPortfolioPulse,
  getRecentMatches,
  getTeamActivity,
  getTodayAppointments,
  getUnansweredConversations,
  getUnpublishedProperties,
  STALE_DAYS,
  todayRange,
} from '@/modules/panel/today-queries.ts';
import { matchReason } from '@/modules/searches/format.ts';
import { StartConversationButton } from '@/modules/whatsapp/components.tsx';
import { conversationTime } from '@/modules/whatsapp/labels.ts';
import { hasActiveConnection } from '@/modules/whatsapp/queries.ts';

export const metadata: Metadata = { title: 'Hoy' };

// "Hoy": lo que necesita atención en el día (consultas sin responder, visitas, clientes para retomar,
// tareas y propiedades sin publicar). No es un tablero de números: cada fila lleva a resolverla.
export default function TodayPage() {
  return (
    <Suspense fallback={<PageSkeleton variant="cards" label="Cargando lo de hoy…" />}>
      <Today />
    </Suspense>
  );
}

// Asistente de configuración (CU-01 paso 5, F-03): queda arriba, chico, hasta completarse.
const STEPS: Array<{ step: OnboardingStep; title: string; description: string; href: string }> = [
  { step: 'organization', title: 'Datos y logo de la inmobiliaria', description: 'Nombre, contacto, moneda y logo.', href: '/panel/configuracion' },
  { step: 'team', title: 'Invitá a tu equipo', description: 'Sumá a los agentes de la inmobiliaria.', href: '/panel/equipo' },
  { step: 'whatsapp', title: 'Conectá WhatsApp', description: 'El número de la inmobiliaria, con un código QR.', href: '/panel/whatsapp' },
  { step: 'data', title: 'Cargá o importá propiedades y contactos', description: 'A mano o desde una planilla.', href: '/panel/importar' },
];

const longDate = new Intl.DateTimeFormat('es-AR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: TIME_ZONE });

function sinceText(iso: string, now: Date): string {
  const days = Math.floor((now.getTime() - new Date(iso).getTime()) / 86_400_000);
  return days <= 0 ? 'hoy' : days === 1 ? 'hace 1 día' : `hace ${days} días`;
}

function plural(count: number, one: string, many: string) {
  return `${count} ${count === 1 ? one : many}`;
}

async function Today() {
  const { organization } = await requireActiveOrganization('/panel');
  const { start, end, now } = todayRange();
  const [unanswered, visits, followUp, tasks, unpublished, members, connected, mercadoLibre, progress, pulse, matches, activity] = await Promise.all([
    getUnansweredConversations(organization.id),
    getTodayAppointments(organization.id, start, end),
    getContactsToFollowUp(organization.id, now),
    getDueTasks(organization.id, end),
    getUnpublishedProperties(organization.id),
    getActiveMembers(organization.id),
    hasActiveConnection(organization.id),
    getMercadoLibreConnection(organization.id),
    organization.isOwner ? getOnboardingProgress(organization.id) : Promise.resolve(null),
    getPortfolioPulse(organization.id, now),
    getRecentMatches(organization.id),
    getTeamActivity(organization.id),
  ]);
  const names = new Map(members.map((member) => [member.userId, member.name]));
  const showAgent = members.length > 1;
  const mlConnected = mercadoLibre?.status === 'connected';
  const overdue = tasks.items.filter((task) => new Date(task.due_at).getTime() < now.getTime()).length;

  const pending = [
    unanswered.total > 0 ? plural(unanswered.total, 'conversación sin responder', 'conversaciones sin responder') : null,
    visits.length > 0 ? plural(visits.length, 'visita', 'visitas') : null,
    followUp.total > 0 ? plural(followUp.total, 'cliente para retomar', 'clientes para retomar') : null,
    tasks.total > 0 ? plural(tasks.total, 'tarea', 'tareas') : null,
  ].filter(Boolean);
  const formatted = longDate.format(now);
  const date = formatted.charAt(0).toUpperCase() + formatted.slice(1);

  return (
    <div className="grid grid-cols-1 gap-6">
      <PageHeader
        section=""
        title="Hoy"
        description={
          <>
            {date}
            {' · '}
            {pending.length > 0 ? `Tenés ${pending.join(', ').replace(/, ([^,]*)$/, ' y $1')}.` : 'Estás al día.'}
          </>
        }
      />

      {progress ? <Onboarding organization={organization} progress={progress} /> : null}

      <StatStrip
        label="Resumen de la operación"
        items={[
          { label: 'Sin responder', value: unanswered.total, href: '#sin-responder', icon: MessageCircle, tone: 'attention', detail: connected ? 'conversaciones' : 'WhatsApp sin conectar' },
          { label: 'Visitas de hoy', value: visits.length, href: '#visitas', icon: CalendarDays, detail: 'de todo el equipo' },
          { label: 'Tareas', value: tasks.total, href: '#tareas', icon: ListTodo, tone: overdue > 0 ? 'attention' : 'default', detail: overdue > 0 ? plural(overdue, 'vencida', 'vencidas') : 'para hoy' },
          { label: 'Para retomar', value: followUp.total, href: '#para-retomar', icon: UserRoundSearch, detail: `sin novedades hace ${STALE_DAYS} días` },
          { label: 'Coincidencias nuevas', value: pulse.newMatches, href: '#coincidencias', icon: Sparkles, tone: 'attention', detail: 'sin revisar' },
          { label: 'Oportunidades', value: pulse.openOpportunities, href: '/panel/oportunidades', icon: Target, detail: 'búsquedas abiertas' },
          { label: 'Contactos nuevos', value: pulse.newContacts, href: '/panel/contactos?orden=nuevos', icon: UserPlus, detail: `últimos ${pulse.newDays} días` },
          { label: 'Propiedades activas', value: pulse.availableProperties, href: '/panel/propiedades?estado=available', icon: Building2, detail: 'disponibles' },
        ]}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Panel
          id="sin-responder"
          icon={MessageCircle}
          title="Sin responder"
          count={unanswered.total}
          more={unanswered.total > 0 ? { href: '/panel/conversaciones?f=unread', label: 'Ver todas en WhatsApp' } : null}
        >
          {unanswered.items.length === 0 ? (
            connected ? (
              <EmptyBlock title="Estás al día con WhatsApp" description="Cuando entre un mensaje nuevo, aparece acá." />
            ) : (
              <EmptyBlock title="WhatsApp no está conectado" description="Sin un número conectado no entran mensajes al panel.">
                {organization.isOwner ? (
                  <Button asChild size="sm">
                    <Link href="/panel/whatsapp">Conectar WhatsApp</Link>
                  </Button>
                ) : null}
              </EmptyBlock>
            )
          ) : (
            <PanelRows>
              {unanswered.items.map((conversation) => (
                <li key={conversation.id}>
                  <Link href={`/panel/conversaciones?c=${conversation.id}`} className={panelRowLink}>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{conversation.contacts?.full_name ?? formatPhone(conversation.phone_e164)}</span>
                      <span className="block truncate text-sm text-muted-foreground">{conversation.last_message_preview || 'Mensaje nuevo'}</span>
                    </span>
                    <span className="grid shrink-0 justify-items-end gap-1">
                      <span className="text-xs text-muted-foreground tabular-nums">{conversation.last_message_at ? conversationTime(conversation.last_message_at) : ''}</span>
                      <span className="grid h-5 min-w-5 place-items-center rounded-full bg-highlight px-1.5 text-xs font-semibold text-highlight-foreground tabular-nums">
                        {conversation.unread_count}
                        <span className="sr-only"> sin leer</span>
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </PanelRows>
          )}
        </Panel>

        <Panel id="visitas" icon={CalendarDays} title="Visitas de hoy" count={visits.length} more={visits.length > 0 ? { href: '/panel/agenda?vista=equipo', label: 'Ver la agenda' } : null}>
          {visits.length === 0 ? (
            <EmptyBlock title="No hay visitas para hoy" description="Las visitas que agendes para hoy aparecen acá, en orden.">
              {organization.canWrite ? (
                <Button asChild size="sm" variant="outline">
                  <Link href="/panel/agenda?agendar=1">Agendar visita</Link>
                </Button>
              ) : null}
            </EmptyBlock>
          ) : (
            <PanelRows>
              {visits.map((visit) => (
                <li key={visit.id}>
                  <Link href={`/panel/contactos/${visit.contacts?.id}`} className={panelRowLink}>
                    <span className="w-12 shrink-0 text-base font-semibold text-primary tabular-nums">{formatTime(visit.starts_at)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{visit.contacts?.full_name ?? 'Cliente'}</span>
                      <span className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground">
                        <PropertyCode code={visit.properties?.code ?? null} />
                        <span className="truncate">{visit.properties?.title}</span>
                      </span>
                    </span>
                    {showAgent ? (
                      <span className="hidden shrink-0 text-xs text-muted-foreground sm:block">
                        {visit.assigned_user_id ? (names.get(visit.assigned_user_id) ?? 'Ex miembro') : 'Sin asignar'}
                      </span>
                    ) : null}
                  </Link>
                </li>
              ))}
            </PanelRows>
          )}
        </Panel>

        <Panel
          id="para-retomar"
          icon={UserRoundSearch}
          title="Para retomar"
          hint={`Búsquedas abiertas sin novedades hace más de ${STALE_DAYS} días`}
          count={followUp.total}
          more={followUp.total > 0 ? { href: '/panel/oportunidades', label: 'Ver oportunidades' } : null}
        >
          {followUp.items.length === 0 ? (
            <EmptyBlock
              title="Nadie para retomar"
              description={`Todos los clientes con una búsqueda abierta tuvieron novedades en los últimos ${STALE_DAYS} días.`}
            />
          ) : (
            <PanelRows>
              {followUp.items.map((item) => (
                <li key={item.contactId} className="flex items-center gap-2 pr-3">
                  <Link href={`/panel/contactos/${item.contactId}`} className={cn(panelRowLink, 'pr-0')}>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{item.name}</span>
                      <span className="block truncate text-sm text-muted-foreground">
                        {item.stage} · último movimiento {sinceText(item.lastTouch, now)}
                        {item.matches > 0 ? ` · ${plural(item.matches, 'propiedad que le sirve', 'propiedades que le sirven')}` : ''}
                      </span>
                    </span>
                  </Link>
                  {organization.canWrite ? <StartConversationButton contactId={item.contactId} contactName={item.name} /> : null}
                </li>
              ))}
            </PanelRows>
          )}
        </Panel>

        <Panel
          id="tareas"
          icon={ListTodo}
          title="Tareas de hoy"
          count={tasks.total}
          badge={overdue > 0 ? <Badge variant="destructive">{plural(overdue, 'vencida', 'vencidas')}</Badge> : null}
          more={tasks.total > 0 ? { href: '/panel/agenda', label: 'Ver todas las tareas' } : null}
        >
          {tasks.items.length === 0 ? (
            <EmptyBlock title="Sin tareas para hoy" description="Las tareas que venzan hoy, o que ya vencieron, aparecen acá.">
              {organization.canWrite ? (
                <Button asChild size="sm" variant="outline">
                  <Link href="/panel/agenda?tarea=1">Crear una tarea</Link>
                </Button>
              ) : null}
            </EmptyBlock>
          ) : (
            <PanelRows>
              {tasks.items.map((task) => {
                const late = new Date(task.due_at).getTime() < now.getTime();
                return (
                  <li key={task.id}>
                    <Link href="/panel/agenda" className={panelRowLink}>
                      <CalendarCheck aria-hidden="true" className={cn('size-4 shrink-0', late ? 'text-destructive' : 'text-muted-foreground')} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{task.title}</span>
                        <span className="block truncate text-sm text-muted-foreground">
                          {late ? 'Vencida' : `Hoy ${formatTime(task.due_at)}`}
                          {task.contacts ? ` · ${task.contacts.full_name}` : ''}
                          {task.properties?.code ? ` · ${task.properties.code}` : ''}
                        </span>
                      </span>
                      {task.priority === 'high' ? <Badge variant="destructive">Alta</Badge> : null}
                    </Link>
                  </li>
                );
              })}
            </PanelRows>
          )}
        </Panel>


        <Panel id="coincidencias" icon={Sparkles} title="Coincidencias nuevas" count={pulse.newMatches} more={matches.length > 0 ? { href: '/panel/busquedas', label: 'Ver búsquedas' } : null}>
          {matches.length === 0 ? (
            <EmptyBlock title="No hay coincidencias sin revisar" description="Cuando una propiedad cumpla con lo que busca un cliente, aparece acá." />
          ) : (
            <PanelRows>
              {matches.map((match) => (
                <li key={match.id}>
                  <Link href={`/panel/busquedas/${match.search_id}`} className={panelRowLink}>
                    <ScoreRing score={match.score} className="size-11" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">
                        {match.client_searches?.contacts?.full_name ?? 'Cliente'} · {match.properties?.title}
                      </span>
                      <span className="block truncate text-sm text-muted-foreground">
                        {match.over_budget ? 'Sobre el presupuesto · ' : ''}
                        {matchReason(match)}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </PanelRows>
          )}
        </Panel>

        <Panel id="actividad" icon={History} title="Actividad del equipo">
          {activity.length === 0 ? (
            <EmptyBlock title="Todavía no hay actividad" description="Las notas, llamadas, visitas y envíos del equipo aparecen acá." />
          ) : (
            <PanelRows>
              {activity.map((entry) => (
                <li key={entry.id}>
                  <Link href={`/panel/contactos/${entry.contact_id}#historial`} className={panelRowLink}>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{entry.contacts?.full_name ?? 'Contacto'}</span>
                      <span className="block truncate text-sm text-muted-foreground">{activityText(entry, names)}</span>
                    </span>
                    <span className="grid shrink-0 justify-items-end text-xs text-muted-foreground">
                      <span className="tabular-nums">{conversationTime(entry.created_at)}</span>
                      <span className="max-w-24 truncate">{entry.author_id ? (names.get(entry.author_id) ?? 'Ex miembro') : 'Sistema'}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </PanelRows>
          )}
        </Panel>

        <Panel
          id="sin-publicar"
          icon={Store}
          title="Sin publicar en Mercado Libre"
          hint={mlConnected ? 'Propiedades disponibles sin publicación' : 'Para publicar desde el panel, el dueño conecta la cuenta en Integraciones'}
          count={unpublished.total}
          more={unpublished.total > 0 ? { href: '/panel/propiedades?estado=available', label: 'Ver propiedades disponibles' } : null}
          className="lg:col-span-2"
        >
          {unpublished.items.length === 0 ? (
            <EmptyBlock title="Todo publicado" description="Todas las propiedades disponibles tienen su publicación en Mercado Libre." />
          ) : (
            <PanelRows>
              {unpublished.items.map((property) => (
                <li key={property.id} className="flex items-center gap-2 pr-3">
                  <Link href={`/panel/propiedades/${property.id}`} className={cn(panelRowLink, 'pr-0')}>
                    <PropertyCode code={property.code} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{property.title}</span>
                      <span className="block truncate text-sm text-muted-foreground">
                        {[property.neighborhood, property.city].filter(Boolean).join(', ') || 'Sin ubicación'}
                      </span>
                    </span>
                  </Link>
                  {organization.canWrite && mlConnected ? (
                    <Button asChild size="sm" variant="outline">
                      <Link href={`/panel/propiedades/${property.id}/mercadolibre`} aria-label={`Publicar ${property.title} en Mercado Libre`}>
                        Publicar
                      </Link>
                    </Button>
                  ) : null}
                </li>
              ))}
            </PanelRows>
          )}
        </Panel>
      </div>
    </div>
  );
}

function EmptyBlock({ title, description, children }: { title: string; description: string; children?: ReactNode }) {
  return (
    <Empty className="gap-3 p-6 md:p-6">
      <EmptyHeader>
        <EmptyTitle className="text-sm">{title}</EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
      {children ? <EmptyContent>{children}</EmptyContent> : null}
    </Empty>
  );
}

function Onboarding({ organization, progress }: { organization: ActiveOrganization; progress: Awaited<ReturnType<typeof getOnboardingProgress>> }) {
  const completed = STEPS.filter(({ step }) => progress.get(step)?.completed_at).length;
  if (completed === STEPS.length) return null;
  const next = STEPS.find(({ step }) => !progress.get(step)?.completed_at && !progress.get(step)?.skipped_at);
  return (
    <Collapsible className="rounded-lg border border-border bg-surface">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 p-4">
        <div className="grid w-full min-w-0 gap-2 sm:w-auto sm:flex-1">
          <p className="text-sm font-semibold">
            Configuración inicial <span className="font-normal text-muted-foreground">· {completed} de {STEPS.length} listos</span>
          </p>
          <div
            className="h-1.5 overflow-hidden rounded-full bg-muted"
            role="progressbar"
            aria-label="Progreso de la configuración"
            aria-valuemin={0}
            aria-valuemax={STEPS.length}
            aria-valuenow={completed}
          >
            <div className="h-full bg-primary" style={{ width: `${(completed / STEPS.length) * 100}%` }} />
          </div>
        </div>
        {next ? (
          <Button asChild size="sm">
            <Link href={next.href}>{next.title}</Link>
          </Button>
        ) : null}
        <CollapsibleTrigger asChild>
          <Button variant="ghost" size="sm" className="group">
            Ver los pasos
            <ChevronDown aria-hidden="true" className="transition-transform group-data-[state=open]:rotate-180" />
          </Button>
        </CollapsibleTrigger>
      </div>
      <CollapsibleContent>
        <ol className="grid divide-y divide-border border-t border-border">
          {STEPS.map(({ step, title, description, href }) => {
            const row = progress.get(step);
            const status = row?.completed_at ? 'done' : row?.skipped_at ? 'skipped' : 'pending';
            return (
              <li key={step} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                    {title}
                    {status === 'done' ? <Badge variant="success">Listo</Badge> : null}
                    {status === 'skipped' ? <Badge>Salteado</Badge> : null}
                  </p>
                  <p className="text-sm text-muted-foreground">{description}</p>
                </div>
                {status !== 'done' ? (
                  <div className="flex gap-2">
                    <Button asChild size="sm" variant="outline">
                      <Link href={href}>{status === 'skipped' ? 'Retomar' : 'Empezar'}</Link>
                    </Button>
                    {organization.canWrite ? (
                      <form action={setOnboardingStepAction}>
                        <input type="hidden" name="step" value={step} />
                        <input type="hidden" name="skip" value={status === 'skipped' ? '0' : '1'} />
                        <Button type="submit" size="sm" variant="ghost">
                          {status === 'skipped' ? 'Marcar pendiente' : 'Saltear'}
                        </Button>
                      </form>
                    ) : null}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ol>
      </CollapsibleContent>
    </Collapsible>
  );
}
