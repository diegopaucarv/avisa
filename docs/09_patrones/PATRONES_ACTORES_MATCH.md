# Patrón de búsqueda y coincidencia de actores («match»)

**Fecha:** 2026-12-31
**Alcance:** búsqueda de actores en Alertas tempranas, Reuniones, Directorio
(`actor-panel-alta`, `institucion-modal`) y combobox de casos. Complementa
`PATRONES_BUSCAR_O_CREAR.md` y `PATRONES_HITL_CAMPOS_FALTANTES.md`.

---

## 1. Problema

En los formularios de alta y edición hay campos de texto libre donde el usuario
escribe un actor (persona, organización o institución). Si no se contrasta ese
texto contra el Directorio, se crean duplicados, se pierde el vínculo con la
ficha canónica y el usuario no sabe si el actor ya existe.

El patrón resuelve tres cosas a la vez:

1. **Buscar mientras se escribe** (debounce) contra la API de actores.
2. **Medir la coincidencia** con una similitud local (bigramas + normalización)
   y mostrar un estado claro: `total`, `parcial`, `ninguno` o `buscando`.
3. **Ofrecer una decisión explícita**: vincular el actor existente, crear uno
   nuevo con el nombre prellenado o ignorar la sugerencia.

> **Principio:** el texto libre nunca se convierte por sí solo en un vínculo.
> La UI sugiere; el usuario elige. El alta sólo se persiste cuando el usuario
> guarda el formulario de alta.

---

## 2. Flujo general

```mermaid
flowchart TD
    A[Usuario escribe en el campo de actor] --> B[Debounce 300 ms]
    B --> C[GET /v1/actors?q=texto&pageSize=10]
    C --> D[Normalizar y puntuar candidatos]
    D --> E{Mejor puntaje}
    E -- ">= 0.9" --> F[Estado total: hallado]
    E -- ">= 0.65" --> G[Estado parcial: posible coincidencia]
    E -- "< 0.65" --> H[Estado ninguno: no hallado]
    F --> I[Mostrar sugerencias y opción Vincular]
    G --> I
    H --> J[Mostrar opción Crear nuevo con nombre prellenado]
    I --> K{Decisión del usuario}
    J --> K
    K -- Vincular --> L[Se elige el actor y se cierra la lista]
    K -- Crear nuevo --> M[Alta inline con nombre prellenado]
    K -- Ignorar --> N[Se cierra la lista sin cambios]
    M --> O[Al guardar el alta se emite creado]
    O --> P[El actor creado queda vinculado]
```

---

## 3. Búsqueda con debounce

### 3.1 Alertas tempranas (`alerta-panel.component.ts`)

- `programarMatchActor(linea)` extrae el nombre de la línea con
  `nombreDeLineaActor(linea.texto)` y programa `buscarMatchActor` a **300 ms**.
- `buscarMatchActor(lineaId, nombre)`:
  - incrementa un **turno** por línea (`turnosActor`) para descartar respuestas
    viejas;
  - marca el estado `buscando`;
  - llama a `GET /v1/actors?q=<nombre>&pageSize=10`;
  - mapea la respuesta con `aOpciones` y calcula el mejor candidato con
    `similitudNombreActor`;
  - actualiza `matchesActor` y `sugerenciasActor` (mapas por `lineaId`).
- `limpiarMatchActor(lineaId)` cancela el timer, incrementa el turno y borra la
  entrada de ambos mapas.
- `limpiarMatchesActor()` limpia todos los timers, turnos y mapas al cerrar o
  cambiar de contexto.

### 3.2 Reuniones (`reunion-modal.component.ts`)

- `alBuscarActor(evento)` guarda `busquedaActor` y programa `buscarActor` a
  **250 ms**.
- `buscarActor(termino)` usa un `tokenBusqueda` incremental; ignora respuestas
  fuera de turno y exige `MIN_BUSQUEDA` caracteres.
