# 13 — División de la Consola ETL: configuración, procesamiento y diagnóstico

**Fecha:** 2026-12-30
**Rama:** `avisa-diego`
**Insumos:** `00_diagnostics.md`, `02_ui_diff.md`, `04_db_interrelationships.md`, `12_web_tree_faltantes.md`, `docs/07_frontend/mockups/etl-tres-pestanas.html` (sección «3 · Dónde aplica en AVISA»), `docs/01_requisitos/ERS_AVISA_PRODUCE_v0.6.md` (ETL-01), `docs/09_patrones/PATRONES_DISENO_E_INTERACCION.md`.

---

## 0. Resumen ejecutivo

La Consola ETL actual (`/administracion/etl`) mezcla tres responsabilidades distintas en una sola pantalla de tres pestañas:

1. **Configuración** — fuentes, formatos, tipos de documento, puntos de ingesta e integraciones.
2. **Diagnóstico** — migraciones aplicadas, conteos por esquema, lotes/fragmentos y métricas.
3. **Procesamiento** — los 10 puntos de «3 · Dónde aplica en AVISA» (texto/archivo → filas).

La propuesta separa esas responsabilidades respetando los patrones vigentes:

| Responsabilidad | Vista | Ruta | Rol |
|---|---|---|---|
| Configuración + diagnóstico | **Configuración ETL** | `/administracion/etl` | `adminGuard` |
| Procesamiento (aterrizaje) | **Procesar documentos** | `/entrada/procesar` | sesión + `puedeEditar` para acciones |
| Procesamiento (un punto) | **Procesar documento** | `/entrada/procesar/:punto` | sesión + `puedeEditar` para acciones |
| Procesamiento rápido desde una entidad | **Modal de procesamiento** | `app-etl-procesar-modal` | sesión + `puedeEditar` |

La consola actual se conserva como **diagnóstico honesto**: lo que la base no tiene se declara y los botones sin backend quedan deshabilitados con su motivo. No se simula el motor.

---

## 1. Inventario «3 · Dónde aplica en AVISA»

Los 10 puntos están codificados en `DESTINOS` (`angular/src/app/features/etl/etl.mapeo.ts:369-491`). Conteos vivos al 2026-12-30:

| # | Clave | Entrada | Produce | Destino | Estado vivo | Vista propuesta |
|---|---|---|---|---|---|---|
| 1 | `cronologia` | Narración cronológica del caso | Hechos fechados, uno por fila | `core.caso_cronologia` (`fecha_evento`, `descripcion_hecho`, `tipo_hecho_id`) | existe · 91 filas | `/entrada/procesar/cronologia` |
| 2 | `riesgo` | Descripción del riesgo y resumen del caso | Riesgo, factores y nivel | `core.casos.descripcion_riesgo`, `resumen_ejecutivo`, `caso_factores` | existe · `caso_factores` 0 filas | `/entrada/procesar/riesgo` |
| 3 | `documento` | Informe u oficio en PDF | Documento y, de ahí, caso, demandas e hitos | `core.documentos` (`tipo_id`, `url_pdf`, `resumen_ejecutivo`) | existe · 174 filas | `/entrada/procesar/documento` |
| 4 | `alerta` | Reporte rápido o insumo de alerta | Alerta con situación, riesgos y acciones | `core.alertas_tempranas` (`situacion_actual`, `riesgos_json`, `acciones_sugeridas_json`) | existe · 90 filas | `/entrada/procesar/alerta` |
| 5 | `acta` | Acta, ayuda memoria o relatoría | Reunión, participantes y compromisos | `core.reuniones_dialogo`, `reunion_participantes`, `core.compromisos` | existe · 36 / 15 / 56 filas | `/entrada/procesar/acta` |
| 6 | `compromiso` | Compromiso redactado en prosa | Compromiso con criterios e hitos | `core.compromisos.accion_compromiso`, `criterios_smart`, `core.hitos_compromiso` | existe · 56 / 118 filas | `/entrada/procesar/compromiso` |
| 7 | `actor` | Lista de asistencia o padrón de un oficio | Actores con cargo, organización y contacto | `core.actores` (`nombre_actual`, `cargo_actual`, `organizacion_ancla_uid`) | existe · 1 658 filas | `/entrada/procesar/actor` |
| 8 | `matriz` | Matriz del equipo en Excel | Acciones e hitos por caso | `core.compromisos` + `core.hitos_compromiso` | parcial | `/entrada/procesar/matriz` |
| 9 | `fragmento` | Documento largo que hay que trocear | Fragmentos con página y offset | `core.documento_fragmento` | **no existe** (`kag.documento_fragmento` 0 filas) | `/entrada/procesar/fragmento` |
| 10 | `plantilla` | Plantillas de redacción institucional | Texto base para ayuda memoria y relatoría | `legacy.dim_redaccion` | 51 filas (mapeadas a `core.documentos` en P6) | `/entrada/procesar/plantilla` |

---

## 2. Contraste con `docs/08_requisitos_avanzado/`

