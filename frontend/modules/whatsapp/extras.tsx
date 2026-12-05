'use client';

import { formatDateTime } from '@inmogest/shared';
import { CalendarClock, Lock, Trash2, X } from 'lucide-react';
import { useId, useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button.tsx';
import { Checkbox } from '@/components/ui/checkbox.tsx';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog.tsx';
import { Field, FieldError, FieldLabel } from '@/components/ui/field.tsx';
import { Textarea } from '@/components/ui/textarea.tsx';
import { SCHEDULED_REASONS } from './labels.ts';
import { addNoteAction, cancelScheduledAction, deleteNoteAction, scheduleMessageAction } from './team-actions.ts';
import type { ConversationNote, ScheduledMessage } from './team-queries.ts';

/** Nota del equipo dentro del hilo: punteada y con candado, para no confundirla con un mensaje. */
export function NoteBubble({ note, author, time, canDelete }: { note: ConversationNote; author: string; time: string; canDelete: boolean }) {
  const [pending, startTransition] = useTransition();
  return (
    <div className="my-1 flex justify-center">
      <div className="grid w-full max-w-[85%] gap-1 rounded-xl border border-dashed border-highlight bg-highlight-soft px-3 py-2 text-sm text-highlight-soft-foreground">
        <div className="flex items-center gap-1.5 text-xs font-semibold">
          <Lock aria-hidden="true" className="size-3.5" />
          <span className="min-w-0 flex-1 truncate">Nota interna · {author}</span>
          <time dateTime={note.created_at} className="font-normal tabular-nums">
            {time}
          </time>
          {canDelete ? (
            <button
              type="button"
              disabled={pending}
              aria-label="Borrar nota"
              className="grid size-7 place-items-center rounded-md hover:bg-surface"
              onClick={() => {
                if (!window.confirm('¿Borrar esta nota?')) return;
                startTransition(async () => {
                  const result = await deleteNoteAction(note.id);
                  if (result.status === 'error') toast.error(result.message ?? 'No se pudo borrar.');
                });
              }}
            >
              <Trash2 aria-hidden="true" className="size-3.5" />
            </button>
          ) : null}
        </div>
        <p className="break-words whitespace-pre-wrap">{note.body}</p>
      </div>
    </div>
  );
}

export function ScheduledList({ items, canWrite }: { items: ScheduledMessage[]; canWrite: boolean }) {
  const [pending, startTransition] = useTransition();
  if (items.length === 0) return null;
  return (
    <ul aria-label="Mensajes programados" className="grid max-h-32 gap-1 overflow-y-auto border-t border-border bg-surface px-3 py-2 text-xs">
      {items.map((item) => (
        <li key={item.id} className="flex items-center gap-2">
          <CalendarClock aria-hidden="true" className="size-4 shrink-0 text-primary" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm">{item.body}</span>
            <span className={item.status === 'scheduled' ? 'text-muted-foreground' : 'font-medium text-destructive'}>
              {item.status === 'scheduled'
                ? `Sale el ${formatDateTime(item.send_at)}${item.cancel_if_reply ? ' · se cancela si escribe antes' : ''}`
                : (SCHEDULED_REASONS[item.status_reason ?? ''] ?? 'No salió.')}
            </span>
          </span>
          {item.status === 'scheduled' && canWrite ? (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-8"
              disabled={pending}
              aria-label="Cancelar mensaje programado"
              title="Cancelar"
              onClick={() =>
                startTransition(async () => {
                  const result = await cancelScheduledAction(item.id);
                  if (result.status === 'error') toast.error(result.message ?? 'No se pudo cancelar.');
                  else toast.success(result.message ?? 'Cancelado.');
                })
              }
            >
              <X aria-hidden="true" />
            </Button>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

/** Las 10:00 de dentro de tantos días, en hora de Argentina (UTC-3), para <input type="datetime-local">. */
function inDays(days: number): string {
  return `${new Date(Date.now() + days * 86_400_000 - 3 * 3_600_000).toISOString().slice(0, 10)}T10:00`;
}

const SHORTCUTS = [
  { label: 'Mañana', days: 1 },
  { label: 'En 3 días', days: 3 },
  { label: 'En 1 semana', days: 7 },
];

export function ScheduleButton({ conversationId, getDraft, onScheduled }: { conversationId: string; getDraft: () => string; onScheduled: () => void }) {
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState('');
  const [sendAt, setSendAt] = useState('');
  const [cancelIfReply, setCancelIfReply] = useState(true);
  const [error, setError] = useState('');
  const [pending, startTransition] = useTransition();
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setBody(getDraft());
          setSendAt(inDays(1));
          setError('');
        }
        setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        <Button type="button" variant="ghost" size="icon" className="size-10 shrink-0 rounded-full" aria-label="Programar mensaje" title="Programar mensaje">
          <CalendarClock aria-hidden="true" />
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Programar mensaje</DialogTitle>
          <DialogDescription>Sale solo en el día y la hora que elijas (hora de Argentina).</DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            // El diálogo está dentro del cuadro de respuesta: que no dispare también su envío.
            event.stopPropagation();
            startTransition(async () => {
              const result = await scheduleMessageAction({ conversationId, body, sendAt, cancelIfReply });
              if (result.status === 'error') setError(result.message ?? 'No se pudo programar.');
              else {
                toast.success(result.message ?? 'Programado.');
                setOpen(false);
                onScheduled();
              }
            });
          }}
        >
          <Field>
            <FieldLabel htmlFor="programado-texto">Mensaje</FieldLabel>
            <Textarea id="programado-texto" value={body} maxLength={4000} onChange={(event) => setBody(event.currentTarget.value)} className="min-h-24" />
          </Field>
          <Field>
            <FieldLabel htmlFor="programado-fecha">Cuándo</FieldLabel>
            <div className="flex flex-wrap gap-1.5">
              {SHORTCUTS.map((shortcut) => (
                <Button key={shortcut.days} type="button" variant="outline" size="sm" onClick={() => setSendAt(inDays(shortcut.days))}>
                  {shortcut.label}
                </Button>
              ))}
            </div>
            <input id="programado-fecha" type="datetime-local" value={sendAt} onChange={(event) => setSendAt(event.currentTarget.value)} className="h-10 w-full rounded-md border border-input bg-surface px-3 text-base md:text-sm" />
          </Field>
          <Field orientation="horizontal">
            <Checkbox id="programado-cancelar" checked={cancelIfReply} onCheckedChange={(value) => setCancelIfReply(value === true)} />
            <FieldLabel htmlFor="programado-cancelar" className="font-normal">
              Cancelar si el cliente escribe antes
            </FieldLabel>
          </Field>
          {error ? <FieldError>{error}</FieldError> : null}
          <Button type="submit" disabled={pending} className="justify-self-end">
            {pending ? 'Programando…' : 'Programar'}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

type PanelNote = { id: string; body: string; author: string; date: string; canDelete: boolean };

/** Anotaciones del cliente en la ficha: las mismas notas internas del chat, siempre a la vista. */
export function ContactNotes({ conversationId, notes, canWrite }: { conversationId: string; notes: PanelNote[]; canWrite: boolean }) {
  const [text, setText] = useState('');
  const [pending, startTransition] = useTransition();
  // La ficha puede estar dos veces en la página (al costado y en el panel deslizable).
  const id = useId();

  function save() {
    const body = text.trim();
    if (!body) return;
    startTransition(async () => {
      const result = await addNoteAction(conversationId, body);
      if (result.status === 'error') toast.error(result.message ?? 'No se pudo guardar la anotación.');
      else setText('');
    });
  }

  function remove(noteId: string) {
    if (!window.confirm('¿Borrar esta anotación?')) return;
    startTransition(async () => {
      const result = await deleteNoteAction(noteId);
      if (result.status === 'error') toast.error(result.message ?? 'No se pudo borrar.');
    });
  }

  return (
    <div className="grid gap-2">
      {canWrite ? (
        <form
          className="grid gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
        >
          <label htmlFor={id} className="sr-only">
            Nueva anotación
          </label>
          <Textarea id={id} rows={2} maxLength={4000} placeholder="Anotá algo de este cliente" value={text} onChange={(event) => setText(event.target.value)} className="min-h-16" />
          <Button type="submit" size="sm" className="justify-self-end" disabled={pending || !text.trim()}>
            {pending ? 'Guardando…' : 'Anotar'}
          </Button>
        </form>
      ) : null}
      {notes.length === 0 ? <p className="text-xs text-muted-foreground">Sin anotaciones. Solo las ve tu equipo.</p> : null}
      {notes.length > 0 ? (
        <ul className="grid max-h-72 gap-1.5 overflow-y-auto">
          {notes.map((note) => (
            <li key={note.id} className="grid gap-0.5 rounded-md bg-highlight-soft px-3 py-2 text-highlight-soft-foreground">
              <p className="break-words whitespace-pre-wrap">{note.body}</p>
              <p className="flex items-center gap-2 text-xs">
                <span className="min-w-0 flex-1 truncate tabular-nums">
                  {note.author} · {note.date}
                </span>
                {note.canDelete ? (
                  <button type="button" disabled={pending} aria-label="Borrar anotación" className="grid size-7 place-items-center rounded-md hover:bg-surface" onClick={() => remove(note.id)}>
                    <Trash2 aria-hidden="true" className="size-3.5" />
                  </button>
                ) : null}
              </p>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
