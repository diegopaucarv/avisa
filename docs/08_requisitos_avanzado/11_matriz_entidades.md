# 11 — Cuadro de doble entrada de entidades principales y contraste con diagnósticos

**Fecha:** 2026-12-30
**Rama:** `avisa-diego`
**Entidades principales:** Actores/Autoridades (**A**), Organización/Institución (**O**), Caso (**C**), Alerta temprana (**AT**), Compromiso (**CO**), Local (**L**), Reunión/Mesa (**R/M**).
**Fuentes:** base viva Neon (`pg_constraint`), `04_db_interrelationships.md`, `01_db_diff.md`, `00_diagnostics.md`, `07_patterns_synthesis.md`, `10_modals_entities_fk.md`.

**Leyenda:**
- `FK→` FK directa (hijo → padre)
- `M:N` tabla puente
- `POLY` vínculo polimórfico (`entidad_tipo`/`entidad_id`)
- `IND` relación indirecta (vía demanda, documento, evento, territorio, `core.entidades`, etc.)
- `TXT` vínculo por texto (sin FK)
- `—` sin relación directa

---

## 1. Cuadro inicial (solo lo visible en modales)

Primera pasada construida a partir de `10_modals_entities_fk.md` (campos/selectores que se ven en los modales de creación/edición):

| | A | O | C | AT | CO | L | R/M |
|---|---|---|---|---|---|---|---|
| **A** | — | Organización (selector), Membresía, Representante | Casos en los que participa | Actores clave | Actores participantes | Locales | Participantes |
| **O** | Organización (selector), Membresía, Representante | — | Organizaciones solicitantes | Actores clave | Actores participantes | — | Participantes (institución) |
| **C** | Casos en los que participa | Organizaciones solicitantes | — | Caso vinculado | Caso vinculado | — | Caso relacionado |
| **AT** | Actores clave | Actores clave | Caso vinculado | — | — | — | — |
| **CO** | Actores participantes | Actores participantes | Caso vinculado | — | — | — | Reunión/Mesa destino |
| **L** | Locales | — | — | — | — | — | Local (selector) |
| **R/M** | Participantes | Participantes (institución) | Caso relacionado | — | Reunión/Mesa destino | Local (selector) | — |

---

## 2. Relaciones relevantes que faltaban en el cuadro inicial

Contrastando con `04_db_interrelationships.md` (§3–§7), `01_db_diff.md`, `00_diagnostics.md` y `07_patterns_synthesis.md`:

| # | Relación faltante | Evidencia | Por qué faltaba |
|---|---|---|---|
| 1 | **A ↔ O** `core.actor_membresia` (persona↔organización) | 04 §5 (321 filas) | No es un campo del modal; es tabla puente |
| 2 | **A ↔ O** `core.organizaciones.representante_uid` | 04 §3, §6.2 | Campo de edición, no visible como relación en el alta |
| 3 | **A ↔ O** `core.actores.organizacion_ancla_uid` | 04 §3 | Auto-FK de actor |
| 4 | **A ↔ C** `core.casos_actores` (M:N) | 04 §5 (288 filas) | El modal muestra «Casos en los que participa» pero no la tabla puente |
| 5 | **A ↔ C** `core.actores.caso_ancla_id` | 04 §3 | FK nullable |
| 6 | **A ↔ C** `core.caso_cronologia.actor_uid` | 04 §3 | FK nullable |
| 7 | **A ↔ C** `core.consulta_reniec` (actor↔caso) | 04 §3 | Tabla de consulta RENIEC |
| 8 | **A ↔ C** `core.acuerdo_ospa_sni` (actor↔caso) | 04 §3 | Tabla OSPA/SNI |
| 9 | **A ↔ AT** `core.alertas_actores` (M:N) | 04 §5 (211 filas) | El modal muestra «Actores clave» como texto/directorio, no la tabla puente |
| 10 | **A ↔ CO** `core.compromiso_actor_vinculo` (M:N) | 04 §5 (1 fila) | Tabla puente |
| 11 | **A ↔ CO** `core.compromiso_colaboradores` (M:N) | 04 §5 (0 filas) | Tabla puente |
| 12 | **A ↔ CO** `core.compromiso_devoluciones.actor_id`, `compromiso_percepciones.actor_id` | 04 §3 | FK nullable |
| 13 | **A ↔ R/M** `core.reunion_participantes` (M:N, actor + institución) | 04 §5 (15 filas) | Tabla puente |
| 14 | **A ↔ R/M** `core.mesa_miembros` (M:N, actor_uid nullable) | 04 §5 (62 filas, todas NULL) | Tabla puente |
| 15 | **A ↔ L** `core.local_responsables` (local↔responsable, **sin FK a actor**) | 04 §5 (0 filas) | No hay FK; el modal usa texto libre |
| 16 | **A ↔ L** `core.medios` polimórfico (actor/local) | 04 §4.1 (145 filas) | Vínculo polimórfico sin FK |
| 17 | **O ↔ C** `core.casos_actores` (actor_id puede ser organización) | 04 §5 | La organización es subtipo de actor |
| 18 | **O ↔ C** `core.institucion.entidad_id` y `core.casos.entidad_id` → `core.entidades` | 04 §3, base viva | Relación indirecta vía `core.entidades` |
| 19 | **O ↔ R/M** `core.reunion_participantes.institucion_uid` → `core.actores` | 04 §3, §5 | Institución como actor en la reunión |
| 20 | **O ↔ L** `core.local_responsables` (sin FK a actor) | 04 §5 | Sin FK |
| 21 | **C ↔ AT** `core.alertas_tempranas.caso_id` | 04 §3 (51/90) | FK nullable |
| 22 | **C ↔ AT** `core.demandas.alerta_id` + `demandas.caso_id` (IND) | 04 §3 | Relación indirecta vía demanda |
| 23 | **C ↔ AT** `core.cronologia_vinculos.alerta_id` + `cronologia_id` (IND) | 04 §5 | Relación indirecta vía cronología |
| 24 | **C ↔ AT** `core.proceso_instancia.alerta_id/caso_id` | 04 §3 | Tabla de proceso |
| 25 | **C ↔ CO** `core.compromisos.caso_id` | 04 §3 (56/56) | FK nullable |
| 26 | **C ↔ CO** `core.caso_nudo_critico.compromiso_id` | 04 §3 | FK nullable |
| 27 | **C ↔ CO** `core.compromiso_demandas` + `demandas.caso_id` (IND) | 04 §5 | Relación indirecta vía demanda |
| 28 | **C ↔ CO** `core.evento.caso_id/compromiso_id` (F1) | 04 §6.2, migración 123 | FK nueva |
| 29 | **C ↔ CO** `core.documentos.caso_id/compromiso_id` (F1) | 04 §6.2, migración 123 | FK nueva |
| 30 | **C ↔ R/M** `core.reuniones_dialogo.caso_id` | 04 §3 (0/36) | FK nullable |
| 31 | **C ↔ R/M** `core.mesas_dialogo.caso_id`, `caso_conflicto_id` | 04 §3 (21/21) | FK nullable |
| 32 | **C ↔ R/M** `core.mesa_ficha.caso_id` + `mesa_id` | 04 §5 (21 filas) | Satélite 1:1 |
| 33 | **C ↔ R/M** `core.reuniones_dialogo.mesa_id` (F1) | 04 §6.2, migración 123 | FK nueva |
| 34 | **C ↔ R/M** `core.documentos.caso_id/reunion_id/mesa_id` (F1) | 04 §6.2, migración 123 | FK nueva |
| 35 | **C ↔ R/M** `core.evento.caso_id/reunion_id/mesa_id` (F1) | 04 §6.2, migración 123 | FK nueva |
| 36 | **AT ↔ CO** `core.demandas.alerta_id` + `compromiso_demandas` (IND) | 04 §3, §5 | Relación indirecta vía demanda |
| 37 | **AT ↔ CO** `core.documentos.alerta_id` + `documentos.compromiso_id` (IND, F1) | 04 §6.2, migración 123 | Relación indirecta vía documento |
| 38 | **AT ↔ CO** `core.alertas_tempranas.mesa_id` + `compromisos.mesa_id` (IND) | 04 §3 | Relación indirecta vía mesa |
| 39 | **AT ↔ R/M** `core.alertas_tempranas.mesa_id` | 04 §3 (0) | FK nullable |
| 40 | **AT ↔ R/M** `core.documentos.alerta_id` + `documentos.reunion_id/mesa_id` (IND, F1) | 04 §6.2 | Relación indirecta vía documento |
| 41 | **CO ↔ R/M** `core.compromisos.reunion_id` (N:1) | 04 §6.2 (0/56) | FK nullable |
| 42 | **CO ↔ R/M** `core.compromisos.mesa_id` | 04 §3 (0/56) | FK nullable |
| 43 | **CO ↔ R/M** `core.compromiso_formularios.mesa_id` | 04 §3 | FK nullable |
| 44 | **CO ↔ R/M** `core.evento.compromiso_id/reunion_id/mesa_id` (F1) | 04 §6.2, migración 123 | FK nueva |
| 45 | **CO ↔ R/M** `core.documentos.compromiso_id/reunion_id/mesa_id` (F1) | 04 §6.2, migración 123 | FK nueva |
| 46 | **CO ↔ CO** `core.compromiso_vinculos` (M:N) | 04 §4.2, §5 | Auto-relación |
| 47 | **L ↔ R/M** `core.reuniones_dialogo.lugar` (TXT) | base viva; `reunion-modal` | No hay FK; el modal guarda el nombre del local en `lugar` |
| 48 | **L ↔ R/M** `core.evento.local_codigo/local_nombre` (TXT) | 04 §6.2 | Vínculo por texto |
| 49 | **L ↔ R/M** `core.medios` polimórfico (local/reunión) | 04 §4.1 | Vínculo polimórfico |
| 50 | ~~**L ↔ C/AT/CO** indirecto vía `distrito`~~ | — | **No necesario** (decisión 2026-12-30) |
| 51 | **Polimórficos** `core.adjunto`, `core.medios`, `core.notificaciones`, `core.tablero_tarjeta`, `core.anulaciones`, `core.envios_comunicacion` | 04 §4.1 | Vínculos genéricos sin FK |
| 52 | **Actor** `core.actor_datos_personales`, `core.actor_alias`, `core.actor_fusion` | 04 §6.2 | Satélites/auto-relación |
| 53 | **Actor** `core.demandas_actores`, `core.documento_actores`, `core.evento_asistencia`, `core.plan_acciones.responsable_uid`, `core.capacitacion_participantes.actor_uid`, `core.lugar_actores`, `core.lugares.administrador_uid` | 04 §5, §6.2 | Puentes/FKs con entidades secundarias |
| 54 | **Reunión/Mesa** `core.reuniones_dialogo.tipo_id`, `convocante_unidad_id`; `core.mesas_dialogo.tipo_espacio_id`, `sectorista_usuario_id`, `tipo_documento_id`, `documento_respaldo_id` | base viva | FKs a catálogos/usuarios, no a las 7 entidades |