| Hallazgo | Qué dice | Cómo lo resuelve esta división |
|---|---|---|
| ERS ETL-01 (`ERS_AVISA_PRODUCE_v0.6.md:1028`) | Tres pestañas: (1) ingesta en vivo, (2) migración y calidad, (3) respaldos y modelo | La **configuración** cubre fuentes/catálogos; el **diagnóstico** cubre migración y calidad; el **procesamiento** cubre la ingesta. Se conserva la lógica de tres bloques, pero separada por intención y no por pestaña. |
| `02_ui_diff.md` §3.4 / `00_diagnostics.md` F-20 | Acciones deshabilitadas; las pestañas actuales (Extracción / Fuentes / Historial) no coinciden con la ERS | Las acciones siguen deshabilitadas con motivo; las vistas se renombran y se separan. |
| `00_diagnostics.md` C-15 / `06_ui_navigation_patterns.md` | `/administracion/etl` sin guard en el componente | La ruta ya tiene `adminGuard` (`app.routes.ts:548`); se mantiene. Las vistas de procesamiento usan `sesionGuard` + `puedeEditar()` para acciones. |
| `00_diagnostics.md` D-13 | Unificar extracción IA (`extraccion-ia`, `ia-documento`, `ia-chat`) | El procesamiento reutiliza `app-extraccion-ia` para los puntos basados en documento y un único `app-etl-propuesta` para el resto. |
| `00_diagnostics.md` B-29 | `app-ia-documento` y `app-matriz-equipo` existen sin uso | Se cablean como entrada de los puntos `compromiso` y `matriz` (o se retiran si no se usan). |
| `00_diagnostics.md` F-10 | `/documentos` necesita validación por fragmento y lista blanca por fuente | El punto `fragmento` declara el bloqueo (`core.documento_fragmento` no existe); la lista blanca se enlaza desde Configuración ETL. |
| `00_diagnostics.md` §3.2 | AUD-01 no existe; Administración solo muestra `core.migracion_log` | El diagnóstico de ETL enlaza a `/administracion?tab=migraciones`; AUD-01 queda como pendiente separado. |
| `04_db_interrelationships.md` | `core.documento_fragmento` no existe; `kag.documento_fragmento` existe; `staging.lote`/`staging.registro` vacías; `core.integraciones` 20; `analisis.punto_ingesta` 7; `core.migracion_log` 88 | El diagnóstico muestra los conteos reales y declara los vacíos. |
| `12_web_tree_faltantes.md` | `core.integraciones` representado en ETL; `core.documento_fragmento` no; `core.feature_flags` y `core.medios` sin página | Se mantiene `core.integraciones` en Configuración ETL; `core.documento_fragmento` queda como Fase 2. |

---

## 3. Arquitectura propuesta

### 3.1 Principios y patrones respetados

- **Shell por intención**: el procesamiento vive en **Entrada → Procesar documentos**; la configuración en **Administración → Configuración ETL**.
- **Cabecera común**: `view-head` con título + subtítulo y `view-actions` (primaria → secundarias → `app-barra-seleccion`).
- **Barra de herramientas**: `filter-bar` con búsqueda, `app-orden-listado` y «Búsqueda avanzada» cuando la vista lista elementos.
- **Modal canónico**: `app-modal-panel` (`variante="drawer"`, `tamano="normal"`), sin `window.alert/confirm/prompt`.
- **Vista por modal**: la vista `/entrada/procesar/:punto` es la página; el modal es el acceso rápido desde la entidad. Ambos comparten el mismo formulario (`app-etl-procesar-form`).
- **Vínculos**: `app-seccion-vinculos` / `app-vinculo-entidad` / `app-buscador-entidad` para caso, reunión, documento y actor.
- **Emojis**: `entidad-emojis.ts` (`EMOJI_ENTIDAD`, `EMOJI_SECCION`); no se escriben emojis literales.
- **Campos obligatorios**: `.campo-obligatorio` en los campos NOT NULL o con regla.
- **Tablas**: `app-tabla` + `app-paginacion` + `app-barra-seleccion` + `app-exportar-menu` donde aplique.
- **Avisos**: `app-avisos` / `AvisosService`; estados vacío/carga/error/sin permiso.
- **Breadcrumb**: `app-breadcrumb` global; etiquetas en `breadcrumb.component.ts`.
- **Preferencias**: `PreferenciasService` (`orden<Entidad>`, `vista<Entidad>`) si la vista lista elementos.
- **Permisos**: `CapacidadesService` (`esAdmin`, `puedeEditar`, `puedeEliminar`); `adminGuard` en rutas de administración.
- **Colores**: variables CSS (`--paper`, `--ink`, `--muted`, `--line`, `--blue`, `--blue-pale`, `--amber-pale`, `--red-pale`, `--green-pale`, `--canvas`).

### 3.2 Mapa de rutas y vistas

```mermaid
flowchart TD
  INICIO["Inicio"] --> ENTRADA["Entrada"]
  INICIO --> ADMIN["Administración"]
  ENTRADA --> PROC["Procesar documentos<br/>/entrada/procesar"]
  PROC --> P1["/entrada/procesar/cronologia"]
  PROC --> P2["/entrada/procesar/riesgo"]
  PROC --> P3["/entrada/procesar/documento"]
  PROC --> P4["/entrada/procesar/alerta"]
  PROC --> P5["/entrada/procesar/acta"]
  PROC --> P6["/entrada/procesar/compromiso"]
  PROC --> P7["/entrada/procesar/actor"]
  PROC --> P8["/entrada/procesar/matriz"]
  PROC --> P9["/entrada/procesar/fragmento"]
  PROC --> P10["/entrada/procesar/plantilla"]
  ADMIN --> CFG["Configuración ETL<br/>/administracion/etl"]
  CFG --> F["Fuentes"]
  CFG --> C["Catálogos"]
  CFG --> D["Diagnóstico"]
  CFG --> A["Aplicaciones"]
  A --> PROC
```

