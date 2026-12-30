# 12 — Web tree: entidades faltantes, no abribles y popups indeseables

**Fecha:** 2026-12-30
**Rama:** `avisa-diego`
**Insumos:** `00_diagnostics.md`, `02_ui_diff.md`, `04_db_interrelationships.md`, `10_modals_entities_fk.md`, `11_matriz_entidades.md`, y el árbol actual de rutas/modales (`app.routes.ts`, `features/*`).

**Criterio:**
- **Representada** = tiene página, modal o parte de modal.
- **Abrible** = tiene ruta/vista propia para abrirla directamente.
- **Popup indeseable** = `window.prompt` / `window.alert` / `window.confirm` (según nuestros patrones, todo diálogo debe ser `app-modal-panel` o vista).

---

## 0. Estado de implementación (2026-12-30)

**Patrones aplicados:** `docs/09_patrones/PATRONES_DISENO_E_INTERACCION.md`.

### P1 — Implementado

| # | Entidad / vista | Implementación |
|---|---|---|
| 1 | Alias de actor (`core.actor_alias`) | Sección «Alias» en `actor-panel`; repo `actors.ts`; API `GET/POST /api/v1/actors/:uid/alias` y `PATCH/DELETE /api/v1/actors/:uid/alias/:aliasId` |
| 2 | Responsables por local (`core.local_responsables`) | Sección «Responsables» en `locales.page`; repo `locales.ts`; API `GET/POST /api/v1/locales/:id/responsables` y `PATCH/DELETE .../:responsableId` |
| 3 | Asistencia a eventos (`core.evento_asistencia`) | Sección «Asistencia» en `evento-panel`; repo `eventos.ts`; API `GET/POST /api/v1/eventos/:id/asistencia` y `PATCH/DELETE .../:actorUid` |
| 4 | Actores del documento (`core.documento_actores`) | Sección «Actores» en `documento-panel`; repo `documents.ts`; API `GET/POST /api/v1/documents/:id/actores` y `PATCH/DELETE .../:actorUid` |
| 5 | Evidencias de demanda (`core.demandas_evidencias`) | Sección «Evidencias» en `demanda-panel`; repo `demandas.ts`; API `GET/POST /api/v1/demandas/:id/evidencias` y `PATCH/DELETE .../:evidenciaId` |
| 6 | Alerta: destinatarios, revisión, especies, derivaciones | Secciones en `alerta-panel`; repo `alerts.ts`; API `GET/POST/PATCH/DELETE /api/v1/alerts/:id/{destinatarios,revision,especies,derivaciones}` |
| 7 | Caso: nudos críticos y plan de acciones | Secciones en `caso-detalle`; repo `cases.ts`; API `GET/POST/PATCH/DELETE /api/v1/cases/:code/{nudos,plan-acciones}` |
| 8 | Clima social: vista de modal y edición | Rutas `/productos/clima-social/nueva` y `/productos/clima-social/:id` (`ModalViewPage` entidad `clima`); edición en `clima-social-crear` |
| 9 | Organización: vista de modal | Ruta `/repositorios/directorio/organizaciones/nueva` (`ModalViewPage` entidad `organizacion`); `RUTA_CREAR_ENTIDAD.organizacion` actualizada |
| 10 | Evento: página propia | Ruta `/repositorios/eventos` (`EventosPage`); redirect `/eventos` |
| — | Popup indeseable `window.prompt` en adjuntos | Reemplazado por `app-anular-panel` en `shared/ui/adjuntos-panel.component.*` |

### P2 — Pendiente de implementar

- Vistas propias de subentidades de compromiso: hito, actualización, escalamiento, mediación, sensemaking, vínculos, percepción, sesión de mediación, devolución a actores.
- Secciones/bloques en Compromiso: conflictos, propuestas, IA, PIP, formularios, reportes de avance.
- Página de administración de `core.feature_flags`.
- Página/sección de `core.medios`.
- Secciones de `core.consulta_reniec` y `core.acuerdo_ospa_sni` en Actor (cuando se reactive PII).
- Sección de `core.proceso_instancia` en Caso/Alerta.
- `core.alerta_destinatario`/`alerta_revision`/`alerta_especies`/`derivaciones_alerta` ya tienen secciones (P1.6); queda su edición avanzada si se requiere.

---

## 1. Entidades sin representación alguna (ni página, ni modal, ni parte de modal)

