'use client';

import { RotateCcw, TriangleAlert } from 'lucide-react';
import Link from 'next/link';
import { useEffect } from 'react';
import { Button } from '@/components/ui/button.tsx';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty.tsx';

export type ErrorBoundaryProps = { error: Error & { digest?: string }; retry: () => void };

/** Lo que se ve cuando una pantalla falla: qué pasó, cómo seguir y el código para pedir ayuda. */
export function ErrorState({ error, retry, home }: ErrorBoundaryProps & { home: { href: string; label: string } }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <Empty role="alert">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <TriangleAlert aria-hidden="true" />
        </EmptyMedia>
        <EmptyTitle>No pudimos mostrar esta pantalla</EmptyTitle>
        <EmptyDescription>
          Lo que ya guardaste sigue en su lugar. Probá de nuevo; si vuelve a pasar, avisanos.
          {error.digest ? <span className="mt-2 block text-xs">Código del error: {error.digest}</span> : null}
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent className="flex-row flex-wrap justify-center">
        <Button onClick={() => retry()}>
          <RotateCcw aria-hidden="true" />
          Reintentar
        </Button>
        <Button asChild variant="outline">
          <Link href={home.href}>{home.label}</Link>
        </Button>
      </EmptyContent>
    </Empty>
  );
}
