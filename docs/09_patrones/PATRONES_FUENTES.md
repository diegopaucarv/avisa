# Patrón de fuentes autorizadas y su búsqueda/vínculo

**Fecha:** 2026-12-31
**Alcance:** repositorio de fuentes (`core.fuente_autorizada`), extracción de
normativas y clasificación de mensajes de WhatsApp, y componente reutilizable
`app-fuente-buscador`. Complementa `PATRONES_ACTORES_MATCH.md`,
`PATRONES_BUSCAR_O_CREAR.md`, `PATRONES_DISENO_E_INTERACCION.md` y
`PATRONES_LLM_EXTRACCION.md`.

---

## 1. Regla de oro

> **La IA propone, el humano dispone.** La IA puede proponer configuraciones de
> parser; el alta de fuentes, la ejecución de parsers y la aplicación de
> propuestas son acciones explícitas y auditadas. Ninguna extracción escribe
> directamente en `core.documentos` u otras tablas canónicas.

---

## 2. Modelo de datos

### 2.1 `core.fuente_autorizada`

| Columna | Uso |
|---|---|
| `id` | UUID. |
| `origen` | Nombre o URL de la fuente (≤ 255). |
| `tipo` | `rss` \| `whatsapp` \| `correo` \| `repositorio` \| `manual` (validado por `lib/etl/reglas.ts`). |
| `formatos` | JSON `string[]` (`html`, `pdf`, `xml`, `texto`, …). |
| `estado` | `activa` \| `suspendida`. |
| `autorizada_por` / `autorizada_en` | Auditoría del alta. |
| `ultima_ejecucion` | Se actualiza al ejecutar un parser/sincronización. |

Las escrituras son **sólo administración** (`roles.includes("administrador")`).
Las lecturas aceptan cualquier sesión válida (RLS).

### 2.2 Endpoints

| Endpoint | Método | Qué hace |
|---|---|---|
| `/api/v1/etl/fuentes` | `GET` | Lista fuentes (`tipo`, `estado`, `q`). |
| `/api/v1/etl/fuentes` | `POST` | Crea fuente (admin). |
| `/api/v1/etl/fuentes/:id` | `PATCH` / `DELETE` | Edita / elimina fuente (admin). |
| `/api/v1/etl/fuentes/propuesta-parser` | `POST` | Propone parsers para una URL (deterministas + IA si está configurada). No escribe. |
| `/api/v1/etl/fuentes/ejecutar` | `POST` | Ejecuta un parser (admin), registra corrida `normativas` y propuestas. |
| `/api/v1/extraccion/whatsapp/clasificar` | `POST` | Clasifica mensajes en categorías de fuente y, opcionalmente, registra fuentes (admin). |

Repositorio: `lib/db/repos/etl-fuentes.ts` (`listarFuentes`, `obtenerFuente`,
`crearFuente`, `actualizarFuente`, `eliminarFuente`,
`marcarUltimaEjecucion`). Reglas puras: `lib/etl/reglas.ts`.

---

## 3. Repositorio de fuentes en la SPA

- `Documentos` (`/repositorios/documentos`) tiene el interruptor
  **Documentos / Fuentes autorizadas**. La sección de fuentes sigue los patrones
  de listado: barra con `search-field`, `app-orden-listado` (reciente/alfabético),
  «Búsqueda avanzada» con filtros de tipo y estado, `app-tabla`, `app-paginacion`
  y alta/edición/borrado con `app-modal-panel` (botones sólo para administración).
- El alta y la edición usan `/api/v1/etl/fuentes` mediante
  `ExtractoresService`.
- La vista unificada `/entrada/extractores` (la ruta `/entrada/extraccion`
  redirige a ella) incorpora como secciones acumulables:
  - **Mensajes, correo y accesos** (`ExtraccionService`): estado y configuración
    de WAHA/Gmail, importación de WhatsApp/correo y keywords por ámbito. Los
    correos son la fuente de las normativas.
  - **Clasificar mensajes en fuentes**: carga mensajes de un grupo, los clasifica
    y registra categorías elegidas como fuentes (`tipo: 'whatsapp'`).
  - **Normativas (FEN)**: estado, fuentes RSS, propuesta de parsers y prueba de
    parsers.

  La extracción masiva de **Compromisos desde PDFs** ya no vive en
  `/entrada/extractores`: su vista canónica es
  `/entrada/compromisos/propuestas` (pestañas «Extraer» y «Propuestas»), que
  reutiliza `app-compromisos-pdf`.

