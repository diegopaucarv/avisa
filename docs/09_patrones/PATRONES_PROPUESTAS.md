# Patrón de presentación y validación de propuestas de IA

**Fecha:** 2026-12-31
**Alcance:** toda propuesta generada por IA o extracción asistida antes de
convertirse en registro canónico: extracción IA de alta (`app-ia-alta`),
actualización IA de compromiso (`app-ia-documento`), extracción masiva desde
PDFs (`app-compromisos-pdf`), cola de propuestas (`app-propuestas-compromisos`)
y propuestas del extractor de WhatsApp/ETL (`extractores.page`). Complementa
`PATRONES_HITL_CAMPOS_FALTANTES.md`, `PATRONES_LLM_EXTRACCION.md` y
`PATRONES_MODAL_ALTA.md`.

---

## 1. Regla de oro

> **Una propuesta nunca es un registro.** La IA o el extractor proponen; el
> humano revisa, acepta, edita o rechaza; sólo después se escribe la tabla
> canónica.

La regla se cumple en los cuatro caminos actuales, pero con contratos y
estados distintos:

| Camino | Tabla de propuesta | Escritura canónica |
|---|---|---|
| Actualización IA de un compromiso existente | `core.compromiso_ia_propuestas` | `POST /v1/commitments/:id/actualizaciones` vía `aplicarPropuestaIa` (`lib/db/repos/commitments-ia.ts`) |
| Extracción IA para alta individual | `core.compromiso_ia_extracciones` (`crearExtraccionAltaIa`, `lib/db/repos/commitments-ia-alta.ts`) | Alta canónica `POST /v1/commitments`; `createCommitment` marca la extracción como `aplicada` y guarda `ia_extraccion_id` / `ia_campos_aprobados` |
| Extracción masiva desde PDFs | `core.compromiso_ia_lotes` + `core.compromiso_ia_extracciones` (`lib/db/repos/commitments-ia-bulk.ts`) | «Revisar y completar» navega al alta; el guardado canónico marca `aplicada` |
| WhatsApp / ETL | `core.etl_propuesta` (`lib/db/repos/etl-corridas.ts`) | `POST /api/v1/etl/propuestas/aplicar`; `aplicarPropuestas` con savepoint por propuesta |

Ninguna de las funciones de generación escribe `core.compromisos`; el backend
lo garantiza en `crearExtraccionAltaIa`, `crearLoteExtraccionCompromisosIa` y
`extraerAltaIa`/`extraerCompromisosIa`. El ETL sí aplica propuestas por
decisión explícita del usuario, no por la sola generación.

---

## 2. Contratos actuales

### 2.1 Propuesta campo por campo (`PropuestaCampoIa`)

Definida en `lib/ia/extraccion-actualizacion.ts` y mapeada a
`IaCampoPropuesta` en `angular/src/app/features/seguimiento/seguimiento.mapeo.ts`:

```ts
type PropuestaCampoIa = {
  campo: string;
  valorAnterior: string | null;
  valorPropuesto: string | null;
  diff: { resumen: string; cambios: DiffCambio[] };
  confianza: 'baja' | 'media' | 'alta';
  citas: {
    texto: string;
    fuente: string;
    documentoId: string | null;
    offset: number | null;
  }[];
  requiereFuente: boolean;
  sinEvidencia: boolean;
  bloqueado: boolean;
};
```

La vista común es `app-diff-view`
(`angular/src/app/features/seguimiento/diff-view.component.ts`): muestra
«Antes»/«Después», resumen, cambios línea por línea y citas/fragmentos. Invariante
clave: `crearPropuesta` devuelve `null` si no hay texto propuesto o si el valor
normalizado no cambia; la propuesta sólo existe cuando hay un cambio real.

### 2.2 Alta individual: `app-ia-alta`

Archivo: `angular/src/app/features/seguimiento/ia-alta.component.ts`.

- Selector `app-ia-alta`; recibe `clase`, `soloLectura`, `puedeGenerar`,
  `puedeAplicar`, `camposPermitidos`.
