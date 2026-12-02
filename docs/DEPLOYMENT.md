# Deploy

- **Versión:** 0.1 — 31/10/2026.
- Regla: **ningún deploy ni migración a producción sin aprobación explícita del dueño de SEISE.**

## Ambientes

```text
Local → CI → Staging → Production
```

| Ambiente | App | Base | WhatsApp / worker | Uso |
|---|---|---|---|---|
| Local | `npm run dev` (localhost:3000) | Proyecto Supabase de **desarrollo** (nube) | Evolution local con Docker (opcional) o el del VPS con una instancia de prueba | Desarrollo y tests. |
| CI | GitHub Actions (`.github/workflows/ci.yml`) | Supabase local efímero en el runner (`supabase start`, con Docker), con migraciones y seed; sin secretos en GitHub | `WhatsAppProvider` falso | Compuertas de `docs/TESTING.md`. |
| Staging | Vercel Preview (por rama/PR) | Proyecto Supabase de **staging** **[A CONFIRMAR: proyecto separado o reutilizar desarrollo, por costo]** | Instancia de Evolution de prueba con número de prueba | Validación antes de producción. |
| Production | Vercel Production | Proyecto Supabase de **producción** (región São Paulo) | VPS de producción (Evolution + worker) | Clientes reales. |

Dominios: `seise.com.ar` (activo desde el 02/12/2026). Landing de InmoPanel en `inmopanel.seise.com.ar`, panel y páginas públicas en `app.inmopanel.seise.com.ar` y WhatsApp (Evolution) en `wa.seise.com.ar`. **El DNS está en DonWeb y los registros se publican con demora**; mientras tanto, la app usa el dominio por defecto de Vercel.

## Vercel (configuración del proyecto)

El repositorio está conectado a Vercel desde el 01/11/2026.

| Ajuste (Settings → Build and Deployment) | Valor |
|---|---|
| Root Directory | `frontend` |
| Framework | Next.js, fijado en `frontend/vercel.json` (`"framework": "nextjs"`). El proyecto se creó con Root Directory en la raíz, donde no hay Next.js, y el preset quedó en "Other": con "Other" el build compila pero falla al buscar una carpeta `public` estática. |
| Node.js Version | 22.x |
| Variables | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` y `SUPABASE_SECRET_KEY` (límite de intentos en el servidor). Durante la beta cerrada, las del proyecto de desarrollo (ADR 0010). `REGISTRATION_OPEN` vacío. |

**Importante:** con Root Directory `frontend`, Vercel instala **solo las dependencias del workspace `@inmogest/web`** (no las `devDependencies` de la raíz). Por eso todo lo que `next build` necesita (`typescript`, `@types/node`, Tailwind) se declara en `frontend/package.json`, y los tests de la app (`*.test.ts`, que usan `vitest` de la raíz) quedan fuera de `frontend/tsconfig.json` y se chequean con `frontend/tsconfig.test.json` en `npm run typecheck`. `@inmogest/shared` se consume compilado (`dist`) en producción: el `prebuild` de `frontend/package.json` lo compila antes de `next build`. Para reproducir el build de Vercel: clon limpio, `cd frontend && npm install && npm run build`.

**[A CONFIRMAR]** Con la integración por defecto, cada push a `main` despliega a **Production**. Mientras no exista el ambiente de producción (base, dominio, textos legales), decidir: desactivar los deploys automáticos de producción, o tratar ese proyecto de Vercel como ambiente de desarrollo sin datos reales.

## Beta cerrada (desde el 03/11/2026, ADR 0010)

La beta usa el proyecto de Supabase de **desarrollo** y el deploy de producción de Vercel. Sin dominio no hay email transaccional, así que las cuentas las da de alta SEISE desde el súper panel (`/plataforma/inmobiliarias`), que genera el enlace de acceso para mandar por WhatsApp. El dueño acepta los términos al primer ingreso. El comando equivalente, para cuando no se puede usar el panel:

1. **Alta de una inmobiliaria:** `npm run beta -- access <email> --name "Nombre" ` genera un enlace de un solo uso (no envía emails). Se manda por WhatsApp; la persona elige su contraseña y crea su inmobiliaria aceptando los términos vigentes. El enlace vence según "Email OTP Expiration" de Supabase Auth (1 hora por defecto): si vence, se vuelve a correr el comando.
2. **Integrantes del equipo:** el dueño los invita desde Equipo; SEISE da de alta su cuenta con el mismo comando y la persona abre la invitación ya con sesión iniciada.
3. **Contraseña olvidada:** el mismo comando, sobre un email existente, genera un enlace de recuperación.
4. **Superadministrador:** `--admin` (el primero queda como principal).
5. **Antes de dar accesos:** `npm run beta -- secure` (bloquea los usuarios del seed, cuya contraseña es pública) y textos legales vigentes (`npm run beta -- legal beta-1`).
6. **Supabase Auth del proyecto de desarrollo:** Site URL `https://inmopanel-beta.vercel.app` y Redirect URL `https://inmopanel-beta.vercel.app/auth/confirm` (además de las de localhost).