| Ruta | Componente | Guard | `data.titulo` |
|---|---|---|---|
| `/administracion/etl` | `EtlConfiguracionPage` | `adminGuard` | `Configuración ETL` |
| `/entrada/procesar` | `ProcesarDocumentosPage` | `sesionGuard` (padre) | `Procesar documentos` |
| `/entrada/procesar/:punto` | `ProcesarDocumentoPage` | `sesionGuard` (padre) | `Procesar documento` |

### 3.3 Vista de configuración (`/administracion/etl`)

**Cabecera**
- Título: «Configuración ETL».
- Subtítulo: estado real de la base, migraciones y catálogos; el motor de extracción no existe.
- `view-actions`: «Recargar» (secundario) + «Procesar documentos» (enlace, si `puedeEditar()`).

**Pestañas** (`segmented`, como `administracion.page`)

1. **Fuentes**
   - `Orígenes de integración registrados` (`core.integraciones`, solo lectura; columnas sentido/protocolo/última sincronización/estado/enlaces; Editar/Suspender deshabilitados).
   - `Fuentes autorizadas`: banner «No existe tabla de fuentes autorizadas» + botón «Agregar fuente» deshabilitado (Fase 2: `core.fuente_autorizada`).
   - Enlace a `/extraccion` para configurar WAHA/Gmail (la configuración de accesos ya vive allí).
2. **Catálogos**
   - `Formatos admitidos` → enlace a `/administracion?tab=lista-blanca` (no duplicar la tabla).
   - `Tipos de documento` → enlace a `/administracion?tab=catalogos` (no duplicar).
   - `Puntos de ingesta` (`analisis.punto_ingesta`, solo lectura).
3. **Diagnóstico**
   - `Migraciones aplicadas` → enlace a `/administracion?tab=migraciones` (no duplicar).
   - `Conteos por esquema` (`core.etl_conteos()`; `core`, `legacy`, `staging`; detalle desplegable por tabla).
   - `Lotes y fragmentos` (`staging.lote`, `staging.registro`, `core.documento_fragmento`, `kag.documento_fragmento`).
   - `Métricas` (migraciones aplicadas, tablas con datos, filas en core).
4. **Aplicaciones**
   - La tabla «3 · Dónde aplica en AVISA» con enlaces a `/entrada/procesar/:punto`.
   - Es la misma fuente (`DESTINOS`) que el aterrizaje de procesamiento; se muestra aquí como referencia.

**Deep-link de pestañas de Administración**: añadir `?tab=` a `administracion.page.ts` para que los enlaces `?tab=lista-blanca`, `?tab=catalogos`, `?tab=migraciones` abran la pestaña correcta.

### 3.4 Vista de procesamiento (`/entrada/procesar` y `/entrada/procesar/:punto`)

**Aterrizaje (`/entrada/procesar`)**
- Cabecera: «Procesar documentos» + subtítulo; `view-actions`: «Configuración ETL» (solo admin).
- Cuerpo: rejilla de `app-tarjeta-acceso` (10 tarjetas), una por punto, con icono/emoji, título, descripción, tabla destino y estado (existe/vacía/no existe/parcial).
- Cada tarjeta navega a `/entrada/procesar/:punto`.
- No es un listado paginado: es un launcher de acciones, como Inicio; no lleva `app-orden-listado`.

**Vista por punto (`/entrada/procesar/:punto`)**
- Cabecera: título del punto + subtítulo; `view-actions`: «Volver a Procesar documentos» (secundario) + «Configuración ETL» (admin).
- Banner «No hay motor conectado» (si no hay motor).
- `1 · Entrada`: formulario específico del punto (`app-etl-procesar-form`).
- `2 · Propuesta`: `app-etl-propuesta` (0 propuestas, «Sin motor», destino declarado con conteos, botones «Agregar propuesta a mano» y «Aplicar aceptadas» deshabilitados).
- `3 · Destino`: `app-etl-destino` (tabla/campos destino + estado).
- «Lo que falta»: notas específicas del punto.
- Si el `:punto` no existe, redirige a `/entrada/procesar`.

**Campos de entrada por punto**

