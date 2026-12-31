# Patrón de modal de alta/edición de entidad (compromiso y alerta temprana)

**Fecha:** 2026-12-31
**Alcance:** paneles laterales (`drawer`) de alta, consulta y modificación de
entidades, tomando como casos de referencia `app-compromiso-panel` y
`app-alerta-panel`. Complementa `PATRONES_DISENO_E_INTERACCION.md`,
`PATRONES_BUSCAR_O_CREAR.md`, `PATRONES_HITL_CAMPOS_FALTANTES.md` y
`PATRONES_LLM_EXTRACCION.md`.

---

## 1. Principio

El modal de entidad es **una sola ficha con modos**, no una pantalla distinta
por operación. El usuario entra por «Ver», «Editar» o «Nuevo», y la misma
estructura de cabecera, cuerpo seccionado y pie debe sostener:

- **Ver**: lectura por secciones, con acciones puntuales de edición.
- **Editar**: formulario completo de la entidad, con solo los campos cambiados
  enviados en el `PATCH`.
- **Alta**: formulario vacío o prellenado, sin datos canónicos cargados, que
  crea el registro solo cuando el usuario guarda.

En los tres modos aplican las mismas garantías: foco atrapado, `Escape` solo
cierra el diálogo superior de la pila, clic en el velo solo si el modal no está
bloqueado, salida animada con `salirModal` y devolución del foco al cerrar.

---

## 2. Estructura canónica del modal

La primitiva compartida es `app-modal-panel`
(`angular/src/app/shared/ui/modal-panel.component.ts` +
`modal-panel.component.html`). Expone:

- `variante`: `drawer` (lateral derecho) o `centrado` (diálogo con velo).
- `tamano`: `normal` (760 px) o `compacto` (560 px) para el centrado.
- `titulo`, `subtitulo`, `codigo` (etiqueta corta sobre el título, p. ej. el
  código del caso), `etiquetaCerrar`.
- `bloqueado` (impide cerrar mientras hay una operación en curso),
  `cerrarAlFondo`, `mostrarCerrar`, `mostrarCuerpo`, `mostrarPie`.
- Salida `cerrar` (`output<void>`), emitida después de la animación.

Estructura de la plantilla:

```
[div class="...-scrim"]
  [aside role="dialog" aria-modal="true" aria-labelledby]
    [header]
      [modal-icono] [modal-insignia]       (proyección opcional)
      codigo
      h2 = titulo
      subtitulo
      [modal-cabecera]                     (contenido extra)
      [modal-acciones] + botón cerrar
    [/header]
    [modal-subcabecera]                    (franja opcional)
    [div class="modal-panel-cuerpo"]       (scrollable)
      contenido por defecto
    [/div]
    [footer class="modal-panel-pie"]
      [modal-pie]                          (acciones)
    [/footer]
  [/aside]
[/div]
```

Cuándo usarla: **todo modal simple o drawer de entidad** debe montarse sobre
`app-modal-panel`; `ver`/`editar`/`alta` se resuelven con proyección e inputs,
no con un modal nuevo. Los drawers de página completos pueden conservar su
envoltorio si replican la misma cabecera, pie, foco y cierre, pero la
recomendación es migrarlos.

> **Estado actual:** `app-compromiso-panel` y `app-alerta-panel` **no** usan
> `app-modal-panel`. Ambos montan su propio `div.drawer-scrim` + `aside.drawer`
> y reimplementan foco, `Escape`, velo y `salirModal`. La auditoría
> `AUDITORIA_PATRONES.md` §2.2 lista ambos dentro de los 48 modales ad-hoc.

### 2.1 Modal como página

`ModalViewPage`
(`angular/src/app/features/modal-view/modal-view.page.ts` / `.html`) renderiza
el mismo modal como página completa para rutas de alta o deep link. Reconoce
`compromiso` y `alerta` y les pasa `[compromiso]="null"` o `[alerta]="null"`
para entrar en modo alta. Cualquier modal nuevo debe poder montarse también
con sus inputs vacíos en `ModalViewPage`.

---

## 3. Anatomía actual de los dos modales

### 3.1 `app-alerta-panel`

