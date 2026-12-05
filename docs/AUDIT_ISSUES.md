# Problemas encontrados — auditoría del 04/12/2026

Severidad: **Crítico** impide declarar producción · **Alto** pérdida de datos, seguridad o función principal · **Medio** degrada la operación · **Bajo** mejora. La columna "Estado" se actualiza con cada corrección. Contexto y marcas de verificación en [`AUDIT_REPORT.md`](AUDIT_REPORT.md).

## Crítico

| ID | Problema | Dónde | Impacto | Solución propuesta | Estado |
|---|---|---|---|---|---|
| C-01 | Respaldos de la base productiva sin confirmar. El proyecto estaba en plan Free (sin respaldo diario) y `OPERATIONS.md` lo marca "A CONFIRMAR". | Supabase | Pérdida total de los datos del cliente ante un error o incidente. | Pasar a un plan con respaldos o programar un respaldo propio cifrado, y probar una restauración. | **Requiere al dueño** |
| C-02 | WhatsApp, la función central, nunca se validó contra Evolution ni un número real. | `infrastructure/evolution/`, worker, webhook | Puede fallar la conexión, el envío o la recepción el primer día. | Instalar en el VPS, probar con un número de prueba: QR, envío, recepción, adjuntos, caída y reinicio. | **Requiere al dueño** |

## Alto

| ID | Problema | Dónde | Impacto | Solución propuesta | Estado |
|---|---|---|---|---|---|
| A-01 | Redirección abierta: una tabulación en `next` (`/%09/sitio`) pasa el filtro y el navegador sale del dominio. | `frontend/lib/safe-redirect.ts` | Phishing con un enlace legítimo de ingreso. | Rechazar caracteres de control y comprobar que la URL resuelta quede en el mismo origen. | **Corregido** (tests) |
| A-02 | La exportación CSV se corta en 1.000 filas sin avisar, y la detección de duplicados al importar solo mira 1.000. | `app/panel/importar/exportar/route.ts`, `modules/import/actions.ts` | Respaldo incompleto creído completo; duplicados. | Leer por páginas hasta el final; fallar con aviso si una página falla. | **Corregido** (tests de la lectura por páginas; sin prueba contra la base) |
| A-03 | Si el envío sale pero falla guardar la confirmación, el worker lo trata como fallido y lo reenvía. | `backend/worker/src/whatsapp.ts` | Mensajes duplicados a clientes; riesgo para el número. | Separar envío de confirmación; reintentar solo la confirmación. | **Corregido en parte** (tests): si el proceso se reinicia entre el envío y la confirmación, todavía puede reenviar |
| A-04 | Los selectores de cliente y propiedad traen los primeros 500: el resto no se puede elegir. | `modules/agenda/queries.ts`, `modules/whatsapp/queries.ts` | Con cartera grande no se puede agendar a parte de los clientes. | Buscar en el servidor mientras se escribe. | **Corregido en Agenda** (sin prueba contra la base); WhatsApp queda para su rediseño |

## Medio

