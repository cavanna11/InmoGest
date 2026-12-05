import { formatDate, formatPhone } from '@inmogest/shared';
import { ArrowLeft, MessageCircle, Phone } from 'lucide-react';
import Link from 'next/link';
import { Suspense } from 'react';
import { Button } from '@/components/ui/button.tsx';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty.tsx';
import { PageSkeleton } from '@/components/ui/page-skeleton.tsx';
import { Badge } from '@/components/ui/surfaces.tsx';
import type { CurrentUser } from '@/lib/auth.ts';
import type { ActiveOrganization } from '@/lib/tenant.ts';
import { getActiveMembers } from '@/modules/contacts/queries.ts';
import { getOrganizationDetails } from '@/modules/organization/queries.ts';
import { InboxLive, OpenConversation } from './components.tsx';
import { ScheduledList } from './extras.tsx';
import { ContactPanel } from './contact-panel.tsx';
import { tagChip } from './labels.ts';
import { ChatList, InboxOrganizers, InboxViewChips, InboxViews } from './inbox-lists.tsx';
import { DetailsToggle, InboxSearch, InboxShell, OpenWindowButton, RailToggle } from './inbox-shell.tsx';
import { OrganizeMenu } from './organize.tsx';
import { SuggestionBar } from './suggestions.tsx';
import { getConversationTeam, getSavedReplies, getTagsAndFolders } from './team-queries.ts';
import { getConversation, getInboxCounts, getMessages, hasActiveConnection, listConversations } from './queries.ts';
import { AssignSelect, ConversationStatusActions, ConversationThread, ReplyBox } from './thread.tsx';
import { inboxHref, initials, parseInboxParams, type InboxBase } from './views.ts';

/**
 * Bandeja compartida de WhatsApp (CU-04, F-16, F-38). La misma para el panel y la pantalla completa;
 * se actualiza sola con Realtime. `data-bleed` hace que el panel le deje todo el alto y el ancho.
 */