Archivos: `angular/src/app/features/alertas/alerta-panel.component.ts` y
`.html`.

**Inputs:** `alerta`, `cargando`, `errorCarga`, `puedeModificar`,
`soloLectura`, `guardando`, `errorGuardado`, `aviso`, `modoInicial`
(`'ver' | 'editar'`), `borradorInicial`, `casoInicial`, `casos`.

**Outputs:** `cerrar`, `reintentar`, `guardar` (`PatchAlerta`), `registrar`
(`AltaAlerta`), `whatsapp`.

**Modos:**

- `esAlta = !soloLectura() && alerta() === null`.
- `esFormulario = esAlta() || editando()`.
- `editando` se activa con el botón «Modificar contenido» o con
  `modoInicial === 'editar'`.
- `mostrarSecciones = !esAlta() && !esFormulario()`: los subrecursos solo se
  pintan en la ficha de lectura.

**Cabecera:** en alta, «Nueva alerta / Registrar alerta temprana». En ficha,
código, última modificación, título, insignias de priorizado/geografía/riesgo/
fecha de reporte. Acciones: «Modificar contenido» y «Procesar reporte» (solo
lectura), y cerrar.

**Cuerpo en alta/edición:**

1. `app-seccion-vinculos` («Vínculos») con caso y mesa.
2. `details.reporte-pegado` («Pegar reporte completo»): textarea, aviso,
   «Aplicar al formulario» y «Copiar plantilla». `aplicarReporte()` parsea la
   plantilla y reparte en el borrador; en edición además llena
   `hechosBorrador` y marca `hechosTocados`.
3. Formulario `.alerta-form`: título, riesgo, prioridad, alcance, territorios,
   caso, situación actual, hechos recientes, descripción del riesgo, actores
   clave (con match al Directorio: `total | parcial | ninguno | buscando`,
   umbrales 0,9 / 0,65, debounce 300 ms y alta rápida con
   `app-actor-panel-alta`), demandas inmediatas (con sugerencias de actores
   aceptados), acciones sugeridas y campos de detalle.

**Cuerpo en ficha (lectura):** secciones numeradas 1–6 (situación, hechos,
actores, demandas, riesgo, acciones), «Caso vinculado», «Triaje» (condicional),
subrecursos «Destinatarios», «Revisión», «Especies» y «Derivaciones», panel de
adjuntos y línea de trazabilidad (estado, modificó, último revisor).

**Subrecursos editables en la ficha:** destinatarios, revisiones, especies y
derivaciones se muestran con alta/edición/eliminación inline, estado propio
(`guardando*`, `error*`, `aviso*`, `*AQuitar`) y confirmación local. Los hechos
tienen endpoints propios y se persisten antes del `PATCH` principal.

**Pie:** solo si no es `soloLectura`. En alta: «Cancelar» + «Registrar alerta».
En edición: «Cancelar» + «Guardar cambios». En lectura: «Enviar por WhatsApp» o
aviso de que requiere aprobación de Dirección.

**Validación al guardar:** título, riesgo y alcance obligatorios, con mensaje
local; aviso no bloqueante de posibles duplicados; en edición calcula `patch`
solo con claves cambiadas y, si no hay cambios, muestra «No hay cambios que
guardar».

### 3.2 `app-compromiso-panel`

Archivos: `angular/src/app/features/compromisos/compromiso-panel.component.ts`
y `.html`.

**Inputs:** `compromiso`, `casoInicial`, `reunionInicial`, `borradorIa`,
`accionInicial`.

**Outputs:** `cerrado`, `actualizado`, `creado`, `anular`, `compartir`.

**Modos:**

- `modoAlta = computed(() => compromiso() === null)`.
- `formularioVisible = modoAlta`.
- No existe un modo «editar entidad» global: la ficha de lectura edita **campo
  por campo** mediante `app-campo-inline` (`iniciarCampo`, `guardarCampo`,
  `campoEditando`) y acciones puntuales (título, caso, reunión, espacio, punto
  focal, estado, fuente, clima, punto focal).

