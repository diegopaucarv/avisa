# Patrones de diseño, funciones e interacción vigentes en AVISA

**Fecha:** 2026-12-30
**Rama:** `avisa-diego`
**Propósito:** fuente única de los patrones que ya usa la SPA Angular y la API Next. Toda nueva pantalla, modal, sección o endpoint debe reutilizarlos.

---

## 1. Arquitectura y convenciones generales

- **SPA Angular** en `angular/src/app/` con `ChangeDetectionStrategy.OnPush`, señales (`signal`, `computed`, `input`, `output`) y componentes standalone.
- **API Next** en `app/api/v1/**/route.ts`; acceso a datos en `lib/db/repos/*.ts`.
- **Sesión y RLS**: `requireSession`, `withSession({ usuarioId, rolCodigo }, client => ...)`, `jsonOk`, `jsonError`, `ApiError`.
- **Errores**: `aErrorApi(fallo)` en la SPA; mensajes en español; códigos 400/401/403/404/409/422.
- **Mapeo de dominio**: `angular/src/app/dominio/mapeo.ts` (`esRegistro`, `texto`, `numero`, `booleano`, `lista`, `leer`) y mappers `aX` por feature.
- **Consulta de datos**: `consulta<T>({ fuente })` (`core/http/consulta.ts`), `urlApi`, `urlConParametros`, `paramsDePagina`, `normalizarColeccion`.
- **Tema**: variables CSS (`--paper`, `--ink`, `--muted`, `--line`, `--blue`, `--blue-pale`, `--blue-dark`, `--amber`, `--red`, `--red-pale`, `--green`, `--green-pale`, `--canvas`). **Prohibido** hardcodear colores (`#fff`, `white`, etc.) en componentes; usar `var(--...)`.
- **Permisos**: `CapacidadesService` (un rol por sesión): `puedeEditar`, `puedeEliminar`, `esAdmin`, `puedeVerPii` (deuda), `puedeModificar(clasificacion)`, `puedeEscribirSeguimiento`, etc.
- **Feature flags**: `FeatureFlagsService` (`core/feature-flags/feature-flags.service.ts`).
- **Auditoría**: `audit.descargas`, `audit.datos_personales_acceso`; pantalla `/auditoria`.
- **Envíos**: `core.envios_comunicacion`; pantalla `/envios`.

---

## 2. Patrones de interacción

### 2.1 Modal canónico
- Primitiva: `app-modal-panel` (`shared/ui/modal-panel.component.ts`).
  - `variante="drawer" | "centrado"`, `tamano="normal" | "compacto"`.
  - Cabecera (`titulo`, `subtitulo`, `codigo`), cuerpo, pie (`modal-pie`), foco atrapado, `Escape`, `salirModal`, `esDialogoSuperior`.
- **No** usar `window.alert` / `window.confirm` / `window.prompt`. Todo diálogo es `app-modal-panel` o `app-anular-panel`.
- Modales existentes: `app-documento-panel`, `app-compromiso-panel`, `app-alerta-panel`, `app-reunion-modal`, `app-mesa-modal`, `app-actor-panel-alta`, `app-actor-panel`, `app-caso-panel`, `app-demanda-panel`, `app-evento-panel`, `app-local-modal`, `app-autoridad-modal`, `app-institucion-modal`, `app-producto-modal`, `app-sugerencia-form`.

### 2.2 Vista de página para cada modal (modal ↔ vista)
- `ModalViewPage` (`features/modal-view/modal-view.page.ts`) renderiza el modal como página completa.
- Rutas con `data: { titulo, entidad, volver }`; ejemplos: `/entrada/compromisos/nuevo`, `/repositorios/casos/nuevo`, `/repositorios/directorio/actores/nuevo`.
- `RUTA_CREAR_ENTIDAD` (`shared/ui/entidad-emojis.ts`) mapea tipo de entidad → ruta de creación.

