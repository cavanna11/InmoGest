'use client';

import { formatDate, formatTime } from '@inmogest/shared';
import { AlertCircle, Ban, Building2, Lock, Check, CheckCircle2, Clock, Clock3, FileText, Loader2, MessageSquareText, MoreVertical, Paperclip, RotateCcw, SendHorizontal, Smile } from 'lucide-react';
import { useActionState, useId, useRef, useState, useTransition } from 'react';
import { toast } from 'sonner';
import { FormMessage, SubmitButton } from '@/components/form-feedback.tsx';
import { Attachment, AttachmentContent, AttachmentDescription, AttachmentMedia, AttachmentTitle } from '@/components/ui/attachment.tsx';
import { Button } from '@/components/ui/button.tsx';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog.tsx';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field.tsx';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu.tsx';
import { Marker, MarkerContent } from '@/components/ui/marker.tsx';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover.tsx';
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select.tsx';
import { Badge } from '@/components/ui/surfaces.tsx';
import { idle, type FormState } from '@/lib/action.ts';
import { createClient } from '@/lib/supabase/browser.ts';
import { cn } from '@/lib/utils.ts';
import { authorName } from './authors.ts';
import { ChatScroller } from './chat-scroller.tsx';
import { NoteBubble, ScheduleButton } from './extras.tsx';
import { RepliesDialog, ReplyMenu } from './quick-replies.tsx';
import { fillReply, filterReplies, findSlashQuery, type SavedReply } from './replies.ts';
import { addNoteAction } from './team-actions.ts';
import type { ConversationNote } from './team-queries.ts';
import { assignConversationAction, sendAttachmentAction, sendMessageAction, sendPropertyAction, setConversationStatusAction } from './actions.ts';
import { ATTACHMENT_MAX_BYTES, ATTACHMENT_TYPES, MEDIA_BUCKET, MESSAGE_STATUS } from './labels.ts';
import type { InboxMessage } from './queries.ts';
import type { InboxBase } from './views.ts';

type Member = { userId: string; name: string };

function dayLabel(iso: string, today: string, yesterday: string): string {
  const day = formatDate(iso);
  return day === today ? 'Hoy' : day === yesterday ? 'Ayer' : day;
}

function MessageMedia({ message }: { message: InboxMessage }) {
  // Cada refresco trae una URL firmada nueva: se conserva la primera para que las fotos no parpadeen y
  // los audios no se corten. Si vence y falla, se toma la vigente.
  const [href, setHref] = useState(message.mediaHref);
  if (href === null && message.mediaHref !== null) setHref(message.mediaHref);
  const renew = () => {
    if (message.mediaHref !== href) setHref(message.mediaHref);
  };
  if (!href) {
    if (message.media_status === 'pending') return <p className="text-sm italic opacity-80">Descargando adjunto…</p>;
    if (message.media_status === 'failed') return <p className="text-sm italic opacity-80">El adjunto no está disponible. Miralo en el teléfono.</p>;
    return null;
  }
  if (message.type === 'image') {
    return (
      <a href={href} target="_blank" rel="noreferrer" aria-label="Abrir la foto en otra pestaña">
        {/* eslint-disable-next-line @next/next/no-img-element -- URL firmada de corta duración, no optimizable */}
        <img src={href} onError={renew} alt={message.media_name ?? 'Foto recibida por WhatsApp'} className="max-h-72 rounded-md object-contain" loading="lazy" />
      </a>
    );
  }
  if (message.type === 'audio') return <audio controls preload="none" src={href} onError={renew} className="max-w-full" aria-label="Audio" />;
  if (message.type === 'video') return <video controls preload="none" src={href} onError={renew} className="max-h-72 max-w-full rounded-md" aria-label="Video" />;
  return (
    <a href={message.mediaHref ?? href} target="_blank" rel="noreferrer" className="block">
      <Attachment state="done" size="sm">
        <AttachmentMedia variant="icon">
          <FileText aria-hidden="true" />
        </AttachmentMedia>
        <AttachmentContent>
          <AttachmentTitle>{message.media_name ?? 'Documento'}</AttachmentTitle>
          <AttachmentDescription>Tocá para abrirlo</AttachmentDescription>
        </AttachmentContent>
      </Attachment>
    </a>
  );
}

