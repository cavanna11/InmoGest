import { cn } from '@/lib/utils.ts';

/** Porcentaje de coincidencia como anillo. El número se lee siempre: el arco es un refuerzo. */
export function ScoreRing({ score, className }: { score: number; className?: string }) {
  const value = Math.min(100, Math.max(0, Math.round(score)));
  return (
    <span role="img" aria-label={`Coincidencia: ${value} por ciento`} className={cn('relative grid size-14 shrink-0 place-items-center', className)}>
      <svg viewBox="0 0 36 36" aria-hidden="true" className="absolute inset-0 size-full -rotate-90">
        <circle cx="18" cy="18" r="15.9155" fill="none" strokeWidth="3.2" className="stroke-muted" />
        {value > 0 ? (
          <circle cx="18" cy="18" r="15.9155" fill="none" strokeWidth="3.2" strokeLinecap="round" strokeDasharray={`${value} 100`} className="stroke-highlight" />
        ) : null}
      </svg>
      <span aria-hidden="true" className="text-sm font-bold tabular-nums">
        {value}
        <span className="text-[0.65rem] font-semibold">%</span>
      </span>
    </span>
  );
}
