# 10 — Modales/formularios de creación y edición por entidad, y entidades FK mostradas

**Fecha:** 2026-12-30
**Rama:** `avisa-diego`
**Alcance:** inventario de los modales/formularios de **creación** y **edición** de la SPA Angular, organizados por entidad, indicando si existe modal de creación y/o edición y qué entidades relacionadas por FK se muestran en ellos (generalmente en ambos).

---

## 1. Método

- Se inspeccionaron los componentes de `angular/src/app/features/**` y `angular/src/app/shared/ui/**` con selector de modal/panel/formulario.
- Se clasificó cada componente como **creación**, **edición**, **ambas** o **auxiliar** (no crea/edita una entidad).
- Para cada entidad se listan las entidades relacionadas por FK que aparecen como campos/selectores/buscadores en el modal (normalmente en creación y edición).
- Se excluyen los paneles auxiliares (anular, adjuntos, mensaje, archivo, importación, extracción, administración) del cuadro principal; se listan aparte en §3.

---

## 2. Cuadro principal por entidad

| Entidad | Modal creación | Modal edición | Componente(s) | Entidades FK mostradas en los modales |
|---|---|---|---|---|
| **Actor (persona)** | **Sí** | **Sí** | `app-actor-panel-alta` (alta; modos completo/compacto) · `app-actor-panel` (edición/consulta) | Organización (selector), Región / Provincia / Distrito (territorio), Tipo de actor, Función, Posicionamiento, Nivel de gobierno, Tipología, Membresía (organización), Casos en los que participa, Locales |
| **Organización** | **Sí** | **Sí** | `app-actor-panel-alta` (naturaleza organización) · `app-actor-panel` (edición desde `organizaciones.page`) | Representante (actor), Región / Provincia / Distrito, Tipo de organización, Tipo de actor, Función, Posicionamiento, Nivel de gobierno, OSPA (expediente/estado/vigencia), Membresía, Casos, Locales |
| **Institución** | **Sí** | **Sí** | `app-institucion-modal` | Institución padre (`padreId`), Tipo (entidad/unidad), Estado. *(No hay selector de entidad/unidad orgánica; `padreId` es texto.)* |
| **Autoridad** | **Sí** | **Sí** | `app-autoridad-modal` | Región (texto), Nivel de gobierno, Estado; institución derivada del dominio del correo (no selector). Crea un Actor público vía `POST /v1/actors` |
| **Caso** | **Sí** | **No (modal)** — edición inline en `caso-detalle.page.ts` (`abrirEdicion`) | `app-caso-panel` (alta) · `caso-detalle.page.ts` (edición inline) | **Alta:** Regiones (catálogo), Ubicación (distrito/lugar, territorio), Subsector, Nivel de riesgo, Unidad responsable. **Edición inline:** Región, Nivel de riesgo, Estado, Nivel de conflictividad, Temática, Subsector, Fecha de inicio, Sectorista, Priorizado |
| **Demanda** | **Sí** | **Sí** | `app-demanda-panel` | Organizaciones solicitantes (actores del caso), Temática, Estado de atención, Caso (contexto) |
| **Evento / Hecho** | **Sí** | **Sí** | `app-evento-panel` | Tipo de hecho, Caso (contexto), Crítico |
| **Alerta temprana** | **Sí** | **Sí** | `app-alerta-panel` | Caso vinculado, Región / Provincia / Distrito (alcance), Riesgo de escalamiento, Prioridad (interna), Actores clave (directorio/texto), Demandas inmediatas, Hechos recientes |
| **Compromiso** | **Sí** | **Sí** | `app-compromiso-panel` (alta/edición/consulta) · `app-alta-seguimiento` (alta de acción sensible / multisectorial) | Caso, Reunión, Mesa / Espacio de diálogo, Demanda, Área responsable, Tipo de compromiso, Tipo de espacio, Nivel de gobierno, Región / Provincia / Distrito, Documento de respaldo, Actores participantes (Actor, Institución, Rol, Tipología), Punto focal |
| **Documento** | **Sí** | **Sí** | `app-documento-panel` | Tipo de documento, Caso vinculado. *(Los vínculos F1 `reunión`, `mesa`, `compromiso`, `alerta`, `demanda` existen en API/repo pero **no** se muestran aún en el modal.)* |
| **Reunión** | **Sí** | **Sí** | `app-reunion-modal` | Local, Región (derivada del local), Caso relacionado, Participantes (actores/institución), Compromisos de la reunión, Lista de asistencia. *(Tipo de reunión y convocante no se muestran en el modal.)* |
| **Mesa** | **Sí** | **Sí** | `app-mesa-modal` | Caso vinculado (`casoCodigo`), Ámbito. *(Tipo de espacio, sectorista, región/provincia/distrito, tipo de documento y documento de respaldo no se muestran en el modal.)* |
| **Local** | **Sí** | **Sí** | `app-local-modal` | Distrito / Provincia / Región (texto), Responsable (texto, no FK). *(No hay selector de distrito ni de responsables por local.)* |
| **Producto / resultado** | **Sí** | **Sí** | `app-producto-modal` | Tipo (documento), Caso vinculado, Estado (edición), Archivo |
| **Clima social** | **Sí** | **No** | `app-clima-social-crear` | Región, Nivel de riesgo, Tipo de reporte, Destinatario (correo). Crea un Documento |
| **Sugerencia** | **Sí** | **Sí** | `app-sugerencia-form` | Caso (o Territorio), Región, Unidad responsable, Atiende (usuario), Entidad afectada |
| **Hito** | **Sí** | **Sí** | `app-hitos-panel` (modal inline) | Compromiso (contexto), Responsable / área, Estado, Tipo de fuente, Fuente |
| **Actualización de compromiso** | **Sí** (formulario de actualización) | **Sí** | `app-actualizacion-form` | Compromiso, Documento fuente (`documentoFuenteId`), campos de seguimiento |
| **Escalamiento** | **Sí** | **No** | `app-escalamiento-modal` | Compromiso (contexto), Destinatario |
| **Mediación** | **Sí** | **Sí** | `app-mediacion-panel` | Compromiso, Conflicto |
| **Sensemaking** | **Sí** | **Sí** | `app-sensemaking-panel` | Compromiso, Conflicto |
| **Vínculos de compromiso** | **Sí** | **Sí** | `app-vinculos-panel` | Compromiso, Compromiso destino (UUID o código) |
| **Percepción de actores** | **Sí** | **Sí** | `app-percepcion-actores` | Compromiso, Actor / OSPA |
| **Sesión de mediación** | **Sí** | **Sí** | `app-sesion-mediacion` | Compromiso |
| **Devolución a actores** | **Sí** | **Sí** | `app-devolucion-actores` | Compromiso, Actor (UUID del directorio) |

