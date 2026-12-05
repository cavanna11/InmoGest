'use client';

import { ExternalLink, Loader2, PanelRight, Search, X } from 'lucide-react';
import { useLinkStatus } from 'next/link';
import { useRouter } from 'next/navigation';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button.tsx';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet.tsx';
import { cn } from '@/lib/utils.ts';
import { useLocalPreference } from '@/modules/panel/local-preference.ts';
import { inboxHref, type InboxBase, type InboxState } from './views.ts';

type Details = { open: boolean; toggle: () => void; openSheet: () => void };

const DetailsContext = createContext<Details | null>(null);

/**
 * Columnas de la bandeja: vistas · lista · conversación · ficha. Se acomodan según el ancho disponible
 * (container queries), no el de la ventana: el menú del panel ocupa lugar y la pantalla completa no.
 * La ficha es una columna plegable cuando entra, y un panel deslizable cuando no.
 */
export function InboxShell({
  filters,
  list,
  details,
  detailsTitle,
  hasConversation,
  children,
}: {
  filters: ReactNode;
  list: ReactNode;
  details: ReactNode | null;
  detailsTitle: string;
  hasConversation: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useLocalPreference<boolean>('inmopanel-bandeja-ficha', true);
  const [sheet, setSheet] = useState(false);
  const column = Boolean(details) && open;
  return (
    <DetailsContext.Provider value={{ open, toggle: () => setOpen(!open), openSheet: () => setSheet(true) }}>
      <div className="@container min-h-0 flex-1">
        <div
          className={cn(
            'grid h-full min-h-0 grid-cols-1 grid-rows-[minmax(0,1fr)] bg-surface @3xl:grid-cols-[19rem_minmax(0,1fr)] @[60rem]:grid-cols-[13rem_19rem_minmax(0,1fr)]',
            column && '@[74rem]:grid-cols-[13rem_20rem_minmax(0,1fr)_19rem]',
          )}
        >
          <div className="hidden min-h-0 overflow-y-auto border-r border-border @[60rem]:block">{filters}</div>
          <div className={cn('flex min-h-0 min-w-0 flex-col border-r border-border', hasConversation && 'hidden @3xl:flex')}>{list}</div>
          <div className={cn('flex min-h-0 min-w-0 flex-col', !hasConversation && 'hidden @3xl:flex')}>{children}</div>
          {column ? (
            <aside aria-label={detailsTitle} className="hidden min-h-0 overflow-y-auto border-l border-border @[74rem]:block">
              {details}
            </aside>
          ) : null}
        </div>
      </div>
      {details ? (
        <Sheet open={sheet} onOpenChange={setSheet}>
          <SheetContent className="w-[min(22rem,100vw)] gap-0 overflow-y-auto">
            <SheetHeader className="border-b border-border">
              <SheetTitle>{detailsTitle}</SheetTitle>
              <SheetDescription className="sr-only">Datos y acciones del contacto.</SheetDescription>
            </SheetHeader>
            {details}
          </SheetContent>
        </Sheet>
      ) : null}
    </DetailsContext.Provider>
  );
}

export function DetailsToggle() {
  const details = useContext(DetailsContext);
  if (!details) return null;
  return (
    <>
      <Button type="button" variant="ghost" size="icon" className="size-10 @[74rem]:hidden" onClick={details.openSheet} aria-label="Ver datos del contacto" title="Datos del contacto">
        <PanelRight aria-hidden="true" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="hidden size-10 @[74rem]:inline-flex"
        onClick={details.toggle}
        aria-pressed={details.open}
        aria-label={details.open ? 'Ocultar la ficha del contacto' : 'Mostrar la ficha del contacto'}
        title={details.open ? 'Ocultar ficha' : 'Mostrar ficha'}
      >
        <PanelRight aria-hidden="true" />
      </Button>
    </>
  );
}

const SEARCH_DEBOUNCE_MS = 350;

/** Buscador de la lista: la URL guarda la búsqueda, así se conserva al refrescar en vivo. */
export function InboxSearch({ base, state }: { base: InboxBase; state: InboxState }) {
  const router = useRouter();
  const [value, setValue] = useState(state.search);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // La búsqueda se aplica sobre la URL vigente al vencer la espera, no sobre la del momento de tipear.
  const latest = useRef(state);
  useEffect(() => {
    latest.current = state;
  }, [state]);
  useEffect(() => () => clearTimeout(timer.current), []);

  function search(next: string, delay: number) {
    setValue(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => router.replace(inboxHref(base, latest.current, { search: next.trim() }), { scroll: false }), delay);
  }

  return (
    <div role="search" className="relative">
      <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <input
        type="text"
        value={value}
        maxLength={80}
        onChange={(event) => search(event.currentTarget.value, SEARCH_DEBOUNCE_MS)}
        aria-label="Buscar por nombre, teléfono o mensaje"
        placeholder="Buscar por nombre, teléfono o mensaje"
        className="h-10 w-full rounded-full border border-input bg-surface pr-9 pl-9 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />
      {value ? (
        <button type="button" onClick={() => search('', 0)} aria-label="Borrar búsqueda" className="absolute top-1/2 right-1 grid size-8 -translate-y-1/2 place-items-center rounded-full text-muted-foreground hover:bg-muted">
          <X aria-hidden="true" className="size-4" />
        </button>
      ) : null}
    </div>
  );
}

/** Respuesta inmediata al tocar un chat o una vista, mientras llega la pantalla nueva. */
export function LinkPending() {
  const { pending } = useLinkStatus();
  return pending ? <Loader2 role="status" aria-label="Cargando" className="size-4 shrink-0 animate-spin text-primary" /> : null;
}

/** WhatsApp solo, en una ventana aparte. Si el navegador la bloquea, se abre en la misma pestaña. */
export function OpenWindowButton() {
  const router = useRouter();
  function open() {
    const url = `/bandeja${window.location.search}`;
    const popup = window.open(url, 'inmopanel-whatsapp', 'popup=yes,width=1280,height=820');
    if (popup) popup.focus();
    else router.push(url);
  }
  return (
    <Button type="button" variant="ghost" size="icon" className="size-10" onClick={open} aria-label="Abrir WhatsApp en una ventana aparte" title="Abrir en ventana aparte">
      <ExternalLink aria-hidden="true" />
    </Button>
  );
}
