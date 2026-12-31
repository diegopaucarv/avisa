# Patrón de búsqueda y coincidencia para organizaciones e instituciones

**Fecha:** 2026-12-31
**Alcance:** asignación de organizaciones al crear un actor (`actor-panel-alta`)
y alta/edición de instituciones (`institucion-modal`). Aplica el patrón de
`PATRONES_ACTORES_MATCH.md` al Directorio.

---

## 1. Hallazgo de la auditoría

El patrón de actores **no** se estaba aplicando a organizaciones ni a
instituciones:

| Punto | Estado anterior | Consecuencia |
|---|---|---|
| `actor-panel-alta` · vínculo de organización | Cargaba `GET /v1/actors?naturaleza=organizacion&tamano=100` y filtraba en memoria con `.includes()` sobre `nombre`/`abreviatura`. | No había debounce, ni similitud, ni estados, ni búsqueda en servidor más allá de los primeros 100. |
| `actor-panel-alta` · buscador | Usaba `app-buscador-entidad` (overlay) con `resultadosOrganizacion` local. | El botón «Crear organización» navegaba fuera del modal (`crearEntidad` → `router.navigateByUrl`) sin prellenar el nombre. |
| `actor-panel-alta` · vínculo elegido | `vinculoOrganizacion` sólo resolvía el nombre si el `id` estaba en los primeros 100. | Si la organización se hallaba por búsqueda o se creaba en línea, el chip mostraba «Organización seleccionada». |
| `institucion-modal` | Sólo formulario (`siglas`, `clave`, `nombre`, `tipo`, `estado`, `padreId`). | Sin búsqueda de instituciones existentes, sin aviso de duplicados, sin opción de cargar una existente. |
| `institucion-modal` · `nombreInicial` | Prellenaba el nombre, pero no disparaba búsqueda. | El usuario podía crear un duplicado sin aviso. |
| `organizaciones.page` / `instituciones.page` | Listados con `?q=` y `?alta=`; `abrirAltaOrganizacion` / `abrirAlta` prellenan `tituloInicial`. | El listado no muestra estados de coincidencia; el alta sí recibe el nombre. |

---

## 2. Cambios implementados

### 2.1 Helper `match-nombre.ts`

Nuevo archivo `angular/src/app/features/directorio/match-nombre.ts` con la
misma lógica de `alerta-panel.component.ts`:

- `normalizarTexto` (sin tildes, minúsculas, sin signos, espacios colapsados).
- `normalizarNombre` (palabras ordenadas, orden-invariante).
- `bigramas` y `similitudNombre` (Dice sobre bigramas de caracteres).
- `estadoDePuntaje` con umbrales `0.9` (`total`) y `0.65` (`parcial`).
- `mejorMatch<T>(termino, candidatos, nombreDe)` que devuelve
  `MatchNombre<T> = { estado, candidato, puntaje }`.

### 2.2 `actor-panel-alta.component.ts` / `.html`

Se reemplazó el filtro local por el patrón completo:

- **Búsqueda con debounce (300 ms)** contra
  `GET /v1/actors?q=<texto>&naturaleza=organizacion&tamano=10&pagina=1`.
- **Turno incremental** (`turnoOrganizacion`) para descartar respuestas viejas.
- **Estados** en `matchOrganizacion` (`buscando` / `total` / `parcial` /
  `ninguno`) con icono `check` / `alerta` / `cerrar` / `…`, `role="status"` y
  `aria-live="polite"`.
- **Sugerencias** en `sugerenciasOrganizacion` y lista `.org-resultados` con
  `role="listbox"` / `role="option"`.
- **Vincular existente:** `alElegirOrganizacionVinculo` acepta
  `ActorDirectorio | OpcionEntidadVinculo`, guarda `organizacionElegida` y
  cierra el buscador. `vinculoOrganizacion` resuelve primero la elegida y luego
  `opcionesOrganizacion`.