**Cabecera:** en alta, «Nuevo compromiso / Registrar compromiso». En ficha,
«Redacción», título con lápiz para editar inline, código. Acciones: «Anular»,
«Compartir», «Procesar compromiso» (según permisos) y cerrar.

**Cuerpo en ficha (lectura):**

1. Cabecera: priorizado, última actualización, cadencia, región, unidad
   responsable con popover de punto focal, tipo, madurez (acción sensible),
   caso, reunión, descripciones y versiones.
2. «Cadena de pertenencia».
3. «Detalle»: estado de seguimiento, fuente y clima social, con edición inline.
4. Subsecciones plegables condicionales: sesión de mediación, vínculos
   (`app-vinculos-panel`), modificaciones sugeridas, percepción de actores,
   entendimiento compartido, rendición de cuentas.
5. «Contexto» (demanda y clima social histórico), «Espacio de diálogo»,
   «Datos del Espacio de Diálogo», «Adjuntos del compromiso».

**Cuerpo en alta:**

1. `app-seccion-vinculos` («Vínculos») y buscador de entidades.
2. Si viene `borradorIa` (extracción masiva): `app-campos-faltantes` y
   `app-campos-no-parseados`.
3. Formulario «Registrar compromiso / espacio de diálogo» con tres bloques:
   - **Bloque 1** · destino (caso, reunión o espacio de diálogo) según
     `destino()`; en mesa permite crear un espacio nuevo o elegir uno existente.
   - **Bloque 2** · actores participantes (solo para mesa).
   - **Bloque 3** · compromisos asumidos: lista de `compromisosBorrador`, cada
     uno con `details` «Extraer con IA» (`app-ia-alta`, `clase="compromiso"`,
     `camposPermitidos="camposIaAlta"`, eventos `aplicado`, `notaAgregada`,
     `campoMapeado`) y todos los campos de la entidad.
4. Footer solo en alta: «Cancelar» + «Registrar compromiso», con aviso si el rol
   no permite registrar.

**Validación al guardar:** destino (caso/reunión/espacio), al menos un
compromiso con redacción, tipo válido, unidad, fecha de inicio, cadencia
1–10, demanda obligatoria si el caso tiene demandas; error general en
`editError`. Crea uno o varios compromisos vía `POST /v1/commitments` y, si la
alta viene de IA, adjunta `iaExtraccionId` y `iaCamposAprobados`.

---

## 4. Comparación y brechas concretas

