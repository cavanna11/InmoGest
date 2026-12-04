import { Suspense } from 'react';
import { requireActiveOrganization } from '@/lib/tenant.ts';
import { SettingsNav } from './settings-nav.tsx';

/** Pestañas de Configuración listas para poner arriba de cada página (leen la sesión en su propio Suspense). */
export function SettingsTabs({ path }: { path: string }) {
  return (
    <Suspense fallback={<div aria-hidden="true" className="h-11" />}>
      <SettingsTabsLoaded path={path} />
    </Suspense>
  );
}

async function SettingsTabsLoaded({ path }: { path: string }) {
  const { organization } = await requireActiveOrganization(path);
  return <SettingsNav isOwner={organization.isOwner} />;
}
