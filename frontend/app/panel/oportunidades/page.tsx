import { Settings, SquareKanban } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { Button } from '@/components/ui/button.tsx';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty.tsx';
import { PageHeader } from '@/components/ui/page-header.tsx';
import { Card, CardTitle } from '@/components/ui/surfaces.tsx';
import { requireActiveOrganization } from '@/lib/tenant.ts';
import { cn } from '@/lib/utils.ts';
import { getActiveMembers } from '@/modules/contacts/queries.ts';
import { OPERATION_LABELS, TYPE_LABELS } from '@/modules/properties/labels.ts';
import { PipelineBoard } from '@/modules/searches/pipeline-board.tsx';
import { budgetLabel } from '@/modules/searches/format.ts';
import { boardSearches, getPipelineMetrics, getStages } from '@/modules/searches/queries.ts';
import { PageSkeleton } from '@/components/ui/page-skeleton.tsx';

export const metadata: Metadata = { title: 'Oportunidades' };

// Embudo comercial (CU-11, F-13): cada búsqueda avanza por las etapas de la inmobiliaria.
export default function OpportunitiesPage({ searchParams }: PageProps<'/panel/oportunidades'>) {
  return (
    <div className="grid grid-cols-1 gap-6">
      <PageHeader section="oportunidades" title="Oportunidades" description="Cada búsqueda de un cliente avanza por las etapas de venta de la inmobiliaria." />
      <Suspense fallback={<PageSkeleton variant="board" label="Cargando oportunidades…" />}>
        <Board searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Board({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { user, organization } = await requireActiveOrganization('/panel/oportunidades');
  const params = await searchParams;
  const onlyMine = params.vista === 'mias';
  const [stages, searches, members, metrics] = await Promise.all([
    getStages(organization.id),
    boardSearches(organization.id, user.id, onlyMine),
    getActiveMembers(organization.id),
    organization.isOwner ? getPipelineMetrics(organization.id) : Promise.resolve([]),
  ]);
  const usedStages = new Set(searches.map((search) => search.stage_id));
  // Las etapas desactivadas solo se muestran si todavía tienen búsquedas.
  const columns = stages.filter((stage) => stage.is_active || usedStages.has(stage.id));
  const names = new Map(members.map((member) => [member.userId, member.name]));

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <nav aria-label="De quién" className="inline-flex rounded-lg bg-muted p-1">
          {[
            { href: '/panel/oportunidades', label: 'Todo el equipo', current: !onlyMine },
            { href: '/panel/oportunidades?vista=mias', label: 'Mis búsquedas', current: onlyMine },
          ].map((tab) => (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={tab.current ? 'page' : undefined}
              className={cn(
                'inline-flex h-9 items-center rounded-md px-3 text-sm font-medium transition-colors',
                tab.current ? 'bg-surface text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {tab.label}
            </Link>
          ))}
        </nav>
        {organization.isOwner ? (
          <Button asChild variant="ghost" size="sm" className="ml-auto">
            <Link href="/panel/oportunidades/etapas">
              <Settings aria-hidden="true" /> Configurar etapas
            </Link>
          </Button>
        ) : null}
      </div>

      {searches.length === 0 ? (
        <Empty className="border border-border bg-surface">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <SquareKanban aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>{onlyMine ? 'No tenés búsquedas a tu cargo' : 'Todavía no hay oportunidades'}</EmptyTitle>
            <EmptyDescription>
              Cada vez que cargás qué busca un cliente, aparece acá y la vas pasando de etapa a medida que avanza: primer contacto, visita, reserva…
            </EmptyDescription>
          </EmptyHeader>
          {organization.canWrite ? (
            <EmptyContent>
              <Button asChild>
                <Link href="/panel/busquedas/nueva">Cargar una búsqueda</Link>
              </Button>
            </EmptyContent>
          ) : null}
        </Empty>
      ) : (
      <PipelineBoard
        canWrite={organization.canWrite}
        stages={columns.map((stage) => ({ id: stage.id, name: stage.name, kind: stage.kind, active: stage.is_active }))}
        cards={searches.map((search) => ({
          id: search.id,
          stageId: search.stage_id,
          contactId: search.contacts?.id ?? null,
          name: search.contacts?.full_name ?? 'Contacto',
          budget: budgetLabel(search.budget_min, search.budget_max, search.currency),
          detail: [
            OPERATION_LABELS[search.operation],
            search.property_types.map((type) => TYPE_LABELS[type]).join(', '),
            search.client_search_locations.map((location) => location.name).join(', '),
          ]
            .filter(Boolean)
            .join(' · '),
          assignee: search.assigned_user_id ? (names.get(search.assigned_user_id) ?? 'Ex miembro') : 'Sin asignar',
          matches: search.match_results.filter((match) => !match.stale && match.status !== 'dismissed').length,
        }))}
      />
      )}

      {organization.isOwner && metrics.length > 0 ? (
        <Card>
          <CardTitle>Por agente</CardTitle>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Búsquedas por etapa y agente</caption>
              <thead className="text-xs text-muted-foreground">
                <tr>
                  <th scope="col" className="py-2 pr-4 font-medium">Agente</th>
                  {columns.map((stage) => (
                    <th key={stage.id} scope="col" className="px-2 py-2 text-right font-medium">
                      {stage.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[...new Set(metrics.map((row) => row.assigned_user_id))].map((agent) => (
                  <tr key={agent ?? 'none'} className="border-t border-border">
                    <th scope="row" className="py-2 pr-4 font-medium whitespace-nowrap">
                      {agent ? (names.get(agent) ?? 'Ex miembro') : 'Sin asignar'}
                    </th>
                    {columns.map((stage) => (
                      <td key={stage.id} className="px-2 py-2 text-right tabular-nums">
                        {metrics.find((row) => row.assigned_user_id === agent && row.stage_id === stage.id)?.total ?? 0}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : null}
    </>
  );
}