- Pasos visibles: (1) Fuentes (documento por UUID o fragmento de texto),
  (2) Instrucción + «Generar propuestas», (3) propuestas.
- Cada propuesta se muestra con checkbox de selección, `app-diff-view`,
  confianza y badges `Requiere fuente verificable`, `Sin respaldo documental`
  o `Bloqueado: falta fuente`.
- Acciones: «Aprobar todos», «Limpiar selección», «Aplicar aprobados». El botón
  queda deshabilitado si no hay selección o si el rol no puede aplicar.
- Al aplicar **no escribe el canónico**: emite
  `{ extraccionId, camposAprobados, valores }` y el formulario de alta los
  incorpora a su borrador. El alta se guarda después con el botón de la ficha.
- Debajo del diff muestra `app-campos-faltantes` y `app-campos-no-parseados`.

El endpoint es `POST /api/v1/commitments/ia/extraer-alta`
(`app/api/v1/commitments/ia/extraer-alta/route.ts`), que llama a
`crearExtraccionAltaIa` y persiste la extracción con `estado = 'borrador'`.
`extraerAltaIa` devuelve además `faltantes`, `camposInferidos`,
`camposNoParseados`, `advertencias`, `fuentes`, `modelo`, `origen` y
`confianza`. Si el LLM no devuelve propuestas, cae al motor determinista; en
ese caso `origen = "determinista"` y `confianza = "media"`.

### 2.3 Extracción masiva: `app-compromisos-pdf`

Archivo: `angular/src/app/features/extraccion/compromisos-pdf.component.ts`.

- Selector `app-compromisos-pdf`; inputs `claseInicial`, `puedeGenerar`,
  `puedeAplicar`, `modo` (`'extraer' | 'revisar'`).
- Tarjeta de propuesta (`article.cpdf-propuesta`): «Propuesta #N», chip de
  confianza, chip de origen, chip de estado, documento, acción, título, cita,
  datos (clase, tipo, inicio, responsable sugerido, cadencia, vencimiento),
  `app-campos-faltantes` y `app-campos-no-parseados`.
- Cabecera del lote: «N propuestas · X con bloqueantes · Y listas para revisar»
  y filtros «Todas / Con bloqueantes / Con inferidos / Con no parseados».
- Acciones por tarjeta: «Revisar y completar» (navega al alta con
  `?extraccion=[id]` según la clase) y «Descartar» (`PATCH` con
  `estado = 'rechazada'`; conserva la auditoría).
- El alta prellenada usa `borradorIa` en `app-compromiso-panel`: pinta
  `app-campos-faltantes`/`app-campos-no-parseados` y precarga el primer
  compromiso. Al guardar se envían `iaExtraccionId` y `iaCamposAprobados`.

Backend: `crearLoteExtraccionCompromisosIa`, `listarExtraccionesIaBulk` y
`actualizarEstadoExtraccionIa` en `lib/db/repos/commitments-ia-bulk.ts`.
Estados permitidos en `actualizarEstadoExtraccionIa`:
`borrador | aprobada | rechazada | aplicada`. `crearLoteExtraccionCompromisosIa`
crea el lote e inserta una extracción `borrador` por propuesta; `createCommitment`
marca `aplicada` cuando se guarda el alta con `iaExtraccionId`.

### 2.4 Extractores WhatsApp / ETL

Archivos: `angular/src/app/features/extraccion/extractores.page.ts` y `.html`,
`lib/extraccion/automatica.ts` (`propuestasDeMensaje`),
`lib/db/repos/etl-corridas.ts` (`crearPropuestas`, `aplicarPropuestas`) y
`lib/db/repos/extraccion-automatica.ts`.

- El extractor produce `PropuestaWhatsapp`:
  `{ punto, tablaDestino, datosJson, confianza }`. `propuestasDeMensaje` fija
  `confianza: null` y arma `datosJson` con `tipoExtraccion`, `mensajeId`,
  `texto`, `autor`, `grupoId`, `origen: 'whatsapp'` y la traducción de campos
  definida por categoría.