### 2.3 Vínculos entre entidades
- `app-seccion-vinculos` (`shared/ui/seccion-vinculos.component.ts`): sección única «Vínculos»; solo se muestra si hay vínculo o es editable; ordena por `ORDEN_VINCULO`.
- `app-vinculo-entidad` (`shared/ui/vinculo-entidad.component.ts`): chip con icono/emoji + quitar; si no hay vínculo, botón «+» en círculo.
- `app-buscador-entidad` (`shared/ui/buscador-entidad.component.ts`): overlay grande (media pantalla) con resultados clicables y botones «Crear …» con emoji; en búsqueda general (`tipos`) los CREATE se apilan.
- Jerarquía: **Caso → Actor → Compromiso → Alerta → Organización/Institución → Local → Reunión/Mesa → Demanda → Documento → Evento → Producto → Sugerencia → Autoridad**.

### 2.4 Emojis e iconos
- **Maestro de emojis**: `shared/ui/entidad-emojis.ts` (`EMOJI_ENTIDAD`, `EMOJI_SECCION`, `emojiEntidad`, `emojiSeccion`, `RUTA_CREAR_ENTIDAD`). Todos los emojis de la app deben referenciar este maestro.
- **Iconos SVG**: `shared/ui/icono.component.ts` (`app-icono`), nombres como `casos`, `alertas`, `compromisos`, `actores`, `organizaciones`, `instituciones`, `mapa`, `reloj`, `documentos`, `buscar`, `mas`, `cerrar`, etc.

### 2.5 Campos obligatorios
- Clase `.campo-obligatorio` en `styles/global.css` (`::after { content: ' *'; color: var(--amber); }`).
- Aplicar a campos NOT NULL o con regla particular en Neon.

### 2.6 Formularios
- Clases: `form-field`, `form-label`, `form-input`, `form-select`, `form-textarea`, `form-hint`, `form-error`.
- Validación local con mensajes en español; `required` en los obligatorios.
- Herencia de contexto: `regionCaso`, `caso`, `reunion`, `organizacion` como inputs.

### 2.7 Búsqueda y selección
- `app-buscador-entidad` para entidades; `app-territorio-buscador` para territorio (INEI).
- `search-field` para búsquedas de listado; `?q=` en la URL.

### 2.8 Tablas, paginación y selección
- `app-tabla`, `app-paginacion`, `app-barra-seleccion`, `app-exportar-menu`, `app-th-orden` / `ThOrdenDirective`, `OrdenTabla`.
- Estados: cargando, sin datos, error, sin permiso.

### 2.9 Anulación, adjuntos y mensajes
- `app-anular-panel` (anular/restaurar con motivo obligatorio ≥ 10 caracteres).
- `app-adjuntos-panel` (adjuntos por entidad).
- `app-mensaje-panel` (WhatsApp/correo/institucional).
- `app-archivo-panel` (restauración desde archivo/papelera).

### 2.10 Avisos
- `app-avisos` / `AvisosService` para notificaciones transitorias.

### 2.11 Navegación y entrada
- `features/inicio/navegacion.ts`: `MODOS` (Entrada, Repositorios, Análisis, Productos), `TRANSVERSAL`, `enlaceVisible`, `agruparEnlaces`.
- `app-tarjeta-acceso` (tarjeta grande de acceso) y `app-inicio` / `app-modo`.
- Query params: `?registrar=`, `?abrir=`, `?q=`, `?tipo=`, `?modo=`, `?crear=1`, `?alta=`, `?tab=` (pestaña de Administración).
- `data.titulo` consumido por el shell; `adminGuard` para administración.
- **Procesar documentos (retirado)**: `/entrada/procesar` y `/entrada/procesar/:punto` se conservan sólo como redirects de compatibilidad hacia `/entrada`; la UI ya no los enlaza. La configuración vive en `/administracion/etl` (Configuración ETL) y la extracción en `/entrada/extractores`. Ver `docs/09_patrones/AUDITORIA_LEGACY_ENTRADA.md`.

### 2.12 Secciones acumulables
- Las secciones de un modal se muestran solo si hay datos o si son editables (ahorro de espacio).
- Los datos vinculados se muestran como chips; los «+» quedan en una fila compacta.