| Entidad / tabla | Evidencia | Propuesta de web tree |
|---|---|---|
| `core.actor_alias` (alias de actor) | 0 referencias en la SPA; 272 filas en la base | Sección «Alias» en el modal/ficha de Actor (listar/crear/editar alias con tipo y vigencia) |
| `core.local_responsables` (responsables por local) | Solo se menciona como «tabla fantasma» en `local.mapeo.ts`; 0 filas | Sección «Responsables» en el modal/ficha de Local (contactos asociados) |
| `core.evento_asistencia` (asistencia a eventos) | 0 referencias; 0 filas | Sección «Asistencia» en el modal/ficha de Evento |
| `core.documento_actores` (actores del documento) | 0 referencias; 70 filas | Sección «Actores» en el modal de Documento |
| `core.demandas_evidencias` (evidencias de demanda) | 0 referencias | Sección «Evidencias» en el modal de Demanda |
| `core.alerta_destinatario`, `core.alerta_revision`, `core.alerta_especies`, `core.derivaciones_alerta` | 0 referencias | Secciones en el modal/ficha de Alerta (destinatarios, revisión, especies, derivaciones) |
| `core.caso_nudo_critico` (nudos críticos del caso) | 0 referencias | Sección «Nudos críticos» en el detalle del Caso |
| `core.plan_acciones` / `core.planes_accion` | 0 referencias | Sección «Plan de acciones» en el detalle del Caso |
| `core.consulta_reniec` | 0 referencias (PII como deuda) | Sección en el modal de Actor cuando se reactive PII/RENIEC |
| `core.acuerdo_ospa_sni` | 0 referencias | Sección en el modal de Actor/Organización |
| `core.proceso_instancia` | 0 referencias | Sección en el detalle de Caso/Alerta |
| `core.compromiso_conflictos`, `core.compromiso_propuestas`, `core.compromiso_ia_*`, `core.compromiso_pip`, `core.compromiso_formularios`, `core.compromiso_avance_reportes` | 0 referencias | Secciones/bloques en el modal de Compromiso (conflictos, propuestas, IA, PIP, formularios, reportes de avance) |
| `core.feature_flags` | Solo servicio (`FeatureFlagsService`); sin pantalla de administración | Página «Feature flags» en Administración |
| `core.medios` | Usado en 7 archivos (componente de medios), sin página propia | Página/sección «Medios» (fotos) por entidad |

> `core.integraciones` sí está representado en la consola ETL; `core.tablero_tarjeta` en la Bandeja; `core.compromiso_clima_reportes` en el historial de clima del Compromiso.

---

## 2. Entidades no abribles / sin vista propia (solo inline o modal)

| Entidad | Representación actual | Hueco | Ruta sugerida |
|---|---|---|---|
| **Clima social** | Modal `app-clima-social-crear` (solo creación) | Sin vista de modal (`ModalViewPage`) ni edición | `/productos/clima-social/nueva` (+ edición) |
| **Organización** | Modal `app-actor-panel-alta` (naturaleza organización) | Sin ruta de vista propia; `RUTA_CREAR_ENTIDAD.organizacion` apunta a `/repositorios/directorio/organizaciones?alta=organizacion` | `/repositorios/directorio/organizaciones/nueva` |
| **Evento** | Subvista de Reuniones (`?vista=eventos`); modal `app-evento-panel`; vista `/repositorios/casos/eventos/nuevo` | Sin página propia de eventos | `/repositorios/eventos` |
| **Hito** | Inline en el modal de Compromiso (`app-hitos-panel`) | Sin página/vista propia | `/entrada/compromisos/:id/hitos` o vista de modal |
| **Actualización de compromiso** | Inline en el modal de Compromiso (`app-actualizacion-form`) | Sin página/vista propia | Vista de actualización |
| **Escalamiento** | Modal `app-escalamiento-modal` | Sin página/vista propia | Vista de escalamiento |
| **Mediación** | Panel inline (`app-mediacion-panel`) | Sin página/vista propia | Vista de mediación |
| **Sensemaking** | Panel inline (`app-sensemaking-panel`) | Sin página/vista propia | Vista de sensemaking |
| **Vínculos de compromiso** | Panel inline (`app-vinculos-panel`) | Sin página/vista propia | Vista de vínculos |
| **Percepción de actores** | Panel inline (`app-percepcion-actores`) | Sin página/vista propia | Vista de percepción |
| **Sesión de mediación** | Panel inline (`app-sesion-mediacion`) | Sin página/vista propia | Vista de sesión |
| **Devolución a actores** | Panel inline (`app-devolucion-actores`) | Sin página/vista propia | Vista de devolución |
| **Alias de actor** | Sin UI | Sin página/modal/sección | Sección en Actor |
| **Local responsables** | Sin UI | Sin página/modal/sección | Sección en Local |
| **Evento asistencia** | Sin UI | Sin página/modal/sección | Sección en Evento |
| **Documento actores** | Sin UI | Sin página/modal/sección | Sección en Documento |
| **Demanda evidencias** | Sin UI | Sin página/modal/sección | Sección en Demanda |
| **Alerta destinatario/revisión/especies/derivaciones** | Sin UI | Sin secciones | Secciones en Alerta |
| **Caso nudo crítico / plan acciones** | Sin UI | Sin secciones | Secciones en Caso |
| **Consulta RENIEC / acuerdo OSPA/SNI** | Sin UI | Sin secciones | Secciones en Actor (cuando PII) |
| **Proceso instancia** | Sin UI | Sin sección | Sección en Caso/Alerta |
| **Feature flags** | Solo servicio | Sin página | Administración |
| **Medios** | Componente de medios | Sin página | Página/sección Medios |

