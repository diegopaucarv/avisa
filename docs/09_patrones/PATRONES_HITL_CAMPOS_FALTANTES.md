# Patrón HITL: campos faltantes, inferidos y no parseados

**Fecha:** 2026-12-31
**Alcance:** toda extracción asistida por IA que deje propuestas para
`core.compromisos` (alta individual `app-ia-alta` y extracción masiva desde
PDFs). Complementa `PATRONES_LLM_EXTRACCION.md`.

---

## 1. Principio

> **Una propuesta nunca es un registro.** La IA propone valores; el humano
> completa lo que falta y confirma las FKs. La UI debe decirle **qué falta**,
> **qué tan obligatorio es** y **qué información del documento no se pudo
> parsear**, sin bloquearlo más de lo necesario y sin ocultarle nada.

El patrón tiene tres piezas:

1. **Campos faltantes con nivel de obligatoriedad** (bloqueante / recomendado /
   opcional).
2. **Campos inferidos** (el LLM los dedujo, no los leyó) → marcar «revisar».
3. **Campos no parseados** (están en el documento pero no cupieron en el
   esquema) → mostrar como pistas accionables.

---

## 2. Niveles de obligatoriedad

| Nivel | Nombre | Significado | Efecto en la UI | Efecto al guardar |
|---|---|---|---|---|
| **1** | `bloqueante` | Sin este campo el registro no es válido (mínimo por fila). | Badge rojo + contador en la cabecera + campo resaltado en el formulario. | **Impide guardar** hasta completarlo. |
| **2** | `recomendado` | Campo importante para el seguimiento, pero el registro puede existir sin él. | Badge ámbar + lista plegable «Recomendado completar». | Permite guardar con advertencia. |
| **3** | `opcional` | Campo de enriquecimiento (clima, riesgo, percepción, etc.). | Badge gris + lista plegable «Opcionales». | Permite guardar sin advertencia. |
| **4** | `inferido` | El LLM dedujo el valor; no está explícito en el documento. | Badge azul «Inferido · revisar» junto al campo. | Permite guardar; el valor se conserva si el usuario lo acepta. |

### 2.1 Qué es bloqueante por clase

| Clase | Campos bloqueantes |
|---|---|
| `compromiso` | `clase`, `caso_id` (o `reunion_id`), `unidad_responsable_id`, `fecha_inicio`, `accion_compromiso`, `tipo_compromiso`, `cadencia_meses` |
| `accion_sensible` | `clase`, `unidad_responsable_id`, `fecha_inicio`, `accion_compromiso`, `tipo_compromiso`, `cadencia_dias` (+ `madurez_probatoria`, por defecto `verbal`) |
| `multisectorial` | `clase`, `mesa_id`, `unidad_responsable_id`, `fecha_inicio`, `accion_compromiso`, `tipo_compromiso`, `cadencia_meses` |

> `fecha_inicio` se infiere de la fecha de la reunión cuando el documento no la
> trae; en ese caso se agrega a `campos_inferidos` y la UI lo muestra como
> «inferido · revisar». Si no hay fecha de reunión, queda como bloqueante.

### 2.2 Regla de FKs

Las FKs (`*_id`) **siempre** son bloqueantes y **siempre** las confirma el
usuario, aunque el LLM haya propuesto un texto sugerido
(`unidad_responsable_texto`, `caso_texto`, `mesa_texto`, etc.). La UI muestra la
sugerencia como placeholder/ayuda, nunca como valor canónico.

### 2.3 Regla de campos generados

`id`, `codigo_compromiso`, `estado_id`, fechas de creación/edición,
`creado_por`, `version`, `es_legado`, `anulado_*`, `region_id`,
`priorizado_origen`, `ia_*` **no** se muestran como faltantes: se generan solos.

---

## 3. Cómo se le indica al usuario

### 3.1 En la extracción masiva (PDFs)

Cada propuesta se muestra como una tarjeta con:

```
┌─ Propuesta 3 · confianza alta · origen: tabla_compromisos ─────────────┐
│ Acción: Impulsar la ampliación de la plataforma de descarga del DPA…   │
│ Clase: compromiso · Tipo: Proyectos e intervenciones                   │
│ Inicio: 2026-08-06 · Responsable sugerido: PRODUCE                     │
│                                                                        │
│ ⚠ Faltan 3 campos bloqueantes                                          │
│   • Caso / reunión (FK)          [Elegir caso]                         │
│   • Unidad responsable (FK)      [Elegir área]  sugerido: PRODUCE      │
│   • Cadencia (meses)             [1–10]                               │
│                                                                        │
│ ◐ Recomendado completar (2): fecha_vencimiento, estado_seguimiento     │
│ ○ Opcionales (8): clima_social, riesgo_recurrencia, …                  │
│                                                                        │
│ ◇ Inferidos · revisar (6): nivel_gobierno, clima_social, …             │
│                                                                        │
│ ▸ Información del documento no parseada (4)                            │
│   • «S/ 34 millones» → posible monto (sin campo en el esquema)         │
│   • «Plazo: Prioritario» → fecha_vencimiento (plazo cualitativo)       │
│                                                                        │
│ [Revisar y completar]  [Descartar]                                     │
└────────────────────────────────────────────────────────────────────────┘
```

- **Contador en la cabecera del lote:** «12 propuestas · 9 con bloqueantes ·
  3 listas para revisar».
- **Filtro:** «Solo con bloqueantes», «Solo inferidos», «Con no parseados».
- **Acción principal:** «Revisar y completar» abre el formulario de alta
  prellenado con los valores propuestos; los bloqueantes faltantes quedan
  resaltados y el botón de guardar permanece deshabilitado hasta completarlos.
- **Acción secundaria:** «Descartar» marca la propuesta como rechazada (no
  borra la auditoría).

### 3.2 En el alta individual (`app-ia-alta`)

Después de «Generar propuestas», debajo del diff:

```
┌─ Para completar antes de guardar ─────────────────────────────────────┐
│ 🔴 Bloqueantes (2)                                                     │
│   • Caso / reunión — no propuesto                                      │
│   • Cadencia (meses) — no encontrada en el documento                   │
│ 🟡 Recomendado (1): fecha_vencimiento                                  │
│ ⚪ Opcionales (5): clima_social, riesgo_recurrencia, …                  │
│ 🔵 Inferidos · revisar (4): nivel_gobierno, clima_social, …            │
│ ▸ No parseado en el documento (2): «S/ 34 millones», «Plazo: …»        │
└────────────────────────────────────────────────────────────────────────┘
```

- Los campos bloqueantes faltantes se muestran **siempre** (aunque no haya
  propuesta) para que el usuario sepa qué le falta.
- Al aplicar los campos aprobados, el formulario recibe los valores y la lista
  de faltantes se recalcula: los que ya tienen valor desaparecen.
- El botón «Guardar» del formulario se deshabilita si queda algún bloqueante.

### 3.3 Convenciones visuales

| Nivel | Color | Icono | Etiqueta |
|---|---|---|---|
| Bloqueante | rojo (`--red`) | `!` / candado | «Obligatorio» |
| Recomendado | ámbar (`--amber`) | `◐` | «Recomendado» |
| Opcional | gris (`--muted`) | `○` | «Opcional» |
| Inferido | azul (`--blue`) | `◇` | «Inferido · revisar» |
| No parseado | violeta/neutro | `▸` | «En el documento, no parseado» |

- Los badges usan las variables del tema (`--red-pale`, `--amber-pale`,
  `--blue-pale`, `--canvas`), nunca hex hardcodeados.
- Los contadores usan `aria-label` y `role="status"` para lectores de pantalla.
- Las listas de recomendados/opcionales/no parseados son plegables
  (`<details>` o botón con `aria-expanded`), abiertas por defecto sólo si hay
  bloqueantes.

---

## 4. Campos no parseados

### 4.1 Qué son

Datos relevantes que **están en el documento** pero que el LLM no pudo mapear a
un campo del esquema. Ejemplos reales de la corrida de diagnóstico:

- «El proyecto promovido por FONDEPES tendría un costo de aproximadamente
  S/ 34 millones.» → `campo_sugerido: null`, motivo: monto sin campo.
- «Plazo: Prioritario» → `campo_sugerido: fecha_vencimiento`, motivo: plazo
  cualitativo.
- «Solicitaron medidas de apoyo económico, planteándose la posibilidad de
  acceder a un bono» → demanda no atendida como compromiso.
- «Las páginas 4 a 12 no contienen texto extraíble» → advertencia de OCR.

### 4.2 Cómo se muestran

- Lista plegable «Información del documento no parseada (N)».
- Cada ítem: cita breve (máx. 2 líneas), `campo_sugerido` si existe y motivo.
- Acciones:
  - **«Usar como nota»** → copia la cita a `notas` del compromiso.
  - **«Mapear a campo»** → si `campo_sugerido` existe, abre ese campo en el
    formulario con la cita como valor sugerido (el usuario decide).
  - **«Descartar»** → oculta el ítem en esta revisión (no borra la auditoría).