- La tabla `core.etl_propuesta` agrega `corrida_id`, `punto`, `tabla_destino`,
  `datos_json`, `confianza` numérica 0–1, `estado`, `resultado`,
  `resuelto_por`, `resuelto_en`. Estado ETL:
  `pendiente | aceptada | descartada | aplicada | error`.
- UI de propuestas (`app-tabla` en `extractores.page.html`): fila con tipo,
  resumen de `datosJson`, código de tabla destino, metadatos (`metaDatos`),
  aviso de validación (`validarPropuesta`), chip de estado y acciones
  «Revisar», «Copiar texto», «Eliminar» (en realidad descarta con estado
  `descartada`) y «Borrar» (elimina físicamente).
- «Revisar» abre `app-alerta-panel` o `app-clima-social-crear` para alertas y
  climas; para el resto navega a `RUTA_POR_TIPO` (o al destino de
  `RUTA_PUNTO_LEGADO` para puntos legados) con `?propuesta=[id]`.
- «Aplicar seleccionadas» llama a `POST /api/v1/etl/propuestas/aplicar`, que
  exige selección explícita para aplicar propuestas en estado `pendiente`
  (`seleccionExplicita && propuesta.estado === 'pendiente'`).
- `validarPropuesta` es una validación mínima por tabla destino:
  - `core.alertas_tempranas`: `titulo`.
  - `core.documentos`: `titulo` y `tipo`.
  - `core.compromisos`: `accion` y (`casoCode` o `reunionId` o `mesaId`).
  - `core.actores`: `nombre`.

---

## 3. Contrato homogéneo recomendado

### 3.1 Estados

```ts
type EstadoPropuesta =
  | 'borrador'    // generada, sin decisión humana
  | 'aceptada'    // aprobada, lista para aplicar
  | 'editada'     // aprobada con cambios del usuario
  | 'rechazada'   // descartada (nunca borrada)
  | 'aplicada'    // ya escribió el canónico
  | 'error';      // intento de aplicación fallido
```

Equivalencias actuales y ajuste recomendado:

| Estado unificado | IA actualización (`compromiso_ia_propuestas`) | IA alta / bulk (`compromiso_ia_extracciones`) | ETL (`etl_propuesta`) |
|---|---|---|---|
| `borrador` | `borrador` | `borrador` | `pendiente` |
| `aceptada` | — (por campo: `aceptado`) | `aprobada` | `aceptada` |
| `editada` | — (por campo: `editado`) | — | — (sólo `datosJson` guardado) |
| `rechazada` | — (no existe estado; sólo `aplicada` o borrador) | `rechazada` | `descartada` |
| `aplicada` | `aplicada` | `aplicada` | `aplicada` |
| `error` | — | — | `error` |

Reglas:

- `borrador` es el único estado generable por la IA.
- `rechazada` conserva la fila y la auditoría; «Borrar/Eliminar» queda reservado
  a administración y debe registrar `audit.cambios` (el ETL ya audita `DELETE`).
- Las transiciones deben validarse en el backend; hoy
  `actualizarEstadoExtraccionIa` acepta cualquier estado permitido sin comprobar
  el estado origen, y `actualizarPropuestaRow` tampoco impone máquina de
  estados.
- Una propuesta `aplicada` o `rechazada` no puede volver a aplicarse.

### 3.2 Diff por campo

- Toda propuesta debe exponer `diff` (`{{ resumen, cambios }}`), `valorAnterior`
  y `valorPropuesto` con la forma de `PropuestaCampoIa`.
- La UI reutiliza `app-diff-view`; no debe haber edición en bruto de JSON como
  único mecanismo (hoy `app-modal-panel` «Editar propuesta» de
  `extractores.page` muestra un textarea `datosEditando` y guarda JSON).
- En ETL, donde sólo hay `datosJson` sin `valorAnterior`, el adaptador genera
  un diff contra el registro destino (si existe) o contra `null` y muestra
  «nuevo».

### 3.3 Confianza