- **Crear nueva con nombre prellenado:** cuando el estado es `ninguno` aparece
  «＋ Crear organización «<texto>»», que abre un **alta rápida inline**
  (`altaOrganizacionInline`, `nombreNuevaOrganizacion`,
  `tipoNuevaOrganizacion`). `crearOrganizacionInline()` hace
  `POST /v1/actors` con `naturaleza: 'organizacion'`, `nombre`, `tipo`,
  `nivelIdentificacion: 'IDENTIFICADO_OTRO_DOC'`, `region` (si no es
  «Nacional») y `baseLegal`. Al responder, agrega la organización a
  `organizacionesCreadas`, la vincula y cierra el buscador.
- **Dedupe:** `opcionesOrganizacion` mezcla `organizacionesCreadas` con el
  catálogo y deduplica por `id`.
- **Ignorar / cerrar:** `cerrarBuscadorVinculo()` limpia búsqueda, match,
  sugerencias, error y alta inline.
- **Ficha completa:** `crearEntidad('organizacion')` navega a
  `/repositorios/directorio/organizaciones/nueva?nombre=<texto>` para quien
  prefiera el formulario completo.
- **Estilos:** se añadieron `.org-buscador`, `.org-match--*`,
  `.org-resultados`, `.org-opcion`, `.org-crear-btn` y `.org-alta-inline` en
  los estilos del componente (sin tocar `shared/`).

### 2.3 `institucion-modal.component.ts` / `.html`

Se añadió el mismo patrón al alta de instituciones:

- **Búsqueda con debounce (300 ms)** contra
  `GET /v1/instituciones?q=<texto>&tamano=10&pagina=1` al escribir en `nombre`
  o `siglas` (`alEscribirNombre`, `alEscribirSiglas`). Si el modal se abre con
  `nombreInicial`, también se dispara la búsqueda con ese texto.
- **Turno incremental** (`turnoInstitucion`) y limpieza de timer al destruir.
- **Puntuación:** `mejorMatch` por `nombre` y por `siglas`; se elige el mayor
  puntaje.
- **Estados** en `matchInstitucion` (`buscando` / `total` / `parcial` /
  `ninguno`) con icono, `role="status"` y `aria-live="polite"`.
- **Sugerencias** en `sugerenciasInstitucion` con `role="listbox"` /
  `role="option"`; se ocultan al pulsar «Ignorar» (`busquedaIgnorada`).
- **Vincular existente:** `elegirInstitucion(institucion)` carga `clave`,
  `siglas`, `nombre`, `tipo`, `padreId` y `estado` en el formulario y guarda
  `institucionCargada`. `institucionActual` (`institucion() ??
  institucionCargada()`) hace que `esEdicion()` pase a `true` y que `guardar()`
  use `PATCH /v1/instituciones/{id}` en lugar de `POST`.
- **Crear nueva:** el propio formulario es el alta; cuando el estado es
  `ninguno` se muestra «No se halló una institución igual; puede crear una
  nueva». El botón de guardar no se bloquea (el usuario puede ignorar y
  guardar).
- **Edición:** la búsqueda sólo se muestra en alta (`@if (!esEdicion())`); al
  editar una institución existente no se dispara la búsqueda.
- **Estilos:** `.institucion-match*`, `.institucion-resultados` y
  `.institucion-opcion*` dentro del componente.

### 2.4 Flujo resultante

```mermaid
flowchart TD
    A[Escribir nombre o siglas] --> B[Debounce 300 ms]
    B --> C[GET /v1/actors?naturaleza=organizacion&q=...]
    B --> D[GET /v1/instituciones?q=...]
    C --> E[mejorMatch con match-nombre.ts]
    D --> E
    E --> F{Estado}
    F -- total --> G[Mostrar coincidencia y Vincular]
    F -- parcial --> H[Mostrar posibles coincidencias]
    F -- ninguno --> I[Ofrecer Crear nuevo con nombre prellenado]
    G --> J[Usuario elige]
    H --> J
    I --> J
    J -- Vincular --> K[Se fija organizacionUid / institucionCargada]
    J -- Crear --> L[Alta inline o formulario]
    J -- Ignorar --> M[Cerrar sin cambios]
```