---

## 4. Normativas: pipeline Python → tablas AVISA

`scripts/extractores_automaticos/normativas/pipeline.py` se mantiene
autónomo (SQLite/CSV) y su lógica se refleja en
`lib/extraccion/normativas.ts`:

| Pipeline Python | AVISA |
|---|---|
| `acquire_documents`: `scrape_elperuano_api` → `scrape_elperuano_playwright` → `scrape_gobpe_pcm_fallback` | `core.fuente_autorizada` (`tipo: 'repositorio'`/`'rss'`, `formatos: ['html','pdf']`); cascada representada por `proponerParsersDeterministas()`. |
| `is_fen_or_disaster_dee` + `parse_norma_metadata` + `extract_distritos_cascade` | `parsearNormativa()` determinista sobre el HTML descargado; no inventa distritos. |
| Control de calidad (`0 distritos`, discrepancia de conteo, OCR, `motivo_revision`, cuarentena en `raw_cache/`) | `evaluarCalidadNormativa()` → `requiereRevision`, `motivoRevision`; cuarentena marcada como `cuarentena: true` en `datos_json`. |
| `reconcile_excel.py` / `excel_audit.py` | `reconciliarConteo()` → bloque `reconciliacion` en `datos_json`. |
| `run_pipeline` (ejecución) | `POST /api/v1/etl/fuentes/ejecutar`: crea `core.etl_corrida` (`punto = 'normativas'`), actualiza `ultima_ejecucion` de la fuente. |
| Persistencia SQLite `normas` / `distritos_emergencia` | `core.etl_propuesta` con `punto = 'normativas'`, `tablaDestino = 'core.documentos'`; `datosJson` incluye `numeroDs`, fechas, URLs, `distritos`, `parserId`, `fuenteId`, QC y reconciliación. |
| Aplicación | Humana con `POST /api/v1/etl/propuestas/aplicar` (no se escribe el canónico desde el parser). |

Flujo UI: pegar/seleccionar URL (o fuente registrada vía `app-fuente-buscador`),
«Probar parsers con IA» → tarjetas de parsers → «Probar parser» (ejecuta y crea
propuesta, admite HTML de prueba) y «Registrar fuente». Cada ejecución conserva
el QC y la reconciliación como metadatos de la propuesta.

---

## 5. Clasificación de mensajes de WhatsApp

- Endpoint: `POST /api/v1/extraccion/whatsapp/clasificar` con
  `{ grupo: { id, nombre }, mensajes: [{ id, fecha?, autor?, texto }], registrar?, registrarCategorias? }`.
- Clasificador determinista (`lib/extraccion/clasificacion.ts`): categorías
  `noticias`, `enlaces`, `alertas`, `convocatorias`, `otro`; motivos explicables
  y enlaces extraídos.
- Con `registrarCategorias` (admin) crea una fuente por categoría con origen
  `WhatsApp · <grupo> · <categoría>`, `tipo: 'whatsapp'`, `formatos: ['texto']`.
  Los duplicados se reportan como `fuentesExistentes`, no como error.
- La vista muestra el conteo por categoría, permite elegir qué categorías
  registrar y lista los mensajes clasificados. No importa mensajes ni crea
  propuestas.

---

## 6. `app-fuente-buscador`

Componente standalone reutilizable en
`angular/src/app/shared/ui/fuente-buscador.component.ts`.

### 6.1 Contrato

| Elemento | Tipo | Descripción |
|---|---|---|
| `etiqueta` | `input<string>` | Etiqueta visible (por defecto «Fuente autorizada»). |
| `placeholder` | `input<string>` | Placeholder del campo. |
| `tipo` | `input<string>` | Filtra por tipo de fuente. |
| `seleccionada` | `input<FuenteBuscadorOpcion \| null>` | Fuente actualmente vinculada (chip). |
| `minimo` | `input<number>` | Caracteres mínimos para buscar (2). |
| `fuenteElegida` | `output<FuenteBuscadorOpcion>` | Fuente seleccionada de la lista. |
| `fuenteQuitada` | `output<void>` | El usuario quitó la fuente. |