- Unificar en `alta | media | baja`; el ETL numérico `0..1` se traduce con
  umbrales (≥ 0,8 alta; ≥ 0,5 media; resto baja) y `null` se muestra como
  «Sin estimar», nunca como 0.
- Hoy convive `formatearConfianza(valor)` (porcentaje numérico; muestra «—»
  para strings) con `campo.confianza` literal y `item.confianza` como chip. El
  mismo valor debe renderizarse con el mismo badge en todas las vistas.
- `confianza` no debe confundirse con `bloqueado`/`sinEvidencia`, que son
  reglas de política de fuente.

### 3.4 Citas y fuentes

- `CitaIa` (`texto`, `fuente`, `documentoId`, `offset`) es el contrato mínimo.
- Para WhatsApp/ETL, adaptar el origen a una cita trazable:
  `{ texto: datosJson.texto, fuente: grupoNombre || 'WhatsApp', documentoId:
  null, offset: null }` más metadatos `mensajeId`, `autor`, `fecha`, `grupoId`.
- UI: cita breve con `<q>` y fuente; mostrar `fuentes` de la extracción en la
  cabecera o en un plegable «Trazabilidad». Hoy la tarjeta masiva muestra sólo
  `compromiso.cita` como blockquote y no lista `fuentes`; `mapearPropuestasCampo`
  asigna la misma cita a todos los campos.
- Una propuesta sin cita no se bloquea automáticamente: se marca
  `sinEvidencia` y `bloqueado` según `politicaFuente` (`requiereFuente`).

### 3.5 Niveles HITL

Se mantienen los tres niveles de `PATRONES_HITL_CAMPOS_FALTANTES.md` más las
dos categorías informativas:

| Nivel | UI | Efecto al aplicar |
|---|---|---|
| `bloqueante` | Badge rojo + contador; lista abierta | **Impide** aplicar/guardar hasta completarse |
| `recomendado` | Badge ámbar, plegable | Permite aplicar con advertencia |
| `opcional` | Badge gris, plegable | Permite aplicar sin advertencia |
| `inferido` | Badge azul «Inferido · revisar» | Permite aplicar; el usuario confirma |
| `no parseado` | `details` con cita, campo sugerido y acciones «Usar como nota» / «Mapear a campo» | No bloquea; es pista |

Componentes existentes a reutilizar en todo origen: `app-campos-faltantes`
(`angular/src/app/features/seguimiento/campos-faltantes.component.ts`) y
`app-campos-no-parseados`
(`angular/src/app/features/seguimiento/campos-no-parseados.component.ts`). Hoy
sólo se usan en `app-ia-alta` y `app-compromisos-pdf`; el ETL/WhatsApp no tiene
faltantes ni inferidos.

### 3.6 Acciones

| Acción | Semántica | Dónde existe hoy |
|---|---|---|
| **Aceptar** | Marca campo/propuesta como aprobada sin cambiar valores | `app-ia-documento` (campo `aceptado`), `app-ia-alta` (checkbox), backend ETL (`aceptada`) |
| **Editar** | Permite corregir valores propuestos; debe registrar el valor efectivo y/o el estado `editado` | `app-ia-documento` (por campo), modal JSON de ETL, `datosJson` de bulk vía backend (no UI) |
| **Rechazar / Descartar** | Marca `rechazada` sin borrar la fila ni la auditoría | `app-compromisos-pdf` («Descartar» → `rechazada`), ETL (`descartada`; UI lo llama «Eliminar») |
| **Aplicar** | Escribe el canónico sólo con campos aprobados y registra aprobación | `aplicarPropuestaIa` (actualización), `createCommitment` (alta/bulk), `aplicarPropuestas` (ETL) |
| **Borrar** | Elimina físicamente la propuesta; sólo admin; auditar `DELETE` | ETL (`eliminarPropuesta`, botón «Borrar»); no existe en IA |

Recomendación: renombrar «Eliminar» de la tabla ETL a «Descartar» y reservar
«Borrar» para la eliminación real; no permitir aplicar una propuesta en
`pendiente` por selección directa (hoy el ETL sí lo hace) sin pasar por
`aceptada` o `editada`.