- `verificarPropuestas()` recorre los participantes extraídos y, para cada uno,
  consulta `servicio.buscarActores(termino, 5)`; clasifica la fila como
  `existente`, `duplicado` o `nuevo` y guarda hasta 3 `coincidencias`.
- `vincularCandidato(filaId, actor)` fija `actorId`, nombre, cargo,
  organización y `decision: 'existente'`.
- `agregarParticipante(candidato)` evita duplicados por `actorId` y avisa
  «ya está en la lista».

### 3.3 Directorio (`actor-panel-alta.component.ts`)

- `buscarDuplicados(valor)` hace debounce de **350 ms** contra
  `GET /v1/actors?q=...&naturaleza=persona|organizacion&region=...&tamano=5`.
- El resultado alimenta el bloque «Aviso de duplicados» (`duplicados`,
  `buscandoDuplicados`).
- `nombreInicial` y `cargoInicial` prellenan el alta cuando se abre desde una
  fila o desde el buscador «buscar o crear».

### 3.4 Combobox de casos (`caso-combobox.component.ts`)

- No consulta la API: filtra en memoria las opciones ya cargadas.
- `normalizar()` quita tildes y mayúsculas; `grupos()` agrupa por subsector y
  ordena por código.
- Usa `role="combobox"`, `role="listbox"`, `role="option"` y
  `aria-selected`; cierra con Escape o al elegir.

---

## 4. Normalización y similitud

La lógica vive en `alerta-panel.component.ts` y se replica en
`directorio/match-nombre.ts` para el Directorio.

### 4.1 Normalización

```ts
function normalizarNombreActor(valor: string): string {
  return valor
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // sin tildes
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')    // sin signos
    .split(/\s+/)
    .filter(Boolean)
    .sort()                           // orden-invariante
    .join(' ');
}
```

- «Asociación de Pescadores» y «Pescadores Asociación de» producen el mismo
  nombre normalizado.
- Se eliminan tildes, mayúsculas, puntuación y espacios repetidos.

### 4.2 Bigramas y Dice

```ts
function bigramas(texto: string): Map<string, number> { ... }

function similitudNombreActor(a: string, b: string): number {
  const na = normalizarNombreActor(a);
  const nb = normalizarNombreActor(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  // Dice: 2 * |intersección| / (|A| + |B|) sobre bigramas de caracteres
}
```

- Es la misma idea del dedup de OCR (n-gramas de caracteres + coseno) sin
  depender de un servicio externo.
- El resultado está en `[0, 1]`.

### 4.3 Umbrales y estados

| Puntaje | Estado | Significado | Icono |
|---|---|---|---|
| `>= 0.9` | `total` | Coincidencia fuerte con un actor del Directorio. | `check` |
| `>= 0.65` y `< 0.9` | `parcial` | Posible coincidencia; el usuario decide. | `alerta` |
| `< 0.65` | `ninguno` | No se halló un actor parecido. | `cerrar` |
| — | `buscando` | Consulta en curso. | `…` |

En Alertas el estado se pinta con `.actor-match` y los modificadores
`.actor-match--total`, `.actor-match--parcial`, `.actor-match--ninguno`,
`.actor-match--buscando`. El `title` explica el estado y el nombre del
candidato.

---

## 5. Opciones del usuario

### 5.1 Vincular existente

- En Alertas: la lista `.actor-resultados` muestra `.actor-opcion` con nombre,
  tipo e institución; al pulsar se ejecuta `elegirActorLinea(lineaId, actor)`.
- `elegirActorLinea` compone la línea con `lineaActorDirectorio(actor)`
  («Nombre – Gremio/Institución, Cargo · Tel. 9…»), actualiza el borrador, fija
  el match en `total` con puntaje `1`, limpia sugerencias y cierra la lista.
- En Reuniones: `vincularCandidato(filaId, actor)` o
  `agregarParticipante(candidato)`.

### 5.2 Crear nuevo con nombre prellenado

- En Alertas: cuando el estado es `ninguno`, aparece el botón
  `.actor-crear-btn` («＋ Añadir actor») que llama a
  `abrirAltaActorParaLinea(linea)`.