| ID | Problema | Dónde | Impacto | Solución propuesta | Estado |
|---|---|---|---|---|---|
| M-01 | Reintentos de envío cada 30 s fijos (máximo 2). | worker | Un reinicio de Evolution de más de un minuto marca mensajes como fallidos. | Espera creciente entre reintentos, sin cambiar la cantidad. | **Corregido** (tests): 30 s y 2 min entre reintentos; falta probarlo con Evolution real |
| M-02 | Si el job que baja un adjunto falla definitivamente, el mensaje queda "pendiente" para siempre. | worker | El agente espera un archivo que nunca llega. | Marcar el adjunto como fallido en el último intento. | **Corregido** (tests) |
| M-03 | No hay pantallas propias de error ni de página inexistente. | `frontend/app` | En producción aparece la pantalla genérica en inglés. | `error.tsx`, `global-error.tsx`, `not-found.tsx`. | **Corregido** |
| M-04 | Desborde horizontal en celular en "Hoy" y "Agenda". | `app/panel/page.tsx`, `app/panel/agenda` | Contenido cortado en el uso diario. | Columnas de grilla que puedan achicarse. | **Corregido** (barrido a 360, 768, 1024 y 1366 px) |
| M-05 | `inbox_counts` ejecuta una subconsulta por conversación. | migraciones de bandeja | La bandeja se vuelve lenta con muchas conversaciones. | Reescribir con agregación, en una migración nueva y medida. | Pendiente (requiere migración) |
| M-06 | Sin recuperación de mensajes si la app está caída cuando llega el webhook. | integración Evolution | Mensajes que no aparecen en el panel. | Confirmar la política de reintentos de Evolution en real; evaluar sincronización de historial. | Pendiente de prueba real |
| M-07 | Coincidencias calculadas dentro de la transacción que guarda (ADR 0011). | triggers | Guardados lentos con mucho volumen. | Pasarlas al worker cuando esté desplegado. | Depende de C-02 |
| M-08 | Totales de "Hoy" calculados sobre muestras (200 propiedades, 100 búsquedas). | `modules/panel/today-queries.ts` | Números incorrectos con cartera grande. | Leer todo por páginas o contar en la base. | **Corregido en parte**: "Sin publicar" lee todo; "Para retomar" sigue mirando hasta 100 búsquedas |
| M-09 | `next` 16.4.3 con 7 avisos moderados (fugas de caché y de respuestas, entre otros) corregidos en 16.5.0. Además, en esta máquina `npm run build` se detiene a veces con un error que pide actualizar y pasa al reintentar. | `package.json` | Exposición conocida; un despliegue podría fallar (no verificado en Vercel ni en Docker). | Actualizar y volver a probar todo. | **Requiere aprobación** (descarga) |
| M-10 | Sin monitoreo ni alertas. | operación | Las caídas se descubren tarde. | Chequeo externo de `/api/health` y alerta del worker. | **Requiere al dueño** |

## Bajo

| ID | Problema | Dónde | Solución propuesta | Estado |
|---|---|---|---|---|
| B-01 | CSP mínima. | `next.config.ts` | Política completa con nonce, probada en staging. | Pendiente |
| B-02 | El límite de pedidos deja pasar si la base no responde. | `lib/rate-limit.ts` | Aceptable hoy; revisar para ingreso y recuperación. | Documentado |
| B-03 | Algunas lecturas muestran lista vacía cuando la consulta falla. | `modules/*/queries.ts` | Distinguir error de vacío. | Pendiente |
| B-04 | ESLint recorre `.claude/worktrees` desde la raíz. | `eslint.config.mjs` | Ignorar `.claude/**`. | **Corregido** |
| B-05 | Avisos de `npm audit` en herramientas de desarrollo (`cross-spawn`, `typescript-eslint`). | `package-lock.json` | Actualizar junto con M-09. | **Requiere aprobación** |
| B-06 | Un envío que supera el tiempo de espera puede haber salido igual y se reintenta. | worker | Evaluar con Evolution real si conviene no reintentar tras un timeout. | Documentado |

## Decisiones de negocio pendientes

| ID | Tema | Opciones |
|---|---|---|
| D-01 | La landing dice "En desarrollo" y "todavía no está disponible" con un cliente en prueba. | Cambiar a "Beta cerrada" o similar, o dejarlo. |
| D-02 | La landing dice que no publica en portales; existe la integración con Mercado Libre (sin prueba real). | No cambiar hasta probarla; después, actualizar el texto. |
| D-03 | El plan Empresa promete "Más de un número de WhatsApp" y el límite configurado es 1. | Definir el máximo o quitar la promesa. |
| D-04 | El ingreso ofrece "Probalo gratis" con el registro público cerrado; el pie de la landing no enlaza términos ni privacidad (publicados, sin revisión legal). | Definir el texto del ingreso y si se enlazan ya. |
| D-05 | Quién puede publicar en Mercado Libre y plazo de conservación frente a "Eliminar para siempre" (`PENDIENTES-SANTIAGO.md`). | Del dueño. |
