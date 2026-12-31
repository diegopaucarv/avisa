# Patrón «Buscar o crear» para los botones de alta

**Fecha:** 2026-12-31
**Alcance:** todos los botones «Nuevo / Crear» del launcher de Inicio y de los
listados de entidades (casos, alertas, reuniones, mesas, compromisos, acciones
sensibles, multisectoriales, documentos, productos y directorio).

---

## 1. Problema

Los botones de alta abrían directamente el modal de creación. Eso obligaba al
usuario a crear un registro nuevo aunque ya existiera uno parecido, y lo sacaba
del listado sin darle la oportunidad de buscar primero. El resultado era
duplicación de entidades y un flujo de alta desconectado de la búsqueda.

---

## 2. Comportamiento

Al pulsar un botón de alta (o llegar con `?registrar=<entidad>`):

1. **No se abre el modal.** El listado de la entidad se lleva al inicio
   (`window.scrollTo({ top: 0, behavior: 'smooth' })`).
2. **El buscador queda enfocado y listo para escribir** (`modoCrear`), con un
   borde/realce azul y un placeholder específico:
   «Escriba para buscar una <entidad> o pulse Enter para crear una nueva…».
3. **Se limpia el filtro de búsqueda** y se muestra la lista de la entidad
   elegida (solo esa entidad; no se mezclan tipos).
4. **Mientras escribe**, la lista se filtra en vivo (comportamiento normal del
   buscador).
5. **Si pulsa Enter:**
   - Si el texto coincide exactamente con el código o el título/nombre de un
     registro de la lista → se abre ese registro (vista/edición).
   - Si no coincide con ninguno → el texto se convierte en el **título/nombre**
     de una entidad nueva y se abre el modal de alta existente **prellenado**
     con ese texto.
6. **Si hace clic en un resultado** de la lista → se abre ese registro, como
   siempre.
7. El modal de alta conserva su comportamiento actual: el usuario completa el
   resto de campos y guarda. El patrón no crea nada por sí solo.

```
┌─ Listado de Alertas tempranas ───────────────────────────────────────┐
│ [🔍 Escriba para buscar una alerta o pulse Enter para crear una…]    │
│  Escriba para buscar una alerta existente o pulse Enter para crear   │
│  una nueva con ese título.                                           │
│                                                                      │
│  (la tabla se filtra en vivo con el texto escrito)                   │
└──────────────────────────────────────────────────────────────────────┘
        │ Enter con coincidencia exacta          │ Enter sin coincidencia
        ▼                                        ▼
  Abre la alerta existente              Abre «Nueva alerta» con
  (vista/edición)                       Título = texto escrito
```

---

## 3. Contrato de implementación

Cada listado que adopta el patrón tiene:

- `modoCrear = signal(false)`: activa el realce y el hint.
- `tituloInicial = signal('')`: texto que se pasará al modal de alta.
- `buscarInput = viewChild<ElementRef<HTMLInputElement>>('buscar<Entidad>')`:
  referencia al input para enfocarlo.
- Un método `activarBuscarOCrear()` (o el efecto de `?registrar=`):
  - pone `modoCrear(true)`, limpia `tituloInicial` y la búsqueda;
  - hace `scrollTo(0)` y `focus()` en el input.
- Un método `alEnterBuscar(evento)`:
  - lee el texto del input;
  - busca una coincidencia exacta por código o título/nombre en la lista;
  - si existe, abre el registro; si no, llama a `abrirAlta(texto)`.
- El modal de alta recibe un input de prellenado:
  - `tituloInicial` (documentos, productos, reuniones, mesas, casos, alertas),
  - `accionInicial` (compromisos, acciones sensibles, multisectoriales),
  - `nombreInicial` (actores, organizaciones, instituciones, locales,
    autoridades).
- El modal aplica el texto solo si el campo está vacío, para no pisar lo que el
  usuario ya escribió.

### 3.1 Estilos globales

En `angular/src/styles/global.css`:

- `.search-field--crear`: borde y halo azul del buscador en modo crear.
- `.modo-crear-hint`: texto de ayuda bajo la barra de filtros.

### 3.2 Accesibilidad

- El input conserva su `aria-label`.
- El hint usa `role="status"`.
- Enter en el buscador no envía formularios (en el alta de alertas se hace
  `preventDefault` en `keydown.enter`).

---

## 4. Vistas cubiertas

| Entidad | Listado | Modal de alta | Prellenado |
|---|---|---|---|
| Alertas tempranas | `alertas.page` | `alerta-panel` | `borradorInicial.titulo` |
| Casos | `casos.page` | `caso-panel` | `tituloInicial` |
| Reuniones | `reuniones.page` | `reunion-modal` | `tituloInicial` |
| Mesas / espacios | `mesas.page` | `mesa-modal` | `tituloInicial` |
| Compromisos PRODUCE | `compromisos.page` | `compromiso-panel` | `accionInicial` |
| Acciones sensibles | `acciones-sensibles.page` | `alta-seguimiento` | `accionInicial` |
| Compromisos multisectoriales | `multisectoriales.page` | `alta-seguimiento` | `accionInicial` |
| Documentos | `documentos.page` | `documento-panel` | `borradorInicial.titulo` |
| Productos del diálogo | `resultados.page` | `producto-modal` | `tituloInicial` |
| Actores | `actores.page` | `actor-panel-alta` | `nombreInicial` |
| Organizaciones | `organizaciones.page` | `actor-panel-alta` | `nombreInicial` |
| Instituciones | `instituciones.page` | `institucion-modal` | `nombreInicial` |
| Locales | `locales.page` | `local-modal` | `nombreInicial` |
| Autoridades | `autoridades.page` | `autoridad-modal` | `nombreInicial` |

Los botones «Nuevo» de cada listado llaman a `activarBuscarOCrear()`; los
enlaces del launcher con `?registrar=<entidad>` activan el mismo modo en el
listado correspondiente.

---

## 5. Reglas

1. **Nunca crear sin confirmación.** El patrón solo prellena el modal; el alta
   ocurre cuando el usuario guarda.
2. **La búsqueda es de la entidad del listado.** No se mezclan resultados de
   otras entidades.
3. **Enter con coincidencia exacta abre el registro existente.** Enter sin
   coincidencia abre el alta con el texto como título/nombre.
4. **No pisar lo escrito.** El modal solo aplica el texto inicial si el campo
   está vacío.
5. **El foco vuelve al buscador** al cancelar el alta (comportamiento normal de
   los modales).
6. **Sin diálogos nativos.** No se usa `window.prompt`/`confirm`; todo ocurre en
   el listado y el modal canónico.

---

## 6. Checklist para una nueva entidad

- [ ] El listado tiene un input de búsqueda con `#buscar<Entidad>`.
- [ ] El botón «Nuevo» llama a `activarBuscarOCrear()`.
- [ ] El efecto de `?registrar=` activa `modoCrear` y enfoca el buscador.
- [ ] `alEnterBuscar` busca coincidencia exacta y, si no hay, abre el alta con
      el texto.
- [ ] El modal de alta acepta `tituloInicial` / `accionInicial` /
      `nombreInicial` y lo aplica solo si el campo está vacío.
- [ ] El input tiene `[class.search-field--crear]="modoCrear()"` y el hint
      `.modo-crear-hint`.
- [ ] Pruebas: Enter con coincidencia abre el registro; Enter sin coincidencia
      abre el alta con el texto; el botón «Nuevo» no abre el modal directamente.
