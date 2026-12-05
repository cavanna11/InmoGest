import { formatDate, formatTime, fromLocal, TIME_ZONE, toLocalParts } from '@inmogest/shared';
import { CalendarDays, ChevronLeft, ChevronRight, ListTodo, Phone } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { Button } from '@/components/ui/button.tsx';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty.tsx';
import { PageHeader } from '@/components/ui/page-header.tsx';
import { PageSkeleton } from '@/components/ui/page-skeleton.tsx';
import { PropertyCode } from '@/components/ui/property-code.tsx';
import { Badge } from '@/components/ui/surfaces.tsx';
import { requireActiveOrganization } from '@/lib/tenant.ts';
import { cn } from '@/lib/utils.ts';
import { AgendaCreate, TaskActions, VisitActions } from '@/modules/agenda/components.tsx';
import { getAgendaOptions, getAppointments, getPendingTasks } from '@/modules/agenda/queries.ts';
import { getActiveMembers } from '@/modules/contacts/queries.ts';
import { getOrganizationDetails } from '@/modules/organization/queries.ts';

export const metadata: Metadata = { title: 'Agenda' };

const STATUS = {
  scheduled: { label: 'Agendada', variant: 'brand' },
  done: { label: 'Realizada', variant: 'success' },
  cancelled: { label: 'Cancelada', variant: 'default' },
  no_show: { label: 'No asistió', variant: 'warning' },
} as const;

