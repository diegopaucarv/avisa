-- =============================================================================
-- 138 · Extracción automática: escritura para roles con `puede_editar`
--
-- Fecha: 2027-01-01
-- Estado: APLICABLE. Aditiva e idempotente.
--
-- POR QUÉ EXISTE
-- --------------
-- La vista «Extractores automáticos» autoguarda la configuración de WhatsApp
-- (grupos, tipos, palabras clave, categorías y rango) al editar cada campo.
-- Las políticas de la migración 127 reservaban INSERT/UPDATE a
-- `administrador`, así que un rol con `puede_editar` (sectorista,
-- direccion_oaipcs, …) recibía 42501 al guardar y sus cambios se perdían.
--
-- QUÉ HACE
-- --------
--   1. `p_extraccion_automatica_insert` y `p_extraccion_automatica_update`
--      pasan a exigir `core.puede_editar()`, igual que `etl_corrida` y
--      `etl_propuesta` de la misma migración.
--   2. `p_extraccion_automatica_delete` sigue reservada a `administrador`.
--   3. Registra la migración en `core.migracion_log`.
--
-- REGLAS
-- ------
-- · Idempotente: `drop policy if exists` antes de `create policy`.
-- · No toca datos ni la política de SELECT (`core.puede_editar()`).
-- =============================================================================

begin;

drop policy if exists p_extraccion_automatica_insert on avisa.extraccion_automatica;
create policy p_extraccion_automatica_insert on avisa.extraccion_automatica
    as permissive for insert to public
    with check (core.puede_editar());

drop policy if exists p_extraccion_automatica_update on avisa.extraccion_automatica;
create policy p_extraccion_automatica_update on avisa.extraccion_automatica
    as permissive for update to public
    using (core.puede_editar())
    with check (core.puede_editar());

insert into core.migracion_log (clave)
values ('138_extraccion_automatica_escritura_editores_2027_01_01')
on conflict (clave) do nothing;

commit;

-- =============================================================================
--  Reversión manual (a mano, en su propia transacción)
-- =============================================================================
-- begin;
-- drop policy if exists p_extraccion_automatica_insert on avisa.extraccion_automatica;
-- create policy p_extraccion_automatica_insert on avisa.extraccion_automatica
--     as permissive for insert to public
--     with check (current_setting('app.rol_codigo', true) = 'administrador');
-- drop policy if exists p_extraccion_automatica_update on avisa.extraccion_automatica;
-- create policy p_extraccion_automatica_update on avisa.extraccion_automatica
--     as permissive for update to public
--     using (current_setting('app.rol_codigo', true) = 'administrador')
--     with check (current_setting('app.rol_codigo', true) = 'administrador');
-- delete from core.migracion_log
--  where clave = '138_extraccion_automatica_escritura_editores_2027_01_01';
-- commit;