---

## 3. Cuadro completo (re-hecho)

Incluye FK directas, puentes M:N, polimórficos, indirectos y vínculos por texto. Se omite la simetría duplicada: la celda `X ↔ Y` aplica en ambos sentidos.

| | A | O | C | AT | CO | L | R/M |
|---|---|---|---|---|---|---|---|
| **A** | — (self: `actor_alias`, `actor_datos_personales`, `actor_fusion`, `organizacion_ancla_uid`) | `M:N actor_membresia`; `FK organizaciones.actor_uid→actores`; `FK organizaciones.representante_uid→actores`; `FK actores.organizacion_ancla_uid→actores`; `POLY medios/adjunto/notificaciones/tablero_tarjeta`; `TXT reunion_participantes.institucion_uid→actores` | `M:N casos_actores`; `FK actores.caso_ancla_id→casos`; `FK caso_cronologia.actor_uid→actores`; `FK consulta_reniec`; `FK acuerdo_ospa_sni`; `M:N demandas_actores` (IND vía demanda); `POLY medios/adjunto/notificaciones/tablero_tarjeta` | `M:N alertas_actores`; `TXT alertas_tempranas.actores_clave`; `POLY adjunto/notificaciones/tablero_tarjeta` | `M:N compromiso_actor_vinculo`; `M:N compromiso_colaboradores`; `FK compromiso_devoluciones.actor_id`; `FK compromiso_percepciones.actor_id`; `POLY adjunto/tablero_tarjeta` | `M:N local_responsables` (sin FK a actor); `POLY medios/notificaciones/tablero_tarjeta`; `IND vía distrito`; `IND vía territorio.lugares.administrador_uid` | `M:N reunion_participantes`; `M:N mesa_miembros`; `POLY medios/adjunto`; `TXT evento_asistencia.organizacion_id` |
| **O** | ídem A↔O | — (self: `institucion.padre_id`) | `M:N casos_actores` (actor_id); `FK actores.caso_ancla_id`; `M:N demandas_actores` (IND); `FK acuerdo_ospa_sni`; `IND vía core.entidades` (`casos.entidad_id`, `institucion.entidad_id`); `POLY medios/adjunto/notificaciones/tablero_tarjeta` | `M:N alertas_actores`; `TXT alertas_tempranas.actores_clave`; `POLY adjunto/notificaciones/tablero_tarjeta` | `M:N compromiso_actor_vinculo`; `M:N compromiso_colaboradores`; `FK compromiso_devoluciones.actor_id`; `FK compromiso_percepciones.actor_id`; `POLY adjunto/tablero_tarjeta` | `M:N local_responsables` (sin FK a actor); `POLY medios/notificaciones/tablero_tarjeta`; `IND vía distrito/región` | `M:N reunion_participantes` (`institucion_uid`, `actor_uid`); `M:N mesa_miembros`; `POLY medios/adjunto` |
| **C** | ídem A↔C | ídem O↔C | — (self: `caso_duplicado_descartado`, `caso_nudo_critico`, `caso_estado_historial`, `caso_cronologia`, `caso_distritos/regiones/lugares/factores`) | `FK alertas_tempranas.caso_id→casos`; `FK demandas.alerta_id` + `demandas.caso_id` (IND); `FK cronologia_vinculos.alerta_id` + `cronologia_id→caso_cronologia` (IND); `FK proceso_instancia.alerta_id/caso_id`; `POLY adjunto/notificaciones/tablero_tarjeta` | `FK compromisos.caso_id→casos`; `FK caso_nudo_critico.compromiso_id→compromisos`; `M:N compromiso_demandas` + `demandas.caso_id` (IND); `FK evento.caso_id/compromiso_id` (F1); `FK documentos.caso_id/compromiso_id` (F1); `POLY adjunto/tablero_tarjeta` | — (no requerido) | `FK reuniones_dialogo.caso_id→casos`; `FK mesas_dialogo.caso_id→casos`; `FK mesas_dialogo.caso_conflicto_id→casos`; `FK mesa_ficha.caso_id→casos` + `mesa_id→mesas`; `FK reuniones_dialogo.mesa_id→mesas` (F1); `FK documentos.caso_id/reunion_id/mesa_id` (F1); `FK evento.caso_id/reunion_id/mesa_id` (F1); `POLY adjunto/medios` |
| **AT** | ídem A↔AT | ídem O↔AT | ídem C↔AT | — (self: `alerta_triaje.duplicada_de`, `alerta_hechos`, `alerta_revision`, `alerta_destinatario`, `alerta_especies`, `derivaciones_alerta`) | Sin FK directa; `IND vía demanda` (`demandas.alerta_id` + `compromiso_demandas`); `IND vía caso`; `IND vía mesa`; `IND vía documento` (`documentos.alerta_id` + `documentos.compromiso_id`, F1); `POLY adjunto/tablero_tarjeta` | — (no requerido) | `FK alertas_tempranas.mesa_id→mesas`; `IND vía caso` (`alertas.caso_id` + `reuniones.caso_id`); `IND vía documento` (`documentos.alerta_id` + `documentos.reunion_id/mesa_id`, F1); `IND vía cronologia`; `POLY adjunto` |
| **CO** | ídem A↔CO | ídem O↔CO | ídem C↔CO | ídem AT↔CO | — (self: `compromiso_vinculos`, `redefinido_de_id`, `compromiso_actor_vinculo`, `compromiso_demandas`, `compromiso_distritos`, `compromiso_evento`, etc.) | — (no requerido) | `FK compromisos.reunion_id→reuniones_dialogo` (N:1); `FK compromisos.mesa_id→mesas_dialogo`; `FK compromiso_formularios.mesa_id→mesas_dialogo`; `FK evento.compromiso_id/reunion_id/mesa_id` (F1); `FK documentos.compromiso_id/reunion_id/mesa_id` (F1); `POLY adjunto` |
| **L** | ídem A↔L | ídem O↔L | ídem C↔L | ídem AT↔L | ídem CO↔L | — (self: `local_responsables`) | Sin FK directa; `TXT reuniones_dialogo.lugar`; `TXT evento.local_codigo/local_nombre`; `POLY medios`; `IND vía distrito` |
| **R/M** | ídem A↔R/M | ídem O↔R/M | ídem C↔R/M | ídem AT↔R/M | ídem CO↔R/M | ídem L↔R/M | — (self: `mesa_ficha`, `mesa_miembros`, `reunion_participantes`, `reuniones_dialogo.mesa_id`) |

