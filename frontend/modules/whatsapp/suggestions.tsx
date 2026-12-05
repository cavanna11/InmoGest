import { Building2, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button.tsx';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog.tsx';
import { priceLabel } from '@/modules/properties/format.ts';
import { publicImageUrl } from '@/modules/properties/images.ts';
import { matchReason } from '@/modules/searches/format.ts';
import { DismissMatchButton, SendMatchButton } from './send-match.tsx';
import { getContactMatches, type Suggestion } from './team-queries.ts';

export function MatchRow({ match, contactId, contactName, canSend }: { match: Suggestion; contactId: string; contactName: string; canSend: boolean }) {
  const property = match.property;
  const cover = [...property.property_images].sort((a, b) => a.position - b.position)[0]?.storage_path;
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
      <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-md bg-primary-soft text-primary-soft-foreground">
        {cover ? (
          // eslint-disable-next-line @next/next/no-img-element -- fotos de Storage, sin optimizador configurado
          <img src={publicImageUrl(cover)} alt="" className="size-full object-cover" loading="lazy" />
        ) : (
          <Building2 aria-hidden="true" className="size-5 opacity-60" />
        )}
      </span>
      <span className="grid min-w-32 flex-1">
        <Link href={`/panel/propiedades/${property.id}`} className="truncate font-medium hover:text-primary hover:underline">
          {property.title}
        </Link>
        <span className="truncate text-xs text-muted-foreground tabular-nums" title={matchReason(match)}>
          {match.score} % · {priceLabel(property.price, property.currency)}
          {property.neighborhood ? ` · ${property.neighborhood}` : ''}
          {match.over_budget ? ' · sobre presupuesto' : ''}
        </span>
      </span>
      {canSend ? (
        <span className="ml-auto flex shrink-0 items-center">
          <SendMatchButton contactId={contactId} propertyId={property.id} contactName={contactName} />
          <DismissMatchButton contactId={contactId} propertyId={property.id} />
        </span>
      ) : null}
    </div>
  );
}

/** Sobre el cuadro de respuesta: la mejor propiedad que todavía no recibió, para mandarla de un toque. */
export async function SuggestionBar({ organizationId, contactId, contactName }: { organizationId: string; contactId: string; contactName: string }) {
  const { suggestions } = await getContactMatches(organizationId, contactId);
  const [best] = suggestions;
  if (!best) return null;
  return (
    <section aria-label="Propiedad sugerida" className="grid gap-1.5 border-t border-border bg-primary-soft/40 px-3 py-2 text-sm">
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-xs font-semibold">
          <Sparkles aria-hidden="true" className="size-3.5 text-highlight" />
          Le puede servir
        </p>
        {suggestions.length > 1 ? (
          <Dialog>
            <DialogTrigger asChild>
              <Button type="button" variant="link" size="sm" className="h-auto p-0 text-xs">
                Ver las {suggestions.length}
              </Button>
            </DialogTrigger>
            <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-lg">
              <DialogHeader>
                <DialogTitle>Propiedades para {contactName}</DialogTitle>
                <DialogDescription>Coinciden con lo que busca y todavía no las recibió.</DialogDescription>
              </DialogHeader>
              <ul className="grid gap-3">
                {suggestions.map((match) => (
                  <li key={match.property.id}>
                    <MatchRow match={match} contactId={contactId} contactName={contactName} canSend />
                  </li>
                ))}
              </ul>
            </DialogContent>
          </Dialog>
        ) : null}
      </div>
      <MatchRow key={best.property.id} match={best} contactId={contactId} contactName={contactName} canSend />
    </section>
  );
}