- `abrirAltaActorParaLinea` guarda `actorParaAlta = { lineaId, nombre }` y abre
  `altaActorAbierta`.
- El template renderiza `<app-actor-panel-alta [compacto]="true"
  [regionCaso]="..." [nombreInicial]="actorParaAlta()?.nombre ?? ''"
  (cerrar)="cerrarAltaActor()" (creado)="alCrearActor($event)" />`.
- `alCrearActor(actor)` convierte el `ActorDirectorio` recién creado en
  `ActorOpcion` y llama a `elegirActorLinea`, de modo que la línea queda
  vinculada y con match `total`.
- En Reuniones: `abrirAltaActor(filaId?)` abre el mismo
  `app-actor-panel-alta`; `alCrearActor(actor)` parchea la fila objetivo o
  agrega una nueva y muestra el aviso «se creó en el directorio y quedó
  vinculado».

### 5.3 Ignorar

- En Alertas: `cerrarSugerenciasActor(lineaId)` (con un pequeño retardo de
  150 ms para permitir el clic) y `limpiarBusquedaActores()` cierran la lista.
- En Reuniones: el usuario puede seguir editando la fila manual o eliminarla
  con `quitarParticipante`.
- En el Directorio: `ignorarSugerencias()` (en `institucion-modal`) y
  `cerrarBuscadorVinculo()` (en `actor-panel-alta`) descartan la búsqueda sin
  tocar el formulario.

---

## 6. Alta inline

El alta rápida reutiliza `app-actor-panel-alta` en modo `compacto`:

- Campos clave: naturaleza, nombre, tipo, cargo, teléfono y correo.
- `nombreInicial` prellena el nombre; `regionCaso` hereda la región del caso.
- El alta marca `porCompletar = true` (alta rápida).
- Al guardar emite `creado` con el `ActorDirectorio`; el contenedor lo vincula
  sin recargar la pantalla.
- No se usan diálogos nativos (`window.prompt`/`confirm`); todo ocurre en el
  modal canónico.

---

## 7. Lista de actores aceptados y demandas (varios actores)

En Alertas, `actoresAceptados` es un `computed` que recorre
`borradorAlta().actoresClave` y devuelve los actores con match `total`,
**deduplicados por `id`** con un `Set<string>`.

Una demanda puede tener **varios actores** asignados. El patrón se extrajo al
componente reutilizable `app-actor-multiple`
(`angular/src/app/shared/ui/actor-multiple.component.ts`):

- **Entradas:** `actores` (lista disponible, p. ej. `actoresAceptados`),
  `seleccionados` (etiquetas ya elegidas), `permitirTodos` (por defecto `true`),
  `etiqueta`, `marcador`, `compacto`, `maxSugerencias`.
- **Salida:** `cambiado` con las etiquetas seleccionadas.
- **Por defecto «todos»:** si `permitirTodos` está activo y no llega una
  selección explícita, el componente selecciona todos los actores disponibles y
  emite la selección. Al crear una demanda, `agregarDemanda()` también la
  inicializa con todos los `actoresAceptados`.
- **Búsqueda y coincidencia:** reutiliza `normalizarNombre` y
  `similitudNombre` de `core/actores/match-nombre.ts` (el helper se movió desde
  `features/directorio/match-nombre.ts`, que lo reexporta).
- **Chips y acciones:** quitar un chip, agregar desde la lista, «Todos» y
  «Limpiar selección»; `Backspace` con la búsqueda vacía quita el último chip.
- **Etiqueta canónica:** `etiquetaActorSolicitante(actor)` devuelve
  «Organización – Nombre» o «Nombre».
- **Persistencia:** `DemandaBorrador` guarda `organizaciones: string[]`; al
  serializar se unen con ` | ` antes de `: demanda`
  (`"Actor A | Actor B: demanda"`) y `demandasDesdeArray` vuelve a separarlas
  por `|`. El contrato de la API (`demandas_inmediatas: string[]`) no cambia.

