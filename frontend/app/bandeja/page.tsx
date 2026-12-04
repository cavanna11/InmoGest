import { ArrowLeft } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { LogoMark } from '@/components/brand/logo.tsx';
import { Button } from '@/components/ui/button.tsx';
import { PageSkeleton } from '@/components/ui/page-skeleton.tsx';
import { Toaster } from '@/components/ui/sonner.tsx';
import { requireActiveOrganization } from '@/lib/tenant.ts';
import { getPendingLegalDocuments } from '@/modules/auth/queries.ts';
import { AccountBanner } from '@/modules/organization/account-banner.tsx';
import { getOrganizationDetails } from '@/modules/organization/queries.ts';
import { Inbox } from '@/modules/whatsapp/inbox.tsx';

export const metadata: Metadata = { title: 'WhatsApp', robots: { index: false, follow: false } };

// WhatsApp solo, a pantalla completa o en una ventana aparte (F-38): sin el menú ni la barra del panel,
// con la misma sesión, los mismos permisos y los mismos avisos de cuenta.
export default function FullScreenInboxPage({ searchParams }: PageProps<'/bandeja'>) {
  return (
    <main className="flex h-dvh flex-col">
      <Suspense
        fallback={
          <div className="p-4">
            <PageSkeleton variant="inbox" label="Cargando WhatsApp…" />
          </div>
        }
      >
        <Content searchParams={searchParams} />
      </Suspense>
      <Toaster position="bottom-center" />
    </main>
  );
}

async function Content({ searchParams }: Pick<PageProps<'/bandeja'>, 'searchParams'>) {
  const { user, organization } = await requireActiveOrganization('/bandeja');
  const [pendingLegal, details] = await Promise.all([
    organization.isOwner && !organization.viaSupport ? getPendingLegalDocuments(user.id) : Promise.resolve([]),
    getOrganizationDetails(organization.id),
  ]);
  if (pendingLegal.length > 0) redirect('/aceptar-terminos');
  return (
    <>
      <header className="border-b border-border bg-surface">
        <div className="flex h-12 items-center gap-3 px-3">
          <LogoMark className="size-7 shrink-0" />
          <p className="min-w-0 flex-1 truncate text-sm font-semibold">
            InmoPanel <span className="font-normal text-muted-foreground">· {organization.name}</span>
          </p>
          <Button asChild variant="ghost" size="sm">
            <Link href="/panel">
              <ArrowLeft aria-hidden="true" />
              Ir al panel
            </Link>
          </Button>
        </div>
        <AccountBanner organization={organization} trialEndsAt={details?.trial_ends_at ?? null} paidUntil={details?.paid_until ?? null} />
      </header>
      <Inbox base="/bandeja" user={user} organization={organization} searchParams={await searchParams} />
    </>
  );
}
