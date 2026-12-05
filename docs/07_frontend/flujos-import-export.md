# Flujos de importación y exportación

Inventario verificado contra el código el **2026-11-30** (rutas de `app/api/v1/**`,
repos de `lib/db/repos/**` y componentes de `angular/src/app/**`).

> **Contrato de campos**: el PDF y el Excel de una entidad **no reetiquetan los
> datos**. Las claves que imprimen son **exactamente** las que devuelve el mapeo
> del repositorio (`lib/db/repos/*`), que mezcla español (`codigo`, `titulo`,
> `riesgo`) con camelCase inglés (`code`, `title`, `risk`, `fechaInicio`). Si el
> mapeo cambia, hay que actualizar
> `app/api/v1/export/lib/columnas-documento.ts` y su spec.

---

## Parte A · Importación

Resumen de entradas posibles:

| #   | Flujo                         | Entrada                          | Escritura                              |
| --- | ----------------------------- | -------------------------------- | -------------------------------------- |
| A1  | Matriz de conflictos          | CSV UTF-8 en texto               | **No** (sólo previsualiza; ver script) |
| A2  | Actores / organizaciones      | JSON, un objeto por petición     | Sí                                     |
| A3  | Documentos                    | JSON + base64                    | Sí                                     |
| A4  | Adjuntos y media              | base64                           | Sí                                     |
| A5  | Asistentes de reunión         | JSON                             | Sí (asistencia, no actores)            |
| A6  | Extracción de documento (OCR) | JSON                             | **No**                                 |
| A7  | Lista de asistencia           | genera XLSX en el navegador      | No (sólo lectura de PII)               |
| A8  | Carga histórica / legacy      | libro Excel/CSV + scripts Python | Sí, fuera de la API                    |

### A1 · Matriz de conflictos

**Endpoint**: `POST /api/v1/matriz/previsualizar`

```jsonc
{
  "csv": "contenido completo del archivo como texto",
  "mapeos": [{ "codigoExcel": "…", "codigoCaso": "CS-…" }], // opcional
}
```

- Formato aceptado: **CSV en texto, UTF-8**. **No** hay XLSX, ni sniffing de
  codificación (un archivo guardado en Latin-1 se lee mal), ni separador
  distinto de la coma.
- La **cabecera es la fila 1**. Se normaliza sin BOM, sin tildes, en minúsculas
  y con los separadores colapsados a `_`; cada campo acepta varios alias
  (`nombre_caso`, `nombre_de_caso`, `nombre caso` …).
- Límites: **5 000 000 caracteres** y **20 000 filas**.
- Responde `escritura: false`: **nunca crea ni modifica casos**. Es un ensayo.

**Columnas del formato del equipo** (`lib/db/repos/matriz.ts`, A..W, 23):

| Letra | Clave interna          | Encabezado                              |
| ----- | ---------------------- | --------------------------------------- |
| A     | `numero`               | N°                                      |
| B     | `departamento`         | Departamento                            |
| C     | `sectorista`           | Sectorista                              |
| D     | `prioridad`            | Prioridad de Atención                   |
| E     | `nombreCaso`           | Nombre de Caso                          |
| F     | `narracion`            | Narración Cronológica técnica social    |
| G     | `analisis`             | Análisis de Caso                        |
| H     | `actualizacion`        | Timestamp de ultima actualización       |
| I     | `riesgoActual`         | Descripción del Riesgo Actual           |
| J     | `actoresEstado`        | Actores del Estado                      |
| K     | `actoresSociedadCivil` | Actores Sociedad Civil                  |
| L     | `demandas`             | Demandas                                |
| M     | `accion`               | Acciones/Compromisos/Acuerdos           |
| N     | `mediosVerificacion`   | Medios de Verificaciones                |
| O     | `areaResponsable`      | Área Responsable de Monitoreo de Acción |
| P     | `puntoFocal`           | Punto Focal Monitoreo                   |
| Q     | `documentos`           | Documentos / Archivos / Otros           |
| R     | `hito`                 | Hito                                    |
| S     | `descripcionHito`      | Descripción del Hito                    |
| T     | `responsableHito`      | Responsable del Hito                    |
| U     | `fechaPlanificada`     | Fecha Planificada                       |
| V     | `fechaReal`            | Fecha Real                              |
| W     | `estado`               | Estado Actual                           |

