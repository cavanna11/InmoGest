import { Building2, Check, Minus, TriangleAlert } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { ScoreRing } from '@/components/ui/score-ring.tsx';
import { Badge } from '@/components/ui/surfaces.tsx';
import { cn } from '@/lib/utils.ts';
import { priceLabel } from '../properties/format.ts';
import { publicImageUrl } from '../properties/images.ts';
import { STATUS_LABELS, STATUS_TONES, type PropertyStatus } from '../properties/labels.ts';
import { matchBreakdown, type BreakdownMatch, type BreakdownProperty, type BreakdownSearch, type Criterion } from './match-breakdown.ts';

/** Una coincidencia explicada: cuánto, por qué, qué le falta, y qué hacer con ella. */
export function MatchCard({
  search,
  match,
  property,
  actions,
}: {
  search: BreakdownSearch;
  match: BreakdownMatch & { score: number; status: string };
  property: BreakdownProperty & {
    id: string;
    code: string | null;
    title: string;
    status: PropertyStatus;
    property_images: Array<{ storage_path: string; position: number }>;
  };
  actions?: ReactNode;
}) {
  const { mandatory, desired, budget } = matchBreakdown(search, property, match);
  const cover = [...property.property_images].sort((a, b) => a.position - b.position)[0]?.storage_path;
  const location = [property.neighborhood, property.city].filter(Boolean).join(', ');
  const met = desired.filter((item) => item.met).length;

  return (
    <article aria-label={property.title} className="overflow-hidden rounded-xl border border-border bg-surface shadow-(--shadow-card)">
      <div className="grid grid-cols-1 sm:grid-cols-[11rem_minmax(0,1fr)]">
        <div className="relative flex aspect-[16/9] items-center justify-center bg-primary-soft text-primary-soft-foreground sm:aspect-auto sm:min-h-44">
          {cover ? (
            // eslint-disable-next-line @next/next/no-img-element -- fotos de Storage, sin optimizador configurado
            <img src={publicImageUrl(cover)} alt="" className="absolute inset-0 size-full object-cover" loading="lazy" />
          ) : (
            <Building2 aria-hidden="true" className="size-8 opacity-60" />
          )}
          {match.status === 'new' || match.status === 'sent' ? (
            <span className="absolute top-2 left-2 rounded-full bg-surface px-2 py-0.5 text-xs font-semibold shadow-(--shadow-card)">
              {match.status === 'new' ? 'Nueva' : 'Enviada'}
            </span>
          ) : null}
        </div>

        <div className="grid min-w-0 grid-cols-1 gap-3 p-4">
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <h3 className="font-semibold tracking-tight text-pretty">
                <Link href={`/panel/propiedades/${property.id}`} className="hover:text-primary hover:underline">
                  {property.title}
                </Link>
              </h3>
              <p className="mt-0.5 text-sm text-muted-foreground">{[property.code, location].filter(Boolean).join(' · ')}</p>
              <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="text-lg font-bold tabular-nums">{priceLabel(property.price, property.currency)}</span>
                {property.status !== 'available' ? <Badge variant={STATUS_TONES[property.status]}>{STATUS_LABELS[property.status]}</Badge> : null}
              </p>
              {budget ? (
                <p className={cn('flex items-center gap-1.5 text-sm', budget.over ? 'font-medium' : 'text-muted-foreground')}>
                  {budget.over ? <TriangleAlert aria-hidden="true" className="size-4 shrink-0 text-warning" /> : <Check aria-hidden="true" className="size-4 shrink-0 text-success" />}
                  <span>
                    {budget.text}
                    {budget.rate !== null ? ` · cotización ${budget.rate.toLocaleString('es-AR')}` : ''}
                  </span>
                </p>
              ) : null}
            </div>
            <ScoreRing score={match.score} />
          </div>

          <dl className="grid grid-cols-1 gap-3 border-t border-border pt-3 md:grid-cols-2">
            <CriteriaList title="Obligatorios: cumple todos" items={mandatory} />
            {desired.length > 0 ? (
              <CriteriaList title={`Deseables: ${met} de ${desired.length}`} items={desired} />
            ) : (
              <div>
                <dt className="text-xs font-semibold text-muted-foreground">Deseables</dt>
                <dd className="mt-1.5 text-sm text-muted-foreground">La búsqueda no tiene deseables cargados.</dd>
              </div>
            )}
          </dl>
        </div>
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-1.5 border-t border-border bg-muted/50 px-3 py-2.5">{actions}</div> : null}
    </article>
  );
}

function CriteriaList({ title, items }: { title: string; items: Criterion[] }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-semibold text-muted-foreground">{title}</dt>
      <dd className="mt-1.5">
        <ul className="flex flex-wrap gap-1.5">
          {items.map((item) => (
            <li
              key={item.label}
              className={cn(
                'inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs',
                item.met ? 'border-transparent bg-success/10' : 'border-dashed border-input text-muted-foreground',
              )}
            >
              {item.met ? <Check aria-hidden="true" className="size-3.5 text-success" /> : <Minus aria-hidden="true" className="size-3.5" />}
              <span className="sr-only">{item.met ? 'Cumple: ' : 'Falta: '}</span>
              {item.label}
            </li>
          ))}
        </ul>
      </dd>
    </div>
  );
}
