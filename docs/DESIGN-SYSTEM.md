# Design System

- **Estado:** identidad **provisoria de InmoPanel** (03/11/2026): verde petróleo luminoso, acento terracota vivo y neutros claros; logo y tipografía en `docs/BRAND.md`.
- **Base:** Tailwind CSS 4 + componentes de shadcn/ui (`frontend/components.json`), que se agregan a medida que se usan.

## Regla principal

Toda la identidad visual vive en **un solo archivo**: `frontend/styles/tokens.css`. Los componentes usan solo nombres semánticos (`bg-primary`, `text-muted-foreground`, `border-input`, `rounded-md`, `font-sans`) y nunca colores, fuentes o radios sueltos (`bg-zinc-900`, `#18181b`, `rounded-[7px]`). Cambiar la marca = editar `tokens.css`, sin tocar componentes.

`frontend/app/globals.css` solo mapea esos tokens a utilidades de Tailwind (`@theme inline`) y define estilos base (foco visible, movimiento reducido).

## Tokens

| Grupo | Tokens | Uso |
|---|---|---|
| Superficies | `background`, `surface`, `popover`, `muted` (+ `-foreground`) | Fondo de página, tarjetas y paneles, menús, zonas atenuadas |
| Acciones | `primary`, `secondary`, `accent` (+ `-foreground`) | Botón principal, secundario, hover/selección |
| Acento de marca | `highlight` (+ `-foreground`) | Detalles cálidos, la "coincidencia" del logo, destacados (no para textos largos) |
| Tintes | `primary-soft`, `highlight-soft` (+ `-foreground`) | Fondos de íconos de sección, etiquetas ("Próximamente", tipos de contacto), hover del menú y avisos de la prueba |
| Estados | `destructive`, `success`, `warning` (+ `-foreground`) | Errores y acciones destructivas, confirmaciones, advertencias |
| Bordes y foco | `border`, `input`, `ring` | Separadores decorativos, borde de campos, anillo de foco |
| Menú lateral | `sidebar` (+ `-foreground`, `-primary`, `-accent`, `-border`, `-ring`) | Menú del panel (shadcn `Sidebar`): fondo apenas más oscuro que la página, ítem activo como pastilla de superficie con sombra e ícono de marca |
| Geometría | `radius` (→ `rounded-sm/md/lg/xl`) | Radios derivados de un solo valor |
| Profundidad | `shadow-card`, `shadow-raised` | Tarjetas y botones en reposo; elementos que flotan |
| Tipografía | `font-sans`, `font-mono` | Plus Jakarta Sans (next/font) con respaldo del sistema |

Tema **claro por defecto** y oscuro con los mismos nombres; los valores van en hex. El modo lo elige cada persona con el selector (claro, oscuro o según el sistema, `components/theme.tsx`): se guarda en el navegador y un script en el `<head>` lo aplica como `data-theme` en `<html>` antes de pintar (sin parpadeo).

## Criterios

- **Lo que pide acción se ve primero.** El color de estado se reserva para lo que requiere atención.
- **Solo datos reales.** Ningún indicador se calcula sobre datos inventados; un estado vacío se muestra como vacío.
- **Una sola pieza por patrón.** Antes de crear un componente, revisar `components/ui/`.
- **Celular primero.** Cada pantalla se diseña a 360 px y se amplía.

## Celular primero (`styles/mobile.css`)

Reglas generales, para no depender de cada componente:

- Toda grilla sin columnas declaradas usa una columna que puede achicarse.
- Con puntero táctil, botones, campos, pestañas y disparadores de menú miden al menos 44 px. Un control propio que no use esos componentes se marca con `data-touch`. Un disparador de Radix reemplaza el `data-slot` del botón: si aparece uno nuevo, agregarlo a la regla.
- Por debajo de 768 px los campos usan letra de 16 px (evita el zoom de iOS).
- Una tabla al lado del menú se muestra desde `lg`; antes, tarjetas.

## Claro y oscuro

- Todas las pantallas tienen cómo cambiar el modo: `ThemeButton` (un botón sol/luna) en la barra del panel, el acceso en el celular, la ficha pública y la página 404; `ThemeToggle` (claro, oscuro, sistema) en el menú de la cuenta, el acceso en la compu, el súper panel y la landing (en el celular, en el pie).
- El color de la barra del navegador acompaña el modo (`lib/theme-colors.ts`, verificado contra los tokens por test).

## Piezas de composición

| Componente | Uso |
|---|---|
| `components/ui/panel.tsx` (`Panel`, `PanelRows`, `panelRowLink`) | Bloque con título, contador, acción y filas |
| `components/ui/stat.tsx` (`StatStrip`) | Tira de indicadores reales con enlace; resalta los que piden atención |
| `components/ui/score-ring.tsx` (`ScoreRing`) | Porcentaje de coincidencia |
| `modules/searches/match-card.tsx` (`MatchCard`) | Coincidencia explicada: obligatorios, deseables que cumple y que faltan, diferencia de presupuesto y acciones |
| `components/error-state.tsx` | Contenido de las pantallas de error (`error.tsx`, `global-error.tsx`) |