Esto evita que una demanda quede asociada a un texto libre que no coincide con
ningún actor clave aceptado y permite asignarle varios solicitantes.

### 7.1 Demandas del caso (`demanda-panel`)

El modal de demanda del expediente también usa `app-actor-multiple` para las
«Organizaciones solicitantes» (antes distintivos de solo lectura):

- `caso-detalle` pasa `[actores]="actoresOrganizacionDelCaso()"` (id + nombre)
  y `[organizaciones]` como respaldo.
- El selector arranca con **todos** los actores disponibles; el usuario puede
  quitar o agregar.
- El cuerpo (`CuerpoDemanda.actores`) envía los ids UUID seleccionados.
- Backend: `lib/db/repos/demandas.ts` lee y escribe `core.demandas_actores`
  (`rol_en_demanda` por defecto `Formulador`), y `lib/db/repos/cases.ts` incluye
  los actores en las demandas del expediente. `GET/POST/PATCH /api/v1/demandas`
  los devuelven/aceptan sin cambiar la ruta.



---

## 8. Dedupe

- **Por línea/fila:** los mapas `matchesActor` y `sugerenciasActor` usan
  `lineaId` como clave; `app-actor-multiple` deduplica por etiqueta y por id.
- **Por actor:** `actoresAceptados` usa `Set<string>` con `actor.id`.
- **En Reuniones:** `agregarParticipante` rechaza un `actorId` ya presente y no
  omitido; `verificarPropuestas` evita re-verificar filas ya vinculadas o
  decididas.
- **En el Directorio:** `opcionesOrganizacion` deduplica por `id` al mezclar
  organizaciones creadas en línea con las del catálogo; `mejorMatch` elige un
  único mejor candidato por búsqueda.

---

## 9. Accesibilidad

- Inputs con `aria-label` descriptivo (`Actor clave`, `Actor solicitante`,
  `Buscar participante para añadir a la reunión`, etc.).
- El indicador de estado usa `role="status"` / `aria-live="polite"` y un
  `title` con el detalle.
- Las listas de resultados usan `role="listbox"` y `role="option"`; el
  combobox de casos usa `role="combobox"`, `aria-expanded`, `aria-controls` y
  `aria-selected`.
- `Escape` cierra la lista o el buscador (`keydown.escape`).
- El foco se mantiene en el campo; los botones de opción son `<button
  type="button">` para no enviar formularios.
- No se usan diálogos nativos.

---

## 10. Reutilización actual

| Vista | Búsqueda | Similitud | Estados | Alta inline | Lista aceptados |
|---|---|---|---|---|---|
| Alertas tempranas (`alerta-panel`) | `GET /v1/actors?q=` (300 ms) | `similitudNombreActor` | `total/parcial/ninguno/buscando` | `app-actor-panel-alta` | `actoresAceptados` |
| Demandas inmediatas (`app-actor-multiple`) | filtro local sobre `actoresAceptados` | `similitudNombre` (core) | lista + «Todos» | — | selección múltiple (default: todos) |
| Reuniones (`reunion-modal`) | `servicio.buscarActores` (250 ms) | normalización exacta + candidatos | `existente/duplicado/nuevo/sin_verificar` | `app-actor-panel-alta` | participantes |
| Directorio · actores (`actor-panel-alta`) | `GET /v1/actors?q=` (350 ms) | — (aviso de duplicados) | `buscando` / lista | — | — |
| Directorio · organizaciones (`actor-panel-alta`) | `GET /v1/actors?naturaleza=organizacion&q=` (300 ms) | `mejorMatch` (helper) | `total/parcial/ninguno/buscando` | mini alta inline | `opcionesOrganizacion` |
| Directorio · instituciones (`institucion-modal`) | `GET /v1/instituciones?q=` (300 ms) | `mejorMatch` (helper) | `total/parcial/ninguno/buscando` | el propio formulario | `sugerenciasInstitucion` |
| Casos (`caso-combobox`) | filtro local | normalización | — | — | — |

---

