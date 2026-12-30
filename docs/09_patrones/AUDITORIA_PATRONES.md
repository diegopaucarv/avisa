# Auditoría de patrones visuales, de diseño e interacción

**Fecha:** 2026-12-30
**Rama:** `avisa-diego`
**Alcance:** revisión de la aplicación homogénea de los patrones de `PATRONES_DISENO_E_INTERACCION.md` en todas las vistas de `angular/src/app`.

---

## 1. Método

- Búsqueda de diálogos nativos (`window.prompt`/`alert`/`confirm`).
- Búsqueda de modales ad-hoc (`modal-scrim`/`drawer-scrim`) frente a `app-modal-panel`.
- Conteo de colores hardcodeados en `background`/`background-color` y `color`.
- Revisión de campos `required` sin `.campo-obligatorio`.
- Revisión de emojis fuera del maestro `entidad-emojis.ts`.
- Conteo de uso de componentes compartidos (`app-tabla`, `app-paginacion`, `app-barra-seleccion`, `app-exportar-menu`, `app-anular-panel`, `app-adjuntos-panel`, `app-mensaje-panel`, `app-territorio-buscador`, `app-glosario`, `app-ayuda-columna`, `app-rango-fechas`, `app-icono`).
- Revisión de estructura de página (`view-body`/`view-head`) y breadcrumb.

---

## 2. Hallazgos y correcciones aplicadas

### 2.1 Diálogos nativos
- **0** `window.prompt`/`alert`/`confirm` en código (solo comentarios). `adjuntos-panel` usa `app-anular-panel`. ✅

### 2.2 Modales ad-hoc
- **48** archivos usan `modal-scrim`/`drawer-scrim` propio; **20** usan `app-modal-panel`.
- Los ad-hoc incluyen: `alerta-archivo`, `alerta-modificacion`, `alerta-triaje`, `alerta-whatsapp`, `archivo-panel`, `busqueda-ficha`, `caso-panel`, `caso-vista-previa`, `demanda-panel`, `demandas-sin-caso.page`, `evento-panel`, `extraccion-ia`, `clima-social-crear`, `compartir-formulario`, `compromiso-panel`, `actor-panel`, `autoridades.page`, `lista-asistencia`, `locales.page`, `organizaciones.page`, `documento-panel`, `extraccion-config-modal`, `extraccion-importar-modal`, `sugerencia-form`, `importar-panel`, `mapa.page`, `matriz-conflictividad.page`, `mesa-panel`, `red-radar.page`, `producto-panel`, `programar-reunion`, `reunion-modal`, `acciones-sensibles.page`, `multisectoriales.page`, `anular-panel`, `mensaje-panel`, `modal-panel`, `modal-salida`, `swipe-cerrar`.
- **Recomendación:** migrar los modales simples (`alerta-archivo`, `alerta-modificacion`, `alerta-triaje`, `alerta-whatsapp`, `extraccion-config-modal`, `extraccion-importar-modal`, `programar-reunion`, `compartir-formulario`) a `app-modal-panel`; los drawers de página (`mapa`, `red-radar`, `matriz-conflictividad`, `locales`, `organizaciones`, `autoridades`) pueden conservar su drawer si se unifica su cabecera/foco/cierre.

### 2.3 Colores hardcodeados
- Antes: **353** `background: #hex` y **669** `color: #hex`.
- Se reemplazaron los fondos más frecuentes por variables del tema:
  - `#fdeceb`, `#fdf6f5`, `#fde8e8`, `#fdf1ef` → `var(--red-pale)`.
  - `#e7f4ec`, `#eef7f2`, `#edf6f0` → `var(--green-pale)`.
  - `#fdf3dc`, `#fdf8ec`, `#fdf6ec` → `var(--amber-pale)`.
  - `#eef3fa`, `#eaf1fb`, `#eef5fd` → `var(--blue-pale)`.
  - `#fbfcfd`, `#fafbfc`, `#f9fbfd`, `#fafcfe` → `var(--paper)`.
  - `#eef2f6`, `#f6f8fa`, `#f5f7f8`, `#f8fafc`, `#f7f9fb`, `#f0f3f5`, `#eef1f4`, `#f1f5f9` → `var(--canvas)`.
- Quedan **95** `background: #hex` (colores específicos de mapas/gráficos/estados) y **669** `color: #hex` (textos). **Recomendación:** revisar los restantes por feature y mapear a variables cuando aplique.

### 2.4 Campos obligatorios
- Se añadió `.campo-obligatorio` a **12** etiquetas `required` que faltaban:
  - `administracion/configuracion-panel` (Clave).
  - `administracion/lista-blanca-panel` (MIME).
  - `administracion/usuarios-panel` (Nombre completo, DNI, Rol inicial, Clave, Repetir clave).
  - `envios/envios.page` (Canal, Destinatario, Resultado, Asunto, Cuerpo).
- Total con `.campo-obligatorio`: **21** archivos.

### 2.5 Emojis
- Se reemplazó `'Copiado ✓'` en `alerta-whatsapp.component.html` por `emoji.check` del maestro.
- Quedan emojis en **regex** de parseo (`alerta.mapeo.ts`, `alerta-panel.component.ts`, `clima-social.mapeo.ts`), necesarios para reconocer el formato; no son emojis de interfaz.