| Punto | Entrada | Contexto | Notas |
|---|---|---|---|
| `cronologia` | `textarea` «Narración cronológica» | caso (`app-buscador-entidad` tipo caso) | destino `core.caso_cronologia` |
| `riesgo` | `textarea` «Descripción del riesgo y resumen» | caso | destino `core.casos` + `core.caso_factores` |
| `documento` | archivo PDF (`input type=file` / `app-adjuntos-panel`) | caso | destino `core.documentos` |
| `alerta` | `textarea` «Reporte rápido» + botón «Pegar plantilla» (`alerta-plantilla`) | caso | destino `core.alertas_tempranas` |
| `acta` | `textarea` «Acta / ayuda memoria / relatoría» | reunión + caso | destino `core.reuniones_dialogo` + participantes + compromisos |
| `compromiso` | `textarea` «Compromiso en prosa» | caso / reunión | destino `core.compromisos` + `core.hitos_compromiso` |
| `actor` | `textarea` / CSV «Lista de asistencia o padrón» + enlace a `app-importar-panel` | — | destino `core.actores` |
| `matriz` | archivo Excel + enlace a `app-importar-panel` / `app-matriz-equipo` | — | destino `core.compromisos` + `core.hitos_compromiso` |
| `fragmento` | archivo «Documento largo» | documento | bloqueado: `core.documento_fragmento` no existe |
| `plantilla` | `textarea` / plantilla | — | `legacy.dim_redaccion` (51 filas; mapeadas a `core.documentos` en P6) |

### 3.5 Modal de procesamiento (`app-etl-procesar-modal`)

- Primitiva: `app-modal-panel` (`variante="drawer"`, `tamano="normal"`), con `titulo`, `subtitulo`, `codigo` (punto), cuerpo y pie.
- Reutiliza `app-etl-procesar-form`, `app-etl-propuesta` y `app-etl-destino`.
- Se abre desde las vistas de entidad con contexto:
  - `caso-detalle`: «Procesar» → `cronologia` / `riesgo` (según la sección).
  - `alerta-panel`: «Procesar reporte» → `alerta`.
  - `compromiso-panel`: «Procesar compromiso» → `compromiso`.
  - `reunion-modal`: «Procesar acta» → `acta`.
  - `documento-panel`: «Procesar documento» → `documento` / `fragmento`.
  - `actor-panel`: «Procesar lista» → `actor`.
- El botón está habilitado y abre el modal; el modal explica que el motor no está conectado. Así el usuario ve el destino y el estado real sin un botón muerto.

### 3.6 Componentes compartidos

| Componente | Responsabilidad |
|---|---|
| `app-etl-procesar-form` | Formulario de entrada por punto; inputs `punto`, `contexto`; outputs `analizar`, `limpiar`. |
| `app-etl-propuesta` | Revisión de propuestas (0 propuestas / sin motor); inputs `propuestas`, `punto`; outputs `aceptar`, `editar`, `descartar`, `aplicar`. |
| `app-etl-destino` | Tabla/campos destino + estado (`existe`, `vacía`, `no existe`, `parcial`). |
| `app-etl-banner` | Banner de estado (no motor / no tabla / no historial). |
| `app-etl-inventario` | Tabla «Dónde aplica» reutilizada en Configuración y Aterrizaje. |
| `app-etl-configuracion` | Secciones de Configuración ETL (Fuentes, Catálogos, Diagnóstico, Aplicaciones). |
| `app-etl-procesar-modal` | Modal canónico de procesamiento. |

### 3.7 Navegación, breadcrumb y permisos

- `navegacion.ts`:
  - Entrada → nueva fila **«Procesar documentos»** con las 10 acciones (`tipo: 'procesar'`) y el aterrizaje (`tipo: 'ver'`).
  - `TipoAccionNav` añade `'procesar'`; `TarjetaAccesoComponent.textoBoton` devuelve «Procesar».
  - Transversal → ADMINISTRACIÓN: «Consola ETL» pasa a «Configuración ETL» (`/administracion/etl`).
- `breadcrumb.component.ts`: `procesar: 'Procesar documentos'`, `etl: 'Configuración ETL'`.
- `app.routes.ts`: rutas nuevas bajo `entrada` (hijo del layout con `sesionGuard`); `/administracion/etl` conserva `adminGuard`.
- Permisos: `puedeEditar()` habilita las acciones de procesamiento; `esAdmin()` muestra «Configuración ETL».

### 3.8 Modelo de datos y migraciones (Fase 2)

Migración **127** (`migration/127_extractores_automaticos_2026_12_30.sql`, pendiente de aplicar en Neon):

| Tabla | Campos | Uso |
|---|---|---|
| `core.fuente_autorizada` | `id`, `origen`, `tipo`, `formatos`, `estado`, `autorizada_por`, `autorizada_en`, `ultima_ejecucion`, `created_at`, `updated_at` | Fuentes autorizadas (`repositorio`, `correo`, `whatsapp`, `manual`, `rss`). |
| `core.documento_fragmento` | `id`, `documento_id`, `pagina`, `offset_inicio`, `offset_fin`, `hash`, `texto`, `created_at` | Troceado con página/offset (`kag.documento_fragmento` sigue vacía). |
| `core.etl_corrida` | `id`, `punto`, `origen`, `estado`, `propuestas`, `aceptadas`, `descartadas`, `operador_id`, `inicio`, `fin`, `error`, `payload_json` | Historial de corridas por punto. |
| `core.etl_propuesta` | `id`, `corrida_id`, `punto`, `tabla_destino`, `datos_json`, `confianza`, `estado`, `resultado`, `resuelto_por`, `resuelto_en`, `created_at` | Propuestas generadas por una corrida. |
| `avisa.extraccion_automatica` | `id = 1`, `activo`, `cada_horas` (por defecto 24), `grupos`, `tipos`, `desde`, `hasta`, `ultima_ejecucion`, `actualizado_por`, `actualizado_en` | Configuración única del cron diario de WhatsApp (grupo clave: «Conflictólogos + Directora»). |