function StatusMark({ status }: { status: InboxMessage['status'] }) {
  const Icon = status === 'failed' ? AlertCircle : status === 'cancelled' ? Ban : status === 'sent' ? Check : Clock;
  return (
    <span className={cn('inline-flex items-center', status === 'failed' && 'text-destructive')} title={MESSAGE_STATUS[status] ?? ''}>
      <Icon aria-hidden="true" className="size-3.5" />
      <span className="sr-only">{MESSAGE_STATUS[status] ?? ''}</span>
    </span>
  );
}

/** Burbuja al estilo de WhatsApp, con los colores de InmoPanel: hora y estado adentro. */
function ChatBubble({ message, author, first }: { message: InboxMessage; author: string | null; first: boolean }) {
  const outbound = message.direction === 'outbound';
  const failed = message.status === 'failed';
  const at = message.sent_at ?? message.created_at;
  return (
    <div className={cn('flex', outbound ? 'justify-end' : 'justify-start', first ? 'mt-2' : 'mt-0.5')}>
      <div
        className={cn(
          'flex max-w-[85%] min-w-0 flex-col gap-1 rounded-xl px-2.5 py-1.5 text-sm shadow-xs @3xl:max-w-[70%]',
          outbound ? 'bg-primary-soft text-foreground' : 'bg-surface text-surface-foreground',
          first && (outbound ? 'rounded-tr-xs' : 'rounded-tl-xs'),
          failed && 'border border-destructive',
        )}
      >
        <span className="sr-only">{outbound ? 'Enviado' : 'Recibido'}: </span>
        {outbound && author && first ? <span className="text-xs font-semibold text-primary-soft-foreground">{author}</span> : null}
        <MessageMedia message={message} />
        <div className="flex flex-wrap items-end justify-end gap-x-3">
          {message.body ? <p className="mr-auto min-w-0 break-words whitespace-pre-wrap">{message.body}</p> : null}
          <span className="flex items-center gap-1 text-[0.6875rem] leading-4 text-muted-foreground">
            {message.kind === 'automated' ? <Badge variant="highlight">Automático</Badge> : null}
            <time dateTime={at} className="tabular-nums">
              {formatTime(at)}
            </time>
            {outbound ? <StatusMark status={message.status} /> : null}
          </span>
        </div>
        {failed ? <p className="text-xs font-medium text-destructive">No se pudo enviar.</p> : null}
      </div>
    </div>
  );
}

/** Hilo de la conversación: se abre en lo último y sigue los mensajes nuevos. */
export function ConversationThread({
  messages,
  notes,
  members,
  today,
  yesterday,
  viewer,
}: {
  messages: InboxMessage[];
  notes: ConversationNote[];
  members: Member[];
  today: string;
  yesterday: string;
  viewer: { userId: string; isOwner: boolean; canWrite: boolean };
}) {
  // Mensajes y notas en una sola línea de tiempo.
  const entries = [
    ...messages.map((message) => ({ id: message.id, at: message.sent_at ?? message.created_at, message, note: null })),
    ...notes.map((note) => ({ id: note.id, at: note.created_at, message: null, note })),
  ].sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());
  // Separador de día delante de lo primero de cada día.
  const days = entries.map((entry) => dayLabel(entry.at, today, yesterday));
  return (
    <ChatScroller lastSentId={messages.findLast((message) => message.direction === 'outbound')?.id ?? ''}>
      {entries.length === 0 ? (
        <Marker variant="separator">
          <MarkerContent>Todavía no hay mensajes en esta conversación.</MarkerContent>
        </Marker>
      ) : null}
      {entries.map((entry, index) => {
        const day = days[index] ?? '';
        const newDay = index === 0 || day !== days[index - 1];
        const separator = newDay ? (
          <div className="flex justify-center py-2">
            <span className="rounded-md bg-surface px-3 py-1 text-xs font-medium text-muted-foreground shadow-xs">{day}</span>
          </div>
        ) : null;
        if (entry.note) {
          const note = entry.note;
          const writer = authorName(members, note.author_id, viewer.userId);
          return (
            <div key={entry.id}>
              {separator}
              <NoteBubble note={note} author={writer} time={formatTime(note.created_at)} canDelete={viewer.canWrite && (viewer.isOwner || note.author_id === viewer.userId)} />
            </div>
          );
        }
        const message = entry.message;
        const previous = entries[index - 1]?.message;
        const outbound = message.direction === 'outbound';
        const author = message.author_user_id
          ? authorName(members, message.author_user_id, viewer.userId)
          : outbound
            ? 'Desde el teléfono'
            : null;
        // La cola de la burbuja y el autor van en el primer mensaje de cada tanda.
        const first = newDay || !previous || previous.direction !== message.direction || previous.author_user_id !== message.author_user_id;
        return (
          <div key={entry.id}>
            {separator}
            <ChatBubble message={message} author={author} first={first} />
          </div>
        );
      })}
    </ChatScroller>
  );
}

