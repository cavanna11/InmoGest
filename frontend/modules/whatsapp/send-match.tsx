'use client';

import { Loader2, SendHorizontal, X } from 'lucide-react';
import { useState, useSyncExternalStore, useTransition } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button.tsx';
import { dismissMatchAction, sendMatchAction } from './team-actions.ts';

const UNDO_MS = 5_000;

// Los envíos en espera viven fuera del componente: salen aunque se cambie de chat durante la cuenta.
const waiting = new Map<string, ReturnType<typeof setTimeout> | null>();
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
const warnBeforeClose = (event: BeforeUnloadEvent) => event.preventDefault();

function setWaiting(key: string, value: ReturnType<typeof setTimeout> | null | undefined) {
  if (value === undefined) waiting.delete(key);
  else waiting.set(key, value);
  if (waiting.size > 0) window.addEventListener('beforeunload', warnBeforeClose);
  else window.removeEventListener('beforeunload', warnBeforeClose);
  listeners.forEach((listener) => listener());
}

function queueSend(contactId: string, propertyId: string, contactName: string, onSent: () => void) {
  const key = `${contactId}:${propertyId}`;
  if (waiting.has(key)) return;
  const toastId = `send-${key}`;
  const timer = setTimeout(async () => {
    setWaiting(key, null);
    const result = await sendMatchAction(contactId, propertyId).catch(() => ({ status: 'error' as const, message: 'No se pudo enviar. Revisá la conexión.' }));
    setWaiting(key, undefined);
    if (result.status === 'error') toast.error(result.message ?? 'No se pudo enviar.', { id: toastId });
    else {
      toast.success(`Propiedad enviada a ${contactName}.`, { id: toastId });
      onSent();
    }
  }, UNDO_MS);
  setWaiting(key, timer);
  toast(`Enviando a ${contactName}…`, {
    id: toastId,
    duration: UNDO_MS,
    action: {
      label: 'Deshacer',
      onClick: () => {
        const pending = waiting.get(key);
        if (!pending) return;
        clearTimeout(pending);
        setWaiting(key, undefined);
        toast('Envío cancelado.', { id: toastId });
      },
    },
  });
}

/** Un toque y sale, con unos segundos para deshacer. */
export function SendMatchButton({ contactId, propertyId, contactName, label = 'Enviar' }: { contactId: string; propertyId: string; contactName: string; label?: string }) {
  const key = `${contactId}:${propertyId}`;
  const busy = useSyncExternalStore(
    subscribe,
    () => waiting.has(key),
    () => false,
  );
  const [sent, setSent] = useState(false);
  return (
    <Button type="button" size="sm" disabled={busy || sent} onClick={() => queueSend(contactId, propertyId, contactName, () => setSent(true))} title={`Enviar por WhatsApp a ${contactName}`}>
      {busy ? <Loader2 aria-hidden="true" className="animate-spin" /> : <SendHorizontal aria-hidden="true" />}
      {sent ? 'Enviada' : busy ? 'Enviando…' : label}
    </Button>
  );
}

export function DismissMatchButton({ contactId, propertyId }: { contactId: string; propertyId: string }) {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      type="button"
      size="icon"
      variant="ghost"
      className="size-9"
      disabled={pending}
      aria-label="No sugerir esta propiedad a este cliente"
      title="No sugerir"
      onClick={() =>
        startTransition(async () => {
          const result = await dismissMatchAction(contactId, propertyId);
          if (result.status === 'error') toast.error(result.message ?? 'No se pudo descartar.');
          else toast.success(result.message ?? 'Descartada.');
        })
      }
    >
      <X aria-hidden="true" />
    </Button>
  );
}
