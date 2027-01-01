# Auditoría de legado — «Entrada» (AVISA)

**Fecha:** 2026-12-31
**Alcance:** inventario completo de rutas, botones, endpoints, tablas y librerías del legado «Entrada» (procesamiento documental, extracción, ETL, documentos, compromisos, seguimiento, reuniones, resultados, casos y alertas) para garantizar que ninguna instrucción, funcionalidad ni idea se pierda al reorganizar/desconectar esas piezas.
**Naturaleza:** auditoría **solo lectura** sobre código; el único archivo escrito es este documento.
**Fuentes verificadas (leídas):** `angular/src/app/features/inicio/navegacion.ts`, `angular/src/app/app.routes.ts`, `angular/src/app/features/etl/*`, `angular/src/app/features/extraccion/*`, `angular/src/app/features/documentos/*`, `angular/src/app/features/compromisos/*`, `angular/src/app/features/seguimiento/*`, `angular/src/app/features/reuniones/*`, `angular/src/app/features/resultados/*`, `angular/src/app/features/casos/*`, `angular/src/app/features/alertas/*`, `app/api/v1/etl/**`, `app/api/v1/extraccion/**`, `app/api/v1/documents/**`, `app/api/v1/commitments/ia/**`, `app/api/v1/resultados/**`, `app/api/v1/reuniones/[id]/lista-asistencia/pdf`, `app/api/v1/eventos/asistencia`, `lib/extraccion/*`, `lib/ia/*`, `lib/db/repos/etl-*`, `lib/db/repos/extraccion*`, `lib/db/repos/documents.ts`, `lib/db/repos/resultados.ts`, `scripts/extractores_automaticos/normativas/pipeline.py`, `docs/08_requisitos_avanzado/13_etl_division.md`.

---

## 0. Resumen ejecutivo

El legado «Entrada» está formado por **cuatro bloques que hoy conviven con solapamientos**:

1. **Procesar documentos** (`/entrada/procesar` y `/entrada/procesar/:punto`): 10 puntos de ingesta declarados en `etl.mapeo.ts` (`DESTINOS`), con formulario, propuesta y destino. **El motor no está conectado**: los botones de análisis/aplicación están deshabilitados y las notas declaran el endpoint/tabla ausente. Sí existe la **aplicación** de propuestas vía `POST /api/v1/etl/propuestas/aplicar` (repos `etl-corridas.ts`), que reutiliza los repos canónicos.
2. **Extractores automáticos** (`/entrada/extractores`): WhatsApp (configuración, sincronización manual, corridas, propuestas, aplicar/descartar/editar/revisar) y Normativas FEN (solo lectura de corridas y fuentes RSS; ejecución deshabilitada porque el runner es un script Python).
3. **Extracción de mensajes** (`/entrada/extraccion`): importación de WhatsApp/correo, keywords, configuración de accesos y pestaña «Compromisos desde PDFs» (extracción IA masiva de compromisos/acciones sensibles/multisectoriales).
4. **Flujos de entidad** que ya consumen el legado: caso (`Procesar cronología/riesgo`, `Extraer con IA`), alerta (`Procesar reporte`), compromiso (`Procesar compromiso`), reunión (`Procesar acta`, lista de asistencia), documento (`Procesar documento`, OCR/temas, versiones), actor (`Procesar lista`), resultados (`Nuevo producto`, `Procesar con IA`).

**Conclusión:** hay mucha funcionalidad valiosa y mucha **documentación viva dentro del código** (notas de «lo que falta», mapeos de tablas, validaciones, categorías por defecto, plantillas de prompt, criterios de revisión). Si se borra sin inventariar se pierden contratos y decisiones. La reorganización debe **mover** estas piezas a los destinos del rediseño (entidad mínima/completa/carga masiva, procesador de caso, modal de alerta, acta, modal de compromisos, lista de asistencia, productos IA generativa, repositorio de fuentes, vista unificada extractores+extracción) y **ocultar/desconectar** solo lo que sea realmente redundante o sin backend.

---

## 1. Taxonomía de destinos del rediseño

Para la columna «Destino nuevo» de las tablas se usan estas etiquetas:

| Etiqueta | Significado |
|---|---|
| **Entidad mínima** | Alta/búsqueda rápida de una entidad (modal «buscar o crear»). |
| **Entidad completa** | Ficha/edición completa de una entidad (drawer/página). |
| **Carga masiva de entidad** | Importación/lote de una entidad (matriz, extracción masiva). |
| **Procesador de caso** | Acciones «Procesar» dentro del detalle del caso (`app-etl-procesar-modal`). |
| **Modal de alerta** | `app-alerta-panel` (alta/edición/revisión de alerta). |
| **Acta** | Flujo de acta/ayuda memoria/relatoría (reunión + participantes + compromisos). |
| **Modal de compromisos** | `app-compromiso-panel` / alta de compromiso. |
| **Lista de asistencia** | Carga/extracción/vinculación de asistentes (reunión/resultados). |
| **Productos IA generativa** | `app-producto-modal` con «Procesar con IA» (acta/ayuda memoria/relatoría/reporte). |
| **Repositorio de fuentes** | `core.fuente_autorizada` + `/api/v1/etl/fuentes` (origen, tipo, formatos, estado, autorización). |
| **Vista unificada extractores+extracción** | Fusión de `/entrada/extractores` y `/entrada/extraccion`. |

---

## 2. Inventario de navegación (`navegacion.ts`)

### 2.1 `SECCIONES_LAUNCHER` — sección `entrada`

| Fila | Acción | Ruta / query | Tipo | Descripción (código) | Destino nuevo |
|---|---|---|---|---|---|
| Procesar documentos | Procesar documentos | `/entrada/procesar` | ver | Elegir tipo de documento o texto | Procesador de caso / launcher de procesamiento |
| Procesar documentos | Narración cronológica | `/entrada/procesar/cronologia` | procesar | Convertir narración en hechos fechados | Procesador de caso (`cronologia`) |
| Procesar documentos | Riesgo y resumen | `/entrada/procesar/riesgo` | procesar | Extraer riesgo, factores y resumen | Procesador de caso (`riesgo`) |
| Procesar documentos | Informe u oficio PDF | `/entrada/procesar/documento` | procesar | Procesar PDF y registros derivados | Entidad completa documento / procesador |
| Procesar documentos | Acta / ayuda memoria | `/entrada/procesar/acta` | procesar | Procesar acta, ayuda memoria o relatoría | Acta |
| Procesar documentos | Compromiso en prosa | `/entrada/procesar/compromiso` | procesar | Convertir compromiso en hitos | Modal de compromisos |
| Procesar documentos | Lista de asistencia | `/entrada/procesar/actor` | procesar | Convertir lista/padrón en actores | Lista de asistencia |
| Procesar documentos | Matriz del equipo | `/entrada/procesar/matriz` | procesar | Procesar matriz de acciones e hitos Excel | Carga masiva de entidad |
| Procesar documentos | Documento largo | `/entrada/procesar/fragmento` | procesar | Trocear documento largo en fragmentos | Entidad completa documento (bloqueado) |
| Procesar documentos | Plantillas de redacción | `/entrada/procesar/plantilla` | procesar | Gestionar plantillas de redacción | Administración / catálogo |
| Extractores automáticos | Extractores automáticos | `/entrada/extractores` | ver | Configurar y ejecutar extractores | Vista unificada extractores+extracción |
| Extractores automáticos | WhatsApp | `/entrada/extractores?extractor=whatsapp` | procesar | Configurar extracción automática WhatsApp | Vista unificada extractores+extracción |
| Extractores automáticos | Extraer alertas tempranas de WhatsApp | `/entrada/extractores?extractor=whatsapp&tipo=alertas_tempranas` | procesar | Extraer alertas tempranas de grupos | Vista unificada extractores+extracción |
| Extractores automáticos | Normativas (FEN) | `/entrada/extractores?extractor=normativas` | procesar | Revisar extractor de normativas y emergencias FEN | Repositorio de fuentes |
| Seguimiento de acuerdos | Acción sensible | `/entrada/acciones-sensibles?registrar=accion-sensible` | nuevo | Buscar o crear acción sensible | Entidad mínima |
| Seguimiento de acuerdos | Compromiso PRODUCE | `/entrada/compromisos?registrar=compromiso` | nuevo | Buscar o crear compromiso PRODUCE | Entidad mínima / modal de compromisos |
| Seguimiento de acuerdos | Compromiso multisectorial | `/entrada/compromisos-multisectoriales?registrar=compromiso-multisectorial` | nuevo | Buscar o crear compromiso multisectorial | Entidad mínima |
| Seguimiento de acuerdos | Compromisos | `/entrada/compromisos` | ir | Abrir base completa de compromisos | Entidad completa / listado |
| Seguimiento de acuerdos (bulk) | Extracción masiva · Acciones sensibles | `/entrada/extraccion?tipo=acciones-sensibles` | bulk | Extraer en lote acciones sensibles | Carga masiva de entidad |
| Seguimiento de acuerdos (bulk) | Extracción masiva · Compromisos PRODUCE | `/entrada/extraccion?tipo=compromisos` | bulk | Extraer en lote compromisos PRODUCE | Carga masiva de entidad |
| Seguimiento de acuerdos (bulk) | Extracción masiva · Compromisos multisectoriales | `/entrada/extraccion?tipo=compromisos-multisectoriales` | bulk | Extraer en lote compromisos multisectoriales | Carga masiva de entidad |
| Casos | Caso mínimo | `/repositorios/casos?registrar=caso&modo=minimo` | nuevo | Buscar o crear caso mínimo | Entidad mínima |
| Casos | Caso prioridad | `/repositorios/casos?registrar=caso&modo=prioridad` | nuevo | Crear caso prioridad; cambia estado y abre detalle | Entidad completa |
| Casos | Matriz de casos prioridad | `/repositorios/casos?importar=matriz-prioridad` | bulk | Añadir en lote matriz de casos prioridad | Carga masiva de entidad |
| Casos | Casos (tabla) | `/repositorios/casos?modo=tabla` | ir | Abrir vista de tabla de casos | Entidad completa / listado |
| Reuniones | Reunión | `/repositorios/reuniones?registrar=reunion` | nuevo | Buscar o crear reunión | Entidad mínima |
| Reuniones | Evento | `/repositorios/reuniones?vista=eventos&registrar=evento` | nuevo | Buscar o crear evento | Entidad mínima |
| Reuniones | Espacio de diálogo | `/repositorios/mesas?registrar=mesa` | nuevo | Buscar o crear espacio de diálogo | Entidad mínima |
| Reuniones | Mesa multisectorial | `/repositorios/mesas?registrar=mesa&tipo=multisectorial` | nuevo | Buscar o crear mesa multisectorial | Entidad mínima |
| Reuniones | Reuniones | `/repositorios/reuniones` | ir | Abrir base de reuniones y eventos | Entidad completa / listado |

