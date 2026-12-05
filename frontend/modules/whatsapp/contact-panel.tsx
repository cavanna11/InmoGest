import { formatDate, formatDateTime, formatPhone } from '@inmogest/shared';
import { CalendarPlus, Mail, Phone } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button.tsx';
import { Badge } from '@/components/ui/surfaces.tsx';
import type { ActiveOrganization } from '@/lib/tenant.ts';
import { getContact } from '@/modules/contacts/queries.ts';
import { budgetLabel } from '@/modules/searches/format.ts';
import { OPERATION_LABELS, TYPE_LABELS } from '@/modules/properties/labels.ts';
import { getSendableProperties, type InboxConversation } from './queries.ts';
import { MatchRow } from './suggestions.tsx';
import { authorName } from './authors.ts';
import { ContactNotes } from './extras.tsx';
import { getContactMatches, getConversationTeam } from './team-queries.ts';
import { SendPropertyPicker } from './thread.tsx';
import { initials, type InboxBase } from './views.ts';

const SOURCES: Record<string, string> = { manual: 'Carga manual', whatsapp: 'WhatsApp', import: 'Importación' };

export function PanelSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-2 rounded-lg border border-border bg-surface p-3">
      <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{title}</h3>
      {children}
    </section>
  );
}

function Fact({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-right break-words tabular-nums">{value}</dd>
    </div>
  );
}

