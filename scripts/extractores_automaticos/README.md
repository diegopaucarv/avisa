# Extractores automáticos

Scripts de extracción que alimentan la consola ETL de AVISA. Se mantienen
separados del runtime de Next.js: la API y el cron leen la configuración
persistida en la base (`avisa.extraccion_config` y
`avisa.extraccion_automatica`) y reutilizan los clientes de `lib/extraccion/`.

## Estructura

| Ruta | Qué hace |
|---|---|
| `whatsapp/wsp.py` | CLI para listar grupos, extraer mensajes y enviar mensajes a un grupo de WhatsApp vía WAHA. |
| `normativas/` | Pipeline DEE-FEN de normas de emergencia (El Peruano / Gob.pe PCM): descarga, parseo, extracción territorial, normalización y reportes. |

## WhatsApp (`whatsapp/wsp.py`)

Requiere Python 3 y `requests`.

```bash
python scripts/extractores_automaticos/whatsapp/wsp.py groups
python scripts/extractores_automaticos/whatsapp/wsp.py extract \
  --group-id 120363XXXXXXXXXX --from-date 011226 --to-date 301126 -o reporte.csv
python scripts/extractores_automaticos/whatsapp/wsp.py send \
  --group-id 120363XXXXXXXXXX --text "Mensaje"
```

Variables de entorno (sólo como respaldo del CLI; también se aceptan por
argumento):

| Variable | Uso |
|---|---|
| `WAHA_URL` | URL base de WAHA (`http://` o `https://`, sin credenciales, query ni hash). |
| `WAHA_SESSION` | Nombre de la sesión de WAHA (por defecto `default`). |
| `WAHA_API_KEY` | API key de WAHA (cabecera `X-Api-Key`). |
| `WAHA_GROUP_ID` | Grupo por defecto para `extract`/`send` (opcional). |

### Lectores de WAHA

Los únicos lugares que leen `WAHA_URL`, `WAHA_SESSION` y `WAHA_API_KEY` son:

1. `lib/extraccion/config.ts` — respaldo de entorno de la API. La tabla
   `avisa.extraccion_config` tiene prioridad sobre el `.env`.
2. `scripts/extractores_automaticos/whatsapp/wsp.py` — CLI anterior.

No dupliques la lectura de entorno en el backend: reutiliza
`leerConfiguracionWhatsapp` / `resolverConfiguracion` de
`lib/db/repos/extraccion.ts` y `lib/extraccion/config.ts`.

### Relación con la API y el cron

- `GET /api/v1/extraccion/whatsapp/grupos` y
  `GET /api/v1/extraccion/whatsapp/mensajes` usan `lib/extraccion/waha.ts` con
  la configuración resuelta (BD > entorno).
- `GET|POST /api/v1/extraccion/whatsapp/sincronizar` es el punto de entrada del
  cron de Vercel (`vercel.json`, cada hora). Lee
  `avisa.extraccion_automatica`, respeta `cada_horas` y `ultima_ejecucion`, y
  para cada grupo configurado importa los mensajes en
  `avisa.extraccion_mensaje` (deduplicados por `(ambito, origen_id)`), dejando
  la corrida en `core.etl_corrida` con `punto = 'whatsapp'`.
- El CLI `wsp.py` no escribe en la base: sirve para inspeccionar o exportar
  mensajes manualmente.

## Normativas (`normativas/`)

Pipeline DEE-FEN para declaratorias de emergencia (DS de El Peruano y
Gob.pe PCM). Usa SQLite (`dee_fen.sqlite`), CSV y cachés locales dentro de la
misma carpeta; las rutas se resuelven con `Path(__file__).resolve().parent`, por
lo que el directorio debe mantenerse unido.

```bash
cd scripts/extractores_automaticos/normativas
python -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/python staged_run.py scrape --from 2026-09-30 --to 2026-12-29
.venv/bin/python staged_run.py extract
.venv/bin/python staged_run.py normalize
.venv/bin/python staged_run.py quality
```

No usa variables de entorno de AVISA: las fuentes son públicas (El Peruano y
Gob.pe PCM). Los resultados se revisan y luego se cargan a AVISA mediante los
flujos de documentos/normativas de la consola ETL.

## Notas

- `.venv/` y `__pycache__/` no se versionan.
- Los datos de ejemplo (`*.csv`, `*.json`, `*.sqlite`, `raw_cache/`) son
  artefactos del pipeline y se conservan junto al código para trazabilidad.
