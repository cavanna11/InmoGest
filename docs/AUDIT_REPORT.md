# Auditoría integral de InmoPanel — 04/12/2026

Base auditada: `origin/main` (`53ccbf9`), rama `feat/auditoria-lanzamiento`. Los problemas, con severidad y solución, están en [`AUDIT_ISSUES.md`](AUDIT_ISSUES.md). El resultado y la clasificación de lanzamiento, en [`LAUNCH_READINESS.md`](LAUNCH_READINESS.md).

## Cómo leer la verificación

| Marca | Significa |
|---|---|
| **[PRUEBA]** | Verificado ejecutando algo (tests, typecheck, lint, build, navegador). |
| **[CÓDIGO]** | Inspeccionado leyendo código o SQL; no se ejecutó. |
| **[PENDIENTE]** | Falta validarlo; se sabe cómo. |
| **[SIN ACCESO]** | No se puede verificar con los accesos de esta auditoría. |

**Límites de esta auditoría.** El proyecto Supabase es productivo y tiene un cliente real, así que no se ejecutó nada contra él (ni tests, ni seeds, ni migraciones). En esta máquina no hay Docker, `psql` ni `gh`: los tests pgTAP, de integración y E2E con sesión no se corrieron. La revisión visual del panel se hizo en local contra un backend falso con datos ficticios.

## 1. Estado general

El producto está bien construido en lo estructural: aislamiento entre inmobiliarias resuelto en la base, validaciones compartidas, cola de jobs y de envíos, documentación y ADRs al día. Los problemas encontrados son sobre todo de **escala** (listas que se cortan sin avisar), **resiliencia** (envíos de WhatsApp ante fallas), **presentación** (interfaz plana, desbordes en el celular, sin pantallas de error propias) y **preparación comercial** (nada de WhatsApp probado contra el servicio real, respaldos sin confirmar, textos de la web contradictorios).

Línea de base **[PRUEBA]**: typecheck correcto, 343/343 tests Vitest (29 archivos), ESLint correcto.

## 2. Arquitectura

- Monorepo npm: `frontend` (Next.js 16 App Router, React 19, Tailwind 4, shadcn/Radix), `backend/shared` (tipos, esquemas Zod, proveedor de WhatsApp), `backend/worker` (cola), `backend/supabase` (migraciones y pgTAP). **[CÓDIGO]**
- Estado: casi todo es del servidor (Server Components y Server Actions); el estado de cliente es local (`useOptimistic`, `useActionState`, preferencias en `localStorage`). No hace falta una librería de estado. **[CÓDIGO]**
- Módulos por dominio en `frontend/modules/*` con `queries` y `actions` separados. Duplicación baja; las etiquetas y formatos están centralizados. **[CÓDIGO]**
- Errores: `translateDbError` unifica mensajes de la base. Faltaban pantallas de error y 404 propias. Varias lecturas ignoran `error` y muestran la lista vacía, indistinguible de "no hay datos". **[CÓDIGO]**
- Logs: el worker registra eventos con códigos sin datos personales; la app usa `console.error` puntual. No hay agregador ni alertas (`docs/OBSERVABILITY.md`). **[CÓDIGO]**
- Dependencias **[PRUEBA, `npm audit`]**: 9 avisos. `cross-spawn` (crítico) llega solo por ESLint (desarrollo). `next` 16.4.3 tiene avisos moderados corregidos en 16.5.0. El resto, `typescript-eslint`/`minimatch`, moderados de desarrollo.

## 3. Funcionalidad por módulo

| Módulo | Estado | Observaciones |
|---|---|---|
| Ingreso, invitaciones, recuperación | Correcto **[CÓDIGO]** | Redirección abierta en `next` (A-01). El email transaccional real no se verificó **[SIN ACCESO]**. |
| Hoy | Funciona **[PRUEBA visual]** | Desborde horizontal en celular; total "Sin publicar" topeado en 200. |
| Contactos y ficha | Funciona **[PRUEBA visual]** | Ficha ordenada pero centrada en el formulario más que en la relación. |
| Propiedades | Funciona **[PRUEBA visual]** | Filtros en URL y vistas guardadas. |
| Búsquedas y coincidencias | Funciona **[CÓDIGO]** | La presentación no deja ver de un vistazo qué cumple y qué falta. |
| Oportunidades | Funciona **[PRUEBA visual]** | Tablero usable en celular; tope de 500 búsquedas. |
| Agenda | Funciona **[PRUEBA visual]** | Desborde horizontal en celular; selectores topeados en 500. |
| Importar / exportar | **Defectuoso a escala** **[CÓDIGO]** | Se corta en 1.000 filas sin avisar. |
| WhatsApp | Sin validar en real **[SIN ACCESO]** | Ver sección 6. |
| Mercado Libre | Sin validar en real **[SIN ACCESO]** | Probado contra servidor falso (según `PENDIENTES-SANTIAGO.md`). |
| Súper panel y planes | Correcto **[CÓDIGO]** | Cobro manual; no hay pasarela de pagos (fuera del MVP). |

## 4. Base de datos y seguridad