### 3.7 Validación antes de aplicar

Validaciones mínimas que deben ejecutarse **en la SPA y repetirse en el
backend**:

1. Estado permitido: sólo `aceptada` o `editada` pueden aplicarse; `borrador`,
   `rechazada`, `aplicada` o `error` no.
2. Campos bloqueantes HITL resueltos; FKs (`*_id`) confirmadas por el usuario.
3. Política de fuente: si `requiereFuente`, debe existir cita o
   `documentoFuenteId`/`fuenteActualizacion`; `madurezProbatoria =
   "con_evidencia"` exige fuente (ya lo valida `aplicarPropuestaIa` con
   `FUENTE_REQUERIDA`).
4. Campos obligatorios de la entidad destino:
   - compromiso: `clase`, destino (`casoCode`/`reunionId`/`mesaId`), `unidad`,
     `fechaInicio`, `accion`, `tipo`, `cadencia` (1–10 meses o 1–21 días).
   - alerta: `titulo`, `riesgo`, `alcance`.
   - documento: `titulo`, `tipo`.
   - actor: `nombre`.
5. Reglas de dominio: clase válida, rangos, enums y fechas; el backend responde
   `422` con el detalle y la SPA no debe confiar sólo en su validación local.
6. Si la propuesta cambia un valor de auditoría/versionado, enviar `version` e
   `idempotencyKey` cuando el endpoint lo admita (la actualización IA ya lo
   hace).

### 3.8 Persistencia y auditoría

Toda propuesta debe conservar:

- `id`, `origen` (`ia-alta`, `ia-actualizacion`, `ia-bulk`, `whatsapp`,
  `etl`), `entidad_destino`, `lote_id`/`corrida_id`, `orden`.
- `estado`, `aprobado_por` / `resuelto_por`, `aprobado_en` / `resuelto_en`.
- `propuesta` completa: campos con diff, citas, confianza, faltantes,
  inferidos, no parseados, advertencias y política de fuente.
- `modelo`, `version_modelo`, `proveedor`, `uso` (incluidos `cached_tokens`),
  `generado_en`.
- En el registro canónico: `ia_extraccion_id` y `ia_campos_aprobados` (la
  migración y `createCommitment` ya los guardan).
- Auditoría: `auditChange` en INSERT/UPDATE/DELETE de la propuesta y del
  canónico; `aplicarPropuestas` usa savepoint por propuesta y registra
  `resultado`; `recalcularContadoresCorrida` cuenta `aceptada`/`aplicada` como
  aceptadas.

---

## 4. Inconsistencias concretas detectadas

