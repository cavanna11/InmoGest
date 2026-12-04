# ADR 0014 — Bandeja de equipo sobre la conversación

- Estado: accepted
- Fecha: 2026-12-04

## Contexto

La bandeja mostraba conversaciones y mensajes, sin estado ni herramientas de equipo. El dueño de SEISE aprobó (04/12/2026) una bandeja parecida a WhatsApp con vistas, etiquetas, carpetas, notas internas, respuestas guardadas, firma, mensajes programados, propiedad sugerida y envíos desde Búsquedas (PRD F-38 a F-43).

## Decisión

- **Estado y espera en la conversación.** `conversations` guarda el estado (abierta, pendiente, resuelta) y desde cuándo espera respuesta. Los mantienen triggers sobre `messages`, así valen para el webhook, el panel y lo enviado desde el teléfono sin depender de la pantalla.
- **Notas internas en una tabla aparte** de `messages`. La cola de envío solo referencia `messages`: no existe camino por el que una nota llegue al cliente.
- **Mensajes programados en una tabla aparte** hasta su hora. Recién entonces pasan a `messages` y a la cola. La promoción ocurre dentro de `claim_whatsapp_outbox`, que el worker ya llama, para no tener que redesplegarlo.
- **Envíos a varios por la cola existente**, escalonando `scheduled_for`. Son envíos humanos con confirmación, con los resguardos del PRD §6.
- **Pantalla completa como ruta propia** (`/bandeja`), con la misma sesión y los mismos permisos que el panel.

## Alternativas consideradas

- Notas como un tipo de mensaje: más simple de mostrar, pero un error en la cola o en una consulta podría enviarlas.
- Insertar los programados directamente en `messages` y la cola con fecha futura: aparecerían en el hilo y en la vista previa como si ya se hubieran enviado.
- Calcular «sin responder» en cada consulta: no escala y no permite ordenar por tiempo de espera.

## Consecuencias

- Los mensajes programados dependen de que el worker esté funcionando; si no corre, no salen.
- El envío a varios aumenta el riesgo de restricción del número respecto del envío individual; los topes lo reducen, no lo eliminan.

## Referencias

- `docs/PRD.md` §6 «Bandeja de equipo», `docs/ARCHITECTURE.md` flujos 4 y 5.
