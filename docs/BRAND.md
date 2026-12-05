# Identidad de marca — InmoPanel by SEISE

> **01/12/2026:** la empresa desarrolladora pasó de llamarse C&C a **SEISE** (dominio `seise.com.ar`, Instagram `@seise.it`, WhatsApp +54 9 2257 41-1353). Donde esta documentación aún aluda a C&C en textos históricos, leer SEISE. Los textos legales `beta-1` conservan el nombre anterior hasta publicar una versión nueva.

> **Estado (02/11/2026):** nombre y posicionamiento **definidos**. Identidad gráfica **provisoria** implementada (logo, paleta y tipografía, abajo), a validar o reemplazar por un diseño profesional definitivo. Al definirla, colores y tipografía se cargan en `frontend/styles/tokens.css` y deben pasar el test de contraste WCAG (`frontend/styles/tokens.test.ts`).

## Nombre y escritura

| Elemento | Valor |
|---|---|
| Producto | **InmoPanel** |
| Nombre comercial completo | **InmoPanel by SEISE** |
| Empresa desarrolladora | **SEISE** |
| Categoría | Plataforma SaaS de gestión inmobiliaria |
| Mercado | Inmobiliarias y profesionales del sector de Latinoamérica (el MVP se enfoca en Argentina) |
| Idioma | Español (rioplatense en el MVP) |

- Se escribe **InmoPanel**: una sola palabra, con I y P mayúsculas. Nunca "Inmopanel", "Inmo Panel" ni "INMOPANEL" en texto corrido.
- "by" va en minúscula: **InmoPanel by SEISE**. "SEISE" siempre en mayúsculas.
- Primera mención o contexto comercial (landing, título del sitio, emails, pie): "InmoPanel by SEISE". Dentro de la app y en textos donde ya quedó claro: "InmoPanel".

## Presentación

- **InmoPanel es la marca protagonista; SEISE es el respaldo corporativo.** En encabezados, "InmoPanel" en el peso y tamaño principales y "by SEISE" debajo o al costado, más chico y en color atenuado (`text-muted-foreground`), sin competir visualmente.
- Se usa el **logo provisorio** (abajo). No crear variantes nuevas ni ilustraciones de marca sin aprobación.

## Descriptor y mensajes

- **Descriptor principal:** "Gestión inmobiliaria inteligente."
- **Frase complementaria:** "Todo tu negocio inmobiliario, en un solo lugar."
- Pueden adaptarse al contexto conservando el posicionamiento.

## Posicionamiento

InmoPanel centraliza y organiza la operación comercial de una inmobiliaria: contactos, conversaciones, propiedades, búsquedas, oportunidades, agenda, seguimiento de clientes y automatizaciones, con toda la información en un solo lugar.

- **No** presentarlo como una agenda de propiedades ni como un "CRM genérico". "CRM" puede aparecer como término funcional (por ejemplo, para describir una función), no como definición del producto.
- No prometer lo que el PRD marca como riesgo (por ejemplo, que el número de WhatsApp no se bloquee) ni funciones fuera del PRD.

## Nombres anteriores

"InmoGest" (y variantes como "InmoGestión") fueron nombres provisionales. Son **históricos** y no se usan en interfaz, documentación nueva ni material comercial. Persisten solo donde cambiarlos rompería algo sin beneficio para el usuario:

| Identificador | Dónde | Motivo para conservarlo |
|---|---|---|
| Carpeta `InmoGest/` y repositorio `cavanna11/InmoGest` | Disco, GitHub | Renombrarlos afecta el remoto, worktrees, la integración con Vercel y rutas locales. Decisión de SEISE. |
| Paquetes `@inmogest/web`, `@inmogest/shared`, `@inmogest/worker` y raíz `inmogest` | `package.json`, imports | Internos, no publicados ni visibles. Cambiarlos toca imports, lockfile y configuración sin beneficio. |
| `project_id = "inmogest"` | `backend/supabase/config.toml` | Solo nombra los contenedores del Supabase local de CI. |
| Emails de prueba `@inmogest.test` | Seed y tests | Usuarios ficticios ya creados en la base de desarrollo; dominio reservado `.test`. |
| Comentarios en migraciones aplicadas, commits | Historial | No se editan registros históricos. |