---

## 3. Archivos modificados

| Archivo | Cambio |
|---|---|
| `angular/src/app/features/directorio/match-nombre.ts` | Nuevo helper de normalización, bigramas, Dice, umbrales y `mejorMatch`. |
| `angular/src/app/features/directorio/actor-panel-alta.component.ts` | Búsqueda con debounce/turno, `matchOrganizacion`, `sugerenciasOrganizacion`, alta inline, `organizacionesCreadas`, `organizacionElegida`, estilos. |
| `angular/src/app/features/directorio/actor-panel-alta.component.html` | Buscador inline con estados, resultados, «Crear organización» y alta rápida. |
| `angular/src/app/features/directorio/institucion-modal.component.ts` | Búsqueda con debounce/turno, `matchInstitucion`, `sugerenciasInstitucion`, `institucionCargada`/`institucionActual`, `elegirInstitucion`, `ignorarSugerencias`, estilos. |
| `angular/src/app/features/directorio/institucion-modal.component.html` | Bloque de coincidencia, sugerencias y handlers de escritura. |

No se modificaron archivos de `alertas/`, `reuniones/` ni `shared/`.

---

## 4. Validación

- `npm --prefix angular run typecheck` → sin errores.
- `npm --prefix angular run test:ci -- --include="src/app/features/directorio/**/*.spec.ts"`
  → **14 archivos, 136 pruebas aprobadas** (incluye
  `institucion-modal.component.spec.ts` con 2 pruebas).

---

## 5. Gaps y seguimiento

1. **`modal-view.page.html` no pasa `nombreInicial` a `app-institucion-modal`**
   en la ruta `institucion` (sí lo hace para `actor-panel-alta`). El prellenado
   por `?nombre=` no llega al modal de institución. Está fuera de
   `directorio/`; conviene añadirlo en una tarea aparte.
2. **Listados de organizaciones e instituciones:** el buscador de listado sigue
   usando `?q=` sin estados de coincidencia. Podrían adoptar el mismo bloque
   visual o un componente compartido.
3. **«Aviso de duplicados» de actores:** en `actor-panel-alta` el nombre del
   actor usa debounce pero no `match-nombre.ts` ni ofrece «vincular existente»;
   puede unificarse con el helper.
4. **Extracción de componente:** el bloque de búsqueda/estados/sugerencias se
   repite en Alertas, Directorio y (con otro markup) Reuniones. Un
   `app-buscador-match` reutilizable evitaría duplicar template y CSS.
5. **Instituciones en edición:** la búsqueda sólo aplica al alta; si se quiere
   detectar duplicados al renombrar una institución existente, habría que
   habilitarla también en edición excluyendo el `id` actual.

---

## 6. Checklist

- [x] Helper `match-nombre.ts` con normalización, bigramas, Dice y umbrales.
- [x] Búsqueda con debounce (300 ms) y turno incremental en ambos componentes.
- [x] Estados `buscando` / `total` / `parcial` / `ninguno` con icono y
      `role="status"`.
- [x] Lista de sugerencias con `role="listbox"` / `role="option"`.
- [x] Opción de vincular existente en organizaciones e instituciones.
- [x] Opción de crear nuevo con nombre prellenado (alta inline en
      organizaciones; formulario en instituciones).
- [x] Opción de ignorar / cerrar sin cambios.
- [x] Dedupe por `id` en `opcionesOrganizacion` y por turno en búsquedas.
- [x] `vinculoOrganizacion` resuelve organizaciones creadas o halladas fuera
      del catálogo inicial.
- [x] `institucion-modal` pasa a edición al elegir una institución existente.
- [x] Typecheck y pruebas del Directorio en verde.
- [ ] Pendiente: pasar `nombreInicial` en `modal-view.page.html` para
      `institucion` (fuera de `directorio/`).