**Arrastre de celdas fusionadas** (19 campos): `codigoCaso`, `codigoExcel`,
`numero`, `departamento`, `sectorista`, `prioridad`, `nombreCaso`, `narracion`,
`analisis`, `actualizacion`, `riesgoActual`, `actoresEstado`,
`actoresSociedadCivil`, `demandas`, `accion`, `mediosVerificacion`,
`areaResponsable`, `puntoFocal`, `documentos`. `R..W` **no** se arrastran a
propósito: un blanco en el hito, su descripción, el responsable, las fechas o el
estado significa «sin dato».

**Errores**: `CUERPO_INVALIDO`, `CABECERA_NO_RECONOCIDA`, `ESQUEMA_PENDIENTE`,
`EXPORTACION_DEMASIADO_GRANDE`. Rechazos por fila, en este orden de comprobación
(código → caso → obligatorios → duplicado): `SIN_CODIGO`, `SIN_EQUIVALENCIA`,
`CASO_INEXISTENTE`, `CAMPO_OBLIGATORIO`, `DUPLICADO`.

> ⚠️ Los mensajes de `CAMPO_OBLIGATORIO` citan letras desalineadas con el propio
> catálogo: dicen «acción (columna N)» cuando `accion` es **M**, y «descripción
> del hito (columna T)» cuando es **S** y `hito` es **R**.

**Aplicación real**: la previsualización no escribe. La carga se hace con

```bash
python scripts/matriz/importar_matriz.py --apply --confirmar \
  [--solo casos|demandas|compromisos|hitos|nudos|alertas|reuniones]
```

en **una sola transacción**. El diseño de UX y las reglas de negocio están en
[`../importacion-matriz-diseno.md`](../importacion-matriz-diseno.md) y
[`importacion-matriz-casos.md`](importacion-matriz-casos.md).

**Plantilla / export**: `GET /api/v1/matriz/export` = CSV con BOM, cabecera
A..W y hasta 20 000 filas (filtros `region`, `caso`, `estado`, `q`). **No**
incluye columnas de identidad (código AVISA ni código Excel), así que **el
archivo exportado no es reimportable tal cual**. Hoy `analisis`, `actualizacion`,
`actoresSociedadCivil`, `demandas` y `mediosVerificacion` salen siempre vacías.
`GET /api/v1/matriz/mapeo` devuelve el CSV de equivalencias código Excel ↔ código
AVISA.

### A2 · Actores y organizaciones

**Endpoint**: `POST /api/v1/actors` — **un objeto JSON por petición** (no hay
lote; el panel de Angular itera).

| Campo                                         | Obligatorio | Destino                                            |
| --------------------------------------------- | ----------- | -------------------------------------------------- |
| `naturaleza`                                  | **Sí**      | `core.actores.naturaleza` (persona / organización) |
| `nombre`                                      | **Sí**      | `core.actores.nombre_actual`                       |
| `tipo`, `funcion`, `cargo`, `posicionamiento` | No          | `core.actores`                                     |
| `region`, `provincia`, `distrito`             | No          | `core.actores`                                     |
| `organizacionAncla` / membresías              | No          | `core.organizaciones`, `core.actor_membresia`      |
| `dni`                                         | No          | `core.actor_datos_personales` (**cifrado**)        |
| `telefono`, `email`                           | No          | `core.actor_datos_personales` (**cifrado**)        |
| `ruc`, datos OSPA                             | No          | `core.actores` / `core.organizaciones`             |

Validaciones en el repositorio: `naturaleza` admitida, `nombre` no vacío, DNI de
**8 dígitos**, RUC de **11**, fechas OSPA coherentes.

> Las organizaciones **no** tienen endpoint propio: `POST /api/v1/organizaciones`
> **no existe** (`/api/v1/organizaciones` sólo implementa `GET`). Se crean por
> `POST /v1/actors` con `naturaleza = organizacion`.

### A3 · Documentos

| Paso | Endpoint                              | Cuerpo                                             |
| ---- | ------------------------------------- | -------------------------------------------------- |
| 1    | `POST /api/v1/documents`              | metadatos JSON; **`titulo` y `tipo` obligatorios** |
| 2    | `POST /api/v1/documents/[id]/archivo` | `{ base64 }` — lista blanca de MIME, **20 MB**     |

`tipo` es el id de `core.cat_tipos_documento`. El binario vive en
`core.documento_version.contenido`; cada subida crea una versión nueva.