/** Ficha lateral de la conversación: datos del cliente, información del chat, acciones y qué busca. */
export async function ContactPanel({
  organization,
  conversation,
  members,
  base,
  userId,
}: {
  userId: string;
  organization: ActiveOrganization;
  conversation: InboxConversation;
  members: Array<{ userId: string; name: string }>;
  base: InboxBase;
}) {
  const [contact, { searches, suggestions }, properties, team] = await Promise.all([

    getContact(organization.id, conversation.contact_id),
    getContactMatches(organization.id, conversation.contact_id),
    organization.canWrite ? getSendableProperties(organization.id) : Promise.resolve([]),
    getConversationTeam(organization.id, conversation.id),
  ]);
  if (!contact) return <p className="p-4 text-sm text-muted-foreground">No encontramos el contacto.</p>;
  const nameOf = (id: string | null) => (id ? (members.find((member) => member.userId === id)?.name ?? 'Ex integrante') : null);
  const agent = nameOf(conversation.assigned_user_id);

  return (
    <div className="grid gap-2 p-2 text-sm">
      <div className="grid justify-items-center gap-2 rounded-lg border border-border bg-surface p-4 text-center">
        <span aria-hidden="true" className="grid size-20 place-items-center rounded-full bg-secondary text-2xl font-semibold text-secondary-foreground">
          {initials(contact.full_name)}
        </span>
        <Link href={`/panel/contactos/${contact.id}`} className="text-base font-semibold break-words hover:text-primary hover:underline">
          {contact.full_name}
        </Link>
        <span className="text-muted-foreground tabular-nums">{formatPhone(conversation.phone_e164)}</span>
        <span className="flex flex-wrap justify-center gap-1">
          {contact.is_prospect ? <Badge variant="brand">Interesado</Badge> : null}
          {contact.is_owner ? <Badge variant="highlight">Propietario</Badge> : null}
          {contact.do_not_contact ? <Badge variant="destructive">No contactar</Badge> : null}
        </span>
      </div>

      <PanelSection title="Anotaciones">
        <ContactNotes
          conversationId={conversation.id}
          canWrite={organization.canWrite}
          notes={[...team.notes].reverse().map((note) => ({
            id: note.id,
            body: note.body,
            author: authorName(members, note.author_id, userId),
            date: formatDateTime(note.created_at),
            canDelete: organization.canWrite && (organization.isOwner || note.author_id === userId),
          }))}
        />
      </PanelSection>

      <PanelSection title="Qué busca">
        {searches.length === 0 ? (
          <p className="text-muted-foreground">
            Sin búsquedas cargadas.{' '}
            {organization.canWrite ? (
              <Link href={`/panel/busquedas/nueva?contacto=${contact.id}`} className="font-medium text-primary underline underline-offset-4">
                Cargar qué busca
              </Link>
            ) : null}
          </p>
        ) : (
          <ul className="grid gap-1.5">
            {searches.slice(0, 3).map((search) => (
              <li key={search.id}>
                <Link href={`/panel/busquedas/${search.id}`} className="grid gap-0.5 rounded-md bg-muted px-3 py-2 hover:bg-primary-soft">
                  <span className="font-medium">
                    {OPERATION_LABELS[search.operation]} · {search.property_types.map((type) => TYPE_LABELS[type]).join(', ')}
                  </span>
                  <span className="tabular-nums">
                    {budgetLabel(search.budget_min, search.budget_max, search.currency)}
                    {search.min_rooms ? ` · ${search.min_rooms}+ amb.` : ''}
                  </span>
                  {search.client_search_locations.length > 0 ? <span className="text-xs">{search.client_search_locations.map((zone) => zone.name).join(', ')}</span> : null}
                  {search.notes ? <span className="line-clamp-3 text-xs whitespace-pre-line text-muted-foreground">{search.notes}</span> : null}
                  <span className="text-xs text-muted-foreground">{search.stageName}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </PanelSection>

      {suggestions.length > 0 ? (
        <PanelSection title={`Para enviarle (${suggestions.length})`}>
          <ul className="grid gap-3">
            {suggestions.slice(0, 5).map((match) => (
              <li key={match.property.id}>
                <MatchRow match={match} contactId={contact.id} contactName={contact.full_name} canSend={organization.canWrite && !contact.do_not_contact} />
              </li>
            ))}
          </ul>
        </PanelSection>
      ) : null}

      {organization.canWrite ? (
        <div className="grid gap-2 rounded-lg border border-border bg-surface p-3">
          <Button asChild variant="outline" size="sm" className="w-full justify-start">
            <Link href={`/panel/agenda?agendar=1&contacto=${contact.id}`}>
              <CalendarPlus aria-hidden="true" />
              Agendar visita
            </Link>
          </Button>
          <SendPropertyPicker contactId={contact.id} properties={properties} base={base} />
        </div>
      ) : null}

      <PanelSection title="Información del chat">
        <dl className="grid gap-1.5">
          <Fact label="Iniciado" value={formatDate(conversation.created_at)} />
          <Fact label="Último mensaje" value={conversation.last_message_at ? formatDateTime(conversation.last_message_at) : 'Sin mensajes'} />
          <Fact label="El cliente escribió" value={conversation.last_inbound_at ? formatDateTime(conversation.last_inbound_at) : 'Todavía no'} />
          {conversation.awaiting_reply_since ? <Fact label="Espera desde" value={formatDateTime(conversation.awaiting_reply_since)} /> : null}
          <Fact label="Atiende" value={agent ?? 'Sin asignar'} />
          {agent && conversation.assigned_at ? <Fact label="Asignada" value={formatDate(conversation.assigned_at)} /> : null}
          {conversation.status === 'resolved' && conversation.resolved_at ? (
            <Fact label="Resuelta" value={`${formatDate(conversation.resolved_at)}${conversation.resolved_by ? ` · ${nameOf(conversation.resolved_by)}` : ''}`} />
          ) : null}
          {conversation.whatsapp_connections?.phone_e164 ? <Fact label="Nuestro número" value={formatPhone(conversation.whatsapp_connections.phone_e164)} /> : null}
        </dl>
      </PanelSection>

      <PanelSection title="Contacto">
        <ul aria-label="Teléfonos y emails" className="grid gap-0.5">
          {contact.contact_phones.map((phone) => (
            <li key={phone.id}>
              <a href={`tel:${phone.phone_e164}`} className="flex min-h-9 items-center gap-2 rounded-md px-2 hover:bg-muted">
                <Phone aria-hidden="true" className="size-4 shrink-0 text-primary" />
                <span className="tabular-nums">{formatPhone(phone.phone_e164)}</span>
                <span className="sr-only">(llamar)</span>
              </a>
            </li>
          ))}
          {contact.contact_emails.map((email) => (
            <li key={email.id}>
              <a href={`mailto:${email.email}`} className="flex min-h-9 items-center gap-2 rounded-md px-2 hover:bg-muted">
                <Mail aria-hidden="true" className="size-4 shrink-0 text-primary" />
                <span className="min-w-0 break-all">{email.email}</span>
              </a>
            </li>
          ))}
        </ul>
        <dl className="grid gap-1.5">
          <Fact label="Origen" value={SOURCES[contact.source] ?? contact.source} />
          <Fact label="Responsable" value={nameOf(contact.assigned_user_id) ?? 'Sin asignar'} />
          <Fact label="Cargado" value={formatDate(contact.created_at)} />
        </dl>
      </PanelSection>

      {contact.notes ? (
        <PanelSection title="Notas de la ficha del contacto">
          <p className="line-clamp-6 whitespace-pre-line text-pretty text-muted-foreground">{contact.notes}</p>
        </PanelSection>
      ) : null}
    </div>
  );
}