## 11. Contrato de implementación

Para una nueva entidad que necesite el patrón:

1. **Señales de estado**
   - `match = signal<MatchNombre<T> | null>(null)`
   - `sugerencias = signal<readonly T[]>([])`
   - `error = signal<string | null>(null)`
   - `timer` y `turno` privados.
2. **Debounce** de 250–350 ms; si el término tiene menos de 2–3 caracteres,
   limpiar estado y no consultar.
3. **Turno** incremental para descartar respuestas fuera de orden.
4. **Puntuación** con `normalizarNombre` + `bigramas` + Dice; umbrales `0.9` y
   `0.65`.
5. **Estados** `buscando` → `total` / `parcial` / `ninguno`.
6. **Opciones**: vincular candidato, crear nuevo con `nombreInicial`, ignorar.
7. **Alta inline** con `app-actor-panel-alta` (`compacto`, `nombreInicial`,
   `regionCaso`, `creado`).
8. **Dedupe** por `id` en listas aceptadas y por fila en mapas.
9. **Accesibilidad**: `aria-label`, `role="status"`, `aria-live`, `listbox` /
   `option`, Escape.
10. **Pruebas**: debounce, umbrales, estados, selección, alta inline y
    dedupe.

---

## 12. Gaps y oportunidades de extracción

- **Helper compartido:** `directorio/match-nombre.ts` ya concentra
  normalización, bigramas, Dice, umbrales y `mejorMatch`. Conviene moverlo a
  `shared/` y reutilizarlo también en `alerta-panel` y `reunion-modal` para
  eliminar la duplicación de `normalizarNombreActor` / `similitudNombreActor`.
- **Componente reutilizable:** el bloque `.actor-buscador` + `.actor-resultados`
  + `.actor-match` + `.actor-crear-btn` se repite en Alertas, Directorio y
  (con otro markup) en Reuniones. Un `app-buscador-match` con inputs
  `resultados`, `match`, `placeholder`, `etiqueta` y outputs `elegir`,
  `crear`, `ignorar` reduciría el CSS y el template duplicados.
- **Servicio de búsqueda:** `buscarActores` de Reuniones y las llamadas
  directas a `/v1/actors` en Alertas y Directorio podrían unificarse en un
  `ActoresBusquedaService` con debounce y turno incluidos.
- **Actor name en `actor-panel-alta`:** el «Aviso de duplicados» usa debounce
  pero no calcula estados de similitud ni ofrece «vincular existente»; puede
  adoptar `match-nombre.ts` y el mismo bloque visual.
- **Instituciones:** `modal-view.page.html` no pasa `[nombreInicial]="nombre()"`
  a `app-institucion-modal` en la ruta `institucion`; el prellenado por
  `?nombre=` no llega al modal. Queda como deuda fuera del alcance de
  `directorio/`.
- **Listados:** `organizaciones.page` e `instituciones.page` filtran por `q`
  en el servidor pero no muestran estados de coincidencia; podrían adoptar el
  patrón en el buscador del listado.

---

## 13. Checklist

- [ ] Debounce de 250–350 ms y cancelación de timers al destruir.
- [ ] Turno incremental para descartar respuestas viejas.
- [ ] Normalización sin tildes, minúsculas, sin signos y orden-invariante.
- [ ] Similitud Dice sobre bigramas con umbrales `0.9` / `0.65`.
- [ ] Estados `buscando`, `total`, `parcial`, `ninguno` con icono y `title`.
- [ ] Opción de vincular existente.
- [ ] Opción de crear nuevo con nombre prellenado (`nombreInicial`).
- [ ] Opción de ignorar / cerrar sin cambios.
- [ ] Alta inline con `app-actor-panel-alta` en modo `compacto`.
- [ ] Lista de aceptados deduplicada por `id`.
- [ ] `aria-label`, `role="status"`, `aria-live`, `listbox`/`option`, Escape.
- [ ] Sin diálogos nativos.
- [ ] Pruebas de umbrales, estados, selección, alta inline y dedupe.
