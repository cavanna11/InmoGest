import 'server-only';
import { cache } from 'react';
import { getCurrentUser } from './auth.ts';
import { createClient } from './supabase/server.ts';

/**
 * Rol de plataforma del usuario de la sesión. La pantalla lo usa para mostrar el panel de SEISE; quien
 * decide de verdad es la base (RLS y RPC con app.is_platform_admin / app.is_principal).
 */
export type PlatformRole = {
  /** Es del equipo de plataforma (ve el súper panel). */
  isAdmin: boolean;
  /** Es el superadministrador principal (único; nadie lo puede quitar ni cambiar de nivel). */
  isPrincipal: boolean;
  /** Puede hacer cambios, «Ingresar como» y gestionar el equipo: el principal o un administrador completo (ADR 0013). */
  canManage: boolean;
};

export const getPlatformRole = cache(async (): Promise<PlatformRole> => {
  const user = await getCurrentUser();
  if (!user) return { isAdmin: false, isPrincipal: false, canManage: false };
  const supabase = await createClient();
  const { data } = await supabase.from('platform_admins').select('is_principal, can_manage').eq('user_id', user.id).maybeSingle();
  const isPrincipal = Boolean(data?.is_principal);
  return { isAdmin: Boolean(data), isPrincipal, canManage: isPrincipal || Boolean(data?.can_manage) };
});
