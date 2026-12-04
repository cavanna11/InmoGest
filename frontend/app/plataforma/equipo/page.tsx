import { Suspense } from 'react';
import { ConfirmSubmit } from '@/components/ui/confirm-dialog.tsx';
import { Badge, Card, CardDescription, CardTitle } from '@/components/ui/surfaces.tsx';
import { createClient } from '@/lib/supabase/server.ts';
import { AddTeamMemberForm, TeamMemberLevel } from '@/modules/platform/components.tsx';
import { removeTeamMemberAction } from '@/modules/platform/create-actions.ts';
import { requirePlatformAdmin } from '@/modules/platform/guard.ts';

export const metadata = { title: 'Equipo' };

// Equipo de plataforma (ADR 0013). Niveles: el principal (único; nadie lo quita), administradores
// completos (hacen lo mismo que el principal, incluido «Ingresar como» y el equipo) y de solo ver.
export default function PlatformTeamPage() {
  return (
    <Suspense fallback={<p className="text-muted-foreground">Cargando…</p>}>
      <Team />
    </Suspense>
  );
}

async function Team() {
  const role = await requirePlatformAdmin('/plataforma/equipo');
  const supabase = await createClient();
  const { data } = await supabase.rpc('platform_team');
  return (
    <div className="grid grid-cols-1 gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Equipo</h1>
        <p className="mt-1 text-muted-foreground">Quién entra al súper panel y qué puede hacer.</p>
      </div>
      <Card>
        <ul className="grid gap-2">
          {(data ?? []).map((member) => {
            const name = member.full_name || member.email;
            const formId = `quitar-${member.user_id}`;
            return (
              <li key={member.user_id} className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-muted px-3 py-2 text-sm">
                <span className="min-w-0">
                  <span className="font-medium">{name}</span>
                  {member.full_name ? <span className="block truncate text-muted-foreground sm:inline"> · {member.email}</span> : null}
                </span>
                {member.is_principal ? (
                  <Badge variant="highlight">Principal</Badge>
                ) : role.canManage ? (
                  <span className="flex flex-wrap items-center gap-2">
                    <TeamMemberLevel userId={member.user_id} name={name} canManage={member.can_manage} />
                    <form id={formId} action={removeTeamMemberAction}>
                      <input type="hidden" name="userId" value={member.user_id} />
                    </form>
                    <ConfirmSubmit
                      formId={formId}
                      title={`¿Quitar a ${name} del equipo?`}
                      description="Deja de entrar al súper panel. Sus datos no se borran y se lo puede volver a sumar."
                      confirmLabel="Quitar"
                      trigger="Quitar"
                      triggerVariant="ghost"
                      destructive
                    />
                  </span>
                ) : (
                  <Badge variant={member.can_manage ? 'brand' : 'default'}>{member.can_manage ? 'Administrador completo' : 'Solo ver'}</Badge>
                )}
              </li>
            );
          })}
        </ul>
      </Card>
      {role.canManage ? (
        <Card>
          <CardTitle>Sumar a alguien</CardTitle>
          <CardDescription>Elegí si solo puede ver el súper panel o si hace lo mismo que vos.</CardDescription>
          <div className="mt-4">
            <AddTeamMemberForm />
          </div>
        </Card>
      ) : null}
    </div>
  );
}