Endpoints Fase 2 implementados:

- `GET/POST /api/v1/etl/fuentes`; `PATCH/DELETE /api/v1/etl/fuentes/{id}` (escritura sólo admin).
- `GET/POST /api/v1/etl/corridas` (filtros `punto`/`estado`, paginado).
- `GET/POST /api/v1/etl/fragmentos` (`documentoId`).
- `GET/POST /api/v1/etl/propuestas`; `PATCH /api/v1/etl/propuestas/{id}`; `POST /api/v1/etl/propuestas/aplicar`.
- `GET/PATCH /api/v1/extraccion/automatica` (PATCH para roles con `puede_editar`).
- `GET/POST /api/v1/extraccion/whatsapp/sincronizar` (cron; `Authorization: Bearer $CRON_SECRET` o sesión admin; `?forzar=1`).
- `GET /api/v1/extraccion/corridas` (atajo de `/api/v1/etl/corridas?punto=whatsapp`).

`POST /api/v1/etl/propuestas/aplicar` reutiliza los repos existentes (`cases.ts`, `alerts.ts`, `commitments.ts`, `actors.ts`, `documents.ts`, `resultados.ts`, `events.ts`) en una transacción con savepoint por propuesta. `fragmento` y `plantilla` responden `NO_IMPLEMENTADO` (bloqueados).

### 3.9 Duplicaciones a eliminar

| Sección actual | Duplica / solapa con | Acción |
|---|---|---|
| `1 · Entrada` (genérica) | `3 · Dónde aplica`, `caso-panel`, `alerta-panel`, `compromiso-panel`, `reunion-modal`, `app-extraccion-ia` | Se sustituye por vistas por punto. |
| `2 · Propuesta del agente` | `3 · Dónde aplica`, `Conteos por esquema`, `Lotes y fragmentos`, `app-extraccion-ia` | Se comparte `app-etl-propuesta`; el destino se muestra una vez. |
| `3 · Dónde aplica` (estado) | `Conteos por esquema`, `Lotes y fragmentos`, `Métricas` | Un solo `app-etl-inventario` y un solo diagnóstico. |
| `Lo que esta pestaña no puede hacer todavía` | Banners, `title` de botones, `etl-hint`/`etl-callout` | Un banner por vista; notas específicas del punto. |
| `Formatos admitidos` | `app-admin-lista-blanca-panel` (`/administracion`) | Enlace a `/administracion?tab=lista-blanca`. |
| `Tipos de documento` | `app-admin-catalogos-panel` (`/administracion`) | Enlace a `/administracion?tab=catalogos`. |
| `Migraciones aplicadas` | `app-admin-migraciones-panel` (`/administracion`) | Enlace a `/administracion?tab=migraciones`. |
| `Detalle de la migración` | `Migraciones aplicadas` | Se elimina; el detalle vive en Administración. |
| `Lotes y fragmentos` | `Conteos por esquema`, `3 · Dónde aplica` | Una sola sección de diagnóstico. |
| `Métricas` | `Conteos por esquema`, `Migraciones aplicadas` | Se integra en Diagnóstico. |
| Pestaña `Extracción` (genérica) | `app-extraccion-ia`, `app-ia-documento`, `features/extraccion`, `features/importacion`, `app-matriz-equipo`, `app-lista-asistencia` | Se reemplaza por las vistas por punto y se reutilizan los componentes existentes. |
| Pestaña `Fuentes` | `/administracion` (lista blanca, catálogos, migraciones) | Se separa en Configuración (fuentes/catálogos) y enlaces a Administración. |
| Pestaña `Historial` | `/administracion` (migraciones), `Conteos por esquema` | Se convierte en Diagnóstico dentro de Configuración. |

### 3.10 Plan de implementación

**Fase 1 — ahora (sin backend nuevo)**
1. `EtlConfiguracionPage` en `/administracion/etl` con pestañas Fuentes / Catálogos / Diagnóstico / Aplicaciones; enlaces a Administración; sin duplicar tablas.
2. `ProcesarDocumentosPage` en `/entrada/procesar` (10 tarjetas) y `ProcesarDocumentoPage` en `/entrada/procesar/:punto` (formulario + propuesta + destino).
3. `app-etl-procesar-modal` + `app-etl-procesar-form` + `app-etl-propuesta` + `app-etl-destino` + `app-etl-banner` + `app-etl-inventario`.
4. Rutas, navegación, breadcrumb y `?tab=` en Administración.
5. Puntos de entrada «Procesar» en las vistas de entidad.
6. Pruebas: specs de las vistas nuevas y de la navegación.

**Fase 2 — requiere backend/migraciones**
1. `core.fuente_autorizada`, `core.documento_fragmento`, `core.etl_corrida` + endpoints.
2. Motor de extracción (determinista/LLM/OCR) y `POST /api/v1/etl/propuestas` + `POST /api/v1/etl/aplicar` (transacción).
3. Historial de corridas y reejecución versionada.
4. Carga de `legacy.dim_redaccion` como catálogo de plantillas (o mapeo definitivo a `core.documentos`).
5. AUD-01 y auditoría de lecturas/escrituras.