const weekday = new Intl.DateTimeFormat('es-AR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: TIME_ZONE });

// Hoy en Argentina y límites de la semana pedida (arranca hoy). Fuera del componente: la hora actual no
// es parte del render (regla de pureza de React).
function weekRange(offset: number) {
  const now = toLocalParts(new Date());
  const start = fromLocal({ year: now.year, month: now.month, day: now.day + offset * 7, hour: 0, minute: 0 });
  const end = fromLocal({ year: now.year, month: now.month, day: now.day + (offset + 1) * 7, hour: 0, minute: 0 });
  const tomorrow = fromLocal({ year: now.year, month: now.month, day: now.day + 1, hour: 12, minute: 0 });
  const pad = (value: number) => value.toString().padStart(2, '0');
  return {
    start,
    end,
    today: `${now.year}-${pad(now.month)}-${pad(now.day)}`,
    todayLabel: formatDate(new Date()),
    tomorrowLabel: formatDate(tomorrow),
    nowMs: Date.now(),
  };
}

function isoDate(iso: string) {
  const p = toLocalParts(iso);
  const pad = (value: number) => value.toString().padStart(2, '0');
  return { date: `${p.year}-${pad(p.month)}-${pad(p.day)}`, time: `${pad(p.hour)}:${pad(p.minute)}` };
}

function capitalize(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// Agenda de visitas y tareas (CU-10, F-21): "mi agenda" o la de todo el equipo, por semana desde hoy.
export default function AgendaPage({ searchParams }: PageProps<'/panel/agenda'>) {
  return (
    <div className="grid grid-cols-1 gap-6">
      <PageHeader section="agenda" title="Agenda" description="Visitas y tareas. Te avisamos de las tareas vencidas y de las visitas de las próximas 24 horas." />
      <Suspense fallback={<PageSkeleton variant="split" label="Cargando agenda…" />}>
        <Agenda searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Agenda({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { user, organization } = await requireActiveOrganization('/panel/agenda');
  const params = await searchParams;
  const team = params.vista === 'equipo';
  const offset = Number(typeof params.semana === 'string' ? params.semana : '0') || 0;
  const { start, end, today, todayLabel, tomorrowLabel, nowMs } = weekRange(offset);
  const onlyUser = team ? null : user.id;
  const [appointments, tasks, members, options, details] = await Promise.all([
    getAppointments(organization.id, start.toISOString(), end.toISOString(), onlyUser),
    getPendingTasks(organization.id, onlyUser),
    getActiveMembers(organization.id),
    organization.canWrite
      ? getAgendaOptions(organization.id, {
          contactId: typeof params.contacto === 'string' ? params.contacto : undefined,
          propertyId: typeof params.propiedad === 'string' ? params.propiedad : undefined,
        })
      : Promise.resolve({ contacts: [], properties: [] }),
    getOrganizationDetails(organization.id),
  ]);
  const names = new Map(members.map((member) => [member.userId, member.name]));
  const canWrite = organization.canWrite;
  const showAgent = members.length > 1;
  const byDay = new Map<string, typeof appointments>();
  for (const appointment of appointments) {
    const day = formatDate(appointment.starts_at);
    byDay.set(day, [...(byDay.get(day) ?? []), appointment]);
  }
  const dayTitle = (day: string, iso: string) => {
    const long = capitalize(weekday.format(new Date(iso)));
    return day === todayLabel ? `Hoy · ${long}` : day === tomorrowLabel ? `Mañana · ${long}` : long;
  };
  const href = (week: number, view: boolean) => {
    const query = new URLSearchParams();
    if (week !== 0) query.set('semana', String(week));
    if (view) query.set('vista', 'equipo');
    const text = query.toString();
    return text ? `/panel/agenda?${text}` : '/panel/agenda';
  };
  const overdue = tasks.filter((task) => new Date(task.due_at).getTime() < nowMs);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="De quién" className="inline-flex rounded-lg bg-muted p-1">
          {[
            { href: href(offset, false), label: 'Mi agenda', current: !team },
            { href: href(offset, true), label: 'Todo el equipo', current: team },
          ].map((tab) => (
            <Link
              key={tab.label}
              href={tab.href}
              aria-current={tab.current ? 'page' : undefined}
              className={cn(
                'inline-flex h-9 items-center rounded-md px-3 text-sm font-medium transition-colors',
                tab.current ? 'bg-surface text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {tab.label}
            </Link>
          ))}
        </nav>
        {canWrite ? (
          <AgendaCreate
            openVisit={params.agendar === '1'}
            openTask={params.tarea === '1'}
            options={{
              contacts: options.contacts,
              properties: options.properties,
              members,
              currentUserId: user.id,
              canAssignOthers: organization.isOwner || Boolean(details?.agents_can_reassign),
              today,
              defaultContactId: typeof params.contacto === 'string' ? params.contacto : undefined,
              defaultPropertyId: typeof params.propiedad === 'string' ? params.propiedad : undefined,
            }}
          />
        ) : null}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section aria-labelledby="visitas" className="grid min-w-0 grid-cols-1 content-start gap-4 rounded-lg border border-border bg-surface p-4 sm:p-5">
          <header className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="visitas" className="flex items-center gap-2 font-semibold">
              <CalendarDays aria-hidden="true" className="size-4 text-primary" />
              Visitas
            </h2>
            <nav aria-label="Semanas" className="flex items-center gap-1 text-sm">
              <Button asChild variant="ghost" size="icon" className="size-9">
                <Link href={href(offset - 1, team)} aria-label="Semana anterior">
                  <ChevronLeft aria-hidden="true" />
                </Link>
              </Button>
              <span className="min-w-36 text-center text-muted-foreground tabular-nums">
                {offset === 0 ? 'Próximos 7 días' : `${formatDate(start)} al ${formatDate(new Date(end.getTime() - 1))}`}
              </span>
              <Button asChild variant="ghost" size="icon" className="size-9">
                <Link href={href(offset + 1, team)} aria-label="Semana siguiente">
                  <ChevronRight aria-hidden="true" />
                </Link>
              </Button>
              {offset !== 0 ? (
                <Button asChild variant="link" size="sm" className="h-auto px-1">
                  <Link href={href(0, team)}>Volver a hoy</Link>
                </Button>
              ) : null}
            </nav>
          </header>

          {byDay.size === 0 ? (
            <Empty className="gap-3 p-6">
              <EmptyHeader>
                <EmptyTitle className="text-sm">{offset === 0 ? 'No hay visitas en los próximos 7 días' : 'No hay visitas esa semana'}</EmptyTitle>
                <EmptyDescription>{canWrite ? 'Con “Agendar visita” elegís cliente, propiedad, día y hora.' : 'Las visitas agendadas aparecen acá.'}</EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : null}

          {[...byDay.entries()].map(([day, items]) => (
            <section key={day} aria-label={dayTitle(day, items[0]?.starts_at ?? '')} className="grid grid-cols-1 gap-2">
              <h3 className={cn('text-xs font-semibold tracking-wide uppercase', day === todayLabel ? 'text-primary' : 'text-muted-foreground')}>
                {dayTitle(day, items[0]?.starts_at ?? '')}
              </h3>
              <ul className="grid grid-cols-1 gap-2">
                {items.map((appointment) => {
                  const status = STATUS[appointment.status];
                  const current = isoDate(appointment.starts_at);
                  const contactName = appointment.contacts?.full_name ?? 'Cliente';
                  const phone = appointment.contacts?.contact_phones[0]?.phone_e164;
                  return (
                    <li key={appointment.id} className={cn('grid min-w-0 grid-cols-1 gap-2 rounded-md border border-border p-3', appointment.status !== 'scheduled' && 'opacity-80')}>
                      <div className="flex items-start gap-3">
                        <span className="w-12 shrink-0 pt-0.5 text-base font-semibold text-primary tabular-nums">{formatTime(appointment.starts_at)}</span>
                        <div className="min-w-0 flex-1">
                          <Link href={`/panel/contactos/${appointment.contacts?.id}`} className="font-semibold hover:text-primary hover:underline">
                            {contactName}
                          </Link>
                          <Link href={`/panel/propiedades/${appointment.properties?.id}`} className="mt-0.5 flex min-w-0 items-center gap-2 text-sm text-muted-foreground hover:text-primary">
                            <PropertyCode code={appointment.properties?.code ?? null} />
                            <span className="truncate">{appointment.properties?.title}</span>
                          </Link>
                          {showAgent || appointment.notes ? (
                            <p className="mt-1 text-xs text-muted-foreground">
                              {showAgent ? (appointment.assigned_user_id ? (names.get(appointment.assigned_user_id) ?? 'Ex miembro del equipo') : 'Sin asignar') : null}
                              {showAgent && appointment.notes ? ' · ' : null}
                              {appointment.notes}
                            </p>
                          ) : null}
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          {appointment.status !== 'scheduled' ? <Badge variant={status.variant}>{status.label}</Badge> : null}
                          {phone ? (
                            <Button asChild variant="ghost" size="icon" className="size-10 sm:size-9">
                              <a href={`tel:${phone}`} aria-label={`Llamar a ${contactName}`} title="Llamar">
                                <Phone aria-hidden="true" />
                              </a>
                            </Button>
                          ) : null}
                        </div>
                      </div>
                      {canWrite && appointment.status === 'scheduled' ? <VisitActions id={appointment.id} name={contactName} date={current.date} time={current.time} /> : null}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </section>

        <section aria-labelledby="tareas" className="grid min-w-0 grid-cols-1 content-start gap-4 rounded-lg border border-border bg-surface p-4 sm:p-5">
          <h2 id="tareas" className="flex flex-wrap items-center gap-2 font-semibold">
            <ListTodo aria-hidden="true" className="size-4 text-primary" />
            Tareas pendientes
            {overdue.length > 0 ? <Badge variant="destructive">{overdue.length === 1 ? '1 vencida' : `${overdue.length} vencidas`}</Badge> : null}
          </h2>
          {tasks.length === 0 ? (
            <Empty className="gap-3 p-6">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <ListTodo aria-hidden="true" />
                </EmptyMedia>
                <EmptyTitle className="text-sm">No hay tareas pendientes</EmptyTitle>
                <EmptyDescription>Anotá acá lo que no te podés olvidar: un llamado, mandar fotos, pedir una tasación.</EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <ul className="grid grid-cols-1 gap-2">
              {tasks.map((task) => {
                const late = new Date(task.due_at).getTime() < nowMs;
                return (
                  <li key={task.id} className={cn('grid min-w-0 grid-cols-1 gap-2 rounded-md border p-3', late ? 'border-destructive/60 bg-destructive/5' : 'border-border')}>
                    <div className="grid gap-0.5">
                      <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                        {task.title}
                        {task.priority === 'high' ? <Badge variant="destructive">Alta</Badge> : null}
                        {late ? <Badge variant="destructive">Vencida</Badge> : null}
                      </p>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        {formatDate(task.due_at) === todayLabel ? `Hoy ${formatTime(task.due_at)}` : `${formatDate(task.due_at)} ${formatTime(task.due_at)}`}
                        {showAgent ? ` · ${task.assigned_user_id ? (names.get(task.assigned_user_id) ?? 'Ex miembro del equipo') : 'Sin asignar'}` : ''}
                        {task.contacts ? (
                          <>
                            {' · '}
                            <Link href={`/panel/contactos/${task.contacts.id}`} className="hover:text-primary hover:underline">
                              {task.contacts.full_name}
                            </Link>
                          </>
                        ) : null}
                        {task.properties ? (
                          <>
                            {' · '}
                            <Link href={`/panel/propiedades/${task.properties.id}`} className="hover:text-primary hover:underline">
                              {task.properties.code}
                            </Link>
                          </>
                        ) : null}
                      </p>
                    </div>
                    {canWrite ? <TaskActions id={task.id} title={task.title} /> : null}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