## Dominio y subdominios (`seise.com.ar`)

El dominio `seise.com.ar` es de SEISE y está activo. Está registrado en DonWeb, con sus nameservers (`ns1.donweb.com` y `ns2.donweb.com`) y la zona DNS ahí. El 02/12/2026 la zona no existía y por eso el dominio daba error de servidor DNS; se creó ese día. Registros de la zona al 02/12/2026: `@` (raíz) A `216.198.79.1`, `www` CNAME a la raíz, `wa` A `187.77.244.7` (VPS), y `inmopanel` y `app.inmopanel` CNAME `e4b64d8da0c99adf.vercel-dns-017.com` (Vercel; los dos dominios están agregados al proyecto `inmogest` en Production). Pendiente: los servidores de DonWeb publican los registros con demora; el 02/12/2026 `inmopanel` ya resolvía, mientras `wa` y `app.inmopanel` figuraban en la zona pero respondían "no existe" (el TXT de Google tampoco se publicaba). Si persiste, pedir soporte a DonWeb. La raíz queda para la landing de SEISE (proyecto `cc-web` de Vercel). InmoPanel va en subdominios de `inmopanel.seise.com.ar`:

| Subdominio | Destino | Uso |
|---|---|---|
| `inmopanel.seise.com.ar` | Vercel (CNAME) | Landing de InmoPanel. |
| `app.inmopanel.seise.com.ar` | Vercel (CNAME) | Panel de los clientes, páginas públicas de propiedades y webhooks. |
| `wa.seise.com.ar` | IP del VPS (registro A) | Evolution API detrás del proxy con TLS. |

Ambos dominios de Vercel apuntan al mismo proyecto y `frontend/proxy.ts` los separa con `frontend/lib/host-routing.ts`: en `app.inmopanel` la raíz redirige a `/panel`; en `inmopanel` las rutas del panel y del acceso (`/panel`, `/plataforma`, `/ingresar`, `/registro`, `/auth`, `/invitacion`, etc.) redirigen (307) al mismo camino en `app.inmopanel`. La landing, `/legal`, `/p/…` y `/api` se sirven en los dos. Cualquier otro host (localhost, `*.vercel.app`, previews) no cambia. Al agregar una ruta de acceso nueva, sumarla a la lista de `host-routing.ts`. Mientras `NEXT_PUBLIC_APP_URL` esté vacía, los enlaces (invitaciones, emails) usan el host real de cada pedido (`frontend/lib/request.ts`). Relevamiento del 02/11/2026: no hay dominios propios cargados en el repo; las únicas URLs son técnicas (`localhost`, `127.0.0.1` del Supabase local, URLs de Supabase en `.env.local`, que no se tocan). `inmopanel.com.ar` sigue sin comprarse y no se usa.

### VPS de WhatsApp

