import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PageSkeleton } from '@/components/ui/page-skeleton.tsx';
import { requireActiveOrganization } from '@/lib/tenant.ts';
import { Inbox } from '@/modules/whatsapp/inbox.tsx';

export const metadata: Metadata = { title: 'WhatsApp' };

// Bandeja de WhatsApp dentro del panel. La pantalla completa está en /bandeja.
export default function ConversationsPage({ searchParams }: PageProps<'/panel/conversaciones'>) {
  return (
    <Suspense
      fallback={
        <div data-bleed className="min-h-0 flex-1 p-4">
          <PageSkeleton variant="inbox" label="Cargando WhatsApp…" />
        </div>
      }
    >
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

async function Content({ searchParams }: Pick<PageProps<'/panel/conversaciones'>, 'searchParams'>) {
  const { user, organization } = await requireActiveOrganization('/panel/conversaciones');
  return <Inbox base="/panel/conversaciones" user={user} organization={organization} searchParams={await searchParams} />;
}
