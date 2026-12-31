-- =============================================================================
-- 135 · Alertas tempranas con varios territorios declarados
-- =============================================================================
-- Una alerta puede abarcar varias regiones, provincias o distritos, o ninguno
-- (alcance nacional). Se guarda el arreglo completo en `territorios_json`; las
-- columnas `region_id`, `provincia_id` y `distrito_id` se conservan como el
-- territorio principal (el primero/más específico) para no romper listados,
-- filtros ni exportaciones existentes.
--
-- Forma de cada elemento:
--   { "nivel": "region"|"provincia"|"distrito", "id": 15, "nombre": "Lima",
--     "region": "Lima", "regionId": 15, "provincia": "Lima",
--     "provinciaId": 123, "ubigeo": "150122" }
--
-- Vacío o NULL = alcance nacional / sin territorio declarado.
-- =============================================================================

begin;

alter table core.alertas_tempranas
  add column if not exists territorios_json jsonb;

comment on column core.alertas_tempranas.territorios_json is
  'Territorios declarados de la alerta (regiones, provincias y distritos). Arreglo de objetos {nivel, id, nombre, ...}. Vacío o NULL = alcance nacional.';

insert into core.migracion_log (clave)
values ('135_alertas_territorios_2026_12_31')
on conflict (clave) do nothing;

commit;

-- -----------------------------------------------------------------------------
-- Cómo revertir (manual, fuera de la migración)
-- -----------------------------------------------------------------------------
-- alter table core.alertas_tempranas drop column if exists territorios_json;
-- delete from core.migracion_log where clave = '135_alertas_territorios_2026_12_31';
