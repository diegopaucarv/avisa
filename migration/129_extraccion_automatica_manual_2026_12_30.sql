-- =============================================================================
-- 129 · Extracción automática: desactivar el cron por ahora (todo manual)
--
-- Fecha: 2026-12-30
-- Estado: APLICABLE. Aditiva e idempotente.
--
-- POR QUÉ EXISTE
-- --------------
-- Los cron jobs de Vercel quedan desactivados por ahora (`vercel.json` con
-- `crons: []`). La extracción de WhatsApp se ejecuta manualmente con
-- «Extraer ahora»; la configuración (grupo clave, tipos y rango) se conserva
-- para cuando se reactive el cron.
--
-- QUÉ HACE
-- --------
--   1. Deja `avisa.extraccion_automatica.activo = false` en la fila única.
--   2. Registra la migración en `core.migracion_log`.
--
-- REGLAS
-- ------
-- · Idempotente: `update ... where id = 1`.
-- · No borra grupos, tipos ni rango.
-- =============================================================================

begin;

update avisa.extraccion_automatica
   set activo = false,
       actualizado_en = now()
 where id = 1;

insert into core.migracion_log (clave)
values ('129_extraccion_automatica_manual_2026_12_30')
on conflict (clave) do nothing;

commit;

-- =============================================================================
--  Reversión manual (a mano, en su propia transacción)
-- =============================================================================
-- begin;
-- update avisa.extraccion_automatica set activo = true, actualizado_en = now() where id = 1;
-- delete from core.migracion_log where clave = '129_extraccion_automatica_manual_2026_12_30';
-- commit;