### 2.2 `SECCIONES_LAUNCHER` — `repositorios` y `productos` (referencia)

| Sección | Fila | Acción | Ruta / query | Destino nuevo |
|---|---|---|---|---|
| Repositorios | Casos | Casos prioridad | `/repositorios/casos?priorizado=true` | Entidad completa |
| Repositorios | Casos | Todos los casos | `/repositorios/casos` | Entidad completa |
| Repositorios | Casos | Demandas sin caso | `/repositorios/casos/sin-caso` | Entidad completa |
| Repositorios | Casos | Analizar casos | `/analisis/casos` | Análisis |
| Repositorios | Alertas tempranas | Base de alertas tempranas | `/repositorios/alertas` | Modal de alerta / listado |
| Repositorios | Reuniones | Locales | `/repositorios/directorio/locales` | Entidad completa |
| Repositorios | Reuniones | Reuniones varias | `/repositorios/reuniones` | Entidad completa |
| Repositorios | Reuniones | Espacios de diálogo | `/repositorios/mesas` | Entidad completa |
| Repositorios | Reuniones | Eventos | `/repositorios/reuniones?vista=eventos` | Entidad completa |
| Repositorios | Reuniones | Mesas multisectoriales | `/repositorios/mesas?tipo=multisectorial` | Entidad completa |
| Repositorios | Reuniones | Analizar reuniones | `/analisis/reuniones` | Análisis |
| Repositorios | Directorios | Actores | `/repositorios/directorio/personas` | Entidad completa |
| Repositorios | Directorios | OSPAS | `/repositorios/directorio/organizaciones?tipo=OSPA` | Entidad completa |
| Repositorios | Directorios | Autoridades y Agentes | `/repositorios/directorio/autoridades` | Entidad completa |
| Repositorios | Directorios | Instituciones | `/repositorios/directorio/instituciones` | Entidad completa |
| Repositorios | Directorios | Analizar actores | `/analisis/actores` | Análisis |
| Repositorios | Documentos | Normativas | `/repositorios/documentos?tipo=normativa` | Entidad completa documento |
| Repositorios | Documentos | Productos del diálogo | `/repositorios/resultados` | Productos IA generativa / listado |
| Repositorios | Documentos | Reportes | `/productos/reportes` | Productos |
| Repositorios | Documentos | Clima Social | `/productos/clima-social` | Productos |
| Repositorios | Documentos | Analizar documentos | `/analisis/documentos` | Análisis |
| Productos | Alertas tempranas | Nueva alerta | `/repositorios/alertas?registrar=alerta` | Modal de alerta |
| Productos | Salidas | Clima Social | `/productos/clima-social` | Productos |
| Productos | Salidas | Reportes | `/productos/reportes` | Productos |
| Productos | Salidas | Exportaciones | `/productos/exportaciones` | Productos |

### 2.3 `ENLACES_TRANSVERSALES`

| Grupo | Etiqueta | Ruta | Nota |
|---|---|---|---|
| MI ESPACIO | Bandeja de trabajo | `/bandeja` | Transversal |
| MI ESPACIO | Archivo | `/archivo` | `soloSiPuedeEliminar` |
| MI ESPACIO | Notificaciones | `/notificaciones` | Transversal |
| AYUDA | Ayuda y criterios | `/ayuda` | Transversal |
| PREFERENCIAS | Preferencias | `/preferencias` | Transversal |
| ADMINISTRACIÓN | Administración | `/administracion` | `soloSiEsAdmin`, `exacto` |
| ADMINISTRACIÓN | Configuración ETL | `/administracion/etl` | `soloSiEsAdmin`; destino de la consola ETL |
| GOBIERNO | Archivo de sugerencias | `/gobierno-sugerencias` | Transversal |

### 2.4 Filtros de búsqueda global (`filtroDeAccion`, `filtroDeRegistro`)

- `filtroDeAccion(accion)`: solo aplica a `tipo === 'nuevo'`; mapea `registrar` → `{ tipo, etiqueta, emoji, rutaCrear, queryParams }`:
  - `caso` → `case`; `alerta` → `alert`; `compromiso` → `commitment`; `compromiso-multisectorial` → `commitment`; `documento` → `document`; `actor` → `actor`; `demanda` → `demanda`; `reunion`/`evento`/`mesa`/`accion-sensible` → `tipo: null`; fallback si la ruta incluye `/alertas` → `alert`.
- `filtroDeRegistro(tipo)`: `caso` → `/repositorios/casos?registrar=caso`; `alerta` → `/repositorios/alertas?registrar=alerta`; `compromiso` → `/entrada/compromisos?registrar=compromiso`; `documento` → `/repositorios/documentos?registrar=documento`; `clima` → `/productos/clima-social?crear=1`; `demanda` → `null`.
- **Idea a preservar:** el contrato de `registrar`/`modo`/`importar`/`vista`/`tipo`/`crear` como query params de deep-link; los redirects de `app.routes.ts` los conservan con `redirigir()`.

---

## 3. Inventario de rutas (`app.routes.ts`)

### 3.1 Entrada

| Ruta | Componente | Datos | Destino nuevo |
|---|---|---|---|
| `entrada` | `ModoPage` | `modo: 'entrada'` | Launcher de modo |
| `entrada/reuniones` | `ReunionesPage` | — | Entidad completa reunión |
| `entrada/reuniones/nueva` | `ModalViewPage` | `entidad: 'reunion'` | Entidad mínima |
| `entrada/documentos` | `DocumentosPage` | — | Entidad completa documento |
| `entrada/documentos/nuevo` | `ModalViewPage` | `entidad: 'documento'` | Entidad mínima |
| `entrada/extraccion` | `ExtraccionPage` | — | Vista unificada extractores+extracción |
| `entrada/extractores` | `ExtractoresPage` | — | Vista unificada extractores+extracción |
| `entrada/procesar` | `ProcesarDocumentosPage` | — | Launcher de procesamiento |
| `entrada/procesar/:punto` | `ProcesarDocumentoPage` | — | Procesador por punto |
| `entrada/acciones-sensibles` | `AccionesSensiblesPage` | — | Entidad completa seguimiento |
| `entrada/compromisos` | `CompromisosPage` | — | Entidad completa / modal de compromisos |
| `entrada/compromisos/propuestas` | `PropuestasCompromisosPage` | — | Carga masiva / revisión de propuestas |
| `entrada/compromisos/nuevo` | `ModalViewPage` | `entidad: 'compromiso'` | Entidad mínima / modal de compromisos |
| `entrada/compromisos-multisectoriales` | `MultisectorialesPage` | — | Entidad completa seguimiento |

### 3.2 Repositorios

| Ruta | Componente | Destino nuevo |
|---|---|---|
| `repositorios/casos/sin-caso` | `DemandasSinCasoPage` | Entidad completa |
| `repositorios/casos/nuevo` | `ModalViewPage` (`caso`) | Entidad mínima |
| `repositorios/casos/demandas/nueva` | `ModalViewPage` (`demanda`) | Entidad mínima |
| `repositorios/casos/eventos/nuevo` | `ModalViewPage` (`evento`) | Entidad mínima |
| `repositorios/eventos` | `EventosPage` | Entidad completa |
| `repositorios/casos/:codigo` | `CasoDetallePage` | Entidad completa / procesador de caso |
| `repositorios/casos` | `CasosPage` | Entidad completa |
| `repositorios/alertas` | `AlertasPage` | Modal de alerta / listado |
| `repositorios/alertas/nueva` | redirect → `productos/alertas/nueva` | Modal de alerta |
| `repositorios/reuniones` | `ReunionesPage` | Entidad completa |
| `repositorios/reuniones/nueva` | `ModalViewPage` (`reunion`) | Entidad mínima |
| `repositorios/mesas` | `MesasPage` | Entidad completa |
| `repositorios/mesas/nueva` | `ModalViewPage` (`mesa`) | Entidad mínima |
| `repositorios/documentos` | `DocumentosPage` | Entidad completa |
| `repositorios/documentos/nuevo` | `ModalViewPage` (`documento`) | Entidad mínima |
| `repositorios/resultados` | `ResultadosPage` | Productos IA generativa / listado |
| `repositorios/resultados/nuevo` | `ModalViewPage` (`producto`) | Productos IA generativa |
| `repositorios/matriz-conflictividad` | `MatrizConflictividadPage` | Carga masiva / entidad completa |
| `repositorios/anexos` | `AnexosPage` | Entidad completa |
| `repositorios/directorio/personas` | `ActoresPage` (`naturalezaFija: 'persona'`) | Entidad completa |
| `repositorios/directorio/actores` | `ActoresPage` | Entidad completa |
| `repositorios/directorio/actores/nuevo` | `ModalViewPage` (`actor-alta`) | Entidad mínima |
| `repositorios/directorio/actores/:id` | `ModalViewPage` (`actor`) | Entidad completa |
| `repositorios/directorio/organizaciones` | `OrganizacionesPage` | Entidad completa |
| `repositorios/directorio/organizaciones/nueva` | `ModalViewPage` (`organizacion`) | Entidad mínima |
| `repositorios/directorio/instituciones` | `InstitucionesPage` | Entidad completa |
| `repositorios/directorio/instituciones/nueva` | `ModalViewPage` (`institucion`) | Entidad mínima |
| `repositorios/directorio/locales` | `LocalesPage` | Entidad completa |
| `repositorios/directorio/locales/nuevo` | `ModalViewPage` (`local`) | Entidad mínima |
| `repositorios/directorio/autoridades` | `AutoridadesPage` | Entidad completa |
| `repositorios/directorio/autoridades/nueva` | `ModalViewPage` (`autoridad`) | Entidad mínima |
| `repositorios/directorio` | `DirectorioPage` | Entidad completa |

### 3.3 Productos

| Ruta | Componente | Destino nuevo |
|---|---|---|
| `productos/clima-social` | `ClimaSocialPage` | Productos |
| `productos/clima-social/nueva` | `ModalViewPage` (`clima`) | Entidad mínima |
| `productos/clima-social/:id` | `ModalViewPage` (`clima`) | Entidad completa |
| `productos/alertas` | redirect → `repositorios/alertas` | Modal de alerta |
| `productos/alertas/nueva` | `ModalViewPage` (`alerta`) | Modal de alerta |
| `productos/reportes` | `ReportesPage` | Productos |
| `productos/exportaciones` | `ExportacionesPage` | Productos |

### 3.4 Redirects de compatibilidad (enlaces históricos)

