'use client';

import { AlertDialog } from 'radix-ui';
import { useTransition } from 'react';
import { toast } from 'sonner';
import { Button, buttonVariants } from '@/components/ui/button.tsx';
import type { FormState } from '@/lib/action.ts';
import { cancelNoticeAction, setMatchNoticeAction } from './actions.ts';

function useRun() {
  const [pending, startTransition] = useTransition();
  const run = (action: () => Promise<FormState>) =>
    startTransition(async () => {
      const result = await action();
      if (result.status === 'error') toast.error(result.message ?? 'No se pudo guardar.');
      else toast.success(result.message);
    });
  return [pending, run] as const;
}

/** Activar pide confirmación porque desde ahí salen mensajes a clientes sin que nadie los mande. */
export function MatchNoticeToggle({ enabled, paused }: { enabled: boolean; paused: boolean }) {
  const [pending, run] = useRun();
  if (enabled) {
    return (
      <div className="flex flex-wrap gap-2">
        {paused ? (
          <Button type="button" disabled={pending} onClick={() => run(() => setMatchNoticeAction(true))}>
            Reanudar envíos
          </Button>
        ) : null}
        <Button type="button" variant="outline" disabled={pending} onClick={() => run(() => setMatchNoticeAction(false))}>
          Desactivar avisos
        </Button>
      </div>
    );
  }
  return (
    <AlertDialog.Root>
      <AlertDialog.Trigger asChild>
        <Button type="button" disabled={pending} className="justify-self-start">
          Activar avisos
        </Button>
      </AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-50 bg-foreground/40" />
        <AlertDialog.Content className="fixed left-1/2 top-1/2 z-50 grid w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 gap-4 rounded-lg border border-border bg-popover p-6 text-popover-foreground">
          <AlertDialog.Title className="text-lg font-semibold">¿Activar los avisos automáticos?</AlertDialog.Title>
          <AlertDialog.Description className="text-sm text-muted-foreground">
            Cada vez que entre una propiedad que coincida con una búsqueda, el cliente va a recibir un WhatsApp de la inmobiliaria sin que nadie lo mande a mano.
          </AlertDialog.Description>
          <div className="flex justify-end gap-2">
            <AlertDialog.Cancel className={buttonVariants({ variant: 'ghost' })}>Cancelar</AlertDialog.Cancel>
            <AlertDialog.Action className={buttonVariants()} onClick={() => run(() => setMatchNoticeAction(true))}>
              Activar
            </AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

export function CancelNoticeButton({ id }: { id: string }) {
  const [pending, run] = useRun();
  return (
    <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => run(() => cancelNoticeAction(id))}>
      No enviar
    </Button>
  );
}