| Dimensión | `app-alerta-panel` | `app-compromiso-panel` | Brecha / riesgo |
|---|---|---|---|
| Primitiva | `drawer-scrim` + `aside.drawer` propio | `drawer-scrim` + `aside.drawer` propio | Ninguno usa `app-modal-panel`; foco, velo y cierre están duplicados. |
| Modos | `ver`, `editar`, `alta` en el mismo componente; `modoInicial` | `alta` (`compromiso === null`) y ficha con edición inline por campo | No hay «editar entidad» global en compromiso; el patrón de edición es distinto. |
| Cabecera | Código, fecha de modificación, título e insignias de riesgo/geografía/prioridad | Título (editable inline), código y acciones; sin insignias de estado/riesgo | El compromiso no resume estado/riesgo en la cabecera; el título se edita en línea, no en formulario. |
| Secciones | Numeradas 1–6 + caso + triaje + subrecursos + adjuntos + traza | Cabecera, cadena, detalle, plegables, contexto, espacio, adjuntos | El orden y los rótulos no son los mismos; el compromiso usa secciones «de ficha» con nombres distintos. |
| Plegables | Subrecursos con `app-*` propios y estado propio | `details.panel-plegable` para vínculos, mediación, percepción, sensemaking, rendición | Conviven dos patrones de plegable y de estado de subrecurso. |
| Vínculos | `app-seccion-vinculos` siempre al inicio, editable en formulario | `app-seccion-vinculos` en alta; en ficha, `app-vinculos-panel` dentro de `details` | Mismo concepto, dos componentes/ubicaciones y distinta editabilidad. |
| Pegar reporte | `details.reporte-pegado` + parser de plantilla + «Copiar plantilla» | No existe | Compromiso no tiene carga rápida de reporte pegado; solo IA por compromiso. |
| IA | No integrada en el panel | `app-ia-alta` dentro de cada compromiso; HITL solo si hay `borradorIa` | El bloque IA no está disponible en la ficha de un compromiso existente; `app-ia-documento` no se monta (el spec del panel exige que no aparezca). |
| Campos faltantes | No aplica | `app-campos-faltantes` / `app-campos-no-parseados` solo con `borradorIa` | Un nuevo compromiso manual no ve faltantes ni pistas; un alta por IA sí. |
| Actores | Match inline al Directorio con umbral y alta rápida | Búsqueda de actores solo en alta de mesa | No hay match de actores ni alta rápida en la ficha de compromiso. |
| Subrecursos | Destinatarios, revisión, especies, derivaciones con CRUD inline | Paneles y campos inline para vínculos, actores, espacio, punto focal | No hay un contrato único de subrecurso (cabecera, lista, alta, edición, borrado, auditoría). |
| Pie | Cambia por modo (alta / edición / lectura / WhatsApp) | Solo existe en alta | La ficha de compromiso no tiene pie con acción primaria; depende de la cabecera. |
| Validación | Título, riesgo y alcance; duplicados advisory | Destino, compromisos, tipo, unidad, fecha, cadencia, demanda | Reglas y lugar del mensaje distintos; no hay validación por campo compartida. |
| Persistencia | `POST` o `PATCH` con diff (`patchDesdeBorrador`); hechos antes del `PATCH` | Alta crea uno o varios compromisos; ficha edita campo a campo | No hay un «guardar cambios» atómico en compromiso; el alta puede crear varios registros. |
| Deep link / página | `ModalViewPage` `@case ('alerta')` | `ModalViewPage` `@case ('compromiso')` | Ambos cubiertos, pero el alta de compromiso desde PDF pasa por `?extraccion=` y `borradorIa`. |
| Pruebas | `alerta-panel.component.spec.ts` | `compromiso-panel.component.spec.ts` (incluye «no muestra la zona de IA documental») | Falta cubrir la paridad de modos y la validación compartida. |

### 4.1 Brechas prioritarias

1. **Sin primitiva común.** Migrar ambos a `app-modal-panel` (o crear un
   wrapper común `app-entity-drawer` sobre él) para heredar ARIA, foco, pila y
   salida.
2. **Edición no homogénea.** `alerta-panel` edita la entidad completa en un
   formulario; `compromiso-panel` edita campo a campo. Se recomienda un modo
   «Editar» explícito en ambos, dejando el campo inline como atajo, no como
   único camino.
3. **IA solo en un caso.** `app-ia-alta` está incrustado en el alta de
   compromiso; `app-ia-documento` existe pero no se usa. Unificar el contrato de
   propuestas (ver `PATRONES_PROPUESTAS.md`) y montar el mismo bloque de
   revisión en la ficha y en el alta.
4. **HITL condicionado al borrador.** Los faltantes y no parseados solo se
   muestran si `borradorIa` está presente. Conviene mostrar siempre el panel de
   faltantes cuando la entidad tenga reglas de completitud, con o sin IA.
5. **Subrecursos duplicados.** Las operaciones de destinatarios, revisiones,
   especies y derivaciones repiten estructura; los vínculos de compromiso usan
   otro componente. Extraer un `app-subrecurso-panel` común.
6. **Carga rápida asimétrica.** Alerta tiene «Pegar reporte completo»; el
   compromiso no. Añadir un bloque equivalente o reutilizar el parser de
   reporte/relatoría con prellenado y confirmación explícita.

---

## 5. Alta vs edición: reglas recomendadas