---

## 3. Popups indeseables (según nuestros patrones)

| Ubicación | Problema | Propuesta |
|---|---|---|
| `angular/src/app/shared/ui/adjuntos-panel.component.ts:237` | `window.prompt('Motivo para eliminar el adjunto', …)` | Sustituir por `app-anular-panel` (motivo obligatorio) o un modal pequeño con `app-modal-panel` |
| `window.open` en `locales.page.ts`, `exportaciones.page.ts`, `reunion-modal.component.ts` | Abre enlaces externos en pestaña nueva | Aceptable (son enlaces externos, no entidades) |
| `window.alert` / `window.confirm` | No se encontraron | — |

---

## 4. Entidades útiles para añadir al web tree (prioridad)

### P1 — Representación faltante o vista propia (✅ implementado 2026-12-30)
1. ✅ **Alias de actor** (`core.actor_alias`) — sección en Actor.
2. ✅ **Responsables por local** (`core.local_responsables`) — sección en Local.
3. ✅ **Asistencia a eventos** (`core.evento_asistencia`) — sección en Evento.
4. ✅ **Actores del documento** (`core.documento_actores`) — sección en Documento.
5. ✅ **Evidencias de demanda** (`core.demandas_evidencias`) — sección en Demanda.
6. ✅ **Alerta: destinatarios, revisión, especies, derivaciones** — secciones en Alerta.
7. ✅ **Caso: nudos críticos y plan de acciones** — secciones en Caso.
8. ✅ **Clima social**: vista de modal (`/productos/clima-social/nueva`) y edición.
9. ✅ **Organización**: vista de modal (`/repositorios/directorio/organizaciones/nueva`).
10. ✅ **Evento**: página propia (`/repositorios/eventos`).

### P2 — Subentidades de compromiso y administración (⏳ pendiente)
11. ⏳ **Hito, actualización, escalamiento, mediación, sensemaking, vínculos, percepción, sesión, devolución** — vistas propias si se requiere abrirlas directamente.
12. ⏳ **Compromiso: conflictos, propuestas, IA, PIP, formularios, reportes de avance** — secciones/bloques en el modal.
13. ⏳ **Feature flags** — página de administración.
14. ⏳ **Medios** — página/sección.
15. ⏳ **Consulta RENIEC / acuerdo OSPA/SNI** — secciones en Actor (cuando se reactive PII).
16. ⏳ **Proceso instancia** — sección en Caso/Alerta.

---

## 5. Referencias de diagnóstico

- `00_diagnostics.md` §3.2 (pantallas faltantes: AUD-01, PAN-09, TAB-03/04/05, PAN-11, perfil territorial, vistas 2027) y §3.4 (pantallas incompletas).
- `02_ui_diff.md` §3.2–§3.4 (faltantes/extra/incompletas) y §3.5–§3.7 (roles, navegación, UX).
- `04_db_interrelationships.md` §7.2 (brechas de relación) y §7.3 (inconsistencias).
- `10_modals_entities_fk.md` §4 (huecos de modales).
- `11_matriz_entidades.md` §4 (lectura del contraste).
