import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Card, CardDescription, CardTitle } from '@/components/ui/surfaces.tsx';
import { requireUser } from '@/lib/auth.ts';
import { UpdatePasswordForm } from '@/modules/auth/components.tsx';
import { getOwnProfile } from '@/modules/organization/queries.ts';
import { ProfileForm } from '@/modules/profile/components.tsx';
import { PageHeader } from '@/components/ui/page-header.tsx';
import { PageSkeleton } from '@/components/ui/page-skeleton.tsx';
import { SettingsTabs } from '@/modules/panel/settings-tabs.tsx';

export const metadata: Metadata = { title: 'Mi perfil' };

export default function ProfilePage() {
  return (
    <Suspense fallback={<PageSkeleton variant="form" label="Cargando…" />}>
      <Profile />
    </Suspense>
  );
}

async function Profile() {
  const user = await requireUser('/panel/perfil');
  const profile = await getOwnProfile(user.id);
  return (
    <div className="grid gap-6">
      <SettingsTabs path="/panel/perfil" />
      <PageHeader section="perfil" title="Mi perfil" description="Tus datos y tu contraseña." />
      <Card>
        <CardTitle>Tus datos</CardTitle>
        <CardDescription>Ingresás con {user.email}.</CardDescription>
        <div className="mt-6">
          <ProfileForm fullName={profile?.full_name ?? user.fullName} phone={profile?.phone ?? ''} />
        </div>
      </Card>
      <Card>
        <CardTitle>Contraseña</CardTitle>
        <div className="mt-6">
          <UpdatePasswordForm submitLabel="Cambiar contraseña" />
        </div>
      </Card>
    </div>
  );
}