`mapa`, `dashboard`, `red-radar`, `direccion`, `resumen`, `casos/sin-caso`, `casos/:codigo`, `casos`, `reuniones`, `eventos`, `mesas`, `documentos`, `resultados`, `matriz-conflictividad`, `anexos`, `directorio/personas`, `directorio/actores`, `directorio/organizaciones`, `directorio/instituciones`, `directorio/locales`, `directorio/autoridades`, `directorio`, `alertas`, `clima-social`, `reportes`, `exportaciones`, `compromisos` → `entrada/compromisos`, `acciones-sensibles` → `entrada/acciones-sensibles`, `compromisos-multisectoriales` → `entrada/compromisos-multisectoriales`, `extraccion` → `entrada/extraccion`.

> **Idea a preservar:** `redirigir()` conserva `queryParams` y `fragment`; los deep-links históricos (`?registrar=`, `?abrir=`, `?q=`, `?crear=1`, `?extraccion=`, `?tipo=`, `?modo=`, `?vista=`, `?importar=`) dependen de ello. No eliminar los redirects sin reemplazarlos.

---

## 4. Inventario funcional por módulo (frontend)

### 4.1 ETL / Procesar documentos

| Archivo | Qué hace | Endpoints / tablas | Entradas UI | Destino nuevo |
|---|---|---|---|---|
| `etl.mapeo.ts` | Define `DESTINOS` (10 puntos), `ORIGENES_MATERIAL` (texto/archivo/planilla), `DESTINOS_PRINCIPALES` (caso/alerta/reunión/actor), `TABLAS_POR_DESTINO`, `estadoDestino`, `conteosPorClave`, `rutaProcesar`. | `core.casos`, `core.caso_cronologia`, `core.caso_factores`, `core.documentos`, `core.alertas_tempranas`, `core.reuniones_dialogo`, `core.reunion_participantes`, `core.compromisos`, `core.hitos_compromiso`, `core.actores`, `core.documento_fragmento`, `legacy.dim_redaccion` | — | Inventario compartido del procesador / repositorio de fuentes |
| `etl.procesar.ts` | Metadatos de los 10 puntos (`PUNTOS_PROCESAR`), contexto (`caso/reunion/documento/actor`), notas «lo que falta». | — | — | Procesador de caso / launcher |
| `procesar-documentos.page.ts` | Aterrizaje: 10 tarjetas + inventario «Dónde aplica en AVISA». | `GET /api/v1/etl/resumen` | `/entrada/procesar` | Launcher de procesamiento |
| `procesar-documento.page.ts` | Vista por punto: banner «No hay motor conectado», formulario, propuesta, destino, notas. | `GET /api/v1/etl/resumen` | `/entrada/procesar/:punto` | Procesador por punto |
| `etl-procesar-form.component.ts` | Formulario por punto: texto pegado, archivo PDF/planilla, contexto caso/reunión/documento, «Pegar plantilla», «Abrir importación», «Analizar» (deshabilitado sin motor). | — | Modal/página de procesamiento | Procesador de caso / modal |
| `etl-propuesta.component.ts` | Bloque «2 · Propuesta»: lista vacía, botones Aceptar/Editar/Descartar, «Agregar propuesta a mano» y «Aplicar aceptadas» deshabilitados; declara `POST /api/v1/etl/propuestas` y `POST /api/v1/etl/aplicar` ausentes. | — | Modal/página | Procesador / revisión de propuestas |
| `etl-destino.component.ts` | Bloque «3 · Destino»: campos y tablas destino con conteos reales. | `GET /api/v1/etl/resumen` | Modal/página | Procesador |
| `etl-procesar-modal.component.ts` | Modal canónico (`app-etl-procesar-modal`) con punto + contexto; reutiliza form/propuesta/destino. | `GET /api/v1/etl/resumen` | caso-detalle, alerta-panel, compromiso-panel, reunion-modal, documento-panel, actor-panel | Procesador de caso / modal |
| `etl.page.ts` | Configuración ETL: pestañas Fuentes / Catálogos / Diagnóstico / Aplicaciones. | `GET /api/v1/etl/resumen` | `/administracion/etl` | Configuración ETL / repositorio de fuentes |

**Notas de código que deben preservarse (no borrar):**
- `etl.procesar.ts`: «El motor de extracción no está conectado: no hay endpoint que convierta la narración en filas de `core.caso_cronologia`»; «`core.caso_factores` está vacía»; «`core.documento_fragmento` no existe»; «`legacy.dim_redaccion` tiene 51 filas y no está cargada en core».
- `etl-propuesta.component.ts`: contrato esperado `POST /api/v1/etl/propuestas` y `POST /api/v1/etl/aplicar`.
- `etl.page.html`: banner «No existe tabla de fuentes autorizadas» **está desactualizado** frente a la migración 127 (`core.fuente_autorizada` ya existe y `/api/v1/etl/fuentes` está implementado). Corregir al reorganizar.

### 4.2 Extracción / Extractores automáticos

| Archivo | Qué hace | Endpoints / tablas | Entradas UI | Destino nuevo |
|---|---|---|---|---|
| `extraccion.page.ts/html` | Pestañas «Mensajes (WhatsApp/correo)» y «Compromisos desde PDFs»; estado de accesos; keywords por ámbito; modales de importación y configuración. | `GET/PUT /api/v1/extraccion/config`; `GET/POST/DELETE /api/v1/extraccion/keywords`; `GET /api/v1/extraccion/whatsapp/grupos`; `GET /api/v1/extraccion/whatsapp/mensajes`; `GET /api/v1/extraccion/correo/etiquetas`; `GET /api/v1/extraccion/correo/mensajes`; `POST /api/v1/extraccion/importar`; tablas `avisa.extraccion_config`, `avisa.extraccion_keyword`, `avisa.extraccion_mensaje` | `/entrada/extraccion` | Vista unificada extractores+extracción |
| `extraccion.service.ts` | Cliente HTTP de los endpoints anteriores. | — | — | Vista unificada |
| `extraccion.tipos.ts` | Contratos de config, grupos, mensajes, keywords, importar. | — | — | Vista unificada |
| `extractores.page.ts/html` | Pestañas WhatsApp / Normativas (FEN); configuración de grupos, tipos, palabras clave, emojis, categorías, rango de fechas; «Guardar configuración», «Extraer ahora», «Detener extracción»; historial de corridas; resultados del parseo (aplicar/descartar/eliminar/editar/revisar); fuentes RSS. | `GET/PATCH /api/v1/extraccion/automatica`; `GET /api/v1/extraccion/whatsapp/grupos`; `POST /api/v1/extraccion/whatsapp/sincronizar`; `GET /api/v1/etl/corridas`; `GET /api/v1/etl/propuestas`; `PATCH/DELETE /api/v1/etl/propuestas/:id`; `POST /api/v1/etl/propuestas/aplicar`; `GET /api/v1/etl/fuentes?tipo=rss`; `POST /api/v1/alerts`; tablas `avisa.extraccion_automatica`, `core.etl_corrida`, `core.etl_propuesta`, `core.fuente_autorizada` | `/entrada/extractores` | Vista unificada extractores+extracción / repositorio de fuentes |
| `extractores.service.ts` | Cliente HTTP de los endpoints anteriores. | — | — | Vista unificada |
| `extractores.tipos.ts` | Contratos: `TIPOS_EXTRACCION`, `ConfigAutomatica`, `CorridaEtl`, `PropuestaEtl`, `FuenteAutorizada`, etc. | — | — | Vista unificada |
| `compromisos-pdf.component.ts` | Extracción masiva IA de compromisos/acciones sensibles/multisectoriales desde PDFs o texto pegado; filtros (bloqueantes, inferidas, no parseadas); revisar (navega a alta con `?extraccion=`), descartar; `modo: 'extraer' | 'revisar'`. | `POST/GET/PATCH /api/v1/commitments/ia/extraer-pdf`; tablas `core.etl_corrida`/`core.etl_propuesta` (vía repo IA) | `/entrada/extraccion` (pestaña Compromisos desde PDFs), `/entrada/compromisos/propuestas` | Carga masiva de entidad / modal de compromisos |

**Notas de código que deben preservarse:**
- `extractores.page.ts`: `TIPOS_EXTRACCION` (alertas_tempranas, climas_sociales, compromisos, actas, listas_asistencia, normativas), `CATEGORIAS_POR_DEFECTO` (nombre, tablaDestino, traducción), `TABLAS_DESTINO`, `PUNTOS_ETL`, `RUTA_POR_TIPO`, `validarPropuesta`, `metaDatos`, `detalleDatos`, `regionConocida`, `leerProgreso`, `nuevoCorridaId`.
- `extractores.page.html`: «El runner es el script Python»; «Todavía no hay un endpoint que ejecute el pipeline desde esta vista»; «Fuentes autorizadas (RSS)».
- `extraccion.page.ts`: `clasePdf` (`compromiso`/`accion_sensible`/`multisectorial`), `tipoSolicitado`, `vista` mensajes/compromisos.
- `compromisos-pdf.component.ts`: `CLASES`, `MAX_ARCHIVOS`, `MAX_BYTES`, `cachedTokens`, `revisar()` con `?extraccion=`.

### 4.3 Documentos

| Archivo | Qué hace | Endpoints / tablas | Entradas UI | Destino nuevo |
|---|---|---|---|---|
| `documentos.page.ts/html` | Listado/árbol de documentos, filtros (q, tipo, estado, región, caso), papelera (anulados), alta, panel lateral, anular/restaurar, exportación. | `GET/POST /api/v1/documents`; `GET /api/v1/documents/arbol`; `GET /api/v1/catalogs`; `GET/PATCH/DELETE /api/v1/documents/:id`; `POST /api/v1/documents/:id/restaurar`; tablas `core.documentos`, `core.documento_tipo`, `core.documento_anulacion` | `/repositorios/documentos`, `/entrada/documentos` | Entidad completa documento |
| `documento-panel.component.ts/html` | Ficha/edición de documento; archivo (visor, descargar, subir/reemplazar), versiones, OCR y temas clave, actores vinculados, vínculos a caso/reunión/mesa/compromiso/alerta/demanda. | `GET/POST /api/v1/documents/:id/archivo`; `GET /api/v1/documents/:id/versiones`; `GET /api/v1/documents/:id/versiones/:numero`; `GET/POST /api/v1/documents/:id/extraccion` (`tipo: ocr | temas`); `GET/POST /api/v1/documents/:id/actores`; `PATCH/DELETE /api/v1/documents/:id/actores/:actorUid`; tablas `core.documentos`, `core.documento_version`, `core.documento_extraccion`, `core.documento_actor` | Panel de documentos | Entidad completa documento / procesador |
| `documento.mapeo.ts` | Tipos y mappers (`Documento`, `VersionDocumento`, `ExtraccionDocumento`, `Normativa`, `OtroDocumento`, `AltaDocumento`, `PatchDocumento`). | — | — | Entidad completa |

