-- =============================================================================
-- 132 · Alertas tempranas sin caso obligatorio
-- =============================================================================
-- No toda alerta temprana nace de un caso: una alerta puede registrarse sin
-- `caso_id` (p. ej. una alerta extraída de WhatsApp que todavía no tiene
-- expediente). La migración 122 intentó fijar `caso_id NOT NULL`, pero se
-- omitió cuando había alertas sin caso; aquí se garantiza que la columna siga
-- siendo nullable de forma idempotente.
-- =============================================================================

begin;

alter table core.alertas_tempranas
  alter column caso_id drop not null;

comment on column core.alertas_tempranas.caso_id is
  'Caso de conflictividad sobre el que se emite la alerta; opcional.';

commit;
