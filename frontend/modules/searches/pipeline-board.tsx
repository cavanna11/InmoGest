'use client';

import { ArrowRightLeft, ChevronLeft, ChevronRight, MoreVertical } from 'lucide-react';
import Link from 'next/link';
import { useOptimistic, useTransition } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button.tsx';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu.tsx';
import { Badge } from '@/components/ui/surfaces.tsx';
import { cn } from '@/lib/utils.ts';
import { moveSearchStageAction } from './actions.ts';

export type BoardStage = { id: string; name: string; kind: 'open' | 'won' | 'lost'; active: boolean };
export type BoardCard = {
  id: string;
  stageId: string;
  contactId: string | null;
  name: string;
  budget: string;
  detail: string;
  assignee: string;
  matches: number;
};

const DOT = { open: 'bg-primary', won: 'bg-success', lost: 'bg-muted-foreground' } as const;

/**
 * Tablero del embudo: una columna por etapa. Cada tarjeta se mueve con "Mover a…" (o con las flechas a
 * la etapa vecina), al instante y sin recargar; el aviso ofrece "Deshacer". En el celular las columnas
 * se deslizan de costado, una por pantalla.
 */
export function PipelineBoard({ stages, cards, canWrite }: { stages: BoardStage[]; cards: BoardCard[]; canWrite: boolean }) {
  const [, startTransition] = useTransition();
  const [board, moveOptimistic] = useOptimistic(cards, (current, change: { id: string; stageId: string }) =>
    current.map((card) => (card.id === change.id ? { ...card, stageId: change.stageId } : card)),
  );
  const selectable = stages.filter((stage) => stage.active);
  const stageName = new Map(stages.map((stage) => [stage.id, stage.name]));

  function move(card: BoardCard, stageId: string, undo = false) {
    if (stageId === card.stageId) return;
    const from = card.stageId;
    startTransition(async () => {
      moveOptimistic({ id: card.id, stageId });
      const result = await moveSearchStageAction(card.id, stageId);
      if (result.status === 'error') {
        toast.error(result.message ?? 'No se pudo mover la búsqueda.');
        return;
      }
      if (undo) toast.success('Listo, volvió a su etapa.');
      else
        toast.success(`${card.name}: ${stageName.get(stageId) ?? 'otra etapa'}.`, {
          action: { label: 'Deshacer', onClick: () => move({ ...card, stageId }, from, true) },
        });
    });
  }

  return (
    <div className="relative -mx-4 overflow-x-auto overscroll-x-contain px-4 pb-3 sm:mx-0 sm:px-0" tabIndex={0} role="region" aria-label="Etapas del embudo (se desplaza de costado)">
      <ol className="flex snap-x snap-mandatory gap-3 sm:snap-none">
        {stages.map((stage, index) => {
          const column = board.filter((card) => card.stageId === stage.id);
          const previous = selectable.filter((item) => stages.indexOf(item) < index).at(-1);
          const next = selectable.find((item) => stages.indexOf(item) > index);
          return (
            <li key={stage.id} aria-labelledby={`etapa-${stage.id}`} className="flex w-[85vw] max-w-72 shrink-0 snap-start flex-col gap-2 rounded-lg bg-muted p-2.5 sm:w-64">
              <h2 id={`etapa-${stage.id}`} className="flex items-center justify-between gap-2 px-1 pt-0.5 text-sm font-semibold">
                <span className="flex min-w-0 items-center gap-2">
                  <span aria-hidden="true" className={cn('size-2 shrink-0 rounded-full', DOT[stage.kind])} />
                  <span className="truncate">{stage.name}</span>
                </span>
                <span className="rounded-full bg-surface px-2 text-xs font-semibold text-muted-foreground tabular-nums">
                  {column.length}
                  <span className="sr-only"> {column.length === 1 ? 'búsqueda' : 'búsquedas'}</span>
                </span>
              </h2>
              {!stage.active ? <p className="px-1 text-xs text-muted-foreground">Etapa desactivada: no se puede mover nada acá.</p> : null}
              {column.length === 0 ? (
                <p className="rounded-md border border-dashed border-border px-3 py-6 text-center text-xs text-muted-foreground">Sin búsquedas en esta etapa.</p>
              ) : (
                <ul className="grid gap-2">
                  {column.map((card) => (
                    <li key={card.id} className="grid gap-1.5 rounded-md border border-border bg-surface p-3 shadow-xs">
                      <div className="flex items-start justify-between gap-2">
                        <Link href={`/panel/busquedas/${card.id}`} className="min-w-0 text-sm font-semibold hover:text-primary hover:underline">
                          {card.name}
                        </Link>
                        {canWrite ? (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon" className="-mt-1 -mr-1 size-10 shrink-0 sm:size-9" aria-label={`Acciones de la búsqueda de ${card.name}`}>
                                <MoreVertical aria-hidden="true" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-56">
                              <DropdownMenuLabel className="flex items-center gap-2 text-xs text-muted-foreground">
                                <ArrowRightLeft aria-hidden="true" className="size-3.5" />
                                Mover a
                              </DropdownMenuLabel>
                              <DropdownMenuRadioGroup value={card.stageId} onValueChange={(value) => move(card, value)}>
                                {selectable.map((option) => (
                                  <DropdownMenuRadioItem key={option.id} value={option.id}>
                                    {option.name}
                                  </DropdownMenuRadioItem>
                                ))}
                              </DropdownMenuRadioGroup>
                              <DropdownMenuSeparator />
                              <DropdownMenuGroup>
                                <DropdownMenuItem asChild>
                                  <Link href={`/panel/busquedas/${card.id}`}>Ver la búsqueda y sus coincidencias</Link>
                                </DropdownMenuItem>
                                {card.contactId ? (
                                  <DropdownMenuItem asChild>
                                    <Link href={`/panel/contactos/${card.contactId}`}>Ver el contacto</Link>
                                  </DropdownMenuItem>
                                ) : null}
                                {card.contactId ? (
                                  <DropdownMenuItem asChild>
                                    <Link href={`/panel/agenda?agendar=1&contacto=${card.contactId}`}>Agendar visita</Link>
                                  </DropdownMenuItem>
                                ) : null}
                              </DropdownMenuGroup>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        ) : null}
                      </div>
                      <p className="text-xs font-medium tabular-nums">{card.budget}</p>
                      {card.detail ? <p className="line-clamp-2 text-xs text-muted-foreground">{card.detail}</p> : null}
                      <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                        {card.assignee}
                        {card.matches > 0 ? <Badge variant="highlight">{card.matches === 1 ? '1 le sirve' : `${card.matches} le sirven`}</Badge> : null}
                      </p>
                      {canWrite && (previous || next) ? (
                        <div className="flex justify-between gap-2 border-t border-border pt-1.5">
                          {previous ? (
                            <Button variant="ghost" size="sm" className="h-10 px-2 text-xs sm:h-9" onClick={() => move(card, previous.id)} aria-label={`Mover la búsqueda de ${card.name} a ${previous.name}`}>
                              <ChevronLeft aria-hidden="true" />
                              <span className="max-w-24 truncate">{previous.name}</span>
                            </Button>
                          ) : (
                            <span />
                          )}
                          {next ? (
                            <Button variant="ghost" size="sm" className="h-10 px-2 text-xs sm:h-9" onClick={() => move(card, next.id)} aria-label={`Mover la búsqueda de ${card.name} a ${next.name}`}>
                              <span className="max-w-24 truncate">{next.name}</span>
                              <ChevronRight aria-hidden="true" />
                            </Button>
                          ) : null}
                        </div>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
