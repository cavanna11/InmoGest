import { formatDateTime } from '@inmogest/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense, type ReactNode } from 'react';
import { PageHeader } from '@/components/ui/page-header.tsx';
import { PageSkeleton } from '@/components/ui/page-skeleton.tsx';
import { Alert, Badge, Card, CardDescription, CardTitle } from '@/components/ui/surfaces.tsx';
import { requireActiveOrganization } from '@/lib/tenant.ts';
import { CancelNoticeButton, MatchNoticeToggle } from '@/modules/automations/components.tsx';
import { MATCH_NOTICE_EXAMPLE, NOTICE_REASONS } from '@/modules/automations/labels.ts';
import { getMatchNotice, type Notice } from '@/modules/automations/queries.ts';
import { MESSAGE_STATUS } from '@/modules/whatsapp/labels.ts';

export const metadata: Metadata = { title: 'Mensajes automáticos' };

// Aviso al cliente cuando entra una propiedad que coincide con su búsqueda (F-20, CU-09).
export default function AutomaticMessagesPage() {
  return (
    <div className="grid grid-cols-1 gap-6">
      <PageHeader section="automaticos" title="Mensajes automáticos" description="Mensajes que salen solos por el WhatsApp de la inmobiliaria, con límites para cuidar el número." />
      <Suspense fallback={<PageSkeleton variant="form" label="Cargando…" />}>
        <Automatic />
      </Suspense>
    </div>
  );
}

async function Automatic() {
  const { organization } = await requireActiveOrganization('/panel/automaticos');
  const notice = await getMatchNotice(organization.id);
  const canManage = organization.isOwner && organization.canWrite;
  const active = notice.included && notice.enabled;
  const paused = active && notice.paused;

  return (
    <>
      <Card>
        <div className="flex flex-wrap items-center gap-2">
          <CardTitle>Avisar cuando entra una propiedad que coincide</CardTitle>
          <Badge variant={paused ? 'warning' : active ? 'success' : 'default'}>{paused ? 'Pausado' : active ? 'Activado' : 'Desactivado'}</Badge>
        </div>
        <CardDescription>Si un cliente busca algo y cargás una propiedad que le puede servir, le llega el link sin que tengas que acordarte.</CardDescription>

        <div className="mt-4 grid gap-4 text-sm">
          {!notice.included ? (
            <Alert variant="warning">
              Los mensajes automáticos están en los planes Profesional y Empresa.{' '}
              {organization.isOwner ? (
                <Link href="/panel/plan" className="font-medium underline underline-offset-4">
                  Ver planes
                </Link>
              ) : null}
            </Alert>
          ) : null}
          {paused ? <Alert variant="warning">Un aviso no se pudo enviar y se pausaron los envíos para cuidar el número. Revisá que WhatsApp funcione y reanudalos.</Alert> : null}
          {active && !notice.connected ? <Alert variant="warning">No hay ningún número conectado: los avisos quedan esperando.</Alert> : null}

          <figure className="grid gap-1.5">
            <figcaption className="font-medium">Así le llega al cliente</figcaption>
            <p className="max-w-md rounded-2xl rounded-tl-sm bg-primary-soft px-3 py-2 break-words whitespace-pre-line text-primary-soft-foreground">{MATCH_NOTICE_EXAMPLE}</p>
          </figure>

          <ul className="grid list-disc gap-1 pl-5 text-muted-foreground">
            <li>Sale al cargar una propiedad como disponible (o al pasarla de borrador o pausada a disponible).</li>
            <li>Espera 10 minutos antes de salir, para que puedas corregirla o frenar el aviso.</li>
            <li>Solo de lunes a sábado, de 9 a 20 (hora de Argentina). Fuera de ese horario queda esperando.</li>
            <li>Solo a clientes con una búsqueda abierta que ya te escribieron y no pidieron la baja.</li>
            <li>Nunca dos veces la misma propiedad a la misma persona, y de a uno para no saturar el número.</li>
          </ul>

          {canManage && notice.included ? <MatchNoticeToggle enabled={notice.enabled} paused={notice.paused} /> : null}
          {!organization.isOwner ? <p className="text-muted-foreground">Solo el dueño de la inmobiliaria puede activarlos o desactivarlos.</p> : null}
        </div>
      </Card>

      {active || notice.pending.length ? (
        <Card>
          <CardTitle>Por salir</CardTitle>
          {notice.pending.length === 0 ? (
            <CardDescription>No hay avisos esperando.</CardDescription>
          ) : (
            <ul className="mt-3 grid gap-2">
              {notice.pending.map((item) => (
                <NoticeRow key={item.id} item={item} detail={`Desde el ${formatDateTime(item.send_after)}`}>
                  {organization.canWrite ? <CancelNoticeButton id={item.id} /> : null}
                </NoticeRow>
              ))}
            </ul>
          )}
        </Card>
      ) : null}

      {notice.history.length ? (
        <Card>
          <CardTitle>Últimos avisos</CardTitle>
          <ul className="mt-3 grid gap-2">
            {notice.history.map((item) => (
              <NoticeRow key={item.id} item={item} detail={`${formatDateTime(item.updated_at)} · ${outcome(item)}`} />
            ))}
          </ul>
        </Card>
      ) : null}
    </>
  );
}

function outcome(item: Notice): string {
  if (item.status === 'cancelled') return NOTICE_REASONS[item.status_reason ?? ''] ?? 'Cancelado';
  return MESSAGE_STATUS[item.messages?.status ?? ''] ?? 'Enviado';
}

function NoticeRow({ item, detail, children }: { item: Notice; detail: string; children?: ReactNode }) {
  return (
    <li className="flex flex-wrap items-center gap-2 rounded-md border border-border px-3 py-2 text-sm">
      <div className="min-w-0 flex-1">
        <Link href={`/panel/conversaciones?c=${item.conversation_id}`} className="font-medium underline-offset-4 hover:underline">
          {item.contacts?.full_name ?? 'Contacto'}
        </Link>
        <p className="truncate text-muted-foreground">{item.properties?.title ?? 'Propiedad'}</p>
        <p className="text-xs text-muted-foreground tabular-nums">{detail}</p>
      </div>
      {children}
    </li>
  );
}