Relevamiento del 01/12/2026 en Hostinger: KVM 2 (2 vCPU, 8 GB de RAM, 100 GB NVMe, Brasil-Campinas) con n8n. Uso en 24 h: CPU ~2 % (pico 6 %), RAM ~1,3 GB, disco 9 GB. Alcanza para empezar con unas 5 inmobiliarias (5 a 15 números), compartiendo el VPS con n8n. Es una estimación: no se midió Evolution con carga real. Confirmar con `docker stats --no-stream` antes de dar accesos y poner límites de memoria por contenedor. Pendientes de seguridad y respaldo detectados: el firewall de Hostinger tiene 0 reglas (abrir solo 22, 80 y 443), los backups son semanales (las sesiones de WhatsApp y las bases merecen backup diario) y el escáner de malware no está instalado. Conviene sumar un segundo VPS al pasar de unas 10 a 15 inmobiliarias, o antes si la RAM supera el 60 %.

### Pasos (cada uno con aprobación, empezando por desarrollo o staging)

1. **DNS (hecho el 02/12/2026):** en el DNS de DonWeb, `inmopanel` y `app.inmopanel` (CNAME a Vercel) y `wa` (A a la IP del VPS). En DonWeb el nombre con punto se escribe completo (`app.inmopanel.seise.com.ar`); con `app.inmopanel` da "Nombre inválido".
2. **Vercel:** `NEXT_PUBLIC_APP_URL=https://app.inmopanel.seise.com.ar` en Production (y la URL de preview en Preview) **solo después** de agregar ese dominio y su Redirect URL en Supabase Auth (paso 4). `EVOLUTION_API_URL=https://wa.seise.com.ar`.
3. **SEO / indexación:** en Production, definir la URL canónica de la landing (`https://inmopanel.seise.com.ar`; hoy comparte la variable con el panel, por lo que probablemente haga falta una variable aparte) (lo usa `metadataBase`, el canonical, `sitemap.xml` y `robots.txt`) y `NEXT_PUBLIC_SITE_INDEXABLE=true`. Sin esa variable el sitio declara `noindex` y `robots.txt` bloquea todo: así no se indexan dominios temporales de Vercel ni previews (`frontend/lib/site.ts`). Después, dar de alta el dominio en Google Search Console y enviar el sitemap.
4. **Supabase Auth (producción):** el 02/12/2026 se agregaron al proyecto de desarrollo (el de la beta) las Redirect URLs `https://app.inmopanel.seise.com.ar/auth/confirm`, `https://app.inmopanel.seise.com.ar/invitacion/**` y `https://inmopanel.seise.com.ar/auth/confirm`, junto a la de `inmopanel-beta.vercel.app`; la Site URL sigue en `https://inmopanel-beta.vercel.app` hasta migrar. Para el proyecto de producción: Site URL `https://app.inmopanel.seise.com.ar` y Redirect URLs (`/auth/confirm`, `/invitacion/*`) de ese dominio y de `inmopanel.seise.com.ar`, más las de preview y `inmopanel-beta.vercel.app` si se usan.
5. **Email (ADR 0007):** verificar el dominio en el proveedor transaccional (SPF, DKIM, DMARC), remitente del tipo `no-responder@seise.com.ar` (o un subdominio de correo dedicado, para no mezclar reputación con el correo de la empresa), y configurarlo como SMTP de Supabase Auth.
6. **Páginas públicas:** las URLs `/p/<slug>/<propiedad>` quedan bajo el dominio. Si antes se compartieron links con el dominio de Vercel, mantener ese dominio redirigiendo al nuevo.
7. **Landing:** `frontend/components/landing/config.ts` (destinos de demo y legales cuando existan) y textos legales con el dominio.
8. **Evolution / webhooks:** si el webhook de Evolution apunta a la URL de la app, actualizarlo a `https://app.inmopanel.seise.com.ar/api/webhooks/evolution/…`.
9. **Monitoreo:** el monitor externo de `/api/health` (docs/OBSERVABILITY.md) sobre el dominio nuevo.
10. **Documentación:** quitar las aclaraciones de "DNS sin configurar" (`AGENTS.md`, `docs/BRAND.md`, `docs/PRD.md` §11, `README.md`, `.env.example`).