### 2.13 Breadcrumb (migas de pan)
- Componente `app-breadcrumb` (`shared/ui/breadcrumb.component.ts`) con `items: Migaja[]`.
- Helper `construirMigajas(url, titulo)` en el mismo archivo: `Inicio > modo > subsección > detalle`.
- Se renderiza en el shell (`layouts/shell`) para **todas** las vistas principales; texto con enlaces y separador `>`.
- Las rutas conocidas usan su etiqueta canónica; los identificadores (UUID/numéricos) usan `data.titulo`.

### 2.14 Dropdown/accordion de secciones
- En Inicio, cada sección (Entrada, Repositorios, Análisis, Productos) es un dropdown plegable.
- Cabecera: botón con título + descripción + chevron (`chevron-abajo`/`chevron-derecha`), `aria-expanded` y `aria-controls`.
- Cuerpo: filas de acciones; solo se renderiza si la sección está abierta.
- Estilo: tarjeta con `border: 1px solid var(--line)`, `border-radius: 12px`, `background: var(--paper)`.

### 2.15 Búsqueda en el launcher
- La búsqueda transversal vive en Inicio, debajo del título «¿Qué quieres hacer?», como barra `search-field` (input real, no un div).
- Al enviar, navega a `/busqueda?q=...`.
- La búsqueda transversal **no** se muestra en el shell (se retiró el enlace lateral).

### 2.16 Botones «Analizar»
- Los botones «Analizar …» de las filas de Repositorios se retiraron de la fila **Directorios** en Inicio.
- Las rutas `/analisis/casos`, `/analisis/reuniones`, `/analisis/actores` y `/analisis/documentos` siguen existiendo para acceso directo.

### 2.17 Autocompletado flotante (buscador flotante)
- Componente `app-buscador-flotante` (`shared/ui/buscador-flotante.component.ts`).
- Con `minimo` letras (3 por defecto) consulta `GET /api/v1/search` y muestra hasta `tamano` resultados (8) en un panel flotante bajo el campo.
- Filas clicables que navegan a la ficha/listado del registro; teclado (flechas, Enter, Escape); cierre al clic fuera.
- Emite `buscar` (texto) y `enviar` (Enter sin resultado activo).
- Usado en Inicio y en `/busqueda`.

### 2.18 Ordenación de listados
- **Por defecto**: los listados principales se ordenan por **fecha de última modificación descendente** (el elemento más reciente primero). En el servidor es el `order by` por defecto de cada repo; en la SPA es el valor inicial del parámetro `sort` (vacío = reciente).
- **Control**: `app-orden-listado` (`shared/ui/orden-listado.component.ts`) con dos opciones estándar: «Última modificación» (`ORDEN_RECIENTE`) y «Alfabético» (`ORDEN_ALFABETICO`).
- **Traducción**: `sortDeOrdenListado(valor, columnaAlfabetica)` devuelve `''` para reciente y `columna:asc` para alfabético; `ordenListadoDeSort(sort, columnaAlfabetica)` hace la inversa.
- El selector vive en la barra de herramientas, **fuera** de «Búsqueda avanzada»: el orden no es un filtro.
- **Persistencia por usuario**: el orden elegido se guarda en `core.usuario_preferencia` con la clave `orden<Entidad>` (`ordenCasos`, `ordenAlertas`, …) mediante `PreferenciasService.fijarOrdenLista`. Al cargar, `resolverLista(url, preferencia, defecto)` aplica: URL explícita > preferencia guardada > defecto.
- Columnas alfabéticas por entidad: casos `titulo`, alertas `titulo`, compromisos `compromiso`, documentos `titulo`, actores `nombre`, organizaciones `nombre`, instituciones `nombre`, autoridades `nombre`, locales `nombre`, mesas `mesa`, reuniones `titulo`, eventos `tema_evento`, demandas `descripcion`.

### 2.19 Filtros solo tras «Búsqueda avanzada»
- La barra de herramientas de un listado principal muestra solo: búsqueda (`search-field`), orden (`app-orden-listado`) y el botón «Búsqueda avanzada».
- Todos los filtros (estado, riesgo, región, distrito, nivel, alcance, resueltos, pestañas, papelera, etc.) viven dentro del panel de búsqueda avanzada y solo se renderizan cuando está abierto.
- El botón indica cuántos filtros avanzados están activos.