## Accesibilidad

- `frontend/styles/tokens.test.ts` verifica en cada `npm test`, para ambos temas: texto sobre su fondo ≥ 4,5:1 y bordes de campos y anillo de foco ≥ 3:1 (WCAG 2.2 AA, criterio 1.4.11). Una marca nueva que no cumpla hace fallar el test.
- Foco visible en todo elemento enfocable (`:focus-visible` con `--ring`).
- `prefers-reduced-motion` desactiva animaciones y transiciones.
- Componentes de shadcn/ui sobre Radix: teclado, roles ARIA y manejo de foco incluidos.
- Pantallas usables a 360 px sin desplazamiento horizontal (el tablero de Oportunidades se desliza a propósito).
- Las pantallas de acceso tienen su título como `h1` (`<CardTitle as="h1">`).

## Componentes

Se agregan desde shadcn/ui cuando una pantalla los necesita, siempre usando los tokens. Al agregar uno, revisar que no traiga colores fijos ni variables CSS propias fuera de `tokens.css`.

Al agregar con el CLI (`npx shadcn@latest add <componente> -c frontend`):

- **No pisar `components/ui/button.tsx`**: está adaptado a los tokens. Responder "no" cuando el CLI pregunte si lo sobrescribe.
- **Revisar los imports**: el CLI puede escribir `import { cn } from "cn"` e instalar el paquete `cn`. Se corrige a `@/lib/utils.ts` y se desinstala el paquete.
- **Sin `next-themes`**: el modo de color es propio (`components/theme.tsx`). `components/ui/sonner.tsx` usa `useResolvedTheme()`.
- **Variante `dark:`**: sigue a `data-theme='dark'` (definida en `globals.css`), no a la clase `.dark`.
- Las variables CSS que el CLI agregue van a `tokens.css`, en hex, con su par en el test de contraste.

### Estructura del panel

- **Menú lateral** (`modules/panel/app-sidebar.tsx`, shadcn `Sidebar`): pegado a la izquierda y de alto completo. Se puede achicar a solo íconos (botón de la barra superior o Ctrl+B).
  - **Principal:** el trabajo diario; cada navegador puede reordenarlo con "Ordenar menú".
  - **Herramientas y Configuración:** se pliegan. Configuración arranca plegada.
  - Las secciones salen de `modules/panel/navigation.ts`.
- **Preferencias de interfaz** (orden, grupos plegados, menú compacto): en `localStorage` (`modules/panel/local-preference.ts`). No tocan la base.
- **Barra superior fija:** búsqueda global (`Command`, Ctrl+K; propiedades, contactos y conversaciones de la inmobiliaria activa), botón "Nueva", notificaciones y menú de la cuenta (perfil, modo de color, cambio de inmobiliaria, salir).
- **Celular (< 768 px):**
  - Barra inferior con Inicio, WhatsApp, Propiedades y Contactos; "Más" abre el menú completo.
  - El contenido deja lugar abajo (`pb-24`).
- **"Ver cómo funciona":** `PageHeader` muestra los ejemplos de `modules/panel/guides.ts` según la sección. En la compu es un `Dialog`; en el celular, un `Drawer`. Las guías describen solo lo que el sistema hace hoy.
- **Hoy** (`app/panel/page.tsx`, consultas en `modules/panel/today-queries.ts`): centro de operaciones. Arriba, una tira de ocho indicadores reales; abajo, bloques de lo que necesita atención, cada uno con su estado vacío y una acción sugerida, más las coincidencias nuevas y la actividad del equipo.
  - Sin responder: WhatsApp con mensajes sin leer.
  - Visitas de hoy, de todo el equipo.
  - Para retomar: búsqueda en etapa abierta, sin actividad ni mensajes hace más de 15 días.
  - Tareas de hoy y vencidas.
  - Sin publicar en Mercado Libre: propiedades disponibles sin link de Mercado Libre.
- **Propiedades:**
  - **Lista:** búsqueda y filtros que se aplican solos y quedan en la URL, orden, vistas guardadas en el navegador (`modules/panel/saved-views.tsx`) y un menú de acciones en cada tarjeta. El cambio de estado se puede deshacer.
  - **Tarjeta:** foto (o "Sin fotos"), precio destacado, ambientes, dormitorios, baños y superficie, y el código al pie.
  - **Alta en 3 pasos:** datos básicos en `/nueva`; fotos y dónde publicarla en la ficha (`?paso=fotos` y `?paso=publicar`).
  - **Ficha con pestañas** (`?tab=`): Resumen, Datos, Publicación e Historial.
  - **Celular:** barra fija con Enviar, Visita y Publicar.
  - **Formularios:** shadcn `Field`, validación en el campo con el mismo esquema Zod del servidor, aviso por cambios sin guardar. Borrar una foto se puede deshacer durante 6 segundos.