### A4 · Adjuntos y media

| Endpoint            | Cuerpo                           | Límite | Uso                          |
| ------------------- | -------------------------------- | ------ | ---------------------------- |
| `POST /v1/adjuntos` | `{ base64, … }`                  | 20 MB  | archivos de caso / alerta    |
| `POST /v1/media`    | imagen `{ base64, entidadTipo }` | 2 MB   | foto de actor, foto de local |

### A5 · Asistentes de reunión

`POST /api/v1/resultados/asistentes` — `{ reunionId, asistentes: [...] }`, hasta
**300** por llamada. Registra **asistencia**: **no** crea actores.

### A6 · Extracción (OCR)

`POST /api/v1/resultados/extraccion` — analiza un documento y devuelve el texto
estructurado. **No escribe** en las tablas de negocio.

### A7 · Lista de asistencia (salida, no entrada)

No es una importación: es un **XLSX que se genera en el navegador** con
`exceljs` (`angular/src/app/features/directorio/padron-asistencia.ts`,
`crearXlsxPadron`). Lee DNI y celular en lote con `GET /v1/actors/{uid}/pii`
(motivo «Lista de asistencia»).

- Fila 1: `LISTA DE ASISTENCIA — {título}` · Fila 2: `Lugar: {lugar}` ·
  Fila 3: `Fecha: {dd mmm aaaa}` · Fila 4: encabezados · datos desde la 5.
- 10 columnas: `N°` · `APELLIDOS Y NOMBRES` · `CARGO` · `DNI` · `CELULAR` ·
  `PROVINCIA` · `DISTRITO` · `PUERTO/CALETA / COMUNIDAD` · `NOMBRE DE LA OSPA` ·
  `FIRMA` (alto de fila 30 para firmar).
- Archivo: `lista-asistencia-AAAA-MM-DD.xlsx`.

### A8 · Carga histórica y loader legacy (fuera de la API)

- `scripts/carga_historica/importar_historico.py`: lee un libro con hojas
  `alertas_tempranas`, `alerta_hechos`, `alertas_actores`, `documentos`,
  `demandas`, `reuniones_dialogo`, … y las inserta por proceso.
- `migration/loader/` (fases `p00`–`p13`): lectura **posicional** de los dumps
  legacy. No es reutilizable para archivos nuevos.

---

## Parte B · Exportación

### B1 · Exportación genérica — `/api/v1/export`

Parámetros **obligatorios**: `entidad` y `formato` (`json` | `excel` | `pdf`).
Opcionales: `id`, `ids` (lista separada por comas), filtros propios de la
entidad y `scope`/recorte territorial. `pagina`/`pageSize` se aceptan pero **no
se leen** (el endpoint recorre todo).

Entidades y **claves exactas** del registro exportado:

| Entidad          | Claves del mapeo (orden preferido del PDF en **negrita**)                                                                                                                                                                                                                                                   |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `casos`          | **`code`, `title`, `estado`, `risk`, `prioridad`, `nivelConflicto`, `stage`, `region`, `fechaInicio`**, `updated`, `sectorista`, `demandas`, `summary`, `descripcionRiesgo`, `tematica`, `naturaleza`, `subsector`, `unidadResponsable`, `origen`, `clasificacion`, `priorizado`, `alcance`, `anuladoEn`, … |
| `alertas`        | **`codigo`, `titulo`, `estado`, `riesgo`, `region`, `provincia`, `distrito`, `fechaReporte`, `casoCode`**, `ultimoRevisor`, `casoTitulo`, `prioridad`, `alcance`, `nivel`, `pasoActual`, `fechaValidacion`, `fechaAprobacion`, `descripcionRiesgo`, …                                                       |
| `actores`        | **`nombre`, `cargo`, `organizacionAncla`, `tipo`, `naturaleza`, `funcion`, `posicionamiento`, `region`, `activo`**, `abreviatura`, `email`, `telefono`, `distrito`, `provincia`, `ruc`, `numeroIntegrantes`, `estadoOspa`, `perfilDescripcion`, …                                                           |
| `organizaciones` | **`nombre`, `abreviatura`, `tipo`, `region`, `ruc`, `representante`, `numeroIntegrantes`, `activo`**, `codigo`, `razonSocial`, `nEmbarcaciones`, `nArmadores`, `direccion`, `fechaConstitucion`, `inscripcionSunarp`, …                                                                                     |
| `compromisos`    | **`codigo`, `accion`, `casoCode`, `casoTitulo`, `tipo`, `estado`, `fechaInicio`, `fechaVencimiento`, `institucionSiglas`**, `unidad`, `puntoFocal`, `mesaCodigo`, `nivelGobierno`, `tematica`, `alcance`, `vencido`, …                                                                                      |
| `demandas`       | **`descripcion`, `casoCode`, `casoTitulo`, `estado`, `origen`, `fechaRegistro`, `tematica`**, `pedido`, `propuesta`, `problema`, `motivo`, `fechaHecho`, `afectaMujeres`, …                                                                                                                                 |
| `documentos`     | **`codigo`, `titulo`, `tipoNombre`, `fecha`, `casoCode`, `casoTitulo`, `estado`**, `resumen`, `mime`, `tamanoBytes`, `versionActual`, `origen`, …                                                                                                                                                           |
| `locales`        | **`nombre`, `region`, `provincia`, `distrito`, `direccion`, `aforo`, `responsable`, `telefono`**, `ubicacionRef`, `ingresos`, `tieneProyector`, `tieneEquiposComputo`, `tieneAudioMicro`, `activo`                                                                                                          |
| `notificaciones` | **`tipo`, `entidadTipo`, `entidadCodigo`, `estado`, `venceEn`, `createdAt`**, `entidadId`, `leidoEn`                                                                                                                                                                                                        |
| `reportes`       | **`codigoReporte`, `tipo`, `codigoCaso`, `titulo`, `responsable`, `fecha`, `region`, `ubicacion`**, `resumenEjecutivo`, `contenido`, `conclusionesRecomendaciones` (Anexo 17)                                                                                                                               |
| `base`           | Volcado completo de tablas (`entidad=base`).                                                                                                                                                                                                                                                                |

Filtros por entidad (lista blanca): `casos` (`q`, `estado`, `riesgo`,
`prioridad`, `nivel`, `alcance`, `tematica`, `unidad`, `region`, `sinregion`,
`abiertos`, `espacio`, `sort`), `alertas` (`q`, `caso`, `sinCaso`, `prioridad`,
`riesgo`, `nivel`, `estado`, `distritoId`, `archivados`, `sort`), `compromisos`
(`q`, `caso`, `estado`, `unidad`, `tipo`, `nivelGobierno`, `atiendeGenero`,
`vencimiento_desde`, `vencimiento_hasta`), `demandas` (`q`, `caso`, `sinCaso`,
`estado`, `sort`). Los booleanos de papelera quedan fuera a propósito: dependen
de la RLS y del rol.

**Reglas del PDF** (frente a JSON/Excel, que llevan todo):

- Máximo **9 columnas**; horizontal cuando hay más de 5.
- Se omiten los campos vacíos en todas las filas y los de
  `CAMPOS_OCULTOS_PDF`: ids (`id`, `anulacionId`, `sectoristaUsuarioId`,
  `distritoId`, `mesaId`, `documentoOrigenId`, `responsableUsuarioId`…), URLs y
  binarios (`enlaceAnalisis`, `fuenteUrl`, `hashSha256`), objetos anidados
  (`geografia`, `hitos`, `responsables`, `proximoHito`, `criteriosSmart`,
  `casoActores`, `casoDemandas`, `historial`) y textos largos
  (`hechosRecientes`, `situacionActual`, `accionesOaipcs`, `plantillaWhatsapp`,
  `descripcionLarga`, `observacionesInternas`).
- Fechas ISO → `dd/mm/aaaa` (con hora si la trae), booleanos → `Sí`/`No`,
  números en `es-PE`, celdas recortadas a **240 caracteres**.
- Columnas de código (`code`, `codigo`, `casoCode`, `codigoCaso`,
  `codigoReporte`) se imprimen más angostas.

### B2 · Exportaciones dedicadas