### 2.20 Elemento recién creado
- Tras un alta correcta, la vista recarga el listado y marca el primer elemento con `.item-nuevo` (`styles/global.css`).
- Como el listado se ordena por última modificación, el elemento recién creado queda primero y entra con una animación suave (`item-nuevo-entra`).
- Helper: `crearSenalRecienCreado()` (`shared/ui/recien-creado.ts`) devuelve `{ recienCreado, marcar, limpiar }`; la plantilla aplica `[class.item-nuevo]="recienCreado() && $first"`.

### 2.21 Sin interruptores redundantes
- Un interruptor que duplica una entrada de Inicio o de otra vista se elimina: la vista se determina por la ruta o el query param.
- Ejemplos: el interruptor «Casos / Espacios de Diálogo» de Casos (los espacios tienen su vista `/repositorios/mesas`) y el interruptor «Eventos / Reuniones» de Reuniones (se entra por `?vista=eventos`).
- Los interruptores de **modo de presentación** (tarjetas/tabla, tabla/calendario/estadísticas/tablero, árbol/tabla) se conservan: no duplican una entrada.

### 2.22 Encabezado común de las vistas principales
- **Cabecera (`view-head`)**: título (`<h1>` dentro de un `<div>`, con subtítulo opcional) a la izquierda; a la derecha `view-actions` con, en este orden: acción primaria («Nuevo …»), acciones secundarias (recargar, ver resultados, compartir…) y `app-barra-seleccion` (exportar/eliminar selección).
- La barra de selección/exportación **no** va en una fila aparte debajo del título: vive en `view-actions`, en la misma fila que la acción primaria.
- **Barra de herramientas (`filter-bar`)**: búsqueda, `app-orden-listado`, opciones de presentación (si existen) y «Búsqueda avanzada». Los filtros van dentro del panel avanzado.
- Las opciones de presentación (Tarjetas/Tabla, Árbol/Tabla, Lista/Calendario/Indicadores/Tablero) son un `segmented` compacto en la barra de herramientas, **no** en la cabecera.
- No se usa `view-toolbar` para interruptores de presentación ni para la barra de selección.

### 2.23 Persistencia de orden y presentación por usuario
- Claves en `core.usuario_preferencia`: `orden<Entidad>` (`sort` elegido) y `vista<Entidad>` (modo de presentación: `tarjetas`, `tabla`, `arbol`, `calendario`, `estadisticas`, `tablero`).
- Validación en `lib/db/repos/preferencias-claves.ts` y `lib/db/repos/preferencias.ts`; el `PATCH /api/v1/preferences` hace `upsert` idempotente por `(usuario_id, clave)`.
- En la SPA: `usarPreferenciasLista(entidad)` (`shared/ui/preferencias-lista.ts`) expone `orden`/`vista` como señales y `guardarOrden`/`guardarVista`; `resolverLista` y `resolverVista` resuelven URL > preferencia > defecto.
- Al cambiar el orden o la presentación se actualiza la URL y se persiste en la cuenta (optimista).

---

## 3. Patrones de datos y API

- **Tablas y columnas**: consultar la base viva (solo lectura con `NEON_OWNER_URL`) antes de mapear.
- **Migraciones**: `migration/NNN_<tema>_<fecha>.sql`, aditivas e idempotentes, registradas en `core.migracion_log`.
- **RLS**: toda tabla nueva con `nivel_clasificacion` o PII debe nacer con RLS y políticas; probar con `avisa_api`.
- **Repos**: funciones `listarX`, `getX`, `createX`, `updateX`, `deleteX`/`anularX`; usar `withSession` en la ruta.
- **Auditoría**: `audit.cambios` para altas/ediciones; `audit.descargas` para exportaciones.
- **Soft delete**: `anulado_en`, `anulado_por`, `anulacion_id`, `motivo_anulacion`; `core.anulaciones`.

---

## 4. Checklist para una nueva entidad o sección

