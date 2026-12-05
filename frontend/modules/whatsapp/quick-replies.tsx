'use client';

import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button.tsx';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog.tsx';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field.tsx';
import { Input } from '@/components/ui/input.tsx';
import { Textarea } from '@/components/ui/textarea.tsx';
import { cn } from '@/lib/utils.ts';
import type { SavedReply } from './replies.ts';
import { deleteReplyAction, saveReplyAction } from './team-actions.ts';

/** Lista que aparece sobre el cuadro de mensaje al escribir "/". El foco se queda en el cuadro. */
export function ReplyMenu({
  id,
  replies,
  active,
  empty,
  onPick,
  onHover,
  onManage,
}: {
  id: string;
  replies: SavedReply[];
  active: number;
  empty: boolean;
  onPick: (reply: SavedReply) => void;
  onHover: (index: number) => void;
  onManage: () => void;
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-md">
      {replies.length === 0 ? (
        <p className="px-3 py-2 text-sm text-muted-foreground">{empty ? 'Todavía no hay respuestas guardadas.' : 'Ninguna respuesta coincide.'}</p>
      ) : (
        <ul id={id} role="listbox" aria-label="Respuestas guardadas" className="max-h-56 overflow-y-auto p-1">
          {replies.map((reply, index) => (
            <li key={reply.id} id={`${id}-${index}`} role="option" aria-selected={index === active}>
              <button
                type="button"
                tabIndex={-1}
                ref={index === active ? (node) => node?.scrollIntoView({ block: 'nearest' }) : undefined}
                className={cn('grid w-full gap-0.5 rounded-lg px-3 py-2 text-left', index === active && 'bg-muted')}
                onMouseEnter={() => onHover(index)}
                // Sin esto el cuadro pierde el foco antes del clic.
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => onPick(reply)}
              >
                <span className="text-sm font-semibold">/{reply.title}</span>
                <span className="line-clamp-2 text-xs text-muted-foreground">{reply.body}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <button
        type="button"
        className="flex w-full items-center gap-2 border-t border-border px-3 py-2 text-sm font-medium text-primary hover:bg-muted"
        onMouseDown={(event) => event.preventDefault()}
        onClick={onManage}
      >
        <Pencil aria-hidden="true" className="size-4" />
        {empty ? 'Crear la primera respuesta' : 'Crear o editar respuestas'}
      </button>
    </div>
  );
}

const blank = { id: null as string | null, title: '', body: '' };

export function RepliesDialog({ open, onOpenChange, replies, canDelete }: { open: boolean; onOpenChange: (open: boolean) => void; replies: SavedReply[]; canDelete: boolean }) {
  const [form, setForm] = useState<typeof blank | null>(null);
  const [error, setError] = useState('');
  const [pending, startTransition] = useTransition();
  // Sin ninguna guardada se arranca directamente en el formulario.
  const editing = form ?? (replies.length === 0 ? blank : null);

  function back() {
    setForm(null);
    setError('');
  }

  function save() {
    if (!editing) return;
    if (!editing.title.trim() || !editing.body.trim()) return setError('Completá el nombre y el mensaje.');
    startTransition(async () => {
      const result = await saveReplyAction(editing);
      if (result.status === 'error') return setError(result.message ?? 'No se pudo guardar.');
      toast.success(result.message);
      back();
    });
  }

  function remove(reply: SavedReply) {
    if (!window.confirm(`¿Borrar la respuesta “${reply.title}”?`)) return;
    startTransition(async () => {
      const result = await deleteReplyAction(reply.id);
      if (result.status === 'error') toast.error(result.message ?? 'No se pudo borrar.');
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) back();
        onOpenChange(next);
      }}
    >
      <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Respuestas guardadas</DialogTitle>
          <DialogDescription>Las usa todo el equipo. En el chat, escribí / y elegí la que quieras.</DialogDescription>
        </DialogHeader>
        {editing ? (
          <form
            noValidate
            className="grid gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              save();
            }}
          >
            <Field>
              <FieldLabel htmlFor="reply-title">Nombre corto</FieldLabel>
              <Input id="reply-title" maxLength={40} placeholder="Horario" value={editing.title} onChange={(event) => setForm({ ...editing, title: event.target.value })} />
            </Field>
            <Field>
              <FieldLabel htmlFor="reply-body">Mensaje</FieldLabel>
              <Textarea
                id="reply-body"
                rows={5}
                maxLength={2000}
                placeholder="Hola {nombre}, atendemos de lunes a viernes de 9 a 18."
                value={editing.body}
                onChange={(event) => setForm({ ...editing, body: event.target.value })}
              />
              <FieldDescription>Donde escribas {'{nombre}'} va el nombre del cliente.</FieldDescription>
            </Field>
            {error ? <FieldError>{error}</FieldError> : null}
            <div className="flex justify-end gap-2">
              {replies.length > 0 ? (
                <Button type="button" variant="ghost" onClick={back}>
                  Volver
                </Button>
              ) : null}
              <Button type="submit" disabled={pending}>
                {pending ? 'Guardando…' : 'Guardar'}
              </Button>
            </div>
          </form>
        ) : (
          <div className="grid gap-3">
            <ul className="grid gap-2">
              {replies.map((reply) => (
                <li key={reply.id} className="flex items-start gap-1 rounded-lg border border-border p-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">/{reply.title}</p>
                    <p className="line-clamp-2 text-xs break-words text-muted-foreground">{reply.body}</p>
                  </div>
                  <Button type="button" variant="ghost" size="icon" className="size-9" aria-label={`Editar ${reply.title}`} onClick={() => setForm(reply)}>
                    <Pencil aria-hidden="true" />
                  </Button>
                  {canDelete ? (
                    <Button type="button" variant="ghost" size="icon" className="size-9" disabled={pending} aria-label={`Borrar ${reply.title}`} onClick={() => remove(reply)}>
                      <Trash2 aria-hidden="true" />
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
            <Button type="button" className="justify-self-end" onClick={() => setForm(blank)}>
              <Plus aria-hidden="true" />
              Nueva respuesta
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
