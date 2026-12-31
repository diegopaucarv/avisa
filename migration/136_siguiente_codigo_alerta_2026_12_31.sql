-- =============================================================================
-- 136 · Código correlativo de alerta sin colisión por RLS
-- =============================================================================
-- `nextSequentialCode` calcula el máximo sobre `core.alertas_tempranas` con la
-- sesión del usuario. La RLS de SELECT oculta filas de mayor clasificación o
-- anuladas, así que el máximo visible puede ser menor que el global y el código
-- generado choca con `alertas_tempranas_codigo_alerta_key`.
--
-- Se usa el contador monótono `core.secuencia_codigo` mediante una función
-- SECURITY DEFINER (mismo patrón que `core.siguiente_codigo_caso` y
-- `core.siguiente_codigo_reunion`). El contador se inicializa con el máximo
-- global existente del año si aún no tiene fila.
-- =============================================================================

begin;

create or replace function core.siguiente_codigo_alerta()
returns text
language plpgsql
security definer
set search_path = pg_catalog, core
as $$
declare
  v_anio text := to_char(now() at time zone 'America/Lima', 'YYYY');
  v_ambito text := 'ALERTA-' || v_anio;
  v_prefijo text := 'AT-' || v_anio || '-';
  v_max integer;
begin
  if not exists (select 1 from core.secuencia_codigo where ambito = v_ambito) then
    select coalesce(max((regexp_match(codigo_alerta, '(\d+)\s*$'))[1]::int), 0)
      into v_max
      from core.alertas_tempranas
     where codigo_alerta like v_prefijo || '%';

    insert into core.secuencia_codigo (ambito, ultimo, actualizado_en)
    values (v_ambito, v_max, now())
    on conflict (ambito) do nothing;
  end if;

  return core.siguiente_codigo(v_ambito, v_prefijo, 2);
end $$;

comment on function core.siguiente_codigo_alerta() is
  'Código AT-AAAA-NN con contador global monótono; no depende de la RLS del llamador.';

grant execute on function core.siguiente_codigo_alerta() to avisa_api;

-- Inicializa el contador del año en curso con el máximo global existente.
insert into core.secuencia_codigo (ambito, ultimo, actualizado_en)
select 'ALERTA-' || to_char(now() at time zone 'America/Lima', 'YYYY'),
       coalesce(max((regexp_match(codigo_alerta, '(\d+)\s*$'))[1]::int), 0),
       now()
  from core.alertas_tempranas
 where codigo_alerta like 'AT-' || to_char(now() at time zone 'America/Lima', 'YYYY') || '-%'
on conflict (ambito) do nothing;

insert into core.migracion_log (clave)
values ('136_siguiente_codigo_alerta_2026_12_31')
on conflict (clave) do nothing;

commit;

-- -----------------------------------------------------------------------------
-- Cómo revertir (manual, fuera de la migración)
-- -----------------------------------------------------------------------------
-- drop function if exists core.siguiente_codigo_alerta();
-- delete from core.secuencia_codigo where ambito like 'ALERTA-%';
-- delete from core.migracion_log where clave = '136_siguiente_codigo_alerta_2026_12_31';