1. ¿Existe tabla/columnas? Consultar la base viva.
2. ¿Tiene repo y endpoint? Añadir `lib/db/repos/*` y `app/api/v1/**/route.ts` con `withSession`, validación y errores en español.
3. ¿Tiene modal? Usar `app-modal-panel`; si es alta/edición, añadir ruta en `ModalViewPage` y `RUTA_CREAR_ENTIDAD`.
4. ¿Tiene sección en un modal existente? Usar `app-seccion-vinculos` / secciones acumulables; solo mostrar si hay datos o es editable.
5. ¿Tiene emoji/icono? Referenciar `entidad-emojis.ts` / `icono.component.ts`.
6. ¿Campos obligatorios? Aplicar `.campo-obligatorio`.
7. ¿Permisos? Usar `CapacidadesService` y RLS.
8. ¿Colores? Usar variables CSS; nunca hardcodear.
9. ¿Diálogos? `app-modal-panel` / `app-anular-panel`; nunca `window.prompt`/`alert`/`confirm`.
10. ¿Pruebas? `npm run typecheck`, `npm run test:lib`, `npm --prefix angular run test:ci`.

---

## 5. Revisión de homogeneidad (2026-12-30)

- **Diálogos nativos**: 0 `window.prompt`/`alert`/`confirm` en código (solo comentarios). `adjuntos-panel` usa `app-anular-panel`.
- **Colores hardcodeados**: se reemplazaron los `background: #fff...` y los fondos pálidos más frecuentes por variables del tema (`var(--paper)`, `var(--amber-pale)`, `var(--red-pale)`, `var(--green-pale)`, `var(--blue-pale)`, `var(--canvas)`). Quedan 95 `background: #hex` y 669 `color: #hex` específicos (mapas/gráficos/estados) para revisar por feature.
- **Campos obligatorios**: `.campo-obligatorio` aplicado en 21 archivos (incluidos administración y envíos).
- **Modal canónico**: `app-modal-panel` usado en 20 archivos; 48 archivos aún usan `modal-scrim`/`drawer-scrim` propio (ver `AUDITORIA_PATRONES.md` §2.2).
- **Tablas**: `app-tabla` en 18 archivos; 30 archivos con `<table>` crudo.
- **Auditoría completa**: `docs/09_patrones/AUDITORIA_PATRONES.md`.
- **Emojis**: centralizados en `shared/ui/entidad-emojis.ts`; los emojis de entidades/secciones referencian el maestro.
- **Breadcrumb**: presente en el shell para todas las vistas.
- **Búsqueda**: barra en Inicio; sin enlace de búsqueda transversal en el shell ni grupo `BÚSQUEDA` en Transversal.
- **Inicio**: secciones como dropdown; sin botón «Analizar actores» en Directorios; mayor espacio entre secciones.
- **Ordenación**: `app-orden-listado` en los listados principales; por defecto última modificación descendente; opción alfabética.
- **Filtros**: solo dentro de «Búsqueda avanzada» en los listados principales.
- **Elemento recién creado**: `.item-nuevo` en el primer elemento tras un alta.
- **Interruptores redundantes**: retirados en Casos y Reuniones; se conservan los de modo de presentación.

---

## 6. Patrones relacionados

- **Extracción con LLM** (`docs/09_patrones/PATRONES_LLM_EXTRACCION.md`):
  structured output con JSON Schema, prompt caching (prefijo estable + proveedor
  fijado), prompt engineering para DeepSeek (tareas arriba, contexto abajo) y
  reglas de validación/normalización.
- **HITL de campos faltantes** (`docs/09_patrones/PATRONES_HITL_CAMPOS_FALTANTES.md`):
  niveles de obligatoriedad (`bloqueante` / `recomendado` / `opcional`),
  campos inferidos (`inferido · revisar`) y campos no parseados presentes en el
  documento. Aplica a `app-ia-alta` y a la extracción masiva
  `app-compromisos-pdf`.
- **Buscar o crear** (`docs/09_patrones/PATRONES_BUSCAR_O_CREAR.md`): los
  botones de alta llevan al listado, enfocan el buscador y permiten buscar una
  entidad existente o pulsar Enter para abrir el alta prellenada con el texto.
