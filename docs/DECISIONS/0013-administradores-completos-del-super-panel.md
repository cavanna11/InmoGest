# ADR 0013 — Administradores completos del súper panel

- Estado: accepted
- Fecha: 2026-12-03

## Contexto

El súper panel tenía un único superadministrador principal: solo él hacía cambios (planes, estados, alta y baja de inmobiliarias, equipo) y usaba «Ingresar como» (ADR 0003). El resto del equipo de plataforma solo podía ver.

Santiago pidió el 03/12/2026 poder sumar a alguien con sus mismos permisos. Confirmó que esa persona también usa «Ingresar como» y gestiona el equipo, pero no puede quitar al principal.

## Decisión

- Se agrega `platform_admins.can_manage` (por defecto `false`). Quedan tres niveles:
  - **Principal** (`is_principal`): único. Nadie lo puede quitar ni cambiarle el nivel.
  - **Administrador completo** (`can_manage`): hace lo mismo que el principal, es decir, cambios en la plataforma, «Ingresar como» y gestión del equipo.
  - **Solo ver**: ve el súper panel sin hacer cambios.
- `app.is_principal()` pasa a significar «puede gestionar la plataforma» (principal o administrador completo). Todas las políticas y RPC que ya lo usaban quedan habilitadas para los administradores completos sin reescribirlas.
- `app.support_organization_id()` reconoce las sesiones de soporte de principal y administradores completos.
- RPC:
  - `platform_add_admin(user, can_manage)`: alta con nivel.
  - `platform_set_admin_level(user, can_manage)`: cambio de nivel. Rechaza al principal.
  - `platform_team()`: devuelve `can_manage`.
  - `platform_remove_admin`: sigue rechazando al principal.
- Cada alta, baja y cambio de nivel queda en `audit_logs` (`scope = 'platform'`).

## Alternativas consideradas

- **Varios principales** (quitar el índice único de `is_principal`): cualquiera podría quitar a cualquier otro, incluido el titular de SEISE.
- **Reescribir cada política con una función nueva** (`app.can_manage_platform()`): mismo resultado con muchos más cambios y riesgo de olvidar alguna. Se eligió redefinir `app.is_principal()` y documentar su significado nuevo.

## Consecuencias

- El acceso total a las cuentas de los clientes («Ingresar como») ya no es exclusivo de una persona. Se actualizaron el PRD y `docs/SECURITY.md`.
- Los términos ya hablan de «personal autorizado» para el acceso de soporte, así que no hace falta cambiarlos por esto.
- El riesgo de compromiso de cuenta se multiplica por la cantidad de administradores completos. El MFA para quienes gestionan la plataforma pasa de recomendado a más importante (sigue **[A CONFIRMAR]**).
- Tests pgTAP en `backend/supabase/tests/15_platform_superpanel.sql`.

## Referencias

- ADR 0003 — «Ingresar como» mediante sesión de soporte reconocida por RLS.
- Migración `20261203150000_platform_full_admins.sql`.
