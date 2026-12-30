-- =============================================================================
-- 126 · Cadencia vacía: 0 o NULL (sin cadencia)
--
-- Fecha: 2026-12-30
-- Estado: APLICABLE. Aditiva e idempotente.
--
-- POR QUÉ EXISTE
-- --------------
-- `core.compromisos.cadencia_meses` y `cadencia_dias` podían quedar vacías y
-- la API forzaba valores por defecto (1 mes / 21 días) o rechazaba el alta.
-- Se decide que una cadencia vacía derive a 0 o NULL (sin cadencia), sin
-- exigir un valor por clase.
--
-- QUÉ HACE
-- --------
--   1. Retira `chk_compromisos_cadencia_por_clase` (ya no exige cadencia por
--      clase).
--   2. Amplía `chk_compromisos_cadencia_meses` (0–10) y
--      `chk_compromisos_cadencia_dias` (0–21) para admitir 0 como «sin
--      cadencia»; NULL sigue siendo válido.
--   3. Recrea `analytics.vw_compromisos_alertas_actualizacion` para que una
--      cadencia NULL o 0 no dispare alerta (antes usaba 21/1 por defecto).
--   4. Registra la migración en `core.migracion_log`.
--
-- REGLAS
-- ------
-- · Idempotente: `drop ... if exists`, `create or replace`.
-- · No borra datos: las filas con 1/21 se conservan; las NULL/0 quedan como
--   «sin cadencia».
-- =============================================================================

begin;

select set_config('app.rol_codigo', 'administrador', true),
       set_config('app.ver_anulados', 'on', true);

-- 1 · Retirar la exigencia de cadencia por clase ------------------------------
alter table core.compromisos
  drop constraint if exists chk_compromisos_cadencia_por_clase;

-- 2 · Permitir 0 (sin cadencia) además de NULL --------------------------------
alter table core.compromisos
  drop constraint if exists chk_compromisos_cadencia_meses;
alter table core.compromisos
  add constraint chk_compromisos_cadencia_meses
  check (cadencia_meses is null or cadencia_meses between 0 and 10);

alter table core.compromisos
  drop constraint if exists chk_compromisos_cadencia_dias;
alter table core.compromisos
  add constraint chk_compromisos_cadencia_dias
  check (cadencia_dias is null or cadencia_dias between 0 and 21);

comment on column core.compromisos.cadencia_meses is
  'Cadencia de seguimiento en meses (0–10) para compromisos y multisectoriales. NULL o 0 = sin cadencia.';
comment on column core.compromisos.cadencia_dias is
  'Cadencia de seguimiento en días (0–21) para acciones sensibles. NULL o 0 = sin cadencia.';

-- 3 · Vista de alertas: NULL o 0 no dispara alerta ----------------------------
create or replace view analytics.vw_compromisos_alertas_actualizacion
with (security_invoker = true) as
with base as (
  select
    c.id as compromiso_id,
    c.codigo_compromiso,
    c.clase,
    c.titulo,
    es.codigo as estado_seguimiento,
    c.fecha_ultima_actualizacion,
    greatest(c.fecha_ultima_actualizacion, hm.max_actualizado)
      as fecha_ultima_actualizacion_efectiva,
    c.cadencia_meses,
    c.cadencia_dias,
    c.clima_social,
    c.madurez_probatoria,
    c.priorizado,
    c.unidad_responsable_id,
    uo.siglas as unidad_siglas,
    c.mesa_id
  from core.compromisos c
  left join core.cat_estados_seguimiento es on es.id = c.estado_seguimiento_id
  left join core.cat_unidades_organicas uo on uo.id = c.unidad_responsable_id
  left join lateral (
    select max(h.actualizado_en) as max_actualizado
      from core.hitos_compromiso h
     where h.compromiso_id = c.id
       and h.anulado_en is null
  ) hm on true
  where c.anulado_en is null
)
select
  b.compromiso_id,
  b.codigo_compromiso,
  b.clase,
  b.titulo,
  b.estado_seguimiento,
  b.fecha_ultima_actualizacion,
  b.fecha_ultima_actualizacion_efectiva,
  b.cadencia_meses,
  b.cadencia_dias,
  case
    when b.fecha_ultima_actualizacion_efectiva is null then null
    else greatest(
      0,
      floor(
        extract(epoch from (now() - b.fecha_ultima_actualizacion_efectiva)) / 86400
      )
    )::int
  end as dias_sin_actualizacion,
  case
    when b.clase = 'accion_sensible' then
      case
        when b.fecha_ultima_actualizacion_efectiva is null then false
        when b.cadencia_dias is null or b.cadencia_dias <= 0 then false
        else greatest(
          0,
          floor(
            extract(epoch from (now() - b.fecha_ultima_actualizacion_efectiva)) / 86400
          )
        )::int >= b.cadencia_dias
      end
    else
      case
        when b.fecha_ultima_actualizacion_efectiva is null then false
        when b.cadencia_meses is null or b.cadencia_meses <= 0 then false
        else b.fecha_ultima_actualizacion_efectiva
          + make_interval(months => b.cadencia_meses::int)
          <= now()
      end
  end as alerta_actualizacion,
  b.clima_social,
  b.madurez_probatoria,
  b.priorizado,
  b.unidad_responsable_id,
  b.unidad_siglas,
  b.mesa_id
from base b;

comment on view analytics.vw_compromisos_alertas_actualizacion is
  'Vista operativa de alertas de cadencia por clase. security_invoker: aplica la RLS de core.compromisos. Cadencia NULL o 0 = sin alerta.';

grant select on analytics.vw_compromisos_alertas_actualizacion to avisa_app;

-- 4 · Registro ----------------------------------------------------------------
insert into core.migracion_log (clave)
values ('126_cadencia_vacia_cero_null')
on conflict (clave) do nothing;

commit;

-- =============================================================================
--  Reversión manual (a mano, en su propia transacción)
-- =============================================================================
-- begin;
-- alter table core.compromisos drop constraint if exists chk_compromisos_cadencia_meses;
-- alter table core.compromisos add constraint chk_compromisos_cadencia_meses
--   check (cadencia_meses is null or cadencia_meses between 1 and 10);
-- alter table core.compromisos drop constraint if exists chk_compromisos_cadencia_dias;
-- alter table core.compromisos add constraint chk_compromisos_cadencia_dias
--   check (cadencia_dias is null or cadencia_dias between 1 and 21);
-- alter table core.compromisos add constraint chk_compromisos_cadencia_por_clase
--   check ((clase <> 'compromiso' or cadencia_meses is not null)
--      and (clase <> 'accion_sensible' or cadencia_dias is not null));
-- delete from core.migracion_log where clave = '126_cadencia_vacia_cero_null';
-- commit;