### 3.11 Estado de implementación (2026-12-30)

**Fase 1 implementada:**
- `EtlPage` (`/administracion/etl`) es ahora **Configuración ETL** con pestañas `Fuentes`, `Catálogos`, `Diagnóstico` y `Aplicaciones`; enlaza a `/administracion?tab=lista-blanca`, `?tab=catalogos` y `?tab=migraciones` en lugar de duplicar tablas.
- `ProcesarDocumentosPage` (`/entrada/procesar`) y `ProcesarDocumentoPage` (`/entrada/procesar/:punto`) con los 10 puntos.
- Componentes compartidos: `app-etl-banner`, `app-etl-estado`, `app-etl-inventario`, `app-etl-destino`, `app-etl-propuesta`, `app-etl-procesar-form` y `app-etl-procesar-modal`.
- Entradas «Procesar» en `caso-detalle`, `alerta-panel`, `compromiso-panel`, `reunion-modal`, `documento-panel` y `actor-panel`.
- Navegación: fila «Procesar documentos» en Entrada; «Configuración ETL» en Administración; breadcrumb `procesar` / `etl`; `?tab=` en Administración.
- Pruebas: specs de `etl.page`, `procesar-documentos.page`, `procesar-documento.page`, `etl-procesar-modal` y las vistas de entidad.

**Fase 2 backend (2026-12-30):** tablas y endpoints nuevos creados en la migración 127 (aplicada en Neon), repositorios `etl-fuentes`, `etl-corridas`, `etl-fragmentos` y `extraccion-automatica`. La migración 128 deja `cada_horas = 24` y el grupo clave «Conflictólogos + Directora» (`120363428121514616@g.us`). **Los cron jobs quedan desactivados por ahora** (`vercel.json` con `crons: []`; migración 129 con `activo = false`): la extracción se ejecuta manualmente con «Extraer ahora». Siguen pendientes el motor de extracción (determinista/LLM/OCR), la aplicación de `fragmento`/`plantilla`, la carga de `legacy.dim_redaccion` y AUD-01.

---

## 4. Detalle por punto de aplicación

| Punto | Ruta | Entrada | Destino | Componente/endpoint existente | Estado |
|---|---|---|---|---|---|
| `cronologia` | `/entrada/procesar/cronologia` | Texto de párrafos | `core.caso_cronologia` | `caso-detalle` (cronología), `caso-panel` | existe |
| `riesgo` | `/entrada/procesar/riesgo` | Texto de riesgo/resumen | `core.casos`, `core.caso_factores` | `caso-panel`, `caso-detalle` | existe; `caso_factores` vacía |
| `documento` | `/entrada/procesar/documento` | PDF | `core.documentos` | `documento-panel`, `app-extraccion-ia` | existe |
| `alerta` | `/entrada/procesar/alerta` | Reporte rápido | `core.alertas_tempranas` | `alerta-panel`, `alerta-plantilla` | existe |
| `acta` | `/entrada/procesar/acta` | Acta/ayuda memoria/relatoría | `core.reuniones_dialogo`, `reunion_participantes`, `core.compromisos` | `reunion-modal`, `resultados`, `app-lista-asistencia` | existe |
| `compromiso` | `/entrada/procesar/compromiso` | Compromiso en prosa | `core.compromisos`, `core.hitos_compromiso` | `compromiso-panel`, `app-ia-documento` (sin uso) | existe |
| `actor` | `/entrada/procesar/actor` | Lista de asistencia/padrón | `core.actores` | `app-lista-asistencia`, `app-importar-panel` | existe |
| `matriz` | `/entrada/procesar/matriz` | Excel | `core.compromisos`, `core.hitos_compromiso` | `app-matriz-equipo` (sin uso), `app-importar-panel`, `matriz-conflictividad` | parcial |
| `fragmento` | `/entrada/procesar/fragmento` | Documento largo | `core.documento_fragmento` | `GET/POST /api/v1/etl/fragmentos` | tabla creada en 127; aplicación automática bloqueada (`NO_IMPLEMENTADO`) |
| `plantilla` | `/entrada/procesar/plantilla` | Plantilla | `legacy.dim_redaccion` | `clima-social-plantilla`, `alerta-plantilla` | 51 filas (mapeadas a `core.documentos`); aplicación automática bloqueada (`NO_IMPLEMENTADO`) |

---

## 5. Conexiones a servidores externos