export async function Inbox({
  base,
  user,
  organization,
  searchParams,
}: {
  base: InboxBase;
  user: CurrentUser;
  organization: ActiveOrganization;
  searchParams: Record<string, string | string[] | undefined>;
}) {
  const state = parseInboxParams(searchParams);
  const selected = state.conversationId;
  const [items, counts, connected, conversation, messages, members, details, organizers, team, replies] = await Promise.all([
    listConversations(organization.id, state),
    getInboxCounts(organization.id),
    hasActiveConnection(organization.id),
    selected ? getConversation(organization.id, selected) : null,
    selected ? getMessages(organization.id, selected) : [],
    getActiveMembers(organization.id),
    getOrganizationDetails(organization.id),
    getTagsAndFolders(organization.id),
    selected ? getConversationTeam(organization.id, selected) : null,
    selected ? getSavedReplies(organization.id) : [],
  ]);
  const disconnected = conversation?.whatsapp_connections?.status !== 'connected' || Boolean(conversation?.whatsapp_connections?.removed_at);
  const canReassign = organization.isOwner || Boolean(details?.agents_can_reassign);
  const now = new Date();
  const today = formatDate(now);
  const yesterday = formatDate(new Date(now.getTime() - 86_400_000));
  const name = conversation ? (conversation.contacts?.full_name ?? formatPhone(conversation.phone_e164)) : '';

  return (
    <div data-bleed className="flex min-h-0 flex-1 flex-col">
      <InboxLive organizationId={organization.id} />
      {!connected ? (
        <p role="alert" className="border-b border-warning bg-background px-4 py-2 text-sm">
          No hay ningún número conectado: no entran mensajes nuevos ni se puede responder.{' '}
          {organization.isOwner ? (
            <Link href="/panel/whatsapp" className="font-medium underline underline-offset-4">
              Conectar WhatsApp
            </Link>
          ) : (
            'Pedile al dueño de la cuenta que lo conecte.'
          )}
        </p>
      ) : null}

      <InboxShell
        hasConversation={Boolean(conversation)}
        detailsTitle="Ficha del contacto"
        filters={
          <>
            <InboxViews base={base} state={state} counts={counts} />
            <InboxOrganizers base={base} state={state} {...organizers} />
          </>
        }
        list={
          <>
            <div className="grid gap-2 border-b border-border p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  <RailToggle />
                  <h1 className="text-lg font-bold">WhatsApp</h1>
                </div>
                {base === '/panel/conversaciones' ? <OpenWindowButton /> : null}
              </div>
              <InboxSearch base={base} state={state} />
              <InboxViewChips base={base} state={state} counts={counts} />
              <InboxOrganizers base={base} state={state} {...organizers} compact />
            </div>
            <ChatList base={base} state={state} items={items} members={members} tags={organizers.tags} now={now} />
          </>
        }
        details={
          conversation ? (
            <Suspense key={conversation.id} fallback={<div className="p-4"><PageSkeleton variant="list" /></div>}>
              <ContactPanel organization={organization} conversation={conversation} members={members} base={base} userId={user.id} />
            </Suspense>
          ) : null
        }
      >
        {conversation ? (
          // Una sola clave para todo el chat: al cambiar se rearma entero. Con la misma clave repetida en
          // dos hermanos, React no borraba el hilo anterior y los chats quedaban apilados.
          <section key={conversation.id} aria-label={`Conversación con ${name}`} className="@container/hilo flex min-h-0 flex-1 flex-col">
            <OpenConversation conversationId={conversation.id} lastMessageId={messages.at(-1)?.id ?? ''} needed={conversation.unread_count > 0 || !conversation.assigned_user_id} />
            <header className="z-10 flex flex-wrap items-center gap-2 border-b border-border bg-surface px-2 py-2 shadow-sm">
              <Button asChild variant="ghost" size="icon" className="size-10 @3xl:hidden">
                <Link href={inboxHref(base, state, { conversationId: null })} aria-label="Volver a la lista de conversaciones">
                  <ArrowLeft aria-hidden="true" />
                </Link>
              </Button>
              <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full bg-secondary text-xs font-semibold text-secondary-foreground">
                {initials(name)}
              </span>
              <div className="min-w-32 flex-1">
                <h2 className="truncate font-semibold">{name}</h2>
                <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground tabular-nums">
                  {formatPhone(conversation.phone_e164)}
                  {conversation.status === 'pending' ? <Badge variant="highlight">Pendiente</Badge> : null}
                  {conversation.status === 'resolved' ? <Badge variant="success">Resuelta</Badge> : null}
                  {conversation.contacts?.do_not_contact ? <Badge variant="warning">No contactar</Badge> : null}
                  {organizers.tags
                    .filter((tag) => team?.tagIds.includes(tag.id))
                    .map((tag) => (
                      <span key={tag.id} className={`rounded-md px-2 py-0.5 font-semibold ${tagChip(tag.color)}`}>
                        {tag.name}
                      </span>
                    ))}
                </p>
              </div>
              {organization.canWrite ? (
                <OrganizeMenu conversationId={conversation.id} {...organizers} tagIds={team?.tagIds ?? []} folderId={conversation.folder_id} isOwner={organization.isOwner} />
              ) : null}
              {organization.canWrite ? <ConversationStatusActions conversationId={conversation.id} status={conversation.status} /> : null}
              {canReassign && organization.canWrite ? (
                <AssignSelect key={`${conversation.id}:${conversation.assigned_user_id}`} conversationId={conversation.id} assignedUserId={conversation.assigned_user_id} members={members} />
              ) : null}
              <Button asChild variant="ghost" size="icon" className="size-10">
                <a href={`tel:${conversation.phone_e164}`} aria-label={`Llamar a ${name}`} title="Llamar">
                  <Phone aria-hidden="true" />
                </a>
              </Button>
              <DetailsToggle />
            </header>
            <ConversationThread
              messages={messages}
              notes={team?.notes ?? []}
              members={members}
              today={today}
              yesterday={yesterday}
              viewer={{ userId: user.id, isOwner: organization.isOwner, canWrite: organization.canWrite }}
            />
            {organization.canWrite && !disconnected && !conversation.contacts?.do_not_contact ? (
              <Suspense fallback={null}>
                <SuggestionBar organizationId={organization.id} contactId={conversation.contact_id} contactName={name} />
              </Suspense>
            ) : null}
            <ScheduledList items={team?.scheduled ?? []} canWrite={organization.canWrite} />
            {organization.canWrite ? (
              <ReplyBox
                organizationId={organization.id}
                conversationId={conversation.id}
                disabled={disconnected}
                contactName={conversation.contacts?.full_name ?? ''}
                replies={replies}
                canDeleteReplies={organization.isOwner}
              />
            ) : (
              <p className="border-t border-border bg-surface p-4 text-sm text-muted-foreground">La cuenta está en solo lectura: los mensajes se reciben, pero no se puede responder.</p>
            )}
          </section>
        ) : (
          <Empty className="chat-pattern flex-1">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <MessageCircle aria-hidden="true" />
              </EmptyMedia>
              <EmptyTitle className="text-base">Elegí una conversación</EmptyTitle>
              <EmptyDescription>Las que tienen mensajes sin leer aparecen con un número naranja.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        )}
      </InboxShell>
    </div>
  );
}
