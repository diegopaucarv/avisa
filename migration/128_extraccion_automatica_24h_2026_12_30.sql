-- =============================================================================
-- 128 · Extracción automática de WhatsApp: cadencia diaria y grupo clave
--
-- Fecha: 2026-12-30
-- Estado: APLICABLE. Aditiva e idempotente.
--
-- POR QUÉ EXISTE
-- --------------
-- El plan Hobby de Vercel sólo permite crons diarios. La sincronización de
-- WhatsApp pasa a cada 24 horas y se configura el grupo clave
-- «Conflictólogos + Directora» (120363428121514616@g.us) con los seis tipos
-- de extracción. El cron de `vercel.json` se ejecuta una vez al día y el
-- endpoint respeta `cada_horas` / `ultima_ejecucion`.
--
-- QUÉ HACE
-- --------
--   1. Cambia el valor por defecto de `avisa.extraccion_automatica.cada_horas`
--      a 24.
--   2. Deja la fila única (id = 1) activa, con el grupo clave, los seis tipos
--      y el rango del mes actual.
--   3. Registra la migración en `core.migracion_log`.
--
-- REGLAS
-- ------
-- · Idempotente: `alter column ... set default` y `update ... where id = 1`.
-- · No borra ni altera otras filas.
-- =============================================================================

begin;

alter table avisa.extraccion_automatica
  alter column cada_horas set default 24;

update avisa.extraccion_automatica
   set activo = true,
       cada_horas = 24,
       grupos = '[{"id":"120363428121514616@g.us","nombre":"Conflictólogos + Directora"}]'::jsonb,
       tipos = '["alertas_tempranas","climas_sociales","compromisos","actas","listas_asistencia","normativas"]'::jsonb,
       desde = date_trunc('month', current_date)::date,
       hasta = current_date,
       actualizado_en = now()
 where id = 1;

insert into core.migracion_log (clave)
values ('128_extraccion_automatica_24h_2026_12_30')
on conflict (clave) do nothing;

commit;

-- =============================================================================
--  Reversión manual (a mano, en su propia transacción)
-- =============================================================================
-- begin;
-- alter table avisa.extraccion_automatica alter column cada_horas set default 6;
-- update avisa.extraccion_automatica
--    set activo = false, cada_horas = 6, grupos = '[]'::jsonb, tipos = '[]'::jsonb,
--        desde = null, hasta = null
--  where id = 1;
-- delete from core.migracion_log where clave = '128_extraccion_automatica_24h_2026_12_30';
-- commit;
