# Patrón de vínculos en el modal de entidad: chips + combobox natural + cadena de pertenencia

**Fecha:** 2026-12-31
**Alcance:** sección de vínculos de los modales de entidad (`app-compromiso-panel`,
`app-alerta-panel`) y su reutilización en reuniones, clima social y casos.
Complementa `PATRONES_MODAL_ALTA.md`, `PATRONES_BUSCAR_O_CREAR.md` y
`PATRONES_ACTORES_MATCH.md`.

---

## 1. Problema

En `compromiso-panel` convivían dos formas de crear vínculos:

| Ubicación | Componente | Cómo se crea | Problema |
|---|---|---|---|
| Alta (`modoAlta`) | `app-seccion-vinculos` + `app-buscador-entidad` | Chips por tipo de entidad + combobox de búsqueda | Correcto, pero sólo existía en el alta. |
| Ficha / edición | `app-vinculos-panel` dentro de un `<details>` | Formulario con input «Destino (UUID o código)» | El usuario debe conocer un UUID/código; no hay búsqueda ni coincidencia; queda escondido en un plegable. |
| Alerta (`alerta-panel`) | `app-seccion-vinculos` + `app-buscador-entidad` + combobox de caso | Chips + búsqueda inline | Referencia de buenas prácticas. |

El patrón equivalente en `alerta-panel` demuestra que el usuario espera:

1. Ver **chips** de lo ya vinculado al inicio del modal.
2. Pulsar un chip vacío («+ Caso», «+ Reunión», …) y buscar por
   nombre/código en un **combobox inline**, sin salir del modal.
3. Ver la **cadena de pertenencia** (compromiso → reunión → caso → mesa) para
   entender la jerarquía sin abrir otros registros.
4. Nunca escribir un UUID a mano.

---

## 2. Patrón elegido

> **Chips + combobox de búsqueda inline + cadena de pertenencia.**
> Un vínculo se crea buscando y eligiendo una entidad existente (o abriendo su
> alta), nunca escribiendo un identificador. El modal no persiste nada hasta
> que el usuario confirma la acción del vínculo.

### 2.1 Piezas

| Pieza | Responsabilidad |
|---|---|
| `app-seccion-vinculos` (`shared/ui/seccion-vinculos.component.ts`) | Cabecera «Vínculos», chips por tipo de entidad (`app-vinculo-entidad`) y botones «+» para vincular. Emite `vincular`, `quitar`, `abrir`. |
| `app-buscador-entidad` (`shared/ui/buscador-entidad.component.ts`) | Combobox de búsqueda por código/título con `resultados`, `cargando`, `error`; emite `buscar`, `elegir`, `cerrar`, `crear`. |
| `ItemVinculoSeccion` | `{ tipo, vinculo: { tipo, id, codigo, titulo } \| null, editable? }`. Es la fuente de verdad de la sección. |
| Cadena de pertenencia | `<ol class="cadena-pertenencia">` con los eslabones disponibles (compromiso, reunión, caso, mesa) y enlaces a su ficha. |
| Combobox de búsqueda por tipo | En el alta, un solo componente `app-buscador-entidad` cambia de `tipo` según el chip pulsado (`caso`, `reunion`, `mesa`, `demanda`). |

### 2.2 Flujo

```mermaid
flowchart TD
    A[Modal abierto] --> B[Sección Vínculos con chips al inicio]
    B --> C{Usuario pulsa + Tipo}
    C --> D[Combobox inline de búsqueda]
    D --> E[Escribe código o título]
    E --> F[Consulta la API del tipo]
    F --> G{Resultados}
    G -- Elegir --> H[Chip actualizado + Cadena de pertenencia]
    G -- Crear --> I[Navega al alta de la entidad]
    G -- Cerrar --> B
    H --> J[Confirmar / guardar el vínculo]
```

### 2.3 Reglas de interacción

- **Siempre visibles** en alta y edición; en lectura pueden ir en un plegable.
  El orden del cuerpo del modal es: vínculos → IA/HITL → formulario/secciones.
- **Chip vacío = invitar a vincular**; chip con vínculo = enlace a la ficha o
  abrir el editor contextual. El botón «×»/«Quitar» pide confirmación en el
  editor, no borra al instante.
- **Un solo combobox activo**: al pulsar otro chip se cierra el anterior y se
  reinicia la búsqueda (debounce 250–350 ms, turno incremental para descartar
  respuestas viejas).
- **Crear**: si la entidad no existe, `crear` navega a su alta
  (`rutaCrearEntidad`) o abre el alta inline; al volver, el vínculo se elige
  de nuevo. Nunca se crea implícitamente.