- RLS **forzado** en las tablas, claves foráneas compuestas con `organization_id`, funciones `security definer` con `search_path` vacío, permisos revocados por defecto y concedidos por rol. El diseño multi-tenant es sólido. **[CÓDIGO]** La verificación en ejecución son los pgTAP y los tests de integración, que corren en CI al abrir un PR **[PENDIENTE]**.
- Webhook de Evolution: secreto en la ruta comparado por hash, idempotente, con límite de tamaño y de pedidos. **[CÓDIGO]**
- Server Actions: la inmobiliaria sale de la sesión, no del formulario; el súper panel verifica el rol. **[CÓDIGO]** CSRF lo cubre Next.js en Server Actions.
- XSS: no se encontró HTML inyectado desde datos de usuarios. SQL: todo pasa por el cliente de Supabase o funciones parametrizadas. **[CÓDIGO]**
- Cabeceras de seguridad presentes; la CSP es mínima (B-01). El límite de pedidos deja pasar si falla (B-02). **[CÓDIGO]**
- Secretos: no se encontraron secretos versionados; `scripts/check-public-env.mjs` protege las variables públicas. **[CÓDIGO]**
- Integridad: dinero, teléfonos y fechas normalizados (ADR 0006); duplicados con fusión; historial de cambios. **[CÓDIGO]**

## 5. Rendimiento

- Las listas principales paginan. Los **selectores y agregados** no: contactos y propiedades se cortan en 300–500, "Hoy" calcula totales sobre muestras, y PostgREST corta cualquier respuesta en 1.000 filas. **[CÓDIGO]**
- Las coincidencias se recalculan dentro de la transacción que guarda la propiedad o la búsqueda (ADR 0011, provisorio): con miles de búsquedas activas, guardar se vuelve lento. **[CÓDIGO]**
- `inbox_counts` hace una subconsulta por conversación (M-05). **[CÓDIGO]**
- No se midió con volumen real **[PENDIENTE]**: hace falta un proyecto de staging con datos sintéticos.

## 6. WhatsApp / Evolution

| Situación | Comportamiento actual |
|---|---|
| Conexión | QR por instancia; estados guardados y reconciliados por el worker. **[CÓDIGO]** |
| Evolution no responde | No cambia el estado de la conexión (correcto). Los envíos reintentan 2 veces cada 30 s y fallan: una caída de más de un minuto marca mensajes como fallidos (M-01). **[CÓDIGO]** |
| Número desconectado | Lo encolado espera; pasada 1 h se marca fallido. **[CÓDIGO]** |
| Instancia borrada | Pasa a "necesita QR". **[CÓDIGO]** |
| Eventos duplicados | Idempotentes por id externo. **[CÓDIGO]** |
| Envío aceptado pero sin confirmar en la base | Puede reenviarse (A-03). **[CÓDIGO]** |
| App caída cuando llega un webhook | No hay recuperación de historial (M-06). **[CÓDIGO]** |
| Adjunto que no baja | Queda "pendiente" para siempre (M-02). **[CÓDIGO]** |
| Envío masivo | No existe, y no se agregó. Los automáticos siguen apagados. **[CÓDIGO]** |

Nada de esto se probó contra Evolution ni WhatsApp reales: `infrastructure/evolution/` nunca se instaló en el VPS (según la documentación del proyecto). **[SIN ACCESO]** Es el mayor riesgo del producto.

## 7. UX/UI

Revisado a 1366 px y 375 px **[PRUEBA visual, datos ficticios]**.

- La interfaz es correcta pero genérica: todo es la misma tarjeta blanca con borde, el menú se confunde con el fondo y no hay jerarquía entre lo urgente y lo informativo.
- "Hoy" no resume la operación: obliga a leer cada bloque.
- Coincidencias, que es el diferencial, se muestra como una lista de texto con un porcentaje.
- Desbordes horizontales en celular en "Hoy" y "Agenda" (contradice `DESIGN-SYSTEM.md`).
- Lo que está bien y se conserva: estados vacíos con acción, deshacer, barra inferior en celular, filtros en URL, tema claro y oscuro con contraste verificado por test.

La bandeja de WhatsApp la está rediseñando otra sesión en paralelo; esta rama no la toca para no pisar ese trabajo.

## 8. Web pública y promesas comerciales

Revisado en producción, solo lectura **[PRUEBA, navegador]**: `/api/health` responde y `/legal/terminos` (versión `beta-2`) está publicada.

Contradicciones, todas pendientes de decisión (D-01 a D-04 en `AUDIT_ISSUES.md`): la landing dice "En desarrollo" y "todavía no está disponible" con un cliente real en prueba; dice que no publica en portales aunque existe la integración con Mercado Libre; el plan Empresa promete más de un número de WhatsApp y la base permite 1; el ingreso ofrece "Probalo gratis" con el registro cerrado; el pie no enlaza términos ni privacidad.

## 9. Riesgos para producción

1. Respaldos de la base productiva sin confirmar (C-01).
2. WhatsApp sin validar contra el servicio real (C-02).
3. La conexión de WhatsApp por QR no es oficial: el número puede ser restringido. Debe estar informado al cliente.
4. Textos legales sin revisión profesional.
5. Sin monitoreo ni alertas: una caída del worker o de Evolution se descubre cuando la reporta un cliente.

## 10. Plan

1. Corregir sin decisiones de negocio ni cambios de base: redirección abierta, exportación e importación, reenvíos y reintentos del worker, adjuntos colgados, selectores topeados, totales de "Hoy", pantallas de error.
2. Evolucionar el sistema de diseño sobre los tokens existentes, sin tocar logo ni marca, y rediseñar menú, "Hoy", coincidencias y propiedades; corregir los desbordes.
3. Verificar con tests, build y navegador; documentar y clasificar el lanzamiento.