| # | Inconsistencia | Evidencia | Efecto |
|---|---|---|---|
| 1 | Tres tablas/contratos de propuesta distintos | `compromiso_ia_propuestas`, `compromiso_ia_extracciones`, `etl_propuesta` | Cada vista tiene su propio modelo, estados y acciones. |
| 2 | Confianza con tipos distintos | ETL `confianza` numérica 0–1 o `null`; IA `alta/media/baja`; `formatearConfianza` devuelve `—` para strings | La confianza no se puede comparar ni mostrar igual. |
| 3 | WhatsApp no asigna confianza ni HITL | `propuestasDeMensaje` fija `confianza: null`; no calcula `faltantes`, `inferidos` ni `noParseados` | El usuario no ve qué falta ni por qué se propone. |
| 4 | Citas sólo por propuesta, no por campo, en bulk | `crearLoteExtraccionCompromisosIa` guarda `fuentes` desde `compromiso.cita`; la tarjeta muestra una cita global; `mapearPropuestasCampo` repite la misma cita en todos los campos | Se pierde la trazabilidad campo por campo. |
| 5 | Edición por campo sólo en un componente no montado | `app-ia-documento` implementa `aceptarCampo`/`editarCampo`/`rechazarCampo` y estados `pendiente/aceptado/editado/rechazado`, pero no se usa en ninguna plantilla; `app-compromiso-panel` lo excluye explícitamente en su spec | La actualización de compromiso no tiene UI activa equivalente; el alta usa checkboxes sin editar valores. |
| 6 | Edición ETL en JSON crudo | `extractores.page` abre `app-modal-panel` con textarea `datosEditando` y `JSON.parse` | No hay diff ni validación por campo; `abrirEdicionPropuesta` existe pero no se invoca en la plantilla actual. |
| 7 | Nombres de acciones confusos | En la tabla ETL «Eliminar» llama a `descartarPropuesta` (`estado = 'descartada'`) y «Borrar» a `eliminarPropuesta` (DELETE) | El usuario cree que borra cuando en realidad descarta, y viceversa. |
| 8 | Aplicar `pendiente` sin aceptar | `aplicarPropuestas`: `seleccionExplicita && estado === 'pendiente'` | Se salta el estado `aceptada`; la propuesta queda `aplicada` sin aprobación explícita. |
| 9 | `Revisar y completar` no exige resolver bloqueantes | Botón sólo deshabilitado por `!puedeAplicar() || item.estado !== 'borrador'`; `validarPropuesta` no considera `faltantes` | Se abre el alta con bloqueantes; la ficha luego los muestra pero el flujo no los exige antes. |
| 10 | `iaCamposAprobados` del bulk es fijo | `compromiso-panel.component.ts` (prellenado de `borradorIa`) asigna una lista fija de 17 campos aunque el LLM no los haya propuesto | La auditoría del canónico afirma campos aprobados que no fueron propuestos. |
| 11 | Máquina de estados sin guardas | `actualizarEstadoExtraccionIa` permite cualquier estado permitido; `actualizarPropuestaRow` no valida transición | Se puede revertir `aplicada` a `borrador` y reaplicar. |
| 12 | Counter de estados mezcla aceptación y aplicación | `recalcularContadoresCorrida` cuenta `aceptada` y `aplicada` como aceptadas | No se distingue cuántas se aceptaron de cuántas se aplicaron. |
| 13 | Un solo `app-ia-alta` para alta; otro contrato para actualización/bulk/ETL | No hay componente compartido de propuesta | Se duplican diff, faltantes, citas y acciones en cada vista. |
| 14 | Prellenado de `borradorIa` sólo completa el primer compromiso | `compromiso-panel` actualiza `lista[0]` con los valores de la extracción | Propuestas que generan varios compromisos no se reflejan todas en el alta. |

---

## 5. Contrato y componentes compartidos propuestos

### 5.1 Contrato unificado

```ts
type OrigenPropuesta =
  | 'ia-actualizacion'
  | 'ia-alta'
  | 'ia-bulk'
  | 'whatsapp'
  | 'etl';

type EstadoPropuesta =
  | 'borrador' | 'aceptada' | 'editada'
  | 'rechazada' | 'aplicada' | 'error';

type ConfianzaPropuesta = 'alta' | 'media' | 'baja' | 'sin_estimar';

type PropuestaCampo = {
  campo: string;
  etiqueta: string;
  valorAnterior: string | null;
  valorPropuesto: string | null;
  valorEditado?: string | null;
  diff: { resumen: string; cambios: DiffCambio[] };
  confianza: ConfianzaPropuesta;
  citas: CitaIa[];
  requiereFuente: boolean;
  sinEvidencia: boolean;
  bloqueado: boolean;
  estado: 'pendiente' | 'aceptado' | 'editado' | 'rechazado';
};

type Propuesta = {
  id: string;
  origen: OrigenPropuesta;
  entidadDestino: string;
  estado: EstadoPropuesta;
  confianza: ConfianzaPropuesta;
  campos: PropuestaCampo[];
  faltantes: CampoFaltante[];
  camposInferidos: string[];
  camposNoParseados: CampoNoParseado[];
  advertencias: string[];
  fuentes: CitaIa[];
  metadatos: Record<string, unknown>; // loteId, corridaId, mensajeId, etc.
  modelo: string | null;
  versionModelo: string | null;
  generadoEn: string | null;
  auditoria?: {
    aprobadoPor?: string | null;
    aprobadoEn?: string | null;
    resueltoPor?: string | null;
    resueltoEn?: string | null;
  };
};
```