### 4.4 Compromisos

| Archivo | Qué hace | Endpoints / tablas | Entradas UI | Destino nuevo |
|---|---|---|---|---|
| `compromisos.page.ts` | Listado de compromisos PRODUCE: filtros, calendario, estadísticas, propuestas pendientes, alta, anular, compartir, exportar. | `GET/POST /api/v1/commitments`; `GET /api/v1/commitments/ia/extraer-pdf`; `GET /api/v1/commitments/:id`; `PATCH /api/v1/commitments/:id`; `POST /api/v1/commitments/:id/actualizaciones`; `POST /api/v1/commitments/:id/hitos`; tablas `core.compromisos`, `core.hitos_compromiso`, `core.compromiso_actualizacion` | `/entrada/compromisos` | Entidad completa / modal de compromisos |
| `propuestas-compromisos.page.ts` | Cola de propuestas de compromisos extraídas de PDFs/relatorías; reutiliza `app-compromisos-pdf` en modo `revisar`. | `GET/PATCH /api/v1/commitments/ia/extraer-pdf` | `/entrada/compromisos/propuestas` | Carga masiva / revisión de propuestas |

### 4.5 Seguimiento (acciones sensibles y multisectoriales)

| Archivo | Qué hace | Endpoints / tablas | Entradas UI | Destino nuevo |
|---|---|---|---|---|
| `acciones-sensibles.page.ts` | Listado/detalle/edición de acciones sensibles; IA (extraer-alta, descripción inicial), escalamiento, punto focal, hitos, propuestas, conflictos, clima social, fuentes. | `GET/POST /api/v1/commitments`; `POST /api/v1/commitments/ia/extraer-alta`; `POST /api/v1/commitments/ia/descripcion-inicial`; `POST /api/v1/commitments/:id/actualizaciones`; `POST /api/v1/commitments/:id/hitos`; `GET/POST /api/v1/commitments/:id/propuestas`; `GET/POST /api/v1/commitments/:id/conflictos`; `POST /api/v1/commitments/:id/conflictos/:id/mediacion`; tablas `core.compromisos`, `core.hitos_compromiso`, `core.compromiso_actualizacion`, `core.compromiso_propuesta`, `core.compromiso_conflicto` | `/entrada/acciones-sensibles` | Entidad completa seguimiento |
| `multisectoriales.page.ts` | Igual que acciones sensibles + enlaces externos, consolidación/rechazo de propuestas, conflictos/mediación, enlace público. | Mismos endpoints + `POST /api/v1/commitments/formularios`; `GET/PATCH /api/v1/formularios/compromisos/:token`; tablas `core.compromisos`, `core.compromiso_propuesta`, `core.compromiso_conflicto`, `core.compromiso_formulario` | `/entrada/compromisos-multisectoriales` | Entidad completa seguimiento |

### 4.6 Reuniones

| Archivo | Qué hace | Endpoints / tablas | Entradas UI | Destino nuevo |
|---|---|---|---|---|
| `reuniones.page.ts` | Listado de reuniones y eventos; búsqueda de asistencia por actor; filtros/orden. | `GET /api/v1/reuniones`; `GET /api/v1/eventos`; `GET /api/v1/eventos/asistencia?actor=`; tablas `core.reuniones_dialogo`, `core.eventos`, `core.evento_asistencia` | `/repositorios/reuniones`, `/entrada/reuniones` | Entidad completa reunión |
| `reunion-modal.component.ts/html` | Ficha de reunión: vínculos, locales, caso, participantes, lista de asistencia (PDF/imagen → extracción → verificación), compromisos, programar, iniciar, correos, «Procesar acta». | `GET/POST/PATCH /api/v1/reuniones`; `GET/PUT /api/v1/reuniones/:id/participantes`; `PATCH/DELETE /api/v1/reuniones/:id/participantes/:actorUid`; `POST /api/v1/reuniones/:id/programar`; `POST /api/v1/reuniones/:id/iniciar`; `POST /api/v1/resultados/extraccion`; `POST /api/v1/reuniones/:id/lista-asistencia/pdf`; `POST /api/v1/adjuntos`; `POST /api/v1/mensajes/correo`; tablas `core.reuniones_dialogo`, `core.reunion_participantes`, `core.documentos`, `core.adjuntos` | Modal de reunión | Acta / lista de asistencia / entidad completa |

### 4.7 Resultados

| Archivo | Qué hace | Endpoints / tablas | Entradas UI | Destino nuevo |
|---|---|---|---|---|
| `resultados.page.ts` | Pestañas acta/ayuda_memoria/relatoría/reporte_actividad; listado; «Nuevo producto»; «Tomar foto de la lista de asistencia»; «Cargar lista de asistencia»; flujo de estados. | `GET /api/v1/documents` (tipo producto); `POST/PATCH /api/v1/documents`; `POST /api/v1/resultados/extraccion`; `POST /api/v1/resultados/asistentes`; tablas `core.documentos`, `core.reuniones_dialogo`, `core.reunion_participantes` | `/repositorios/resultados` | Productos IA generativa / lista de asistencia |
| `producto-modal.component.ts/html` | Alta/edición de producto (documento tipo acta/ayuda_memoria/relatoría/reporte_actividad); selector de archivo; botón «Procesar con IA» **placeholder** (no sube nada). | `POST /api/v1/documents`; `PATCH /api/v1/documents/:id`; tablas `core.documentos` | Modal de producto | Productos IA generativa |

### 4.8 Casos

| Archivo | Qué hace | Endpoints / tablas | Entradas UI | Destino nuevo |
|---|---|---|---|---|
| `caso-panel.component.ts/html` | Alta/edición de caso (datos, territorios, actores, demandas). | `POST/PATCH /api/v1/cases`; `GET /api/v1/catalogs`; tablas `core.casos`, `core.caso_actor`, `core.demandas` | Modal de caso | Entidad mínima / completa |
| `extraccion-ia.component.ts` | Drawer «Extraer con IA»: selecciona documentos y tipos (actores, organizaciones, compromisos, hitos, hechos), llama a extracción determinista local, revisa y aplica propuestas. | `POST /api/v1/documents/:id/extraccion-propuestas`; aplica con `POST /api/v1/actors`, `POST /api/v1/commitments`, `POST /api/v1/commitments/:codigo/hitos`, `POST /api/v1/cases/:codigo/events`; tablas `core.documentos`, `core.actores`, `core.compromisos`, `core.hitos_compromiso`, `core.caso_cronologia` | `caso-detalle` | Procesador de caso |
| `caso-detalle.page.ts/html` | Ficha de caso; botones «Procesar cronología» / «Procesar riesgo» (abren `app-etl-procesar-modal`), «Extraer con IA» (abre `app-extraccion-ia`). | `GET /api/v1/cases/:codigo`; `GET /api/v1/alerts/:id`; etc. | `/repositorios/casos/:codigo` | Procesador de caso |

### 4.9 Alertas

| Archivo | Qué hace | Endpoints / tablas | Entradas UI | Destino nuevo |
|---|---|---|---|---|
| `alerta-panel.component.ts/html` | Modal de alerta: alta/edición, hechos, actores, demandas, duplicados, destinatarios, revisiones, especies, derivaciones, «Procesar reporte» (abre `app-etl-procesar-modal` con `alerta`). | `GET/POST/PATCH /api/v1/alerts`; `GET/POST /api/v1/alerts/:id/hechos`; `GET/POST /api/v1/alerts/:id/destinatarios`; `GET/POST /api/v1/alerts/:id/revisiones`; `GET/POST /api/v1/alerts/:id/especies`; `GET/POST /api/v1/alerts/:id/derivaciones`; tablas `core.alertas_tempranas`, `core.alerta_hecho`, `core.alerta_destinatario`, `core.alerta_revision`, `core.alerta_especie`, `core.alerta_derivacion` | `/repositorios/alertas`, `/productos/alertas/nueva` | Modal de alerta |
| `alertas.page.ts` | Listado de alertas, filtros, triaje, anular, archivar, WhatsApp, exportación. | `GET /api/v1/alerts`; `POST /api/v1/alerts`; `PATCH /api/v1/alerts/:id`; `POST /api/v1/alerts/:id/anular`; `POST /api/v1/alerts/:id/archivar`; `POST /api/v1/alerts/:id/triaje`; tablas `core.alertas_tempranas` | `/repositorios/alertas` | Modal de alerta / listado |

---

## 5. Inventario de endpoints backend

### 5.1 ETL (`app/api/v1/etl/**`)

| Endpoint | Método | Qué hace | Tablas | Destino nuevo |
|---|---|---|---|---|
| `/api/v1/etl/fuentes` | GET | Lista fuentes autorizadas (`tipo`, `estado`, `q`). | `core.fuente_autorizada` | Repositorio de fuentes |
| `/api/v1/etl/fuentes` | POST | Crea fuente (solo admin). | `core.fuente_autorizada` | Repositorio de fuentes |
| `/api/v1/etl/fuentes/:id` | PATCH/DELETE | Actualiza/elimina fuente (solo admin). | `core.fuente_autorizada` | Repositorio de fuentes |
| `/api/v1/etl/propuestas` | GET | Lista propuestas (`corridaId`, `corridaPunto`, `estado`, `punto`, paginado). | `core.etl_propuesta` | Revisión de propuestas |
| `/api/v1/etl/propuestas` | POST | Crea propuestas para una corrida. | `core.etl_propuesta`, `core.etl_corrida` | Revisión de propuestas |
| `/api/v1/etl/propuestas/:id` | GET/PATCH/DELETE | Obtiene/actualiza/elimina propuesta. | `core.etl_propuesta` | Revisión de propuestas |
| `/api/v1/etl/propuestas/aplicar` | POST | Aplica propuestas aceptadas a su tabla destino (savepoint por propuesta). | `core.etl_propuesta`, `core.etl_corrida` + tablas destino (`core.caso_cronologia`, `core.casos`, `core.documentos`, `core.alertas_tempranas`, `core.reuniones_dialogo`, `core.compromisos`, `core.hitos_compromiso`, `core.actores`) | Aplicación de propuestas |
| `/api/v1/etl/corridas` | GET/POST | Lista/crea corridas (`punto`, `estado`). | `core.etl_corrida` | Historial de corridas |
| `/api/v1/etl/corridas/:id` | GET/DELETE | Obtiene/elimina corrida (cascada propuestas). | `core.etl_corrida`, `core.etl_propuesta` | Historial de corridas |
| `/api/v1/etl/corridas/:id/cancelar` | POST | Marca corrida en curso como cancelada. | `core.etl_corrida` | Historial de corridas |
| `/api/v1/etl/ejecuciones` | GET | Historial de migraciones aplicadas (`core.migracion_log`). | `core.migracion_log` | Diagnóstico ETL |
| `/api/v1/etl/fragmentos` | GET/POST | Lista/crea fragmentos de documento. | `core.documento_fragmento`, `core.documentos` | Entidad completa documento (bloqueado) |
| `/api/v1/etl/resumen` | GET | Estado real de la ingesta: esquemas, tablas, migraciones, catálogos, fuentes de integración. | `core.etl_conteos()`, `core.migracion_log`, `core.integraciones`, catálogos | Configuración ETL / diagnóstico |

