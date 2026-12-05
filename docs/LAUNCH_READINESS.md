# Preparación para el lanzamiento — 04/12/2026

## Clasificación: NO LISTO PARA PRODUCCIÓN

El motivo no es el código de esta rama sino dos puntos críticos abiertos, que solo puede cerrar el dueño:

1. **Respaldos de la base productiva sin confirmar (C-01).** Hay un cliente real y no está demostrado que sus datos se puedan recuperar.
2. **WhatsApp nunca se probó contra Evolution ni un número real (C-02).** Es la función central.

Con los dos cerrados y los tests de base en verde en CI, correspondería **LISTO CON OBSERVACIONES** para una beta acompañada. La venta abierta requiere además revisión legal, dominio de email, monitoreo y las decisiones D-01 a D-05.

**Nada de esta rama está publicado ni commiteado.** Producción sigue como antes: las vulnerabilidades corregidas acá (incluida la redirección abierta A-01) siguen activas allí hasta desplegar.

## Corregido

| ID | Cambio |
|---|---|
| A-01 | Redirección abierta en el parámetro `next`. |
| A-02 | Exportación CSV y detección de duplicados leen todas las filas; si una página falla, se avisa. |
| A-03 | El worker separa envío de confirmación y no reenvía lo ya enviado (ver riesgo residual). |
| A-04 | Agenda busca clientes y propiedades en el servidor. |
| M-01, M-02 | Reintentos espaciados; los adjuntos que no bajan quedan marcados como fallidos. |
| M-03 | Pantallas propias de error y de página inexistente. |
| M-04, M-08 | Desbordes en celular y tablet; total "Sin publicar" correcto. |
| B-04 | ESLint ignora los worktrees. |

## Rediseñado

- Tokens (fondo, texto, menú, radios y sombras), tarjetas, etiquetas, botones, encabezados y menú lateral. Sin cambios de logo ni de marca.
- "Hoy" como centro de operaciones, con indicadores calculados sobre datos reales.
- Coincidencias: porcentaje, obligatorios, deseables que cumple y que faltan, diferencia de presupuesto, cliente, agente y contacto.
- Tarjetas de propiedades y ficha de contacto.
- Claro y oscuro en todas las secciones; reglas de celular primero.

La bandeja de WhatsApp **no** se tocó: la rediseña otra sesión.

## Pruebas

### Verificado mediante pruebas

| Prueba | Resultado |
|---|---|
| `npm run typecheck` | Correcto |
| ESLint | Correcto |
| `npm test` (Vitest) | 369/369 en 34 archivos (antes: 343 en 29) |
| `npm run build` | Correcto, aunque alterna con un error de `next` que pide actualizar (M-09) |
| Barrido en navegador a 360 y 1366 px, claro y oscuro (38 rutas, 152 revisiones) | Sin desbordes de página ni pantallas de error |
| Barrido a 768 y 1024 px, claro | Corregidos Contactos, buscador superior y menú |

El barrido usa un **backend falso con datos ficticios**: prueba la presentación, no las consultas ni los permisos. Avisos que quedan y su causa: clave repetida en Equipo y WebSocket en Conversaciones (propios del backend falso); aviso de datos sin caché en Planes y ajustes (pantalla no modificada); casillas de 16 px dentro de su etiqueta.

### Inspeccionado mediante código

RLS y aislamiento entre inmobiliarias, funciones de base, webhook, permisos del súper panel, XSS e inyección, y comportamiento de WhatsApp ante fallas (`AUDIT_REPORT.md`, secciones 4 a 6).

### Pendiente de validación

- pgTAP, integración y E2E con sesión: no hay Docker en esta máquina. Corren en CI al abrir un PR.
- Los E2E pueden necesitar ajustes por el rediseño.
- Las consultas nuevas ("Hoy", buscador de Agenda, exportación) contra una base real de staging.
- Rendimiento con volumen.
- Revisión en dispositivos físicos y con lector de pantalla.

### No verificable con los accesos disponibles

Evolution y WhatsApp reales, Mercado Libre real, respaldos y configuración de Supabase y Vercel, email transaccional.

## Preparación comercial

| Tema | Estado |
|---|---|
| Alta de inmobiliarias | Manual desde el súper panel; registro público cerrado |
| Recuperación e invitaciones | Código revisado; entrega de email sin verificar |
| Configuración inicial e importación | Guía de pasos en "Hoy"; CSV de contactos y propiedades |
| Planes, límites y suspensión | Implementados; cobro manual por transferencia |
| Ayuda | "Ver cómo funciona" por sección; no hay centro de ayuda |
| Términos y privacidad | Publicados (`beta-2`), sin revisión profesional ni enlace en el pie de la landing |
| Contratación | Por pedido de demo; sin pasarela de pagos |
| Textos de la web | Contradicciones D-01 a D-04 sin resolver |

## Problemas que quedan

C-01, C-02, M-05, M-06, M-07, M-09, M-10, B-01, B-02, B-03, B-05, B-06, la parte de WhatsApp de A-04 y la parte de "Para retomar" de M-08. Detalle en `AUDIT_ISSUES.md`.

## Riesgos abiertos

- **Reenvío residual:** si el worker se reinicia justo entre el envío y la confirmación, puede repetir un mensaje. Lo mismo ante un tiempo de espera agotado (B-06).
- **Integración con el rediseño de WhatsApp:** la otra rama toca archivos que pueden chocar (`globals.css`, tipos de base y otros). Integrar de a una y volver a correr todo.
- El número conectado por QR no es una vía oficial y puede ser restringido.
- Sin monitoreo, una caída se detecta tarde.

## Lo que falta para lanzar

1. Confirmar respaldos y probar una restauración.
2. Instalar Evolution en el VPS y probar con un número de prueba.
3. Abrir el PR, dejar CI en verde y probar en staging.
4. Actualizar `next` a 16.5.0.
5. Decidir D-01 a D-05 y hacer revisar los textos legales.
6. Monitoreo externo y alerta del worker.
7. Email transaccional con dominio verificado antes de abrir el registro.
