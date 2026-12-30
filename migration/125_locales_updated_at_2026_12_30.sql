-- =============================================================================
-- 125 · Locales: marca de última modificación
--
-- Fecha: 2026-12-30
-- Estado: APLICABLE. Aditiva e idempotente.
--
-- POR QUÉ EXISTE
-- --------------
-- Los listados principales se ordenan por fecha de última modificación. El
-- resto de entidades ya tiene `updated_at` (o `fecha_ultima_actualizacion` /
-- `creado_en`), pero `core.locales` no tenía ninguna marca de tiempo, así que
-- su orden por defecto era alfabético.
--
-- QUÉ HACE
-- --------
--   1. Añade `updated_at timestamptz not null default now()` a `core.locales`.
--   2. Registra la migración en `core.migracion_log`.
--
-- REGLAS
-- ------
-- · Idempotente: `add column if not exists`.
-- · No toca datos existentes: las filas actuales reciben `now()` como marca
--   inicial; a partir de ahí, cada edición la actualiza.
-- =============================================================================

begin;

select set_config('app.rol_codigo', 'administrador', true),
       set_config('app.ver_anulados', 'on', true);

alter table core.locales
  add column if not exists updated_at timestamptz not null default now();

comment on column core.locales.updated_at is
  'Momento de la última modificación del local (orden por defecto de los listados).';

insert into core.migracion_log (clave)
values ('125_locales_updated_at_2026_12_30')
on conflict (clave) do nothing;

commit;

-- =============================================================================
--  Reversión manual (a mano, en su propia transacción)
-- =============================================================================
-- begin;
-- alter table core.locales drop column if exists updated_at;
-- delete from core.migracion_log where clave = '125_locales_updated_at_2026_12_30';
-- commit;