### 5.2 Extracción (`app/api/v1/extraccion/**`)

| Endpoint | Método | Qué hace | Tablas | Destino nuevo |
|---|---|---|---|---|
| `/api/v1/extraccion/automatica` | GET/PATCH | Lee/guarda config de extracción automática (PATCH para roles con `puede_editar`). | `avisa.extraccion_automatica` | Vista unificada extractores+extracción |
| `/api/v1/extraccion/config` | GET/PUT | Lee/guarda accesos WAHA/Gmail (GET público enmascarado; PUT solo admin). | `avisa.extraccion_config` | Vista unificada |
| `/api/v1/extraccion/whatsapp/grupos` | GET | Lista grupos WAHA. | — (WAHA) | Vista unificada |
| `/api/v1/extraccion/whatsapp/mensajes` | GET | Lista mensajes de un grupo. | — (WAHA) | Vista unificada |
| `/api/v1/extraccion/whatsapp/sincronizar` | GET/POST | Sincroniza grupos configurados, importa mensajes y crea propuestas; cron o admin. | `avisa.extraccion_automatica`, `avisa.extraccion_mensaje`, `core.etl_corrida`, `core.etl_propuesta`, `core.fuente_autorizada` | Vista unificada / repositorio de fuentes |
| `/api/v1/extraccion/correo/etiquetas` | GET | Lista etiquetas Gmail. | — (Gmail) | Vista unificada |
| `/api/v1/extraccion/correo/mensajes` | GET | Lista mensajes de correo. | — (Gmail) | Vista unificada |
| `/api/v1/extraccion/keywords` | GET/POST | Lista/crea keywords por ámbito. | `avisa.extraccion_keyword` | Vista unificada |
| `/api/v1/extraccion/keywords/:id` | DELETE | Elimina keyword. | `avisa.extraccion_keyword` | Vista unificada |
| `/api/v1/extraccion/importar` | POST | Importa lote de 1–200 mensajes (dedupe por `(ambito, origen_id)`). | `avisa.extraccion_mensaje` | Vista unificada |
| `/api/v1/extraccion/corridas` | GET | Atajo de `/etl/corridas?punto=whatsapp`. | `core.etl_corrida` | Vista unificada |

### 5.3 Documents (`app/api/v1/documents/**`)

| Endpoint | Método | Qué hace | Tablas | Destino nuevo |
|---|---|---|---|---|
| `/api/v1/documents` | GET/POST | Lista/crea documentos (filtros q, caso, tipo, estado, region, sort; `anulados`). | `core.documentos` | Entidad completa documento |
| `/api/v1/documents/:id` | GET/PATCH/DELETE | Obtiene/actualiza/anula documento. | `core.documentos` | Entidad completa |
| `/api/v1/documents/:id/archivo` | GET/POST | Descarga/sube o reemplaza binario (valida lista blanca, SHA-256, versiona). | `core.documentos`, `core.documento_version` | Entidad completa |
| `/api/v1/documents/:id/versiones` | GET | Lista metadatos de versiones. | `core.documento_version` | Entidad completa |
| `/api/v1/documents/:id/versiones/:numero` | GET | Descarga binario de una versión. | `core.documento_version` | Entidad completa |
| `/api/v1/documents/:id/extraccion` | GET/POST | Lee/ejecuta extracción OCR/temas. | `core.documento_extraccion` | Entidad completa / procesador |
| `/api/v1/documents/:id/extraccion-propuestas` | GET/POST | Propuestas deterministas (actores, organizaciones, compromisos, hitos, hechos) sin escribir. | `core.documentos`, `core.documento_extraccion`, `core.caso_cronologia`, `core.compromisos`, `core.cat_tipos_hecho` | Procesador de caso |
| `/api/v1/documents/:id/actores` | GET/POST | Lista/vincula actores al documento. | `core.documento_actor` | Entidad completa |
| `/api/v1/documents/:id/actores/:actorUid` | PATCH/DELETE | Actualiza/desvincula actor. | `core.documento_actor` | Entidad completa |
| `/api/v1/documents/:id/restaurar` | POST | Restaura documento anulado. | `core.documentos` | Entidad completa |
| `/api/v1/documents/arbol` | GET | Árbol documental (documentos, normativas, otros). | `core.documentos`, normativas | Entidad completa |

### 5.4 Commitments IA (`app/api/v1/commitments/ia/**`)

| Endpoint | Método | Qué hace | Tablas | Destino nuevo |
|---|---|---|---|---|
| `/api/v1/commitments/ia/extraer-alta` | POST | Extracción IA para alta de compromiso/acción sensible/multisectorial (propuestas campo a campo, no escribe canónico). | `core.etl_corrida`/`core.etl_propuesta` (repo IA) | Modal de compromisos / entidad mínima |
| `/api/v1/commitments/ia/extraer-pdf` | POST/GET/PATCH | Extracción masiva desde PDFs/relatorías; lista propuestas; cambia estado (`borrador`/`aprobada`/`rechazada`/`aplicada`). | `core.etl_corrida`/`core.etl_propuesta` (repo IA) | Carga masiva / revisión de propuestas |
| `/api/v1/commitments/ia/descripcion-inicial` | POST | Genera descripción inicial sugerida (determinista/LLM). | — | Modal de compromisos |

### 5.5 Resultados (`app/api/v1/resultados/**`)

| Endpoint | Método | Qué hace | Tablas | Destino nuevo |
|---|---|---|---|---|
| `/api/v1/resultados/extraccion` | POST | Extrae asistentes/cabecera desde foto/PDF de lista de asistencia (hook `AVISA_EXTRACCION_URL`; sin motor devuelve `disponible: false`). | `core.adjuntos`, `core.reuniones_dialogo` | Lista de asistencia |
| `/api/v1/resultados/asistentes` | POST | Vincula asistentes a `core.reunion_participantes` (UPSERT; no crea actores). | `core.reunion_participantes` | Lista de asistencia |
| `/api/v1/resultados/reuniones` | GET | Lista reuniones para elegir a cuál cargar la lista. | `core.reuniones_dialogo`, `core.casos` | Lista de asistencia |

### 5.6 Reuniones / Eventos

| Endpoint | Método | Qué hace | Tablas | Destino nuevo |
|---|---|---|---|---|
| `/api/v1/reuniones/:id/lista-asistencia/pdf` | POST | Registra PDF/imagen de lista en `core.documentos` (`tipo: lista_asistencia`, nivel 2, `origen_dato: WORKFLOW`). | `core.documentos` | Lista de asistencia |
| `/api/v1/eventos/asistencia` | GET | Historial de asistencia de un actor a eventos. | `core.evento_asistencia`, `core.eventos` | Lista de asistencia / entidad completa |
| `/api/v1/reuniones` | GET/POST | Lista/crea reuniones. | `core.reuniones_dialogo` | Entidad completa / mínima |
| `/api/v1/reuniones/:id` | GET/PATCH/DELETE | Obtiene/actualiza/elimina reunión. | `core.reuniones_dialogo` | Entidad completa |
| `/api/v1/reuniones/:id/participantes` | GET/PUT | Lista/reemplaza participantes. | `core.reunion_participantes` | Lista de asistencia |
| `/api/v1/reuniones/:id/participantes/:actorUid` | PATCH/DELETE | Actualiza/elimina participante. | `core.reunion_participantes` | Lista de asistencia |
| `/api/v1/reuniones/:id/programar` | POST/PATCH | Programa fecha/hora/duración. | `core.reuniones_dialogo` | Entidad completa |
| `/api/v1/reuniones/:id/iniciar` | POST | Inicia reunión (enlace Meet). | `core.reuniones_dialogo` | Entidad completa |

---

## 6. Librerías y scripts

### 6.1 `lib/extraccion/*`

| Archivo | Rol | Destino nuevo |
|---|---|---|
| `automatica.ts` | Lógica pura de extracción automática: `TIPOS_EXTRACCION`, `ConfigAutomatica`, `CategoriaExtraccion`, `debeEjecutarAhora`, validaciones. | Vista unificada extractores+extracción |
| `config.ts` | Resolución BD > entorno de accesos WAHA/Gmail, validación, máscaras, sobre público. | Vista unificada |
| `gmail.ts` | Cliente Gmail API (OAuth2 refresh token), etiquetas, mensajes, adjuntos. | Vista unificada |
| `keywords.ts` | Normalización/validación de keywords (misma regla que la SPA). | Vista unificada |
| `waha.ts` | Cliente WAHA (grupos, mensajes, filtros, normalización JID). | Vista unificada |

### 6.2 `lib/ia/*`

| Archivo | Rol | Destino nuevo |
|---|---|---|
| `proveedor.ts` | Hook LLM opcional (OpenRouter/DeepSeek), structured output, prompt caching, uso/costos. | Productos IA generativa / extracción IA |
| `extraccion-compromisos.ts` | Extracción de propuestas de compromisos desde relatorías/documentos (esquema canónico `esquema-compromisos.json`), campos faltantes HITL. | Carga masiva / modal de compromisos |
| `extraccion-alta.ts` | Extracción asistida para alta de las tres clases (acción, título, cadencia, unidad, mesa). | Modal de compromisos / entidad mínima |
| `extraccion-actualizacion.ts` | Motor de propuestas de actualización (determinista + LLM), diff, citas, confianza. | Seguimiento / entidad completa |
| `descripcion-inicial.ts` | Sugerencia de descripción inicial (nunca sobrescribe). | Modal de compromisos |
| `mediacion.ts` | Preparador de mediación para conflictos entre propuestas de áreas. | Seguimiento / conflictos |
| `esquema-compromisos.json` | Esquema canónico compartido con `scripts/fen/extraer_compromisos_llm.py`. | Extracción IA |

### 6.3 `lib/db/repos/*`