---

## 4. Lectura del contraste

- El cuadro inicial (solo modales) **ocultaba** las tablas puente (`casos_actores`, `alertas_actores`, `compromiso_actor_vinculo`, `compromiso_colaboradores`, `reunion_participantes`, `mesa_miembros`, `actor_membresia`), los polimórficos (`adjunto`, `medios`, `notificaciones`, `tablero_tarjeta`, `anulaciones`, `envios_comunicacion`) y las relaciones indirectas (vía `demanda`, `documento`, `evento`, `distrito`, `core.entidades`).
- Los vínculos F1 nuevos (migraciones 122/123) añaden: `reuniones_dialogo.mesa_id`, `documentos` multi-padre, `evento` multi-padre, `compromiso_evento.evento_id`, CHECK de `anulaciones` y `adjunto`.
- Siguen **sin FK directa** y solo por texto/indirecto: `Local ↔ Reunión/Mesa` (`reuniones_dialogo.lugar`), `Alerta ↔ Compromiso` (vía demanda/caso/mesa/documento), `Alerta ↔ Reunión` (vía caso/documento), `Organización/Institución ↔ Local` (sin FK), `Actor ↔ Local` (`local_responsables` sin FK a actor). `Local ↔ Caso/Alerta/Compromiso` **no es necesario** (decisión 2026-12-30).
- `core.institucion` no tiene FK directa a `core.actores`; la institución se relaciona con actores a través de `reunion_participantes.institucion_uid` y con casos a través de `core.entidades` (`casos.entidad_id`, `institucion.entidad_id`).
