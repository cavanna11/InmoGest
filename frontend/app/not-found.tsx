import { SearchX } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Logo } from '@/components/brand/logo.tsx';
import { ThemeButton } from '@/components/theme.tsx';
import { Button } from '@/components/ui/button.tsx';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty.tsx';

export const metadata: Metadata = { title: 'Página no encontrada' };

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 p-6">
      <ThemeButton className="absolute top-4 right-4" />
      <Logo />
      <Empty className="flex-none">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <SearchX aria-hidden="true" />
          </EmptyMedia>
          <EmptyTitle>Esta página no existe</EmptyTitle>
          <EmptyDescription>El enlace puede estar mal escrito, o lo que buscabas ya no está publicado.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button asChild>
            <Link href="/">Ir al inicio</Link>
          </Button>
        </EmptyContent>
      </Empty>
    </main>
  );
}