- **WhatsApp** (`app/panel/conversaciones` y `app/bandeja`, `modules/whatsapp/`): bandeja en columnas (vistas con contador, lista, conversación y ficha plegable) que se acomodan según el ancho disponible con container queries; en el celular, una por vez. Ocupa todo el alto y ancho del panel (`data-bleed`). Burbujas al estilo de WhatsApp con los tokens de la marca (fondo `chat-pattern`, saliente en `primary-soft`, hora y estado adentro). `/bandeja` muestra solo WhatsApp, a pantalla completa o en una ventana aparte. La columna de vistas es verde petróleo oscuro (tokens `rail-*`), se puede ocultar y el fondo del chat usa el token `chat`, para separar la sección del resto del panel. Las etiquetas usan una paleta fija de seis colores como chip lleno con texto blanco; las notas internas van punteadas, en `highlight-soft` y con candado; la propiedad sugerida va sobre el cuadro de respuesta. Todo enlace de la bandeja muestra un indicador mientras carga.
  - **Hilo:** columna invertida propia (`chat-scroller.tsx`), que abre en lo último sin código de posicionamiento; reemplazó a `MessageScroller`, que hacía parpadear el botón de bajar. La burbuja es propia (`ChatBubble` en `thread.tsx`).
  - **Respuesta:** campo de una línea que crece, con emoji (lista corta propia; oculto cuando el hilo es angosto), respuestas guardadas (botón o «/»), adjuntar, programar y enviar.
  - **Cabecera:** resolver o reabrir (con "Deshacer"), marcar pendiente, reasignar (se guarda al elegir), llamar y ficha.
  - **Desde la ficha:** anotaciones del cliente, agendar visita y enviar una propiedad.
- **Contactos:**
  - **Lista:** tabla en la compu y tarjetas en el celular, con los controles genéricos de listado (`modules/panel/list-controls.tsx`). Cada fila tiene WhatsApp, llamar y un menú (agendar visita, cargar qué busca).
  - **Vista "Para retomar"** (`?vista=retomar`): misma regla que el bloque de Hoy.
  - **Ficha:** "Resumen de la relación" (agente, búsquedas, próxima visita) y el historial antes que los datos; acciones arriba, teléfonos que se tocan para llamar y emails para escribir. Quitar un teléfono o un email se puede deshacer. En el celular, barra fija con Llamar y Agendar visita.
  - **Formularios:** validación en el campo (`hooks/use-field-validation.ts`, compartido con Propiedades). Los datos son del cliente, así que no se autocompletan con los propios.
- **Oportunidades** (`modules/searches/pipeline-board.tsx`): tablero por etapas. Cada tarjeta se mueve con "Mover a…" o con las flechas a la etapa vecina, al instante (`useOptimistic`), sin recargar y con "Deshacer". En el celular las columnas se deslizan de costado, una por pantalla. Arrastrar no está (necesitaría `@dnd-kit`).
- **Agenda:**
  - **Visitas:** de los próximos 7 días, agrupadas por día con "Hoy" y "Mañana" marcados. Cada una tiene botón para llamar y se cierra con Realizada, No asistió o Cancelar, todas con "Deshacer". También se puede reprogramar.
  - **Tareas pendientes:** las vencidas resaltadas, con Hecha o Cancelar y "Deshacer".
  - **Altas:** "Agendar visita" y "Nueva tarea" se abren en un `Sheet` (al costado en la compu, desde abajo en el celular), con buscador de cliente y propiedad (`components/ui/search-select.tsx`, shadcn Combobox). Con `?agendar=1` o `?tarea=1` se abren solos.
- **Configuración:**
  - **Pestañas comunes** (`modules/panel/settings-tabs.tsx`) en Inmobiliaria, Equipo, Conectar WhatsApp, Integraciones, Plan y pago y Mi perfil. Usan la misma lista que el menú lateral, así un agente no ve pestañas que no puede usar. En el celular la pestaña actual queda a la vista.
  - **Formularios** de datos de la inmobiliaria, perfil e invitación: shadcn `Field`, validación en el campo con el esquema del servidor y aviso al guardar.
  - **Cotización USD/ARS:** queda en solo lectura (no deshabilitada) mientras la opción está apagada, para no perder el valor guardado.
- **Código de propiedad:** `PropertyCode` (`components/ui/property-code.tsx`) lo muestra con forma de llavero. Es el elemento propio del panel para reconocer una propiedad.
- **Carga:** `PageSkeleton` (`components/ui/page-skeleton.tsx`) con la forma del contenido, en lugar de un "Cargando…" suelto.

## Pendiente

La bandeja de WhatsApp tiene un rediseño aparte en curso.

Paleta, tipografía e iconografía definitivas (`docs/BRAND.md`); escala tipográfica y espaciado propios si la marca los requiere.

## Movimiento

- Animaciones solo con CSS (`frontend/components/landing/landing.css`), sin dependencias: opacidad y transform, sin saltos de contenido.
- Las maquetas de la landing se reproducen solas en loop; sin botones para volver a reproducir.
- Aparición al hacer scroll con `animation-timeline: view()` como mejora progresiva (sin soporte, el contenido se ve igual).
- `prefers-reduced-motion: reduce` desactiva todas las animaciones y muestra el estado final completo (verificado en E2E).
