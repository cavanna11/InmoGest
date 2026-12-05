'use client';

import { Check, Plus, Tag, Trash2 } from 'lucide-react';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button.tsx';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover.tsx';
import type { FormState } from '@/lib/action.ts';
import { cn } from '@/lib/utils.ts';
import { TAG_COLORS, tagChip, type TagColor } from './labels.ts';
import { createFolderAction, createTagAction, deleteOrganizerAction, setFolderAction, toggleTagAction } from './team-actions.ts';
import type { Organizers } from './team-queries.ts';

const FIELD = 'h-9 w-full min-w-0 rounded-md border border-input bg-surface px-2 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring md:text-sm';

/** Etiquetas y carpeta del chat abierto: se marcan, se crean y (el dueño) se borran desde acá. */
export function OrganizeMenu({
  conversationId,
  tags,
  folders,
  tagIds,
  folderId,
  isOwner,
}: Organizers & { conversationId: string; tagIds: string[]; folderId: string | null; isOwner: boolean }) {
  const [pending, startTransition] = useTransition();
  const [name, setName] = useState('');
  const [color, setColor] = useState<TagColor>('blue');
  const [folder, setFolder] = useState('');

  function run(action: () => Promise<FormState>, onOk?: () => void) {
    startTransition(async () => {
      const result = await action();
      if (result.status === 'error') toast.error(result.message ?? 'No se pudo guardar.');
      else onOk?.();
    });
  }

  function remove(kind: 'tag' | 'folder', id: string, label: string) {
    if (window.confirm(`¿Borrar ${kind === 'tag' ? 'la etiqueta' : 'la carpeta'} “${label}” de todos los chats?`)) run(() => deleteOrganizerAction(kind, id));
  }

  function Row({ selected, label, chip, onPick, onDelete }: { selected: boolean; label: string; chip?: string; onPick: () => void; onDelete?: () => void }) {
    return (
      <div className="flex items-center gap-1">
        <button type="button" aria-pressed={selected} disabled={pending} onClick={onPick} className="flex min-h-9 min-w-0 flex-1 items-center gap-2 rounded-md px-2 text-left text-sm hover:bg-muted">
          <span className="min-w-0 flex-1">
            <span className={cn('inline-block max-w-full truncate align-middle', chip && `rounded-md px-2 py-0.5 text-xs font-semibold ${chip}`)}>{label}</span>
          </span>
          {selected ? <Check aria-hidden="true" className="size-4 text-primary" /> : null}
        </button>
        {onDelete && isOwner ? (
          <Button type="button" variant="ghost" size="icon" className="size-8 text-muted-foreground" disabled={pending} onClick={onDelete} aria-label={`Borrar ${label}`}>
            <Trash2 aria-hidden="true" />
          </Button>
        ) : null}
      </div>
    );
  }

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" size="sm" className="h-9">
          <Tag aria-hidden="true" />
          <span className="sr-only @xl/hilo:not-sr-only">Etiquetas</span>
          {tagIds.length > 0 ? <span className="tabular-nums">{tagIds.length}</span> : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="max-h-[70dvh] w-72 overflow-y-auto p-2">
        <p className="px-2 pb-1 text-xs font-semibold text-muted-foreground uppercase">Etiquetas</p>
        {tags.map((tag) => (
          <div key={tag.id}>
            {Row({
              selected: tagIds.includes(tag.id),
              label: tag.name,
              chip: tagChip(tag.color),
              onPick: () => run(() => toggleTagAction(conversationId, tag.id, !tagIds.includes(tag.id))),
              onDelete: () => remove('tag', tag.id, tag.name),
            })}
          </div>
        ))}
        <form
          className="mt-1 grid gap-2 px-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (name.trim()) run(() => createTagAction(conversationId, name, color), () => setName(''));
          }}
        >
          <div className="flex gap-1">
            <input value={name} onChange={(event) => setName(event.currentTarget.value)} maxLength={30} placeholder="Nueva etiqueta" aria-label="Nombre de la nueva etiqueta" className={FIELD} />
            <Button type="submit" size="icon" className="size-9 shrink-0" disabled={pending || !name.trim()} aria-label="Crear etiqueta">
              <Plus aria-hidden="true" />
            </Button>
          </div>
          <div role="radiogroup" aria-label="Color de la etiqueta" className="flex gap-1">
            {(Object.keys(TAG_COLORS) as TagColor[]).map((key) => (
              <button
                key={key}
                type="button"
                role="radio"
                aria-checked={color === key}
                aria-label={TAG_COLORS[key].label}
                onClick={() => setColor(key)}
                className={cn('grid size-7 place-items-center rounded-full border-2', color === key ? 'border-foreground' : 'border-transparent')}
              >
                <span className={cn('size-4 rounded-full', TAG_COLORS[key].dot)} />
              </button>
            ))}
          </div>
        </form>

        <p className="mt-3 border-t border-border px-2 pt-3 pb-1 text-xs font-semibold text-muted-foreground uppercase">Carpeta</p>
        {Row({ selected: folderId === null, label: 'Sin carpeta', onPick: () => run(() => setFolderAction(conversationId, null)) })}
        {folders.map((item) => (
          <div key={item.id}>
            {Row({
              selected: folderId === item.id,
              label: item.name,
              onPick: () => run(() => setFolderAction(conversationId, item.id)),
              onDelete: () => remove('folder', item.id, item.name),
            })}
          </div>
        ))}
        <form
          className="mt-1 flex gap-1 px-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (folder.trim()) run(() => createFolderAction(conversationId, folder), () => setFolder(''));
          }}
        >
          <input value={folder} onChange={(event) => setFolder(event.currentTarget.value)} maxLength={40} placeholder="Nueva carpeta" aria-label="Nombre de la nueva carpeta" className={FIELD} />
          <Button type="submit" size="icon" className="size-9 shrink-0" disabled={pending || !folder.trim()} aria-label="Crear carpeta">
            <Plus aria-hidden="true" />
          </Button>
        </form>
      </PopoverContent>
    </Popover>
  );
}
