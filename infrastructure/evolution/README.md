# VPS de WhatsApp

Levanta Evolution API v2.3.7, su Postgres y Redis y el worker de InmoPanel. El acceso por HTTPS se agrega con uno de dos archivos, según el VPS:

| Archivo | Cuándo usarlo |
|---|---|
| `docker-compose.traefik.yml` | El VPS ya tiene Traefik en los puertos 80 y 443 (por ejemplo, el de la plantilla de n8n de Hostinger). **Es el caso de `sacia.tech.hstgr`.** |
| `docker-compose.caddy.yml` | VPS dedicado, sin otro proxy: levanta Caddy y consigue el certificado solo. |

La elección se hace con `COMPOSE_FILE` en el `.env`. Los dos proxies no pueden convivir en el mismo VPS: ambos necesitan los puertos 80 y 443.

**Estado:** estos archivos todavía no se probaron en un VPS real. La primera instalación es también su prueba. El archivo de Traefik se validó solo como YAML, no contra el Traefik del VPS.

## Requisitos

- VPS Linux con Docker y Docker Compose, con al menos 2 GB de RAM libres para Evolution (los contenedores tienen tope de memoria: Evolution 3 GB, Postgres 512 MB, Redis 256 MB, worker 512 MB).
- Firewall abierto solo en los puertos 80, 443 y SSH con clave.
- Un subdominio apuntando a la IP del VPS (previsto: `wa.seise.com.ar`, registro A en el DNS de `seise.com.ar`). Sin él no se puede emitir el certificado.
- Si el VPS ya aloja otros servicios (por ejemplo n8n), no exponer más puertos que 80, 443 y SSH, y confirmar con `docker stats --no-stream` cuánta memoria usan antes de instalar.

## Cómo averiguar los datos de Traefik

Solo si usás `docker-compose.traefik.yml`. Por SSH en el VPS:

```bash
# Nombre del contenedor de Traefik y sus argumentos (resolvedor de certificados y puntos de entrada)
docker ps --format '{{.Names}}' | grep -i traefik
docker inspect <contenedor-de-traefik> --format '{{json .Args}}'

# Red de Docker en la que está Traefik
docker inspect <contenedor-de-traefik> --format '{{json .NetworkSettings.Networks}}'
```

**Relevado el 02/12/2026 (solo lectura, desde el Docker manager de Hostinger)** en `sacia.tech.hstgr`: el proyecto `n8n` incluye su propio Traefik (`n8n-traefik-1`, puertos 80 y 443) con `--entrypoints.websecure.address=:443` y `--certificatesresolvers.mytlschallenge...`. Además existe otro proyecto, `evolution` (3 contenedores), ajeno a InmoPanel: no tocarlo. Valores a usar:

- `TRAEFIK_ENTRYPOINT=websecure` y `TRAEFIK_CERTRESOLVER=mytlschallenge`.
- `TRAEFIK_NETWORK`: la plantilla no define redes propias, así que debería ser `n8n_default`. **Sin confirmar:** verificar con `docker network ls` antes de instalar.
- Ojo: Traefik emite certificados con el desafío TLS (puerto 443), así que `wa.seise.com.ar` tiene que resolver a `187.77.244.7` antes de levantar Evolution. Y ese Traefik pertenece al proyecto n8n: si se baja o se recrea ese proyecto, Evolution queda sin HTTPS.

Cómo se averiguan, por si cambian:

- `TRAEFIK_CERTRESOLVER`: el nombre que aparece en `--certificatesresolvers.<nombre>.acme...`. En la plantilla de n8n de Hostinger suele ser `mytlschallenge`, pero hay que confirmarlo.
- `TRAEFIK_ENTRYPOINT`: el nombre de `--entrypoints.<nombre>.address=:443`. Por defecto, `websecure`. Si el Traefik solo define un punto de entrada para 443 con otro nombre (por ejemplo `https`), usar ese.
- `TRAEFIK_NETWORK`: el nombre de la red que figura en la salida de la última orden (por ejemplo `root_default`).

## Instalación

1. Cloná el repositorio en el VPS.
2. En `infrastructure/evolution/`, copiá `.env.example` como `.env` y completalo. Con Traefik, completá también los tres datos `TRAEFIK_*`.
3. Levantá todo (no hace falta repetir `-f`: lo toma de `COMPOSE_FILE`):

   ```bash
   docker compose up -d --build
   ```

4. Verificá el certificado. Tiene que ser de Let's Encrypt y no `TRAEFIK DEFAULT CERT`:

   ```bash
   curl -sI https://<subdominio>/ | head -3
   ```

5. En Vercel, cargá `EVOLUTION_API_URL` (`https://<subdominio>`) y `EVOLUTION_API_KEY`, y confirmá que `NEXT_PUBLIC_APP_URL` tenga la URL pública de la app. Evolution usa esa URL para avisar los mensajes nuevos. Después volvé a desplegar.
6. En el panel, andá a **WhatsApp**, aceptá las pautas y escaneá el QR con un número de prueba.

## Primera prueba

- Escribile al número desde otro teléfono: el mensaje tiene que aparecer en **Conversaciones** en menos de 10 segundos.
- Respondé desde el panel, con texto y con una foto.
- Mandá una foto y un audio desde el otro teléfono: tienen que verse en la conversación.
- Enviá la ficha de una propiedad con fotos.
- Cerrá la sesión desde el teléfono: el dueño tiene que recibir el aviso en menos de 2 minutos.

## Actualizar

Usá solo versiones estables de Evolution y revisá sus notas de versión antes de cambiar la imagen. Para actualizar el worker:

```bash
git pull
docker compose up -d --build worker
```

Las sesiones de WhatsApp viven en el volumen `evolution_instances`. Si se pierde, hay que volver a escanear todos los números.