`FuenteBuscadorOpcion = { id, origen, tipo, estado, formatos? }`.

Comportamiento (mismo patrón que `PATRONES_ACTORES_MATCH.md`):
- Debounce de **300 ms** contra `GET /api/v1/etl/fuentes?q=&tipo=`.
- Normalización sin tildes, minúsculas, sin signos y orden-invariante.
- Similitud Dice sobre bigramas con umbrales `0.9` (`total`) y `0.65`
  (`parcial`); estados `buscando`, `total`, `parcial`, `ninguno`, `error`.
- Lista `role="listbox"` con opciones `role="option"`; `role="status"` +
  `aria-live`; `Escape` limpia; `aria-controls`, `aria-expanded`, `aria-label`.
- No crea ni modifica fuentes: sólo emite la elección.

### 6.2 Integración en un modal de entidad

```html
<app-fuente-buscador
  etiqueta="Fuente de la evidencia"
  [tipo]="tipoFuente"
  [seleccionada]="fuenteElegida()"
  (fuenteElegida)="alElegirFuente($event)"
  (fuenteQuitada)="alQuitarFuente()"
/>
```

```ts
import { FuenteBuscadorComponent, type FuenteBuscadorOpcion } from '../../shared/ui/fuente-buscador.component';

readonly fuenteElegida = signal<FuenteBuscadorOpcion | null>(null);
alElegirFuente(fuente: FuenteBuscadorOpcion): void { this.fuenteElegida.set(fuente); }
alQuitarFuente(): void { this.fuenteElegida.set(null); }
```

Buenas prácticas:
- Mostrar el chip de la fuente seleccionada en la sección de vínculos o en el
  resumen del formulario; nunca convertir texto libre en vínculo sin elección.
- Persistir el vínculo en la tabla puente o campo que corresponda (p. ej.
  `documento_fuente`, `alerta_fuente`, `compromiso_fuente`); si no existe
  columna, guardar el `id`/`origen` en el payload de la entidad o proponer una
  migración aditiva; no inventar columnas.
- Mantener `seleccionada` sincronizada con el registro editado.

### 6.3 Dónde integrarlo (sin tocar esos modales en este cambio)

| Vista / modal | Punto sugerido | Filtro |
|---|---|---|
| Casos (`caso-panel`) | Sección «Fuentes» del caso; evidencia que sustenta el caso. | `tipo=""` (todas) |
| Compromisos (`compromiso-panel` / `app-compromisos-pdf`) | Vínculo «Documento/fuente de origen» al revisar propuestas. | `tipo=""` |
| Reuniones (`reunion-modal`) | Acta/relatoría y convocatoria como fuente. | `tipo=""` |
| Alertas (`alerta-panel`) | Hechos que provienen de un medio/grupo monitoreado. | `tipo="rss"` o `whatsapp` |
| Clima social (`clima-social-crear`) | Fuente del reporte/observación. | `tipo=""` |
| Documentos (`documento-panel`) | Fuente externa del documento (ya existe la lista «Fuentes de la evidencia»). | `tipo=""` |
| Normativas (`extractores.page`) | Ya integrado: fuente sobre la que se ejecuta el parser. | `tipo=""` |

En todos los casos, reutilizar el mismo patrón de señales (`[seleccionada]`,
`(fuenteElegida)`, `(fuenteQuitada)`) y el formulario modal canónico
`app-modal-panel`.

---

## 7. Checklist

- [ ] Listados con búsqueda, orden, búsqueda avanzada, paginación y tabla.
- [ ] Escrituras de fuentes restringidas a administración.
- [ ] La IA sólo propone parsers; registro/ejecución son deterministas y auditados.
- [ ] QC (`requiereRevision`, `motivoRevision`) y reconciliación en `datos_json`.
- [ ] Clasificación de WhatsApp determinista y registro de fuentes idempotente.
- [ ] `app-fuente-buscador` con debounce, turno, Dice 0.9/0.65, accesibilidad y sin
      alta implícita.
- [ ] Pruebas: `npm --prefix angular run typecheck` y
      `npm --prefix angular run test:ci`.