| ID | Servicio | Estado | Qué se intercambia | Variables `.env` | Dónde se usa |
|---|---|---|---|---|---|
| SVC-01 | Medios digitales y portales oficiales (lista blanca) | Dic. (alcance acotado) | Noticias/reportes de la lista blanca | — (RSS/páginas públicas) | Pipeline CT-02 (pendiente) |
| SVC-02 | Gemini / LLM (OpenAI-compatible) | Dic. (acotado) | Propuestas, mediación, mensaje de retorno | `AVISA_IA_API_KEY`, `AVISA_IA_MODELO`, `AVISA_IA_BASE_URL`, `AVISA_IA_PROVEEDOR`, `AVISA_IA_VERSION_MODELO`, `AVISA_IA_DETERMINISTA`, `AVISA_IA_HABILITADA` | `lib/ia/proveedor.ts` |
| SVC-03 | Redes sociales | 2027 | Acciones de OSPA | — | — |
| SVC-04 | Sistema anterior (Sheets + Apps Script) | Dic. (precarga) | Copia de registros | — (datos en `legacy`) | `legacy.*` |
| SVC-05 | Google Drive | Dic. | PDF y borradores | — (sin variables en el código) | Pendiente |
| SVC-06 | Correo institucional (Gmail SMTP) | Dic. | Envíos con enlace | `GMAIL_USER`, `GMAIL_APP_PASSWORD`, `GMAIL_FROM_NAME` | `lib/mail/gmail.ts` |
| SVC-07 | WhatsApp | Dic. (acotado) | Mandatos, alertas, mensajes de campo | `WAHA_URL`, `WAHA_SESSION`, `WAHA_API_KEY` (implementación actual vía WAHA; la ERS cita WhatsApp Cloud API) | `lib/extraccion/config.ts`, `lib/extraccion/waha.ts`, `scripts/extractores_automaticos/whatsapp/wsp.py`, `features/extraccion` |
| SVC-08 | SMS | 2027 | Avisos de crisis | — | — |
| SVC-09 | Identidad institucional | Dic. | Login/SSO | — (pendiente; hoy login DNI+clave) | `layouts/acceso` |
| SVC-10 | Power BI | Dic. | Tableros | — (externo) | — |
| SVC-11 | Mapas base | 2027 | Mosaicos | — (Leaflet/OSM en la SPA) | `features/mapa` |
| SVC-12 | SESIGUE | 2027 | Estados de compromisos | — | — |
| SVC-13 | IMARPE, OEFA, SUNAT, VUCE | 2027 | Contexto | — | — |
| SVC-14 | MEF, MINAM, MINCETUR, MININTER, RREE | 2027 | Compromisos interministeriales | — | — |
| SVC-15 | Transcripción de audio | 2027 | Relatorías | — | — |
| SVC-16 | PIDE-RENIEC | Dic. (si se activa) | Requisitorias/antecedentes | — (sin variables; PII como deuda) | Pendiente |

**Conexiones internas de datos** (no son servicios externos, pero se configuran en `.env`):
- **Neon / PostgreSQL**: `APP_DATABASE_URL` (runtime, rol `avisa_api`), `NEON_OWNER_URL` (migraciones/scripts), `DATABASE_URL` (Postgres local), `APP_DB_POOL_MAX`.
- **Cron**: `CRON_SECRET` para `/api/v1/pesca/sincronizar` y `/api/v1/extraccion/whatsapp/sincronizar`.
- **OCR/extracción**: `AVISA_OCR_ENDPOINT` (`POST {mime, contenidoBase64} → {texto}`), `AVISA_EXTRACCION_URL` (`POST` de imagen/archivo → asistentes).

---

## 6. `.env` unificado

> Copiar a `.env` y reemplazar los valores. `.env` no se versiona. Los secretos se cifran con `APP_CRYPTO_KEY` cuando se guardan en `avisa.extraccion_config` (la BD tiene prioridad sobre el entorno para WAHA/Gmail).

```dotenv
# ── Base de datos ───────────────────────────────────────────────────────────
# Neon: runtime de la API (rol avisa_api, nunca neondb_owner)
APP_DATABASE_URL=postgresql://avisa_api:CAMBIAR@HOST/avisa?sslmode=require
# Neon: migraciones y scripts (rol owner; nunca en runtime)
NEON_OWNER_URL=postgresql://neondb_owner:CAMBIAR@HOST/avisa?sslmode=require
# Postgres local (docker compose)
DATABASE_URL=postgresql://avisa:CAMBIAR@localhost:55433/avisa
POSTGRES_DB=avisa
POSTGRES_USER=avisa
POSTGRES_PASSWORD=CAMBIAR
POSTGRES_PORT=55433
APP_DB_POOL_MAX=8
TZ=America/Lima

# ── Sesión y cifrado ────────────────────────────────────────────────────────
APP_SESSION_SECRET=CAMBIAR-por-64-caracteres-hex
# 32 bytes en base64 (openssl rand -base64 32)
APP_CRYPTO_KEY=CAMBIAR-por-clave-de-32-bytes-en-base64=

# ── Tareas programadas ──────────────────────────────────────────────────────
CRON_SECRET=CAMBIAR-por-64-caracteres-hex

# ── Correo institucional (Gmail SMTP) ───────────────────────────────────────
GMAIL_USER=cuenta@produce.gob.pe
GMAIL_APP_PASSWORD=CAMBIAR-por-contrasena-de-aplicacion
GMAIL_FROM_NAME=AVISA PRODUCE

# ── Gmail API (OAuth2, extracción de correo) ────────────────────────────────
GOOGLE_CLIENT_ID=CAMBIAR.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=CAMBIAR
GOOGLE_REFRESH_TOKEN=CAMBIAR
GOOGLE_USER_ID=me
GOOGLE_REDIRECT_URI=http://localhost:53682/callback

# ── WhatsApp vía WAHA ───────────────────────────────────────────────────────
WAHA_URL=http://localhost:3000/api
WAHA_SESSION=default
WAHA_API_KEY=CAMBIAR

# ── IA opcional (OpenAI-compatible; Gemini si se apunta a su endpoint) ──────
AVISA_IA_API_KEY=
AVISA_IA_MODELO=gpt-4o-mini
AVISA_IA_BASE_URL=https://api.openai.com/v1
AVISA_IA_PROVEEDOR=openai-compatible
AVISA_IA_VERSION_MODELO=
AVISA_IA_DETERMINISTA=0
AVISA_IA_HABILITADA=1

# ── OCR / extracción (opcional) ─────────────────────────────────────────────
AVISA_OCR_ENDPOINT=
AVISA_EXTRACCION_URL=

# ── Local / demo ────────────────────────────────────────────────────────────
API_PORT=8000
UI_PORT=3000
NODE_ENV=development
```