Adaptadores por origen (puros, sin HTTP):

- `propuestaDesdeIaAlta(extraccion)` → `Propuesta` con `origen: 'ia-alta'`.
- `propuestaDesdeIaBulk(item)` → `Propuesta` con `origen: 'ia-bulk'`.
- `propuestaDesdeEtl(propuestaEtl)` → `Propuesta` con `origen: 'whatsapp'` o
  `'etl'`, `confianza` mapeada de número a enum y cita desde `datosJson`.
- `propuestaDesdeIaActualizacion(resultado)` → `Propuesta` por campo con
  `origen: 'ia-actualizacion'`.

### 5.2 Componentes compartidos

- **`app-propuesta-card`** (`selector: 'app-propuesta-card'`): cabecera con
  origen, estado, confianza, entidad destino y trazabilidad; cuerpo con
  `app-propuesta-campo` (diff), `app-campos-faltantes`,
  `app-campos-no-parseados`; pie con acciones según estado y permisos.
  Sustituye las tarjetas de `app-compromisos-pdf` y las filas de
  `extractores.page`.
- **`app-propuesta-campo`** (`app-propuesta-campo`): un campo propuesto con
  `app-diff-view`, badge de confianza, citas y acciones «Aceptar / Editar /
  Rechazar»; en edición muestra input/textarea con el valor efectivo. Reemplaza
  la lógica de `app-ia-documento` y el checkbox simple de `app-ia-alta`.
- **`app-confianza-badge`** (`app-confianza-badge`): badge único para
  `alta | media | baja | sin_estimar` y para el porcentaje ETL.
- **`app-propuesta-editor`** (`app-propuesta-editor`): drawer
  `app-modal-panel` con edición estructurada por campo (no JSON crudo).
- **Reutilizar sin duplicar:** `app-diff-view`, `app-campos-faltantes`,
  `app-campos-no-parseados`, `app-modal-panel`, `app-tabla`,
  `app-alerta-panel` (sólo para prellenar alerta), `app-seccion-vinculos`.

### 5.3 Flujo homologado

1. Extraer o importar → persistir `borrador` con `estado`, `propuesta`,
   `fuentes`, `faltantes`, `camposInferidos`, `camposNoParseados`,
   `advertencias`, `modelo`, `uso`.
2. Mostrar `app-propuesta-card` en modo revisión (lista, cola o drawer).
3. Por campo: `Aceptar` (estado `aceptado`), `Editar` (cambio de valor →
   `editado`), `Rechazar` (estado `rechazado`). Por propuesta: «Aceptar
   todos», «Rechazar todos».
4. Validar antes de aplicar: bloqueantes, FKs, fuente, obligatorios, clase y
   rangos; el botón «Aplicar» permanece deshabilitado si falla.
5. Aplicar sólo campos aceptados/editados:
   - actualización: `POST /v1/commitments/:id/actualizaciones` con
     `camposAprobados` y valores editados, o `aplicarPropuestaIa`;
   - alta: navegar al alta canónica prellenada y guardar `createCommitment`;
   - ETL: `POST /api/v1/etl/propuestas/aplicar` con selección explícita de
     propuestas `aceptada`/`editada`.
6. Marcar la propuesta `aplicada` (o `error` si falla la escritura), registrar
   `aprobado_por`/`aprobado_en`, `resultado`, auditoría y refrescar contadores.
7. Si el usuario descarta: `rechazada`/`descartada`, conservar fila y
   auditoría; nunca eliminar salvo acción administrativa auditada.

