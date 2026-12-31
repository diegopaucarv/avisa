-- =============================================================================
-- 137 · `core.siguiente_codigo` no trunca el número al superar el ancho
-- =============================================================================
-- `lpad('100', 2, '0')` devuelve `'10'` en PostgreSQL: al llegar a 100 el
-- correlativo de alerta se repetía (`AT-2026-10`) y violaba la restricción
-- única `alertas_tempranas_codigo_alerta_key`. Se conserva el relleno con
-- ceros mientras el número quepa y, a partir de ahí, se usa el número completo.
-- =============================================================================

begin;

create or replace function core.siguiente_codigo(
  p_ambito text,
  p_prefijo text,
  p_ancho integer default 3
)
returns text
language plpgsql
security definer
set search_path = pg_catalog, core
as $$
declare
  v_ultimo bigint;
  v_ancho integer := greatest(coalesce(p_ancho, 3), 1);
  v_numero text;
begin
  insert into core.secuencia_codigo as s (ambito, ultimo, actualizado_en)
  values (p_ambito, 1, now())
  on conflict (ambito) do update
     set ultimo = s.ultimo + 1,
         actualizado_en = now()
  returning ultimo into v_ultimo;

  v_numero := v_ultimo::text;
  if length(v_numero) < v_ancho then
    v_numero := lpad(v_numero, v_ancho, '0');
  end if;

  return p_prefijo || v_numero;
end $$;

insert into core.migracion_log (clave)
values ('137_siguiente_codigo_sin_truncar_2026_12_31')
on conflict (clave) do nothing;

commit;

-- -----------------------------------------------------------------------------
-- Cómo revertir (manual, fuera de la migración)
-- -----------------------------------------------------------------------------
-- recreate core.siguiente_codigo from migration 12.
-- delete from core.migracion_log where clave = '137_siguiente_codigo_sin_truncar_2026_12_31';