### Notas de las variables

- **`APP_DATABASE_URL` vs `NEON_OWNER_URL`**: la API usa `APP_DATABASE_URL` con el rol `avisa_api` (RLS activa). `NEON_OWNER_URL` solo lo usan los scripts de migración (`scripts/_aplicar_migraciones.mjs`); nunca debe estar en el runtime.
- **`APP_CRYPTO_KEY`**: 32 bytes en base64; cifra PII y secretos de `avisa.extraccion_config`. Sin ella, guardar/leer secretos responde `503 CRYPTO_NO_DISPONIBLE`.
- **`APP_SESSION_SECRET`**: firma HMAC-SHA256 de la cookie de sesión; mínimo 32 caracteres.
- **`CRON_SECRET`**: Vercel Cron lo envía como `Authorization: Bearer $CRON_SECRET` a `/api/v1/pesca/sincronizar` y `/api/v1/extraccion/whatsapp/sincronizar`.
- **`GMAIL_*` vs `GOOGLE_*`**: `GMAIL_USER`/`GMAIL_APP_PASSWORD` son solo para envío SMTP (`lib/mail/gmail.ts`); `GOOGLE_*` es OAuth2 para leer correo (Gmail API). No confundirlos.
- **`WAHA_*`**: implementación actual de WhatsApp (WAHA, HTTP API). La ERS cita WhatsApp Cloud API (Meta Graph API); si se migra, las variables cambiarán.
- **`AVISA_IA_*`**: si `AVISA_IA_API_KEY` está vacía, o `AVISA_IA_DETERMINISTA=1`, o `AVISA_IA_HABILITADA=0`, no se llama a ningún proveedor y se usa el motor determinista local. Para Gemini, apuntar `AVISA_IA_BASE_URL` al endpoint compatible con OpenAI de Gemini y `AVISA_IA_MODELO` al modelo correspondiente.
- **`AVISA_OCR_ENDPOINT`**: `POST { mime, contenidoBase64 } → { texto, modelo? }`. Sin él, la extracción OCR responde `no_disponible`.
- **`AVISA_EXTRACCION_URL`**: adaptador externo para `POST /api/v1/resultados/extraccion` (lista de asistencia). Sin él, responde `disponible: false`.
- **`GOOGLE_REDIRECT_URI`**: solo lo usa el script de autorización OAuth (`scripts/_tmp/oauth_gmail.mjs`), no la API en runtime.
- **`APP_DB_POOL_MAX`**: tamaño máximo del pool de `pg` (por defecto 8).
- **`POSTGRES_*` / `API_PORT` / `UI_PORT` / `NODE_ENV`**: solo para el entorno local/demo.

---

## 7. Recordatorio de claves y conexiones

- **Neon**: `APP_DATABASE_URL` (runtime) y `NEON_OWNER_URL` (migraciones). No intercambiarlas.
- **Seguridad**: `APP_SESSION_SECRET` y `APP_CRYPTO_KEY` son obligatorias para sesión y PII.
- **Cron**: `CRON_SECRET` para la sincronización de pesca mayorista y la extracción automática de WhatsApp.
- **Correo**: `GMAIL_USER` + `GMAIL_APP_PASSWORD` (SMTP) y `GOOGLE_CLIENT_ID` + `GOOGLE_CLIENT_SECRET` + `GOOGLE_REFRESH_TOKEN` (Gmail API) son credenciales distintas.
- **WhatsApp**: `WAHA_URL` + `WAHA_SESSION` + `WAHA_API_KEY`; la BD (`avisa.extraccion_config`) tiene prioridad sobre el `.env`.
- **IA**: `AVISA_IA_API_KEY` es opcional; sin ella todo funciona con el motor determinista.
- **OCR/extracción**: `AVISA_OCR_ENDPOINT` y `AVISA_EXTRACCION_URL` son opcionales; sin ellas las rutas declaran `no_disponible`/`disponible: false`.
- **Pendientes de integración**: PIDE-RENIEC (SVC-16), Google Drive (SVC-05), SESIGUE (SVC-12), mapas (SVC-11), SMS (SVC-08), transcripción (SVC-15), fuentes públicas (SVC-01) y redes sociales (SVC-03) no tienen variables en el código todavía.