### 2.6 Componentes compartidos (uso actual)
| Componente | Archivos |
|---|---:|
| `app-icono` | 104 |
| `app-paginacion` | 30 |
| `app-modal-panel` | 20 |
| `app-tabla` | 18 |
| `app-barra-seleccion` | 11 |
| `app-anular-panel` | 9 |
| `app-buscador-entidad` | 8 |
| `app-adjuntos-panel` | 8 |
| `app-seccion-vinculos` | 7 |
| `app-territorio-buscador` | 7 |
| `app-exportar-menu` | 6 |
| `app-glosario` | 5 |
| `app-mensaje-panel` | 3 |
| `app-rango-fechas` | 2 |
| `app-breadcrumb` | 1 (shell, global) |
| `app-ayuda-columna` | 1 |
| `app-vinculo-entidad` | 1 |

- **Tablas crudas `<table>`:** 30 archivos; **`app-tabla`:** 18. **Recomendación:** migrar las tablas de listados principales a `app-tabla` cuando sea viable.
- **`app-rango-fechas`** solo en 2 archivos; **`app-ayuda-columna`** solo en 1. **Recomendación:** aplicar a más filtros/plantillas.

### 2.7 Estructura de página y breadcrumb
- El breadcrumb global (`app-breadcrumb`) se renderiza en el shell para todas las vistas.
- Las vistas principales usan `view-body`/`view-head`; revisar las que no lo usan en una próxima pasada.

### 2.8 Ordenación, búsqueda avanzada y elemento recién creado
- **Ordenación por defecto**: los repos de los listados principales ordenan por última modificación descendente (`cases.fecha_ultima_actualizacion`, `alerts/actors/organizaciones/mesas/reuniones/demandas.updated_at`, `commitments.fecha_ultima_actualizacion`, `documents.updated_at`, `instituciones.creado_en`, `autoridades.actualizado_en`, `eventos.creado_en`). `core.locales` no tiene marca de tiempo y conserva el orden alfabético.
- **Selector de orden**: `app-orden-listado` (`shared/ui/orden-listado.component.ts`) está en la barra de herramientas de casos, demandas sin caso, alertas, compromisos, actores, organizaciones, instituciones, autoridades, locales, reuniones, mesas, eventos, resultados, documentos, clima social y reportes. Opciones: «Última modificación» y «Alfabético».
- **Filtros**: en esas vistas la barra muestra solo búsqueda, orden y «Búsqueda avanzada»; todos los filtros viven en el panel avanzado y el botón muestra el conteo de filtros activos.
- **Interruptores redundantes eliminados**: «Casos / Espacios de Diálogo» en Casos y «Eventos / Reuniones» en Reuniones. Los interruptores de presentación (tarjetas/tabla, calendario/estadísticas/tablero, árbol/tabla) se conservan.
- **Elemento recién creado**: tras un alta, el listado se recarga y el primer elemento recibe `.item-nuevo` (`styles/global.css`) con animación suave; helper `crearSenalRecienCreado()`.
- **Inicio**: se retiró el grupo `BÚSQUEDA` de `ENLACES_TRANSVERSALES`; la búsqueda transversal vive solo en la barra de Inicio. Se amplió el espacio entre secciones.
- **Encabezado común**: `view-head` = título + `view-actions` (acción primaria → secundarias → `app-barra-seleccion`); la barra de selección/exportación ya no va en una fila aparte. Las opciones de presentación (Tarjetas/Tabla, Árbol/Tabla, Lista/Calendario/Indicadores/Tablero) se movieron a la barra de herramientas (`filter-bar`), junto a búsqueda, orden y «Búsqueda avanzada».
- **Persistencia por usuario**: `orden<Entidad>` y `vista<Entidad>` en `core.usuario_preferencia`; `usarPreferenciasLista` + `resolverLista`/`resolverVista` en la SPA. El orden y la presentación elegidos se restauran al volver a la vista.
- **Locales**: migración `125_locales_updated_at_2026_12_30` añade `updated_at` a `core.locales`; su orden por defecto pasa a ser por última modificación.

---

## 3. Pendientes recomendados

1. Migrar los modales simples ad-hoc a `app-modal-panel` (lista en §2.2).
2. Revisar los 95 `background: #hex` y 669 `color: #hex` restantes por feature.
3. Migrar tablas crudas de listados principales a `app-tabla`.
4. Aplicar `app-rango-fechas` y `app-ayuda-columna` donde corresponda.
5. Revisar `aria-label` en botones solo-icono y estados vacío/carga/error en todas las vistas.
6. Añadir `updated_at` a `core.locales` (migración aditiva) para que su orden por defecto también sea por última modificación.
7. Revisar si las vistas transversales (`bandeja`, `archivo`, `notificaciones`, `envios`, `auditoria`, `administracion`, `etl`, `gobierno-sugerencias`, `matriz-conflictividad`, `red-radar`) deben adoptar el selector de orden estándar; hoy tienen ordenación propia por columna.