- Los no parseados **no** bloquean el guardado; son pistas.

### 4.3 Advertencias del documento

Las `advertencias` (p. ej. «El documento no consigna fechas de vencimiento ni
cadencias») se muestran como una nota informativa en la cabecera de la
propuesta, no como error.

---

## 5. Contrato de datos

### 5.1 `CampoFaltante`

```ts
type NivelFaltante = 'bloqueante' | 'recomendado' | 'opcional';

type CampoFaltante = {
  campo: string;          // nombre canónico (snake_case o camelCase del contrato)
  nivel: NivelFaltante;
  motivo: string;         // por qué falta
  sugerencia: string | null; // texto sugerido por el LLM (p. ej. unidad_responsable_texto)
};
```

### 5.2 `CampoNoParseado`

```ts
type CampoNoParseado = {
  texto: string;              // cita breve del documento
  campo_sugerido: string | null;
  motivo: string;
};
```

### 5.3 `PropuestaCompromiso`

```ts
type PropuestaCompromiso = {
  extraccionId: string;
  documento: { titulo: string | null; fecha: string | null; ... };
  compromiso: Record<string, unknown>; // valores propuestos (snake_case)
  faltantes: CampoFaltante[];
  camposInferidos: string[];
  camposNoParseados: CampoNoParseado[];
  advertencias: string[];
  confianza: 'alta' | 'media' | 'baja';
  origen: 'tabla_compromisos' | 'tabla_conclusiones' | 'narrativa' | 'recomendacion' | 'otro';
};
```

### 5.4 Reglas del backend

1. `calcularFaltantes(compromiso)` es determinista y se ejecuta **después** de
   normalizar la salida del LLM.
2. Las FKs se marcan siempre como `bloqueante`, con `sugerencia` tomada del
   campo `*_texto` correspondiente.
3. Los campos generados (`id`, `codigo_compromiso`, `estado_id`, etc.) se
   excluyen de `faltantes`.
4. `camposInferidos` viene del LLM (`campos_inferidos`); el backend lo filtra a
   campos conocidos y lo devuelve tal cual.
5. `camposNoParseados` viene del LLM (`campos_no_parseados`); el backend lo
   normaliza y lo devuelve.
6. La propuesta se persiste en `core.compromiso_ia_extracciones` con
   `estado = 'borrador'`; nunca se escribe `core.compromisos` desde la
   extracción.

---

## 6. Flujo de revisión

```mermaid
flowchart TD
    A[PDF / relatoría] --> B[OCR a .txt]
    B --> C[LLM structured output]
    C --> D[Normalizar + calcular faltantes]
    D --> E[Propuesta en borrador]
    E --> F{¿Tiene bloqueantes?}
    F -- Sí --> G[Mostrar panel HITL y abrir formulario]
    F -- No --> H[Mostrar propuesta lista para revisar]
    G --> I[Usuario completa FKs y cadencia]
    H --> I
    I --> J[Guardar alta canónica]
    J --> K[Marcar extracción como aplicada]
```

- El usuario puede **editar** cualquier valor propuesto antes de guardar.
- El usuario puede **rechazar** la propuesta (estado `rechazada`).
- El usuario puede **aceptar** los campos inferidos o limpiarlos.
- Si el usuario guarda sin completar un bloqueante, el backend responde `422`
  con el detalle del campo (la UI ya lo deshabilita, pero el backend valida).

---

## 7. Checklist de implementación

- [ ] `calcularFaltantes` con los tres niveles y las FKs como bloqueantes.
- [ ] `camposInferidos` y `camposNoParseados` en la respuesta y en la auditoría.
- [ ] Componente `app-campos-faltantes` reutilizable (niveles, contadores,
      sugerencias).
- [ ] Componente `app-campos-no-parseados` reutilizable (cita, campo sugerido,
      acciones).
- [ ] `app-ia-alta` muestra el panel HITL y recalcula al aplicar campos.
- [ ] Extracción masiva muestra tarjetas con el panel HITL y «Revisar y
      completar».
- [ ] El formulario de alta deshabilita «Guardar» mientras haya bloqueantes.
- [ ] Tests: FKs siempre bloqueantes; campos generados excluidos; inferidos y
      no parseados pasan intactos; propuesta nunca escribe el canónico.