| Aspecto | Alta | Edición |
|---|---|---|
| Carga inicial | Sin registro canónico; defaults vacíos; aplica `tituloInicial` / `accionInicial` / `nombreInicial` solo si el campo está vacío | Carga el registro y sus subrecursos; si está bloqueado o en solo lectura, muestra consulta |
| Prellenado externo | Permitido desde «Buscar o crear», propuesta IA o contexto (caso/reunión/espacio), siempre sin guardar | No aplica; no pisar valores del usuario |
| Cabecera | «Nuevo …» / «Registrar …» | Código + título + insignias + «Modificar» |
| Cuerpo | Vínculos y HITL primero; formulario completo | Formulario completo o secciones con edición; subrecursos plegables |
| Pie | «Cancelar» + «Registrar …» | «Cancelar» + «Guardar cambios»; en lectura, solo cerrar/acciones |
| Persistencia | `POST` (uno o varios registros); devuelve el creado | `PATCH` con solo campos cambiados; si no hay cambios, no llama a la API |
| Validación | Bloqueantes deshabilitan el guardado; el backend valida igual | Solo valida cambios; errores 409/422 mapeados |
| IA | Puede proponer y prellenar; nunca guarda | Puede proponer cambios (diff); requiere aprobación explícita |
| Auditoría | Registra el alta y, si aplica, `iaExtraccionId` / `iaCamposAprobados` | Registra el cambio y conserva la auditoría de la propuesta |

---

## 6. Patrón homogéneo recomendado

### 6.1 Contrato de componente

```ts
// Un panel de entidad debe exponer, como mínimo:
inputs:
  entidad: Entidad | null;          // null => alta
  modoInicial?: 'ver' | 'editar';   // opcional, como en app-alerta-panel
  borradorInicial?: Partial<Entidad>; // prellenado externo
  contexto?: { caso?: ...; reunion?: ...; mesa?: ... };
  puedeModificar: boolean;
  soloLectura: boolean;
  guardando: boolean;
  errorGuardado?: string | null;
  aviso?: string | null;
outputs:
  cerrar: void;
  creado: Entidad;
  actualizado: Entidad;
  guardar: PatchEntidad;
  registrar: AltaEntidad;
```

El componente no conoce HTTP ni permisos: recibe estado y emite intenciones,
igual que `app-modal-panel`. El contenedor (`alertas.page`, `compromisos.page`,
`ModalViewPage`) decide qué endpoint llamar y refresca el listado.

### 6.2 Estructura visual

```
[drawer]
  Cabecera    código (si existe) · icono · título · insignias · subtítulo
              acciones: [Editar] [Procesar] [Compartir] [Anular] [Cerrar]
  Subcabecera avisos / error de guardado / estado de carga (opcional)
  Cuerpo
    1. Vínculos (app-seccion-vinculos o app-vinculos-panel)
    2. HITL / IA (app-campos-faltantes, app-campos-no-parseados,
       bloque de propuestas si hay extracción)
    3. Formulario principal en secciones (details si es extenso)
    4. Subrecursos plegables (solo si hay datos o es editable)
    5. Adjuntos y trazabilidad (auditoría, creado/modificado, IA)
  Pie         [Cancelar] [acción primaria: Registrar / Guardar cambios]
[/drawer]
```

- **Secciones plegables:** `<details>` con `<summary>`; abiertas solo si tienen
  contenido relevante. No renderizar secciones vacías salvo que sean editables.
- **Acciones de cabecera:** solo las que aplican al modo; las de escritura se
  ocultan o deshabilitan en solo lectura.
- **Pie fijo:** siempre la acción principal a la derecha; deshabilitar mientras
  `guardando` o si faltan bloqueantes; mostrar el motivo en `title` o debajo.
- **Jerarquía de errores:** error de carga con «Reintentar» en el cuerpo; error
  de guardado en la subcabecera o junto al pie; error de campo junto al campo.
- **Vínculos siempre visibles** al inicio del alta/edición; en lectura pueden
  ir en un plegable.
- **IA y HITL**: el bloque de propuestas va antes del formulario, nunca aplica
  solo; reutiliza `app-diff-view`, `app-campos-faltantes` y
  `app-campos-no-parseados` (ver `PATRONES_PROPUESTAS.md`).

### 6.3 Ciclo de vida del modal

