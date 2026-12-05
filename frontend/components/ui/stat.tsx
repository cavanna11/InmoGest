import type { LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { cn } from '@/lib/utils.ts';

export type StatItem = {
  label: string;
  value: number;
  href: string;
  icon: LucideIcon;
  /** Aclaración corta bajo el número ("2 vencidas", "últimos 7 días"). */
  detail?: string | undefined;
  /** `attention` marca lo que pide hacer algo ahora; solo se usa si el valor es mayor que cero. */
  tone?: 'default' | 'attention' | undefined;
};

/**
 * Tira de indicadores: cada número es un enlace a la lista que lo explica. Una sola superficie con
 * divisiones, no una tarjeta por número.
 */
export function StatStrip({ items, label, className }: { items: StatItem[]; label: string; className?: string }) {
  return (
    <ul aria-label={label} className={cn('grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border shadow-(--shadow-card) sm:grid-cols-4', className)}>
      {items.map(({ label: name, value, href, icon: Icon, detail, tone }) => {
        const attention = tone === 'attention' && value > 0;
        return (
          <li key={name} className="min-w-0 bg-surface">
            <Link href={href} className="group relative flex h-full flex-col gap-1 p-4 outline-none transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset">
              {attention ? <span aria-hidden="true" className="absolute inset-y-3 left-0 w-0.5 rounded-full bg-highlight" /> : null}
              <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <Icon aria-hidden="true" className={cn('size-3.5 shrink-0', attention ? 'text-highlight' : 'text-primary')} />
                <span className="truncate">{name}</span>
              </span>
              <span className="text-2xl leading-none font-bold tracking-tight tabular-nums">{value.toLocaleString('es-AR')}</span>
              <span className="min-h-4 truncate text-xs text-muted-foreground">{detail}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