---

## 3. Paneles/formularios auxiliares (no crean/editan una entidad)

| Componente | Función | Entidades relacionadas |
|---|---|---|
| `app-anular-panel` | Anular / restaurar con motivo | Entidad que se anula (alerta, caso, compromiso, actor, autoridad, organización, documento) |
| `app-adjuntos-panel` | Adjuntos por entidad | Documento / entidad dueña |
| `app-mensaje-panel` | Compositor de mensajes (WhatsApp/correo/institucional) | Destinatarios, entidad de contexto |
| `app-archivo-panel` | Restauración desde archivo/papelera | Entidad anulada |
| `app-importar-panel` | Carga masiva (Excel/CSV) | Actores, organizaciones, compromisos, hitos, asistencia, matriz |
| `app-extraccion-config-modal` | Configuración de extracción (WAHA/Gmail) | — |
| `app-extraccion-importar-modal` | Importación de mensajes extraídos | — |
| `app-compartir-formulario` | Compartir enlace de formulario público | Compromisos, mesas, unidades |
| `app-admin-catalogos-panel` | Catálogos administrables | Catálogos |
| `app-admin-configuracion-panel` | Configuración | — |
| `app-admin-lista-blanca-panel` | Lista blanca de fuentes | — |
| `app-admin-migraciones-panel` | Migraciones | — |
| `app-admin-sectores-panel` | Sectores/sectoristas | Usuarios |
| `app-admin-usuarios-panel` | Usuarios | Roles |
| `app-actor-panel-fusion` | Fusión de actores duplicados | Actor origen / destino |
| `app-mesa-panel` | Consulta de mesa (sin alta/edición) | Caso, integrantes, compromisos |
| `app-producto-panel` | Consulta de producto (sin alta/edición) | Documento, caso, reunión |
| `app-ia-alta` | Alta asistida por IA | Compromiso |
| `app-modal-panel` | Primitiva compartida de modal/drawer | — |

---

## 4. Observaciones / huecos detectados

1. **Caso** no tiene modal de edición: la edición es inline en `caso-detalle.page.ts` (`abrirEdicion`).
2. **Clima social** solo tiene creación (`app-clima-social-crear`), no edición.
3. **Documento** no muestra aún en el modal los vínculos F1 nuevos (`reunión`, `mesa`, `compromiso`, `alerta`, `demanda`), aunque el repo/API ya los soporta.
4. **Reunión** no muestra en el modal `tipo de reunión` ni `convocante`; sí muestra local, caso, participantes y compromisos.
5. **Mesa** no muestra en el modal `tipo de espacio`, `sectorista`, `región/provincia/distrito`, `tipo de documento` ni `documento de respaldo`.
6. **Local** usa texto libre para distrito/provincia/región y responsable; no hay selector de distrito ni de responsables por local.
7. **Institución** usa `padreId` como texto; no hay selector de institución padre ni de entidad/unidad orgánica.
8. **Autoridad** deriva la institución del dominio del correo; no hay selector de institución.
9. **Escalamiento** solo tiene creación; no edición.
10. **Actor/Organización** comparten `app-actor-panel-alta` (alta) y `app-actor-panel` (edición); la edición de organización se hace desde `organizaciones.page`.
11. **Compromiso** tiene dos altas: `app-compromiso-panel` (compromiso genérico) y `app-alta-seguimiento` (acción sensible / multisectorial).
12. **Hito** y subentidades de seguimiento usan modales inline dentro de sus paneles, no un modal canónico independiente.