| Archivo | Rol | Tablas |
|---|---|---|
| `etl.ts` | `getResumenEtl`, `listarMigraciones`, conteos por esquema. | `core.etl_conteos()`, `core.migracion_log`, `core.integraciones` |
| `etl-fuentes.ts` | CRUD de fuentes autorizadas. | `core.fuente_autorizada` |
| `etl-corridas.ts` | Corridas, propuestas y `aplicarPropuestas` (switch por `punto`: cronologia, riesgo, documento, alerta, acta, compromiso, actor, matriz; `fragmento`/`plantilla` → 501). | `core.etl_corrida`, `core.etl_propuesta` + tablas destino |
| `etl-fragmentos.ts` | Lista/crea fragmentos. | `core.documento_fragmento` |
| `extraccion.ts` | Config, keywords, importación de mensajes, autoridad de extracción. | `avisa.extraccion_config`, `avisa.extraccion_keyword`, `avisa.extraccion_mensaje` |
| `extraccion-automatica.ts` | Config automática, preparación/importación WhatsApp, progreso/cancelación. | `avisa.extraccion_automatica`, `avisa.extraccion_mensaje`, `core.etl_corrida`, `core.etl_propuesta`, `core.fuente_autorizada` |
| `extraccion-propuestas.ts` | Extracción determinista local (actores, organizaciones, compromisos, hitos, hechos) desde texto/OCR/PDF/Office. | `core.documentos`, `core.documento_extraccion`, `core.caso_cronologia`, `core.compromisos`, `core.cat_tipos_hecho` |
| `documents.ts` | CRUD documentos, archivo, versiones, extracciones, actores, árbol. | `core.documentos`, `core.documento_version`, `core.documento_extraccion`, `core.documento_actor` |
| `resultados.ts` | Reuniones para lista de asistencia, vinculación de asistentes, imagen de reunión. | `core.reuniones_dialogo`, `core.reunion_participantes`, `core.adjuntos` |

### 6.4 `scripts/extractores_automaticos/normativas/pipeline.py` — estado actual

**Qué es:** script Python **autónomo** (no conectado a la API ni a Postgres) que:
1. Adquiere documentos con cascada `scrape_elperuano_api` → `scrape_elperuano_playwright` → `scrape_gobpe_pcm_fallback` (`scrapers.py`).
2. Filtra normativas FEN/desastres (`metadata_parser.is_fen_or_disaster_dee`).
3. Extrae metadatos (`parse_norma_metadata`) y distritos (`territorial_extractors.extract_distritos_cascade`), con rescate de PDF en Gob.pe.
4. Control de calidad: discrepancias de conteo, OCR, 0 distritos → `requiere_revision` + cuarentena HTML en `raw_cache/`.
5. Persiste en **SQLite** (`dee_fen.sqlite`: tablas `normas`, `distritos_emergencia`, vista `v_distritos_vigentes`).
6. Exporta **CSV** (`normas_dee_fen.csv`, `distritos_dee_fen.csv`).
7. Tiene módulos auxiliares: `quality_stage.py`, `normalize_stage.py`, `persist_stage.py`, `staged_run.py`, `reconcile_excel.py`, `excel_audit.py`, `matriz_vigentes.py`, `tema_emergencia.py`, `toponym_matcher.py`, `models.py`, `config.py`, `requirements.txt` (httpx, bs4, lxml, pdfplumber, pypdfium2, pytesseract, tenacity; Playwright opcional).

**Estado en la UI:** `/entrada/extractores` pestaña «Normativas (FEN)» muestra «Runner Python», «Todavía no hay un endpoint que ejecute el pipeline desde esta vista», «Ejecutar ahora» **deshabilitado** («Falta el endpoint para ejecutar el pipeline de normativas; use el script Python»), última corrida desde `/api/v1/etl/corridas?punto=normativas` y fuentes RSS desde `/api/v1/etl/fuentes?tipo=rss`.

**Cómo debe integrarse al repositorio de fuentes:**
1. **Registrar las fuentes** en `core.fuente_autorizada` (vía `POST /api/v1/etl/fuentes`, solo admin): una fila por origen (`El Peruano API`, `El Peruano Playwright`, `Gob.pe PCM`, y los RSS que ya se listan con `tipo: 'rss'`), con `tipo` (`rss`/`normativa`/`scraper`), `formatos` (`html`, `pdf`, `csv`), `estado` (`activa`/`pausada`).
2. **Exponer el pipeline como ejecutor**: añadir un endpoint (p. ej. `POST /api/v1/etl/fuentes/:id/ejecutar` o `POST /api/v1/etl/normativas/ejecutar`) que cree una `core.etl_corrida` con `punto = 'normativas'`, ejecute el pipeline (como job/worker o invocación controlada) y escriba propuestas en `core.etl_propuesta` con `tablaDestino` `core.documentos` (normativa) y/o una tabla de distritos de emergencia, para revisión y aplicación con `POST /api/v1/etl/propuestas/aplicar`.
3. **Sustituir SQLite/CSV por Postgres/Neon** (o un esquema `staging`/`legacy` intermedio) y conservar la lógica de `scrapers.py`, `metadata_parser.py`, `territorial_extractors.py`, `quality_stage.py`, `toponym_matcher.py` como motor de extracción.
4. **Actualizar la UI**: la pestaña «Normativas (FEN)» debe leer las fuentes de `/api/v1/etl/fuentes` (no solo `tipo=rss`), mostrar el estado de cada fuente y habilitar «Ejecutar ahora» cuando exista el endpoint; el historial de corridas ya usa `/api/v1/etl/corridas?punto=normativas`.
5. **Registrar la última ejecución** en `core.fuente_autorizada.ultima_ejecucion` y en `core.etl_corrida`.
6. **No perder** el control de calidad (`requiere_revision`, `motivo_revision`, cuarentena) ni la reconciliación Excel (`reconcile_excel.py`, `excel_audit.py`): deben viajar como metadatos de la propuesta o como columnas de la tabla destino.

---

## 7. Tabla de mapeo legacy → destino nuevo

| # | Legacy (ruta / endpoint / botón) | Qué hace | Tablas | Entrada UI | Destino nuevo |
|---|---|---|---|---|---|
| 1 | `/entrada/procesar` | Launcher de 10 puntos de procesamiento | — | Launcher Entrada | Launcher de procesamiento |
| 2 | `/entrada/procesar/:punto` (10) | Formulario + propuesta + destino por punto | según punto | Launcher / modal | Procesador de caso / por punto |
| 3 | `app-etl-procesar-modal` | Procesamiento rápido desde entidad | según punto | caso/alerta/compromiso/reunión/documento/actor | Procesador de caso / modal |
| 4 | `POST /api/v1/etl/propuestas/aplicar` | Aplica propuestas a tablas canónicas | `core.etl_propuesta` + destino | Extractores / ETL | Aplicación de propuestas |
| 5 | `GET/POST/PATCH/DELETE /api/v1/etl/fuentes` | CRUD fuentes autorizadas | `core.fuente_autorizada` | Configuración ETL / Normativas | Repositorio de fuentes |
| 6 | `GET/POST /api/v1/etl/corridas`, `/:id`, `/:id/cancelar` | Historial/cancelación de corridas | `core.etl_corrida` | Extractores / ETL | Historial de corridas |
| 7 | `GET/POST /api/v1/etl/propuestas`, `/:id` | Revisión de propuestas | `core.etl_propuesta` | Extractores / ETL | Revisión de propuestas |
| 8 | `GET/POST /api/v1/etl/fragmentos` | Fragmentos de documento | `core.documento_fragmento` | Procesar `fragmento` | Entidad completa documento (bloqueado) |
| 9 | `GET /api/v1/etl/resumen` | Diagnóstico de ingesta | `core.etl_conteos()`, `core.migracion_log`, `core.integraciones` | Configuración ETL / Procesar | Configuración ETL |
| 10 | `/entrada/extractores` (WhatsApp) | Config + sincronizar + corridas + propuestas | `avisa.extraccion_automatica`, `core.etl_corrida`, `core.etl_propuesta` | Launcher Entrada | Vista unificada extractores+extracción |
| 11 | `/entrada/extractores` (Normativas FEN) | Revisión de corridas/fuentes; ejecución deshabilitada | `core.etl_corrida`, `core.fuente_autorizada` | Launcher Entrada | Repositorio de fuentes |
| 12 | `/entrada/extraccion` (Mensajes) | Importar WhatsApp/correo, keywords, config | `avisa.extraccion_config`, `avisa.extraccion_keyword`, `avisa.extraccion_mensaje` | Launcher Entrada | Vista unificada extractores+extracción |
| 13 | `/entrada/extraccion` (Compromisos desde PDFs) | Extracción IA masiva de compromisos/acciones/multi | `core.etl_corrida`/`core.etl_propuesta` (IA) | Launcher Entrada / bulk | Carga masiva / modal de compromisos |
| 14 | `/entrada/compromisos/propuestas` | Cola de propuestas de compromisos | `core.etl_corrida`/`core.etl_propuesta` (IA) | Launcher Entrada | Carga masiva / revisión |
| 15 | `/entrada/compromisos` (+ `?registrar=compromiso`) | Listado/alta de compromisos PRODUCE | `core.compromisos`, `core.hitos_compromiso` | Launcher Entrada | Entidad completa / modal de compromisos |
| 16 | `/entrada/acciones-sensibles` | Listado/alta/edición de acciones sensibles | `core.compromisos`, `core.hitos_compromiso`, `core.compromiso_actualizacion` | Launcher Entrada | Entidad completa seguimiento |
| 17 | `/entrada/compromisos-multisectoriales` | Listado/alta/edición multisectorial | `core.compromisos`, `core.compromiso_propuesta`, `core.compromiso_conflicto` | Launcher Entrada | Entidad completa seguimiento |
| 18 | `/repositorios/documentos` (+ panel) | Listado/árbol/ficha/archivo/versiones/OCR/temas | `core.documentos`, `core.documento_version`, `core.documento_extraccion`, `core.documento_actor` | Repositorios / Entrada | Entidad completa documento |
| 19 | `/repositorios/resultados` (+ `producto-modal`) | Productos del diálogo; «Procesar con IA» placeholder | `core.documentos` | Repositorios / Productos | Productos IA generativa |
| 20 | `/repositorios/reuniones` (+ `reunion-modal`) | Reuniones/eventos; lista de asistencia; «Procesar acta» | `core.reuniones_dialogo`, `core.reunion_participantes`, `core.documentos` | Repositorios / Entrada | Acta / lista de asistencia / entidad completa |
| 21 | `/repositorios/alertas` (+ `alerta-panel`) | Alertas; «Procesar reporte» | `core.alertas_tempranas` + subrecursos | Repositorios / Productos | Modal de alerta |
| 22 | `/repositorios/casos/:codigo` (+ `caso-detalle`) | Caso; «Procesar cronología/riesgo»; «Extraer con IA» | `core.casos`, `core.caso_cronologia`, `core.documentos` | Repositorios | Procesador de caso |
| 23 | `app-extraccion-ia` | Extracción determinista local y aplicación de propuestas | `core.documentos`, `core.actores`, `core.compromisos`, `core.hitos_compromiso`, `core.caso_cronologia` | caso-detalle | Procesador de caso |
| 24 | `POST /api/v1/resultados/extraccion` | Extrae asistentes/cabecera de lista (hook OCR) | `core.adjuntos`, `core.reuniones_dialogo` | reunion-modal / resultados | Lista de asistencia |
| 25 | `POST /api/v1/resultados/asistentes` | Vincula asistentes a la reunión | `core.reunion_participantes` | reunion-modal / resultados | Lista de asistencia |
| 26 | `POST /api/v1/reuniones/:id/lista-asistencia/pdf` | Registra PDF/imagen de lista como documento | `core.documentos` | reunion-modal | Lista de asistencia |
| 27 | `GET /api/v1/eventos/asistencia` | Historial de asistencia de un actor | `core.evento_asistencia` | reuniones.page | Lista de asistencia |
| 28 | `POST /api/v1/commitments/ia/extraer-alta` | Extracción IA para alta de las tres clases | repo IA | acciones-sensibles / multisectoriales | Modal de compromisos / entidad mínima |
| 29 | `POST/GET/PATCH /api/v1/commitments/ia/extraer-pdf` | Extracción masiva IA desde PDFs | repo IA | extraccion / propuestas | Carga masiva / revisión |
| 30 | `POST /api/v1/commitments/ia/descripcion-inicial` | Sugerencia de descripción inicial | — | acciones-sensibles / multisectoriales | Modal de compromisos |
| 31 | `POST /api/v1/documents/:id/extraccion-propuestas` | Propuestas deterministas desde documento | `core.documentos`, `core.documento_extraccion` | extraccion-ia | Procesador de caso |
| 32 | `POST /api/v1/documents/:id/extraccion` | OCR/temas | `core.documento_extraccion` | documento-panel | Entidad completa documento |
| 33 | `GET/POST /api/v1/documents/:id/archivo`, versiones | Archivo y versiones | `core.documentos`, `core.documento_version` | documento-panel | Entidad completa documento |
| 34 | `GET/POST /api/v1/extraccion/*` | Config, keywords, importar, grupos, mensajes | `avisa.extraccion_*` | extraccion.page | Vista unificada extractores+extracción |
| 35 | `GET/PATCH /api/v1/extraccion/automatica` | Config extracción automática | `avisa.extraccion_automatica` | extractores.page | Vista unificada |
| 36 | `POST /api/v1/extraccion/whatsapp/sincronizar` | Sincroniza WhatsApp y crea propuestas | `avisa.extraccion_*`, `core.etl_*` | extractores.page | Vista unificada |
| 37 | `scripts/.../normativas/pipeline.py` | Pipeline FEN (SQLite/CSV) | SQLite/CSV (no Postgres) | extractores.page (solo lectura) | Repositorio de fuentes |