## Dominio

- Vigente: `seise.com.ar`, dominio de SEISE (activo desde el 02/12/2026). La raíz `seise.com.ar` es para la landing de SEISE. InmoPanel vive en subdominios: `inmopanel.seise.com.ar` (landing del producto), `app.inmopanel.seise.com.ar` (panel de los clientes y páginas públicas) y `wa.seise.com.ar` (Evolution). Al 02/12/2026 están cargados en el DNS de DonWeb; `inmopanel` ya resolvía y los demás esperaban la publicación de DonWeb.
- `inmopanel.com.ar` (y a futuro `inmopanel.com` o `inmopanel.ai`) sigue sin comprarse. Si se compra, es una migración aparte.
- No usar los subdominios en configuraciones ni enlaces hasta verificar que resuelven. Pasos: `docs/DEPLOYMENT.md`, "Dominio y subdominios".

## Logotipo / isotipo (provisorio)

- **Concepto:** un panel (cuadrado redondeado) con una "P" de trazo continuo —el registro ordenado— y un nodo terracota conectado: la coincidencia entre una propiedad y un cliente. Evita la casa genérica de los logos inmobiliarios: identifica un software de gestión.
- **Implementación:** SVG en código, `frontend/components/brand/logo.tsx` (`LogoMark` isotipo, `Logo` isotipo + "InmoPanel" + "by SEISE"). Usa los tokens del tema (claro y oscuro).
- **Copias con colores fijos** (mantenerlas sincronizadas con la geometría de `LOGO_PATHS`): favicon `frontend/app/icon.svg`, ícono de aplicación `frontend/app/apple-icon.tsx` (PNG 180×180), imagen para compartir `frontend/app/opengraph-image.tsx` (1200×630).
- Tamaño mínimo legible: 16 px (favicon). Sobre fondo de marca se usa solo el isotipo.

## Paleta (provisoria)

| Rol | Claro | Oscuro | Uso |
|---|---|---|---|
| Marca (primary) | `#0a7468` verde petróleo | `#5fd8c7` | Botones principales, enlaces, isotipo, menú activo |
| Acento (highlight) | `#e2572f` terracota | `#ff8f63` | Detalles, la "coincidencia" del logo, destacados. Nunca para textos largos |
| Tintes | `#d8f1ec` / `#fde5da` | `#14302c` / `#3a1c10` | Fondos de íconos, etiquetas y avisos |
| Fondo | `#f8faf9` neutro claro | `#0c1615` | Página (claro por defecto; oscuro a elección) |
| Texto | `#0d1b19` | `#eef5f3` | Texto principal |

Motivo: los CRM del rubro usan azules corporativos; el verde petróleo transmite confianza y se diferencia, y el terracota remite a lo inmobiliario sin caer en clichés. Valores completos y contraste verificado: `frontend/styles/tokens.css` y `tokens.test.ts`.

## Tipografía e iconografía (provisorias)

- **Plus Jakarta Sans** (Google Fonts, licencia OFL), servida por la propia app con `next/font`: geométrica, moderna y muy legible en pantallas. Titulares en 700–800, texto en 400–500.
- Íconos: trazos simples de 1,75–2 px (check, flechas). Sin set de íconos de marca todavía.

## Voz, tono e idiomas

- Español rioplatense en el MVP (voseo: "registrá", "probá"), claro y profesional, sin tecnicismos innecesarios.
- Para otros países de Latinoamérica: [A CONFIRMAR] (PRD, pregunta abierta 14).

## Restricciones

- No usar los nombres anteriores en nada visible.
- No poner "SEISE" por encima o al mismo nivel visual que "InmoPanel".
- No presentar valores de referencia (precios en USD, límites de WhatsApp) como definitivos u oficiales de terceros.