A futuro, `inmopanel.com.ar`, `inmopanel.com` o `inmopanel.ai` (según disponibilidad) como dominio propio del producto: mismo procedimiento, con redirección desde `inmopanel.seise.com.ar`.

## Checklist antes de la beta

- [ ] Confirmar que `inmopanel`, `app.inmopanel` y `wa` (bajo `seise.com.ar`) resuelvan y que Vercel marque los dominios como válidos (ver "Dominio y subdominios").
- [ ] Proveedor de email transaccional (por ejemplo Resend) con el dominio verificado (SPF, DKIM, DMARC), configurado como **SMTP de Supabase Auth** en el proyecto de producción (ADR 0007).
- [ ] Plantillas de email de Auth (confirmación, recuperación) en español rioplatense.
- [ ] Authentication: contraseña mínima de 10 con mayúsculas, minúsculas y números; confirmación de email obligatoria; Site URL y Redirect URLs del dominio definitivo.
- [ ] Términos y privacidad revisados profesionalmente, cargados como documentos no borrador y configurados como vigentes (`platform_settings.current_terms_id` / `current_privacy_id`, ADR 0009). Producción nunca corre el seed ni activa `allow_draft_legal_documents`.

## Pipeline

```text
PR abierto
  → CI: install → typecheck → lint → unit → build → check:env → npm audit
        en paralelo: Supabase local → db:push --dry-run → pgTAP → integración
  → Vercel Preview (staging)
  → revisión
Merge a main (o ejecución manual del workflow)
  → CI completo + E2E (incluidos los de autenticación @auth, sobre Supabase local con Mailpit)
  → (con aprobación) migraciones a producción: npm run db:push contra producción
  → (con aprobación) promoción del deploy de Vercel a producción
  → (si cambió) deploy del worker en el VPS: docker compose pull && up -d
  → verificación: /api/health de la app y del worker, estado de conexiones de WhatsApp
```

- Las migraciones se aplican **antes** del deploy de la app y deben ser compatibles con la versión anterior (agregar columnas/tablas primero; eliminar en una migración posterior, una vez que ninguna versión desplegada las use).
- El worker se versiona con la misma etiqueta de commit que la app; imagen Docker construida en CI y publicada en un registro privado **[A CONFIRMAR registro: GitHub Container Registry]**.
- Evolution API se actualiza aparte, solo a versiones estables, después de probar en staging.

## Rollback

| Componente | Procedimiento |
|---|---|
| App (Vercel) | "Instant rollback" al deploy anterior desde Vercel. |
| Worker | `docker compose` con la etiqueta de imagen anterior. |
| Base | No se revierten migraciones automáticamente. Se escribe una migración correctiva hacia adelante. Si hay pérdida o corrupción de datos: restauración desde backup (ver `docs/OPERATIONS.md`). |
| Evolution | Volver a la imagen anterior; las sesiones viven en el volumen y se conservan. Si una sesión se pierde, el dueño vuelve a escanear el QR. |

Por la compatibilidad hacia atrás de las migraciones, revertir la app no requiere revertir la base.

## Secretos

| Ambiente | Cómo se inyectan |
|---|---|
| Local | `.env.local` (ignorado por Git), copiado de `.env.example`. |
| CI | GitHub Actions secrets (solo los necesarios para tests; nunca claves de producción). |
| Vercel | Variables de entorno por ambiente (Preview / Production) en el proyecto de Vercel. |
| VPS | Archivo `.env` fuera del repositorio con permisos 600, leído por `docker compose`. |

- Las variables `NEXT_PUBLIC_*` solo contienen valores públicos (URL de la app, URL y clave publicable de Supabase).
- Cada ambiente usa sus propias claves; una clave de desarrollo nunca sirve en producción.
- Rotación según `docs/OPERATIONS.md`.