---

## 8. Funcionalidades que deben preservarse

1. **Los 10 puntos de procesamiento** y su mapeo a tablas destino (`DESTINOS`, `TABLAS_POR_DESTINO`, `ORIGENES_MATERIAL`, `DESTINOS_PRINCIPALES`), incluidas las notas de «lo que falta» y el estado real de cada tabla.
2. **Aplicación de propuestas** (`POST /api/v1/etl/propuestas/aplicar`) con savepoint por propuesta y switch por `punto` (cronologia, riesgo, documento, alerta, acta, compromiso, actor, matriz); `fragmento`/`plantilla` bloqueados con 501.
3. **Revisión de propuestas** (aceptar/descartar/editar/eliminar/aplicar; filtros por estado, punto, corrida; paginación).
4. **Historial de corridas** y cancelación (`/etl/corridas`, `/:id`, `/:id/cancelar`), con progreso en `payloadJson.progreso`.
5. **Configuración de extracción automática** (grupos, tipos, palabras clave, emojis, categorías con `tablaDestino` y `traduccion`, rango de fechas) y **sincronización manual** de WhatsApp con polling de progreso y cancelación.
6. **Extracción de mensajes** (WhatsApp/correo): configuración de accesos (WAHA/Gmail), listado de grupos/etiquetas/mensajes, importación con deduplicación, keywords por ámbito.
7. **Extracción masiva IA de compromisos/acciones sensibles/multisectoriales** desde PDFs/texto, con clases, filtros de bloqueantes/inferidas/no parseadas, revisión y descarte, y navegación al alta con `?extraccion=`.
8. **Documentos**: listado/árbol, filtros, papelera (anulados/restaurar), archivo binario con versiones y SHA-256, OCR/temas, actores vinculados, vínculos a entidades.
9. **Reuniones**: ficha, participantes, lista de asistencia (PDF/imagen → extracción → verificación → vinculación), registro del PDF como documento `lista_asistencia` (nivel 2), programar/iniciar, correos, «Procesar acta».
10. **Resultados/productos**: alta/edición de acta/ayuda memoria/relatoría/reporte de actividad como `core.documentos`, flujo de estados, «Tomar foto de la lista de asistencia».
11. **Casos**: «Procesar cronología/riesgo» (modal ETL), «Extraer con IA» (propuestas deterministas y aplicación a actores/compromisos/hitos/hechos).
12. **Alertas**: modal completo (alta/edición, hechos, actores, demandas, duplicados, destinatarios, revisiones, especies, derivaciones), «Procesar reporte».
13. **Seguimiento**: acciones sensibles y multisectoriales con IA (extraer-alta, descripción inicial), actualizaciones, hitos, propuestas, conflictos/mediación, clima social, fuentes.
14. **Repositorio de fuentes** (`core.fuente_autorizada` + `/api/v1/etl/fuentes`) y su uso por WhatsApp y Normativas.
15. **Deep-links y redirects** que conservan query params y fragmento.
16. **Permisos**: `puedeEditar`, `puedeEliminar`, `esAdmin`, `puedeExtraer`, `puedeGenerarPropuestaIA`, `puedeAplicarPropuestaIA`.

---

## 9. Endpoints que pueden desconectarse/ocultarse

> Criterio: solo si son redundantes, están duplicados por otro endpoint o no tienen backend real. **No** desconectar sin reemplazo funcional.

| Endpoint / pieza | Motivo | Acción sugerida |
|---|---|---|
| `GET /api/v1/extraccion/corridas` | Es un atajo de `/api/v1/etl/corridas?punto=whatsapp`. | Mantener por compatibilidad o redirigir en la vista unificada. |
| `GET /api/v1/etl/ejecuciones` | Solo lee `core.migracion_log`; el diagnóstico ya vive en Administración. | Mantener como enlace a `/administracion?tab=migraciones`; no duplicar UI. |
| Botones «Editar»/«Suspender» de `core.integraciones` en `etl.page.html` | Deshabilitados, sin endpoint. | Ocultar o dejar deshabilitados con motivo; no simular. |
| Botón «Agregar fuente» en `etl.page.html` | Deshabilitado y con banner obsoleto («No existe tabla de fuentes autorizadas»). | **Reconectar** a `POST /api/v1/etl/fuentes` (ya existe) o corregir el banner. |
| Botón «Ejecutar ahora» de Normativas en `extractores.page.html` | Deshabilitado, sin endpoint de ejecución. | Mantener deshabilitado hasta crear el ejecutor; no borrar la idea. |
| «Agregar propuesta a mano» / «Aplicar aceptadas» en `etl-propuesta.component.ts` | Deshabilitados; declaran endpoints ausentes (`POST /api/v1/etl/propuestas`, `POST /api/v1/etl/aplicar`). | Mantener el contrato; conectar cuando exista motor. |
| `POST /api/v1/etl/fragmentos` / `GET` | Existe tabla `core.documento_fragmento` (migración 127) pero la aplicación automática está bloqueada (501). | Mantener endpoints; ocultar la acción de aplicar en UI hasta implementar. |
| `POST /api/v1/etl/propuestas/aplicar` para `fragmento`/`plantilla` | Responden 501 `NO_IMPLEMENTADO`. | Mantener el error honesto; no simular. |
| `POST /api/v1/extraccion/whatsapp/sincronizar` vía cron | Cron desactivado (`vercel.json` con `crons: []`, migración 129 `activo = false`). | Mantener el endpoint (manual admin); no reactivar cron sin decisión. |
| `producto-modal` «Procesar con IA» | Placeholder que no sube nada. | Mantener el botón como preparación o deshabilitarlo con motivo; no borrar la idea de productos IA generativa. |
| `GET /api/v1/etl/resumen` | Es diagnóstico; no es un endpoint de escritura. | Mantener; es la fuente de conteos reales. |

---

## 10. Ideas/instrucciones que se perderían si se borra sin inventariar

1. **Contrato de los 10 puntos** (`etl.mapeo.ts`): entrada, produce, destino (campos exactos), tablas que deciden el estado, `parcial` para `matriz`. Sin esto se pierde el mapa de qué tabla toca cada punto.
2. **Notas de «lo que falta»** (`etl.procesar.ts`): qué endpoint/tabla falta por punto (`core.caso_cronologia`, `core.caso_factores`, `core.documento_fragmento`, `legacy.dim_redaccion`), y que `core.caso_factores` está vacía.
3. **Contratos de endpoints ausentes**: `POST /api/v1/etl/propuestas`, `POST /api/v1/etl/aplicar` (declarados en `etl-propuesta.component.ts`).
4. **Categorías por defecto de extracción** (`CATEGORIAS_POR_DEFECTO` en `extractores.page.ts`): nombre, `tablaDestino`, `traduccion` por tipo (alertas_tempranas, climas_sociales, compromisos, actas, listas_asistencia, normativas).
5. **Reglas de validación de propuestas** (`validarPropuesta`, `metaDatos`, `detalleDatos`, `regionConocida`) y de keywords (`normalizarTermino`, `validarTermino`, `validarAmbito`).
6. **Clases y filtros de compromisos PDF** (`CLASES`, `MAX_ARCHIVOS`, `MAX_BYTES`, filtros bloqueantes/inferidas/no parseadas, `cachedTokens`).
7. **Flujo de lista de asistencia**: extracción con hook `AVISA_EXTRACCION_URL`, `disponible: false` sin motor, cabecera (título/fecha/lugar/región/caso), verificación de duplicados, registro como documento `lista_asistencia` nivel 2, `origen_dato: WORKFLOW`.
8. **Flujo de «Extraer con IA» del caso**: extracción determinista local, tipos (actores, organizaciones, compromisos, hitos, hechos), aplicación a endpoints canónicos, limitación de hitos sin compromiso.
9. **Notas de honestidad del motor**: «No hay motor conectado», «No se simula ningún análisis», «Sin motor de OCR configurado no se inventan nombres», «La extracción con IA todavía no está disponible» (producto-modal).
10. **Estado del pipeline de normativas**: cascada El Peruano API → Playwright → Gob.pe PCM, filtro FEN/desastre, extracción de distritos, control de calidad (`requiere_revision`, `motivo_revision`, cuarentena), SQLite/CSV, reconciliación Excel.
11. **Reglas de negocio de seguimiento**: cadencia días/meses, madurez probatoria, clima social, estados de seguimiento, hitos, propuestas/conflictos/mediación, enlaces públicos.
12. **Permisos y roles**: `puedeExtraer`, `puedeGenerarPropuestaIA`, `puedeAplicarPropuestaIA`, `esAdmin`, `puedeEditar`, `puedeEliminar`.
13. **Mapeo de la consola ETL** (`13_etl_division.md`): separación configuración/diagnóstico/procesamiento, duplicaciones a eliminar, Fase 2 pendiente (motor, `fragmento`/`plantilla`, `legacy.dim_redaccion`, AUD-01).
14. **Deep-links**: `?registrar=`, `?modo=`, `?importar=`, `?vista=`, `?tipo=`, `?extraccion=`, `?crear=1`, `?abrir=`, `?q=`.
15. **Banner obsoleto** de `etl.page.html` («No existe tabla de fuentes autorizadas») frente a la migración 127: si se copia sin revisar, se propaga una afirmación falsa.

