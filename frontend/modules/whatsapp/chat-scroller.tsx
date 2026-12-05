'use client';

import { ArrowDown } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button.tsx';

const AWAY_PX = 160;

/**
 * Zona de mensajes que arranca en lo último. La columna invertida hace que el propio navegador la
 * muestre desde abajo (ya en el HTML del servidor) y la deje ahí cuando llega algo nuevo: no hay que
 * medir ni reacomodar con código, que es lo que hacía parpadear el botón y saltar al cambiar de chat.
 * En esta columna scrollTop vale 0 abajo de todo y es negativo hacia arriba.
 */
export function ChatScroller({ lastSentId, children }: { lastSentId: string; children: ReactNode }) {
  const viewport = useRef<HTMLDivElement>(null);
  const [away, setAway] = useState(false);

  // Al enviar algo propio se vuelve abajo, aunque se estuviera leyendo más arriba.
  useEffect(() => {
    if (viewport.current) viewport.current.scrollTop = 0;
  }, [lastSentId]);

  return (
    <div className="chat-pattern relative flex min-h-0 flex-1 flex-col">
      <div
        ref={viewport}
        role="log"
        aria-label="Mensajes"
        tabIndex={0}
        onScroll={(event) => setAway(Math.abs(event.currentTarget.scrollTop) > AWAY_PX)}
        className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto overscroll-contain px-3 @3xl/hilo:px-6"
      >
        {/* El margen de abajo empuja los mensajes hacia arriba cuando son pocos. */}
        <div className="mb-auto flex shrink-0 flex-col py-3">{children}</div>
      </div>
      {away ? (
        <Button
          type="button"
          size="icon"
          variant="outline"
          className="absolute right-4 bottom-3 size-10 rounded-full bg-surface shadow-md"
          aria-label="Ir a lo último"
          title="Ir a lo último"
          onClick={() => viewport.current?.scrollTo({ top: 0, behavior: 'smooth' })}
        >
          <ArrowDown aria-hidden="true" />
        </Button>
      ) : null}
    </div>
  );
}