```mermaid
flowchart TD
    A[Documento / WhatsApp / PDF] --> B[LLM o extractor determinista]
    B --> C[Propuesta en borrador + auditoría]
    C --> D[Adapter -> app-propuesta-card]
    D --> E[Revisión humana: diff, confianza, citas, faltantes]
    E --> F{Decisión}
    F -- Rechazar --> G[Estado rechazada o descartada - se conserva auditoría]
    F -- Aceptar o editar --> H[Campos aceptados o editados]
    H --> I{Validación previa - bloqueantes, FKs, fuente, obligatorios, rangos}
    I -- Falla --> E
    I -- OK --> J{Origen}
    J -- Actualización --> K[PATCH canónico con campos aprobados]
    J -- Alta o Bulk --> L[Guardar alta canónica con createCommitment]
    J -- ETL --> M[POST /etl/propuestas/aplicar con savepoint por propuesta]
    K --> N[Estado aplicada + aprobado_por/en + audit]
    L --> N
    M --> N
    N --> O[Refresh listado / contadores]
```

---

## 6. Checklist para una nueva presentación de propuestas

- [ ] La propuesta se persiste en `borrador` con `origen`, `entidadDestino`,
      `propuesta` completa, `fuentes`, `modelo`, `uso` y auditoría.
- [ ] Nunca se escribe la tabla canónica durante la generación; el único
      camino de escritura es el `aplicar` explícito del usuario.
- [ ] Todos los orígenes usan el mismo contrato (`Propuesta`) y el mismo
      adaptador de estado/confianza/citas.
- [ ] Cada campo muestra `app-diff-view` con antes/después, resumen, cambios y
      citas; no se edita JSON crudo.
- [ ] La confianza se muestra con un badge único; `null` se muestra como «Sin
      estimar», no como 0.
- [ ] Las citas/fuentes incluyen texto, fuente, documentoId y offset (o
      metadatos de mensaje/grupo para WhatsApp).
- [ ] `faltantes`, `camposInferidos` y `camposNoParseados` se muestran con
      `app-campos-faltantes` y `app-campos-no-parseados` en todos los orígenes.
- [ ] Las acciones «Aceptar / Editar / Rechazar / Aplicar / Descartar» tienen
      semántica única; «Eliminar/Borrar» no se usa como sinónimo de descartar.
- [ ] Sólo `aceptada`/`editada` se aplican; no se aplica `pendiente` por
      selección directa.
- [ ] La validación previa comprueba bloqueantes, FKs, política de fuente,
      campos obligatorios, enums y rangos; el backend repite la validación y
      responde `422`.
- [ ] Al aplicar se envían sólo los campos aprobados/editados y se registran
      `aprobado_por`/`aprobado_en`, `resultado` y auditoría.
- [ ] Al descartar se conserva la fila y la auditoría; el borrado físico sólo
      existe para administración y queda auditado.
- [ ] Las transiciones de estado tienen guardas en el backend y no permiten
      volver de `aplicada` a `borrador`.
- [ ] Los contadores distinguen aceptadas, aplicadas, rechazadas y con error.
- [ ] Las vistas de lista y tarjeta son responsive y accesibles (`role=status`,
      `aria-label`, foco visible, sin diálogos nativos).
- [ ] Pruebas: no escribir canónico al generar; aceptar/editar/rechazar por
      campo; bloqueo por faltantes; política de fuente; doble aplicación (409);
      descarte conserva auditoría; `cached_tokens` y `uso` en auditoría.

---

## 7. Patrones relacionados

- `docs/09_patrones/PATRONES_HITL_CAMPOS_FALTANTES.md`: niveles HITL,
  componentes `app-campos-faltantes` y `app-campos-no-parseados`, contrato
  `PropuestaCompromiso`.
- `docs/09_patrones/PATRONES_LLM_EXTRACCION.md`: structured output, validación
  y normalización, caché, auditoría de `uso`.
- `docs/09_patrones/PATRONES_MODAL_ALTA.md`: ficha de alta/edición y
  prellenado desde propuesta.
- `docs/09_patrones/PATRONES_BUSCAR_O_CREAR.md`: `?registrar=` y prellenado
  sin creación implícita.
- `docs/09_patrones/AUDITORIA_LEGACY_ENTRADA.md`: inventario de los endpoints
  `/etl/propuestas` y `/commitments/ia/*`.