const EMOJIS = ['😊', '🙂', '😉', '😄', '🤝', '👍', '👏', '🙌', '🙏', '👋', '✅', '❌', '⚠️', '📌', '📍', '📅', '⏰', '📞', '📩', '📎', '📷', '🏠', '🏡', '🏢', '🔑', '🛏️', '🛁', '🚗', '🌳', '💰', '💵', '✨'];

function EmojiPicker({ onPick, disabled }: { onPick: (emoji: string) => void; disabled?: boolean }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" variant="ghost" size="icon" className="hidden size-10 shrink-0 rounded-full @md/hilo:inline-flex" disabled={disabled} aria-label="Insertar emoji" title="Emoji">
          <Smile aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" side="top" className="w-72 p-2">
        <div className="grid grid-cols-8 gap-0.5">
          {EMOJIS.map((emoji) => (
            <button key={emoji} type="button" onClick={() => onPick(emoji)} className="grid size-8 place-items-center rounded-md text-lg hover:bg-muted">
              {emoji}
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

/**
 * Cuadro de abajo: responder al cliente o dejar una nota interna. Enter envía, Mayús+Enter baja de
 * línea. El texto se limpia al instante (no se manda dos veces) y vuelve si el envío falla.
 */
export function ReplyBox({
  organizationId,
  conversationId,
  disabled,
  contactName,
  replies,
  canDeleteReplies,
}: {
  organizationId: string;
  conversationId: string;
  disabled: boolean;
  contactName: string;
  replies: SavedReply[];
  canDeleteReplies: boolean;
}) {
  const [mode, setMode] = useState<'reply' | 'note'>('reply');
  const [error, setError] = useState<FormState>(idle);
  const [uploading, setUploading] = useState(false);
  const [sending, startTransition] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const [slash, setSlash] = useState<{ start: number; query: string } | null>(null);
  const [active, setActive] = useState(0);
  const [managing, setManaging] = useState(false);
  const menuId = useId();
  const matches = slash ? filterReplies(replies, slash.query) : [];
  const current = Math.min(active, Math.max(matches.length - 1, 0));
  // Sin número conectado no se responde, pero las notas siguen andando.
  const note = mode === 'note' || disabled;

  function clear() {
    if (bodyRef.current) bodyRef.current.value = '';
    setSlash(null);
  }

  /** Mira si justo antes del cursor hay un "/palabra" para ofrecer las respuestas guardadas. */
  function lookForSlash(field: HTMLTextAreaElement) {
    const next = findSlashQuery(field.value, field.selectionStart);
    if (next?.query !== slash?.query || next?.start !== slash?.start) setActive(0);
    setSlash(next);
  }

  function pick(reply: SavedReply) {
    const field = bodyRef.current;
    if (!field || !slash) return;
    field.setRangeText(fillReply(reply.body, contactName), slash.start, slash.start + slash.query.length + 1, 'end');
    setSlash(null);
    field.focus();
  }

  /** Teclado de la lista de respuestas: flechas, Enter o Tab para elegir, Escape para cerrarla. */
  function menuKey(event: React.KeyboardEvent): boolean {
    if (!slash) return false;
    if (event.key === 'Escape') setSlash(null);
    else if (matches.length === 0) return false;
    else if (event.key === 'ArrowDown') setActive((current + 1) % matches.length);
    else if (event.key === 'ArrowUp') setActive((current - 1 + matches.length) % matches.length);
    else if ((event.key === 'Enter' && !event.shiftKey) || (event.key === 'Tab' && !event.shiftKey)) {
      const reply = matches[current];
      if (reply) pick(reply);
    } else return false;
    event.preventDefault();
    return true;
  }

  function submit() {
    const text = bodyRef.current?.value.trim() ?? '';
    if (!text) return;
    clear();
    setError(idle);
    startTransition(async () => {
      let result: FormState;
      try {
        if (note) result = await addNoteAction(conversationId, text);
        else {
          const data = new FormData();
          data.set('conversationId', conversationId);
          data.set('body', text);
          result = await sendMessageAction(idle, data);
        }
      } catch {
        result = { status: 'error', message: 'No se pudo enviar. Revisá la conexión y probá de nuevo.' };
      }
      if (result.status === 'error') {
        setError(result);
        if (bodyRef.current && !bodyRef.current.value) bodyRef.current.value = text;
      }
    });
  }

  async function attach(file: File | undefined) {
    if (!file) return;
    const attachment = ATTACHMENT_TYPES[file.type];
    if (!attachment || file.size > ATTACHMENT_MAX_BYTES) {
      setError({ status: 'error', message: `“${file.name}”: se pueden enviar fotos, audios, videos MP4, PDF, Word y Excel de hasta 16 MB.` });
      return;
    }
    setUploading(true);
    setError(idle);
    const path = `${organizationId}/outbound/${crypto.randomUUID()}.${attachment.extension}`;
    const upload = await createClient().storage.from(MEDIA_BUCKET).upload(path, file, { contentType: file.type, upsert: false });
    if (upload.error) {
      setError({ status: 'error', message: `No pudimos subir “${file.name}”. Revisá la conexión y probá de nuevo.` });
    } else {
      const result = await sendAttachmentAction({ conversationId, path, mime: file.type, name: file.name, caption: bodyRef.current?.value ?? '' });
      setError(result);
      if (result.status === 'success') clear();
    }
    setUploading(false);
    if (fileRef.current) fileRef.current.value = '';
  }

  function insert(text: string) {
    const field = bodyRef.current;
    if (!field) return;
    field.setRangeText(text, field.selectionStart, field.selectionEnd, 'end');
    field.focus();
  }

  const tab = (value: 'reply' | 'note', label: string) => {
    const selected = (note ? 'note' : 'reply') === value;
    return (
      <button
        type="button"
        aria-pressed={selected}
        disabled={disabled && value === 'reply'}
        onClick={() => setMode(value)}
        className={cn(
          'flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold disabled:opacity-50',
          selected ? (value === 'note' ? 'bg-highlight text-highlight-foreground' : 'bg-primary-soft text-primary-soft-foreground') : 'text-muted-foreground hover:bg-muted',
        )}
      >
        {value === 'note' ? <Lock aria-hidden="true" className="size-3.5" /> : null}
        {label}
      </button>
    );
  };

  return (
    <div className={cn('grid gap-2 border-t border-border p-2', note ? 'bg-highlight-soft' : 'bg-surface')}>
      <div className="flex flex-wrap items-center gap-1">
        {tab('reply', 'Responder')}
        {tab('note', 'Nota interna')}
        {note ? <span className="text-xs text-highlight-soft-foreground">Solo la ve tu equipo.</span> : null}
      </div>
      {disabled ? <p className="text-xs">El número de esta conversación no está conectado: no se puede responder hasta reconectarlo.</p> : null}
      {error.status === 'error' ? <FormMessage state={error} /> : null}
      {slash ? (
        <ReplyMenu
          id={menuId}
          replies={matches}
          active={current}
          empty={replies.length === 0}
          onPick={pick}
          onHover={setActive}
          onManage={() => {
            setSlash(null);
            setManaging(true);
          }}
        />
      ) : null}
      <RepliesDialog open={managing} onOpenChange={setManaging} replies={replies} canDelete={canDeleteReplies} />
      <form
        className="flex items-end gap-1"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <input ref={fileRef} type="file" className="hidden" tabIndex={-1} aria-hidden="true" accept={Object.keys(ATTACHMENT_TYPES).join(',')} disabled={uploading} onChange={(event) => attach(event.currentTarget.files?.[0])} />
        <EmojiPicker onPick={insert} />
        <Button type="button" variant="ghost" size="icon" className="size-10 shrink-0 rounded-full" onClick={() => setManaging(true)} aria-label="Respuestas guardadas" title="Respuestas guardadas (o escribí /)">
          <MessageSquareText aria-hidden="true" />
        </Button>
        {note ? null : (
          <>
            <Button type="button" variant="ghost" size="icon" className="size-10 shrink-0 rounded-full" disabled={uploading} onClick={() => fileRef.current?.click()} aria-label={uploading ? 'Subiendo archivo' : 'Adjuntar foto o archivo'} title="Adjuntar">
              {uploading ? <Loader2 aria-hidden="true" className="animate-spin" /> : <Paperclip aria-hidden="true" />}
            </Button>
            <ScheduleButton conversationId={conversationId} getDraft={() => bodyRef.current?.value ?? ''} onScheduled={clear} />
          </>
        )}
        <textarea
          ref={bodyRef}
          id="body"
          rows={1}
          maxLength={4000}
          aria-label={note ? 'Nota interna' : 'Mensaje'}
          title="Enter envía · Mayús + Enter para otra línea · / para respuestas guardadas"
          placeholder={note ? 'Escribí una nota para el equipo' : 'Mensaje, o / para respuestas'}
          aria-controls={slash && matches.length ? menuId : undefined}
          aria-activedescendant={slash && matches.length ? `${menuId}-${current}` : undefined}
          onInput={(event) => lookForSlash(event.currentTarget)}
          onClick={(event) => lookForSlash(event.currentTarget)}
          onBlur={() => setSlash(null)}
          className="field-sizing-content max-h-40 min-h-10 w-full min-w-0 flex-1 resize-none rounded-2xl border border-input bg-surface px-4 py-2 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring md:text-sm"
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing || menuKey(event)) return;
            if (event.key === 'Enter' && !event.shiftKey) {
              event.preventDefault();
              submit();
            }
          }}
        />
        <Button type="submit" size="icon" className="size-10 shrink-0 rounded-full" aria-label={note ? 'Guardar nota' : 'Enviar'} title={note ? 'Guardar nota' : 'Enviar'}>
          {sending ? <Loader2 aria-hidden="true" className="animate-spin" /> : <SendHorizontal aria-hidden="true" />}
        </Button>
      </form>
    </div>
  );
}

type ConversationStatus = 'open' | 'pending' | 'resolved';

const STATUS_TOASTS: Record<ConversationStatus, string> = {
  open: 'Conversación reabierta.',
  pending: 'Marcada como pendiente.',
  resolved: 'Conversación resuelta.',
};

/** Resolver o reabrir desde la cabecera, con deshacer; "pendiente" está en el menú. */
export function ConversationStatusActions({ conversationId, status }: { conversationId: string; status: ConversationStatus }) {
  const [pending, startTransition] = useTransition();
  function change(next: ConversationStatus, undo: boolean) {
    const previous = status;
    startTransition(async () => {
      const result = await setConversationStatusAction(conversationId, next);
      if (result.status === 'error') toast.error(result.message ?? 'No se pudo cambiar el estado.');
      else toast.success(STATUS_TOASTS[next], undo ? { action: { label: 'Deshacer', onClick: () => change(previous, false) } } : undefined);
    });
  }
  const resolved = status === 'resolved';
  return (
    <div className="flex items-center gap-1">
      <Button type="button" size="sm" variant={resolved ? 'outline' : 'default'} className="h-9" disabled={pending} onClick={() => change(resolved ? 'open' : 'resolved', true)}>
        {resolved ? <RotateCcw aria-hidden="true" /> : <CheckCircle2 aria-hidden="true" />}
        <span className="sr-only @xl/hilo:not-sr-only">{resolved ? 'Reabrir' : 'Resolver chat'}</span>
      </Button>
      {resolved ? null : (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="ghost" size="icon" className="size-9" disabled={pending} aria-label="Más acciones del chat">
              <MoreVertical aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => change(status === 'pending' ? 'open' : 'pending', true)}>
              <Clock3 aria-hidden="true" />
              {status === 'pending' ? 'Quitar de pendientes' : 'Marcar como pendiente'}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
}

/** A quién está asignada: se guarda al elegir, sin botón aparte. */
export function AssignSelect({ conversationId, assignedUserId, members }: { conversationId: string; assignedUserId: string | null; members: Member[] }) {
  const [value, setValue] = useState(assignedUserId ?? 'none');
  const [pending, startTransition] = useTransition();
  function change(next: string) {
    const previous = value;
    setValue(next);
    startTransition(async () => {
      const data = new FormData();
      data.set('conversationId', conversationId);
      data.set('userId', next === 'none' ? '' : next);
      const result = await assignConversationAction(idle, data);
      if (result.status === 'error') {
        setValue(previous);
        toast.error(result.message ?? 'No se pudo reasignar.');
      } else {
        toast.success(next === 'none' ? 'Conversación sin asignar.' : `Asignada a ${members.find((member) => member.userId === next)?.name ?? 'otra persona'}.`);
      }
    });
  }
  return (
    <Select value={value} onValueChange={change} disabled={pending}>
      <SelectTrigger size="sm" className="w-44" aria-label="Asignada a">
        <SelectValue />
      </SelectTrigger>
      <SelectContent align="end">
        <SelectGroup>
          <SelectItem value="none">Sin asignar</SelectItem>
          {members.map((member) => (
            <SelectItem key={member.userId} value={member.userId}>
              {member.name}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  );
}

/** Mandar la ficha de una propiedad a este contacto sin salir de la conversación. */
export function SendPropertyPicker({ contactId, properties, base }: { contactId: string; properties: Array<{ id: string; code: string | null; title: string }>; base: InboxBase }) {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState(sendPropertyAction, idle);
  const [propertyId, setPropertyId] = useState('');
  const [error, setError] = useState('');
  // El panel del contacto puede estar dos veces en la página (al costado y en el panel deslizable).
  const fieldId = useId();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm" className="w-full justify-start">
          <Building2 aria-hidden="true" />
          Enviar una propiedad
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Enviar una propiedad</DialogTitle>
          <DialogDescription>Sale por WhatsApp con hasta 3 fotos y el link a su página.</DialogDescription>
        </DialogHeader>
        {properties.length === 0 ? (
          <p className="text-sm text-muted-foreground">No hay propiedades disponibles o reservadas para enviar.</p>
        ) : (
          <form
            action={action}
            noValidate
            className="grid gap-4"
            onSubmit={(event) => {
              if (!propertyId) {
                event.preventDefault();
                setError('Elegí qué propiedad mandarle.');
              }
            }}
          >
            {state.status === 'error' ? <FormMessage state={state} /> : null}
            <input type="hidden" name="contactId" value={contactId} />
            <input type="hidden" name="base" value={base} />
            <input type="hidden" name="propertyId" value={propertyId} />
            <Field data-invalid={error ? true : undefined}>
              <FieldLabel htmlFor={fieldId}>Propiedad</FieldLabel>
              <Select
                value={propertyId}
                onValueChange={(value) => {
                  setPropertyId(value);
                  setError('');
                }}
              >
                <SelectTrigger id={fieldId} className="w-full" aria-invalid={error ? true : undefined} aria-describedby={error ? `${fieldId}-error` : `${fieldId}-hint`}>
                  <SelectValue placeholder="Elegí una propiedad" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {properties.map((property) => (
                      <SelectItem key={property.id} value={property.id}>
                        {property.code ? `${property.code} · ` : ''}
                        {property.title}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
              {error ? <FieldError id={`${fieldId}-error`}>{error}</FieldError> : <FieldDescription id={`${fieldId}-hint`}>Solo las disponibles o reservadas.</FieldDescription>}
            </Field>
            <SubmitButton pendingLabel="Enviando…" className="justify-self-end">
              Enviar por WhatsApp
            </SubmitButton>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