- **Cadena de pertenencia**: se muestra cuando hay al menos un vínculo; cada
  eslabón enlaza a su ficha. Si la reunión no trae caso, se muestra igual.
- **Persistencia**: en el alta el vínculo vive en el borrador (se envía con el
  `POST` de la entidad); en edición se guarda con el `PATCH` puntual del campo
  (p. ej. `casoId`, `reunionId`, `mesaId`). No se escribe nada al buscar ni al
  elegir en el combobox.

### 2.4 Accesibilidad

- Cada chip/botón es `<button type="button">` con `aria-label` que incluye el
  tipo de entidad.
- El combobox usa `aria-label` descriptivo, `role="listbox"` en resultados y
  `role="option"` en cada candidato; `Escape` cierra la lista.
- Estados de carga/error con `role="status"` / `role="alert"`; sin
  `window.prompt` ni `window.confirm`.

---

## 3. Implementación en `compromiso-panel`

`compromiso-panel.component.ts` expone:

- `vinculosAlta` (modo alta): `caso`, `reunion`, `mesa`, `demanda` a partir de
  `casoElegido`, `reunionElegida`, `espacioElegido` y la demanda del borrador.
- `vinculosDetalle` (ficha): `caso`, `reunion`, `mesa` a partir de
  `casoPertenencia`, `reunionVinculada` y `mesaPertenencia`.
- `abrirBuscadorVinculo` / `elegirVinculo` / `quitarVinculo` / `abrirVinculo`
  para el alta.
- `alVincularDetalle` / `alAbrirVinculoDetalle` / `alQuitarVinculoDetalle` para
  abrir el editor contextual (`iniciarEdicionCaso`, `iniciarEdicionReunion`)
  desde los chips de la ficha.

La sección de la ficha usa `app-seccion-vinculos` por encima de la «Cadena de
pertenencia». Los vínculos suaves (`deriva_de` / `vinculado_a`) se mantienen en
`app-vinculos-panel`, pero la creación de vínculos estructurales (caso, reunión,
mesa, demanda) sigue el patrón de chips + combobox.

---

## 4. Cómo aplicarlo a reuniones, clima social y casos

### 4.1 Reuniones (`reunion-modal`)

- Chips: **Caso** (pertenencia), **Mesa / espacio** (opcional) y
  **Acta / documento** (opcional).
- Combobox de caso contra `GET /v1/cases?q=`; combobox de mesa contra
  `GET /v1/mesas?q=`; `crear` abre el alta de caso/mesa.
- La cadena muestra `Reunión → Caso → Mesa`.
- El vínculo se guarda con el `POST/PATCH` de la reunión; no en la búsqueda.

### 4.2 Clima social (`clima-social` / `app-clima-social-crear`)

- Chips: **Caso**, **Compromiso** (opcional) y **Documento fuente**.
- Combobox de caso y de compromiso (por código/título); el caso puede heredar
  región y sector.
- Mostrar la cadena `Clima → Caso → Compromiso` cuando exista compromiso.
- El clima no crea compromisos ni casos; sólo los referencia por `id`.

### 4.3 Casos (`caso-panel` / demanda)

- Chips: **Mesa / espacio**, **Reunión** y **Compromiso** (inverso de la
  relación principal).
- En la ficha del caso la sección se muestra en lectura; en alta/edición usa el
  mismo combobox y la cadena `Caso → Mesa → Reunión → Compromiso`.
- El desvincular un caso de un compromiso puede responder `409`/`422` por
  reglas de negocio: mostrar el mensaje del backend sin cerrar el modal.

---

## 5. Checklist

- [ ] La sección Vínculos está al inicio del alta/edición y usa
      `app-seccion-vinculos` con chips.
- [ ] No existe ningún input de «UUID o código» para crear vínculos.
- [ ] Cada chip vacío abre un `app-buscador-entidad` con búsqueda por
      código/título, debounce y turno incremental.
- [ ] Elegir un candidato actualiza el chip y la cadena de pertenencia sin
      escribir en la base.
- [ ] «Crear» navega al alta de la entidad o abre su alta inline; nunca crea
      implícitamente.
- [ ] Quitar un vínculo pide confirmación en el editor/acción explícita.
- [ ] La cadena de pertenencia muestra los eslabones disponibles con enlace a
      su ficha.
- [ ] `aria-label`, `role="status"`, `listbox`/`option`, `Escape`, sin
      diálogos nativos.
- [ ] Pruebas: buscar/elegir caso, reunión y mesa; crear navega; quitar con
      confirmación; chip refleja el vínculo; cadena correcta.