```mermaid
flowchart TD
    A[Click Ver / Editar / Nuevo] --> B{¿Hay entidad?}
    B -- Sí --> C[Cargar entidad + subrecursos]
    B -- No --> D[Inicializar borrador vacío o prellenado]
    C --> E[Montar app-modal-panel en el modo]
    D --> E
    E --> F[Usuario lee, edita o completa secciones]
    F --> G{¿Guardar?}
    G -- No --> H[Cancelar / Escape / velo]
    H --> I{¿Pila y bloqueado?}
    I -- Bloqueado --> F
    I -- Cerrable --> J[salirModal y devolver foco]
    G -- Sí --> K[Validar localmente]
    K -- Faltan bloqueantes --> L[Mostrar error y mantener modal]
    L --> F
    K -- Válido --> M[Emitir intención al contenedor]
    M --> N{POST / PATCH OK}
    N -- Error --> O[Mostrar error y mantener modal]
    O --> F
    N -- OK --> P[Refrescar listado / marcar recién creado]
    P --> J
```

---

## 7. Checklist para un modal de alta/edición

- [ ] Usa `app-modal-panel` (`variante="drawer"` por defecto) o replica
      exactamente su cabecera, cuerpo, pie, foco, `Escape` y `salirModal`.
- [ ] Define explícitamente los modos `alta`, `ver` y `editar`; no mezcla
      formulario de edición con lectura sin un estado claro.
- [ ] La cabecera muestra `codigo` (si existe), título, insignias de estado/
      riesgo y acciones permitidas; el botón cerrar siempre está presente.
- [ ] El cuerpo sigue el orden: vínculos → IA/HITL (si aplica) → formulario/
      secciones → subrecursos plegables → adjuntos/trazabilidad.
- [ ] Las secciones plegables usan `details/summary` y solo se pintan si hay
      datos o son editables.
- [ ] El pie es fijo y muestra «Cancelar» + acción primaria; el estado
      `guardando` deshabilita ambos y cambia el texto.
- [ ] El alta admite prellenado (`tituloInicial`, `accionInicial`,
      `nombreInicial`, `borradorIa`) sin pisar lo que el usuario ya escribió.
- [ ] La edición envía solo los campos cambiados y no llama a la API si no hay
      cambios.
- [ ] Los campos obligatorios se marcan con `.campo-obligatorio`; los
      bloqueantes de IA deshabilitan el guardado y se muestran aparte.
- [ ] Se muestran estados de carga, error de carga con «Reintentar» y error de
      guardado con `role="alert"`.
- [ ] Los permisos (`puedeModificar`, `soloLectura`, `puedeEscribirSeguimiento`,
      `puedePriorizar`, capacidades de IA) ocultan o deshabilitan acciones y
      campos, no solo el botón final.
- [ ] La ficha de lectura tiene acciones de escritura claras (botón «Modificar»
      o edición inline) y no depende de la cabecera para la acción principal.
- [ ] `ModalViewPage` puede montar el mismo componente con entidad `null` y los
      inputs de contexto necesarios.
- [ ] Los subrecursos (destinatarios, revisiones, especies, derivaciones,
      vínculos, adjuntos) comparten el mismo patrón de lista + alta/edición +
      confirmación de borrado + estado de error.
- [ ] Los mensajes de error están en español y mapeados con `aErrorApi`; nunca
      se usan `window.alert`, `window.confirm` ni `window.prompt`.
- [ ] Pruebas: alta, edición con diff, prellenado, cancelación con `Escape`,
      bloqueo durante guardado, permisos de solo lectura y pila de modales.

---

## 8. Patrones relacionados

- `docs/09_patrones/PATRONES_DISENO_E_INTERACCION.md` §2.1 (modal canónico),
  §2.2 (modal ↔ vista), §2.3 (vínculos), §2.12 (secciones acumulables).
- `docs/09_patrones/PATRONES_HITL_CAMPOS_FALTANTES.md` (niveles bloqueante /
  recomendado / opcional / inferido / no parseado).
- `docs/09_patrones/PATRONES_LLM_EXTRACCION.md` (contrato de extracción).
- `docs/09_patrones/PATRONES_PROPUESTAS.md` (presentación y validación de
  propuestas de IA).
- `docs/09_patrones/PATRONES_BUSCAR_O_CREAR.md` (prellenado del alta desde el
  buscador).
- `docs/09_patrones/AUDITORIA_PATRONES.md` §2.2 (inventario de modales ad-hoc).