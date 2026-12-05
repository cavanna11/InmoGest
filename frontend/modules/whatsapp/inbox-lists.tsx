import { formatDate, formatPhone } from '@inmogest/shared';
import { AlertCircle, Check, Clock, Clock3, Eye, FileText, Image as ImageIcon, Inbox, Mic, UserCheck, UserRound, UserX, CheckCircle2, Hourglass, MessageCircle, Video, Folder, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button.tsx';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty.tsx';
import { cn } from '@/lib/utils.ts';
import { LinkPending, RailToggle } from './inbox-shell.tsx';
import { conversationTime, tagChip } from './labels.ts';
import type { InboxItem } from './queries.ts';
import type { Organizers } from './team-queries.ts';
import { INBOX_VIEWS, inboxHref, initials, waitLabel, type InboxBase, type InboxCounts, type InboxState, type InboxView } from './views.ts';

const VIEW_ICONS: Record<InboxView, typeof Inbox> = {
  all: Inbox,
  mine: UserRound,
  matches: Sparkles,
  pending: Clock3,
  unread: Eye,
  unanswered: AlertCircle,
  waiting: Hourglass,
  assigned: UserCheck,
  unassigned: UserX,
  resolved: CheckCircle2,
};

/** Columna de vistas con contadores. Cambiar de vista conserva la conversación abierta. */
export function InboxViews({ base, state, counts }: { base: InboxBase; state: InboxState; counts: InboxCounts }) {
  return (
    <nav aria-label="Vistas de chats" className="grid grid-cols-1 gap-0.5 p-2">
      <div className="flex items-center justify-between gap-2 pl-2">
        <p className="text-xs font-semibold tracking-wide text-rail-muted-foreground uppercase">Chats</p>
        <RailToggle hide />
      </div>
      {INBOX_VIEWS.map((view) => {
        const Icon = VIEW_ICONS[view.value];
        const current = view.value === state.view;
        return (
          <Link
            key={view.value}
            href={inboxHref(base, state, { view: view.value })}
            aria-current={current ? 'page' : undefined}
            className={cn(
              'flex min-h-9 items-center gap-2.5 rounded-md px-2 text-sm transition-colors',
              current ? 'bg-rail-active font-semibold text-rail-active-foreground' : 'text-rail-foreground hover:bg-white/10',
            )}
          >
            <Icon aria-hidden="true" className="size-4 shrink-0" />
            <span className="min-w-0 flex-1 truncate">{view.label}</span>
            <LinkPending />
            <span className="text-xs tabular-nums">{counts[view.value]}</span>
          </Link>
        );
      })}
    </nav>
  );
}

/** Etiquetas y carpetas para filtrar; volver a tocar la elegida quita el filtro. */
export function InboxOrganizers({ base, state, tags, folders, compact }: Organizers & { base: InboxBase; state: InboxState; compact?: boolean }) {
  if (tags.length === 0 && folders.length === 0) {
    return compact ? null : <p className="border-t border-white/15 px-4 py-3 text-xs text-rail-muted-foreground">Abrí un chat y tocá “Etiquetas” para crear etiquetas y carpetas.</p>;
  }
  const entries = [
    ...tags.map((tag) => ({ id: tag.id, name: tag.name, on: state.tagId === tag.id, href: inboxHref(base, state, { tagId: state.tagId === tag.id ? null : tag.id }), chip: tagChip(tag.color) as string | null })),
    ...folders.map((folder) => ({ id: folder.id, name: folder.name, on: state.folderId === folder.id, href: inboxHref(base, state, { folderId: state.folderId === folder.id ? null : folder.id }), chip: null })),
  ];
  return (
    <nav aria-label="Filtrar por etiqueta o carpeta" className={compact ? 'flex gap-1.5 overflow-x-auto p-0.5 @[60rem]:hidden @[60rem]:group-data-[rail=hidden]/inbox:flex' : 'grid grid-cols-1 gap-0.5 border-t border-white/15 p-2'}>
      {compact ? null : <p className="px-2 pt-1 pb-1.5 text-xs font-semibold tracking-wide text-rail-muted-foreground uppercase">Etiquetas y carpetas</p>}
      {entries.map((entry) => (
        <Link
          key={entry.id}
          href={entry.href}
          aria-current={entry.on ? 'true' : undefined}
          className={cn(
            'flex items-center gap-2',
            compact ? 'h-8 shrink-0 rounded-md px-2.5 text-xs font-semibold whitespace-nowrap' : 'min-h-9 rounded-md px-2 text-sm',
            // Las etiquetas van llenas con su color; las carpetas, con ícono.
            compact
              ? cn(entry.chip ?? 'border border-border', entry.on && 'ring-2 ring-ring ring-offset-1', !entry.chip && entry.on && 'bg-primary-soft text-primary-soft-foreground')
              : entry.on
                ? 'bg-rail-active font-semibold text-rail-active-foreground'
                : 'text-rail-foreground hover:bg-white/10',
          )}
        >
          {compact ? null : entry.chip ? null : <Folder aria-hidden="true" className="size-4 shrink-0" />}
          {!compact && entry.chip ? (
            <span className="min-w-0 flex-1">
              <span className={cn('inline-block max-w-full truncate rounded-md px-2 py-0.5 align-middle text-xs font-semibold', entry.chip)}>{entry.name}</span>
            </span>
          ) : (
            <span className="min-w-0 flex-1 truncate">{entry.name}</span>
          )}
          <LinkPending />
        </Link>
      ))}
    </nav>
  );
}

/** Las mismas vistas en una fila deslizable, cuando no entra la columna. */
export function InboxViewChips({ base, state, counts }: { base: InboxBase; state: InboxState; counts: InboxCounts }) {
  return (
    <nav aria-label="Vistas de chats" className="flex gap-1.5 overflow-x-auto pb-0.5 @[60rem]:hidden @[60rem]:group-data-[rail=hidden]/inbox:flex">
      {INBOX_VIEWS.map((view) => {
        const current = view.value === state.view;
        return (
          <Link
            key={view.value}
            href={inboxHref(base, state, { view: view.value })}
            aria-current={current ? 'page' : undefined}
            className={cn(
              'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-medium whitespace-nowrap',
              current ? 'border-transparent bg-primary-soft text-primary-soft-foreground' : 'border-border text-muted-foreground hover:bg-muted',
            )}
          >
            {view.label}
            <span className="tabular-nums">{counts[view.value]}</span>
          </Link>
        );
      })}
    </nav>
  );
}

const TYPE_ICONS = { image: ImageIcon, audio: Mic, video: Video, document: FileText } as const;

function Preview({ item }: { item: InboxItem }) {
  const outbound = item.last_message_direction === 'outbound';
  const failed = outbound && (item.last_message_status === 'failed' || item.last_message_status === 'cancelled');
  const waiting = outbound && (item.last_message_status === 'queued' || item.last_message_status === 'sending');
  const TypeIcon = item.last_message_type && item.last_message_type in TYPE_ICONS ? TYPE_ICONS[item.last_message_type as keyof typeof TYPE_ICONS] : null;
  const StatusIcon = failed ? AlertCircle : waiting ? Clock : Check;
  return (
    <span className="flex min-w-0 flex-1 items-center gap-1">
      {outbound ? (
        <>
          <StatusIcon aria-hidden="true" className={cn('size-3.5 shrink-0', failed ? 'text-destructive' : 'text-muted-foreground')} />
          <span className="sr-only">{failed ? 'No se pudo enviar: ' : waiting ? 'En cola: ' : 'Enviado: '}</span>
        </>
      ) : null}
      {TypeIcon ? <TypeIcon aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" /> : null}
      <span className="truncate">{item.last_message_preview || 'Sin mensajes'}</span>
    </span>
  );
}

export function ChatList({
  base,
  state,
  items,
  members,
  tags,
  now,
}: {
  base: InboxBase;
  state: InboxState;
  items: InboxItem[];
  members: Array<{ userId: string; name: string }>;
  tags: Organizers['tags'];
  now: Date;
}) {
  const view = INBOX_VIEWS.find((item) => item.value === state.view) ?? INBOX_VIEWS[0];
  const filtered = Boolean(state.search || state.tagId || state.folderId);
  if (items.length === 0) {
    return (
      <Empty className="min-h-0 flex-1 gap-3 p-6">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <MessageCircle aria-hidden="true" />
          </EmptyMedia>
          <EmptyTitle className="text-sm">{filtered ? 'Sin resultados' : view.value === 'all' ? 'Todavía no hay conversaciones' : 'Nada por acá'}</EmptyTitle>
          <EmptyDescription>{state.search ? `No encontramos “${state.search}” en esta vista.` : filtered ? 'Ningún chat de esta vista tiene ese filtro.' : view.empty}</EmptyDescription>
        </EmptyHeader>
        {view.value !== 'all' || filtered ? (
          <EmptyContent>
            <Button asChild variant="outline" size="sm">
              <Link href={inboxHref(base, state, { view: 'all', search: '', tagId: null, folderId: null })}>Ver todos</Link>
            </Button>
          </EmptyContent>
        ) : null}
      </Empty>
    );
  }

  const showWait = state.view === 'unanswered' || state.view === 'waiting';
  const today = formatDate(now);
  return (
    <ul className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
      {items.map((item) => {
        const title = item.contact_name || formatPhone(item.phone_e164);
        const unread = item.unread_count > 0;
        const current = item.id === state.conversationId;
        const agent = item.assigned_user_id ? (members.find((member) => member.userId === item.assigned_user_id)?.name ?? 'Asignada') : null;
        const at = item.last_message_at;
        return (
          <li key={item.id}>
            <Link
              href={inboxHref(base, state, { conversationId: item.id })}
              aria-current={current ? 'true' : undefined}
              className={cn(
                'flex gap-3 border-l-4 border-transparent py-3 pr-3 pl-2 transition-colors hover:bg-muted',
                current && 'border-primary bg-primary-soft hover:bg-primary-soft',
              )}
            >
              <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-full bg-secondary text-sm font-semibold text-secondary-foreground">
                {initials(title)}
              </span>
              <span className="grid min-w-0 flex-1 gap-0.5 border-b border-transparent">
                <span className="flex items-baseline justify-between gap-2">
                  <span className={cn('truncate text-[0.95rem]', unread ? 'font-bold' : 'font-medium')}>{title}</span>
                  <span className={cn('shrink-0 text-xs tabular-nums', unread ? 'font-semibold text-primary' : 'text-muted-foreground')}>
                    {at ? (formatDate(at) === today ? conversationTime(at) : formatDate(at).slice(0, 5)) : ''}
                  </span>
                </span>
                <span className={cn('flex items-center gap-2 text-sm', unread ? 'text-foreground' : 'text-muted-foreground')}>
                  <Preview item={item} />
                  <LinkPending />
                  {unread ? (
                    <span className="grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-highlight px-1.5 text-xs font-semibold text-highlight-foreground tabular-nums">
                      {item.unread_count}
                      <span className="sr-only"> sin leer</span>
                    </span>
                  ) : null}
                </span>
                <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                  {item.status === 'pending' ? <span className="rounded-full bg-highlight-soft px-2 py-0.5 font-medium text-highlight-soft-foreground">Pendiente</span> : null}
                  {showWait && item.awaiting_reply_since ? (
                    <span className="rounded-full bg-highlight-soft px-2 py-0.5 font-medium text-highlight-soft-foreground">Espera {waitLabel(item.awaiting_reply_since, now)}</span>
                  ) : null}
                  {item.pending_matches > 0 ? (
                    <span className="flex items-center gap-1 rounded-full bg-highlight px-2 py-0.5 font-semibold text-highlight-foreground">
                      <Sparkles aria-hidden="true" className="size-3" />
                      {item.pending_matches} para enviar
                    </span>
                  ) : null}
                  {tags
                    .filter((tag) => item.tag_ids.includes(tag.id))
                    .map((tag) => (
                      <span key={tag.id} className={cn('max-w-40 truncate rounded-md px-2 py-0.5 font-semibold', tagChip(tag.color))}>
                        {tag.name}
                      </span>
                    ))}
                  {item.do_not_contact ? <span className="font-medium text-destructive">No contactar</span> : null}
                  <span className="ml-auto flex min-w-0 items-center gap-1">
                    {agent ? (
                      <>
                        <span aria-hidden="true" className="grid size-5 shrink-0 place-items-center rounded-full bg-primary text-[0.625rem] font-bold text-primary-foreground">
                          {initials(agent)}
                        </span>
                        <span className="max-w-28 truncate">{agent}</span>
                      </>
                    ) : (
                      'Sin asignar'
                    )}
                  </span>
                </span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