| Endpoint                                 | Formatos                      | Alcance y campos                                                                                                                                                                                                                                                               |
| ---------------------------------------- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `/api/v1/export/alertas`                 | `csv`, `xlsx` (**no PDF**)    | Hasta 5 000 alertas. 10 columnas: `Código`, `Título`, `Fecha de reporte`, `Nivel de riesgo`, `Estado`, `Revisor`, `Caso vinculado`, `Título del caso`, `Región`, `Provincia`. Filtros: `q`, `caso`, `sinCaso`, `prioridad`, `riesgo`, `nivel`, `estado`, `distritoId`, `sort`. |
| `/api/v1/export/anexos`                  | `json`                        | Índice del catálogo de anexos.                                                                                                                                                                                                                                                 |
| `/api/v1/export/anexos/[numero]`         | `html`, `pdf`, `json`         | Anexos **03, 04, 05, 06, 10, 12, 13, 16, 17**.                                                                                                                                                                                                                                 |
| `/api/v1/export/anexo-14`                | `html`, `pdf`, `xlsx`, `json` | Matriz de seguimiento de compromisos: **14 columnas**, una fila por hito, landscape.                                                                                                                                                                                           |
| `/api/v1/export/anexo-15`                | `html`, `pdf`, `json`         | Matriz de casos: **16 columnas**, una fila por caso, landscape.                                                                                                                                                                                                                |
| `/api/v1/sugerencias/export`             | `csv`, `pdf`                  | **13 cabeceras**, 11 columnas visibles en el PDF + bloque «Sustento y decisión».                                                                                                                                                                                               |
| `/api/v1/matriz/export`                  | `csv`                         | A..W (23), máx. 20 000 filas. **No reimportable** (sin identidad).                                                                                                                                                                                                             |
| `/api/v1/matriz/mapeo`                   | `csv`                         | Equivalencias código Excel ↔ código AVISA. 6 columnas: `codigoExcel`, `codigoCaso`, `confianza`, `nota`, `bloqueFila`, `fuente`.                                                                                                                                               |
| `/api/v1/conflictividad/export`          | `csv`                         | **16 columnas** (formato Anexo 15 simplificado).                                                                                                                                                                                                                               |
| `/api/v1/analitica/export`               | `csv`                         | **6 + 11** columnas (indicadores y desagregados).                                                                                                                                                                                                                              |
| `/api/v1/cases/{code}/matriz/csv`        | `csv`                         | **12 columnas** de la matriz de nudos del caso.                                                                                                                                                                                                                                |
| `/api/v1/documents/{id}/archivo`         | binario                       | Descarga del archivo original del documento.                                                                                                                                                                                                                                   |
| `/api/v1/export/caso/{codigo}/analisis`  | `html`, `pdf`, `json`         | Análisis del caso en **9 secciones** (tablas y definiciones).                                                                                                                                                                                                                  |
| `/api/v1/export/clima-social/mensajeria` | `texto`, `pdf`, `json`        | Mensaje de clima social para mensajería.                                                                                                                                                                                                                                       |
| Frontend · lista de asistencia           | `xlsx`                        | 10 columnas (ver A7).                                                                                                                                                                                                                                                          |
| Frontend · plantilla WhatsApp            | texto                         | Estructura de emojis fijada (`plantillaWhatsapp`).                                                                                                                                                                                                                             |

### B3 · Defectos conocidos de exportación

- El PDF de **alertas** no existe (`/export/alertas` sólo da CSV/XLSX).
- `entidad=reportes` no admite `id`: el mapeo del Anexo 17 no expone `id`.
- Las 5 columnas vacías de `matriz/export` siguen en la plantilla.
- `/export/anexo-16` imprime `reunion.region` en «Sector» y «Departamento».
- Comentarios y mensajes que dicen «24 columnas»: la matriz tiene **23**.
- `npm run test:lib` (PDF y columnas) **no** está dentro de `npm test`.

---

## Cambios de esta ronda (2026-11-30)

Se corrigió el **mapeo de columnas del PDF** de la exportación genérica:

- `ORDEN_PREFERIDO`/`ETIQUETAS`/`PALABRAS` usaban claves inexistentes
  (`titulo`, `riesgo`, `distrito`, `inicio`…), así que el PDF de casos imprimía
  `estado, prioridad, nivelConflicto, region, demandas, code, title, …` con las
  cabeceras **«Code»** y **«Title»**.
- Las tablas se movieron a `app/api/v1/export/lib/columnas-documento.ts` con las
  claves reales y un spec que lo fija
  (`app/api/v1/export/lib/columnas-documento.spec.ts`,
  incluido en `npm run test:lib`).
- `geografia` pasa a oculto en el PDF (evita imprimir el ubigeo crudo).
- El ancho reducido de código cubre `code`, `codigoCaso`, `casoCode` y
  `codigoReporte`.