---

## 11. Checklist de verificación

### Navegación y rutas
- [ ] Las 10 acciones de «Procesar documentos» tienen destino en el nuevo diseño.
- [ ] Las 4 acciones de «Extractores automáticos» (incluido `?extractor=whatsapp&tipo=alertas_tempranas` y `?extractor=normativas`) tienen destino.
- [ ] Las 4 acciones de «Seguimiento de acuerdos» + 3 bulk tienen destino.
- [ ] Las 4 acciones de «Casos» y 5 de «Reuniones» tienen destino.
- [ ] `ENLACES_TRANSVERSALES` (incluido «Configuración ETL») se conserva.
- [ ] `filtroDeAccion` y `filtroDeRegistro` mantienen sus tipos/etiquetas/emojis.
- [ ] Todos los redirects de `app.routes.ts` conservan query params y fragmento.
- [ ] Las rutas `entrada/reuniones`, `entrada/documentos`, `entrada/extraccion`, `entrada/extractores`, `entrada/procesar*`, `entrada/acciones-sensibles`, `entrada/compromisos*` tienen decisión (mover/redirigir/ocultar).

### ETL / Procesar
- [ ] `DESTINOS` (10), `TABLAS_POR_DESTINO`, `ORIGENES_MATERIAL`, `DESTINOS_PRINCIPALES` migrados.
- [ ] Notas «lo que falta» por punto conservadas.
- [ ] `app-etl-procesar-modal` sigue disponible desde caso/alerta/compromiso/reunión/documento/actor.
- [ ] `POST /api/v1/etl/propuestas/aplicar` sigue funcionando para los 8 puntos implementados.
- [ ] `fragmento`/`plantilla` siguen bloqueados con 501 y mensaje honesto.
- [ ] `GET /api/v1/etl/resumen` sigue alimentando conteos reales.

### Extracción / Extractores
- [ ] Configuración automática (grupos, tipos, palabras clave, emojis, categorías, rango) migrada.
- [ ] «Extraer ahora» / «Detener extracción» y polling de progreso conservados.
- [ ] Historial de corridas y resultados del parseo (aplicar/descartar/eliminar/editar/revisar) conservados.
- [ ] Importación WhatsApp/correo, keywords y configuración de accesos conservados.
- [ ] Pestaña «Compromisos desde PDFs» y `/entrada/compromisos/propuestas` conservados.
- [ ] `POST /api/v1/commitments/ia/extraer-pdf` (POST/GET/PATCH) conservado.
- [ ] Vista unificada extractores+extracción definida (sin duplicar endpoints).

### Documentos / Resultados / Reuniones
- [ ] Listado/árbol, papelera, archivo, versiones, OCR/temas, actores vinculados conservados.
- [ ] `producto-modal` y «Procesar con IA» (placeholder) conservados como idea de productos IA generativa.
- [ ] Lista de asistencia: extracción, verificación, vinculación, registro como documento `lista_asistencia` nivel 2.
- [ ] «Procesar acta» desde reunión conservado.
- [ ] `GET /api/v1/eventos/asistencia` conservado.

### Casos / Alertas / Seguimiento
- [ ] «Procesar cronología/riesgo» y «Extraer con IA» conservados en caso.
- [ ] Modal de alerta completo y «Procesar reporte» conservados.
- [ ] Acciones sensibles y multisectoriales: IA, actualizaciones, hitos, propuestas, conflictos/mediación, clima social, fuentes.
- [ ] `POST /api/v1/commitments/ia/extraer-alta` y `descripcion-inicial` conservados.

### Fuentes / Normativas
- [ ] `core.fuente_autorizada` y `/api/v1/etl/fuentes` usados por la UI.
- [ ] Banner obsoleto «No existe tabla de fuentes autorizadas» corregido.
- [ ] Fuentes de normativas registradas (El Peruano API, Playwright, Gob.pe PCM, RSS).
- [ ] Endpoint de ejecución del pipeline de normativas creado (o decisión explícita de mantenerlo como script).
- [ ] `core.etl_corrida` (`punto = 'normativas'`) y `core.etl_propuesta` usados por el pipeline.
- [ ] Control de calidad (`requiere_revision`, `motivo_revision`, cuarentena) y reconciliación Excel preservados.
- [ ] SQLite/CSV reemplazados por Postgres/Neon o staging documentado.

### Seguridad / permisos / honestidad
- [ ] `puedeEditar`, `puedeEliminar`, `esAdmin`, `puedeExtraer`, `puedeGenerarPropuestaIA`, `puedeAplicarPropuestaIA` respetados.
- [ ] Ningún botón simula un motor inexistente; los deshabilitados llevan `title` con el motivo.
- [ ] No se exponen secretos (WAHA/Gmail) en respuestas públicas.
- [ ] Endpoints de escritura de fuentes/config restringidos a admin.

---

## 12. Top 10 items de legado en riesgo

1. **`DESTINOS` y notas de «lo que falta»** (`etl.mapeo.ts`, `etl.procesar.ts`): mapa completo de los 10 puntos y de las tablas/endpoints ausentes. Si se borra, se pierde el contrato de qué tabla toca cada punto.
2. **`POST /api/v1/etl/propuestas/aplicar`** (`lib/db/repos/etl-corridas.ts`): única aplicación real de propuestas a tablas canónicas (8 puntos, savepoint por propuesta). No debe quedar huérfano.
3. **Pipeline de normativas** (`scripts/extractores_automaticos/normativas/pipeline.py` + módulos): lógica FEN/desastre, cascada de scrapers, extracción de distritos, control de calidad y reconciliación Excel; hoy aislado en SQLite/CSV y sin endpoint.
4. **Configuración y sincronización de extracción automática de WhatsApp** (`extractores.page.ts`, `extraccion-automatica.ts`, `whatsapp/sincronizar`): categorías por defecto, palabras clave/emojis, progreso/cancelación, corridas y propuestas.
5. **Extracción masiva IA de compromisos/acciones/multisectorial** (`compromisos-pdf.component.ts`, `commitments/ia/extraer-pdf`): clases, filtros de revisión, `?extraccion=`, estados de propuesta.
6. **Lista de asistencia** (`reunion-modal`, `resultados/extraccion`, `resultados/asistentes`, `reuniones/:id/lista-asistencia/pdf`): extracción con hook OCR, verificación de duplicados, registro como documento nivel 2.
7. **«Extraer con IA» del caso** (`extraccion-ia.component.ts`, `documents/:id/extraccion-propuestas`): extracción determinista local y aplicación a actores/compromisos/hitos/hechos.
8. **Modal de alerta completo** (`alerta-panel.component.ts/html`): hechos, actores, demandas, duplicados, destinatarios, revisiones, especies, derivaciones y «Procesar reporte».
9. **Productos IA generativa** (`producto-modal.component.ts`, `resultados.page.ts`): alta/edición de acta/ayuda memoria/relatoría/reporte y el hueco declarado «Procesar con IA».
10. **Repositorio de fuentes** (`core.fuente_autorizada`, `/api/v1/etl/fuentes`, `etl.page.html`): ya existe backend, pero la UI muestra un banner obsoleto y no lo usa; el extractor de normativas debe converger aquí.

---

*Fin de la auditoría. No se modificó código; solo se creó este documento.*

---

## 13. Advertencia: endpoints sin referencia en la UI (2026-12-31)

Auditoría automática de las 238 rutas de `app/api/v1` contra `angular/src/app`
y `app`/`lib`/`scripts`. Quedan **sin llamada desde la UI** (y sin uso en
backend/scripts) los siguientes endpoints; se conservan por compatibilidad pero
conviene decidir si se retiran o se conectan:

| Endpoint | Estado | Recomendación |
|---|---|---|
| `GET /api/v1/etl/ejecuciones` | Sólo comentario en `etl.mapeo.ts`; lee `core.migracion_log`. | El diagnóstico vive en Administración; mantener por compatibilidad o retirar. |
| `GET/POST /api/v1/etl/fragmentos` | Sin llamada en la UI; el punto `fragmento` está bloqueado (501). | Mantener por compatibilidad o retirar. |
| `GET /api/v1/export/caso/:codigo/analisis` | Sin llamada en la UI ni scripts. | Exportación legada; conectar o retirar. |
| `GET /api/v1/export/clima-social/mensajeria` | Sin llamada en la UI ni scripts. | Exportación legada; conectar o retirar. |
| `GET /api/v1/territorio/distritos/:ubigeo` | Sin llamada en la UI; el mapa usa `/v1/territorio?recurso=distritos`. | Mantener por compatibilidad o retirar. |

Endpoints operativos que **no son UI** y deben conservarse:

- `GET /api/v1/health/db` — salud de la base para monitoreo.
- `GET/POST /api/v1/pesca/sincronizar` — usado por `scripts/pesca_mayorista_sync.ts`.

El resto de rutas (231) tienen referencia en la UI o en scripts/backend. Los
endpoints legados de `/entrada/procesar/*` y `/entrada/extraccion` se conservan
como redirects de compatibilidad; la UI ya no los enlaza.
