import type { LucideIcon } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils.ts';

/**
 * Bloque de un tablero: encabezado con ícono, contador y aclaración; lista de filas; y un pie que
 * lleva a ver todo. Para formularios y contenido suelto va `Card`.
 */
export function Panel({
  id,
  icon: Icon,
  title,
  hint,
  count = 0,
  badge,
  more,
  className,
  children,
}: {
  id: string;
  icon: LucideIcon;
  title: string;
  hint?: string;
  count?: number;
  badge?: ReactNode;
  more?: { href: string; label: string } | null;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      className={cn('flex min-w-0 scroll-mt-20 flex-col rounded-xl border border-border bg-surface shadow-(--shadow-card)', className)}
    >
      <header className="flex flex-wrap items-center gap-x-2.5 gap-y-1 px-4 pt-4 pb-2">
        <span className="grid size-7 place-items-center rounded-md bg-primary-soft text-primary-soft-foreground">
          <Icon aria-hidden="true" className="size-4" />
        </span>
        <h2 id={id} className="font-semibold tracking-tight">
          {title}
        </h2>
        {count > 0 ? (
          <span className="rounded-full bg-muted px-2 text-xs font-semibold text-muted-foreground tabular-nums">
            {count}
            <span className="sr-only"> en total</span>
          </span>
        ) : null}
        {badge}
        {hint ? <p className="w-full text-xs text-muted-foreground">{hint}</p> : null}
      </header>
      <div className="flex-1 px-1 pb-1">{children}</div>
      {more ? (
        <footer className="border-t border-border px-4 py-2.5">
          <Link href={more.href} className="text-sm font-medium text-primary underline-offset-4 hover:underline">
            {more.label}
          </Link>
        </footer>
      ) : null}
    </section>
  );
}

export function PanelRows({ children }: { children: ReactNode }) {
  return <ul className="grid grid-cols-1 divide-y divide-border">{children}</ul>;
}

export const panelRowLink = 'flex min-w-0 flex-1 items-center gap-3 rounded-lg px-3 py-2.5 transition-colors hover:bg-muted focus-visible:bg-muted';
