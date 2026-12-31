-- =============================================================================
-- 133 · Anulación: insertar el lote en core.anulaciones antes de referenciarlo
-- =============================================================================
-- `core.anular_registro` y `core.anular_caso` generaban un UUID de lote y lo
-- escribían en `anulacion_id` de la entidad, pero nunca insertaban la fila en
-- `core.anulaciones`. Las FK `fk_*_anulacion_id` exigen que el lote exista, así
-- que la anulación fallaba con «La referencia no existe o está en uso».
--
-- Se redefinen ambas funciones para insertar el lote (con el tipo de entidad
-- normalizado) antes de actualizar las entidades.
-- =============================================================================

begin;

create or replace function core.anular_registro(p_tabla text, p_id uuid, p_motivo text)
returns uuid
language plpgsql
security definer
set search_path to 'pg_catalog', 'core'
as $function$
declare
  v_lote uuid := gen_random_uuid();
  v_usuario uuid := nullif(current_setting('app.usuario_id', true), '')::uuid;
  v_nivel smallint;
  n_filas integer := 0;
  v_entidad_tipo text;
  v_tablas text[] := array[
    'alertas_tempranas', 'compromisos', 'hitos_compromiso',
    'documentos', 'demandas', 'caso_cronologia'
  ];
begin
  if not (p_tabla = any (v_tablas)) then
    raise exception
      'Tabla no admitida para anulación: % (los casos usan core.anular_caso)', p_tabla
      using errcode = '22023';
  end if;

  if p_motivo is null or btrim(p_motivo) = '' then
    raise exception 'El motivo de la anulación es obligatorio'
      using errcode = '22023';
  end if;

  execute format(
    'select nivel_clasificacion from core.%I where id = $1 and anulado_en is null',
    p_tabla)
    into v_nivel using p_id;
  get diagnostics n_filas = row_count;

  if n_filas = 0 then
    raise exception 'El registro no existe o ya está anulado'
      using errcode = 'P0002';
  end if;

  perform core.exigir_anulacion(v_nivel, p_tabla);

  v_entidad_tipo := case p_tabla
    when 'alertas_tempranas' then 'alerta'
    when 'compromisos' then 'compromiso'
    when 'hitos_compromiso' then 'hito'
    when 'documentos' then 'documento'
    when 'demandas' then 'demanda'
    when 'caso_cronologia' then 'cronologia'
  end;

  insert into core.anulaciones
    (id, entidad_tipo, entidad_id, motivo, anulado_por, estado)
  values
    (v_lote, v_entidad_tipo, p_id, p_motivo, v_usuario, 'VIGENTE');

  execute format(
    'update core.%I
        set anulado_en = now(), anulado_por = $2,
            anulacion_id = $3, motivo_anulacion = $4
      where id = $1 and anulado_en is null', p_tabla)
    using p_id, v_usuario, v_lote, p_motivo;

  -- Los hitos acompañan a su compromiso.
  if p_tabla = 'compromisos' then
    update core.hitos_compromiso
       set anulado_en = now(), anulado_por = v_usuario,
           anulacion_id = v_lote, motivo_anulacion = p_motivo
     where compromiso_id = p_id and anulado_en is null;
  end if;

  return v_lote;
end $function$;

create or replace function core.anular_caso(p_caso_id uuid, p_motivo text)
returns jsonb
language plpgsql
security definer
set search_path to 'pg_catalog', 'core'
as $function$
declare
  v_lote    uuid := gen_random_uuid();
  v_usuario uuid := nullif(current_setting('app.usuario_id', true), '')::uuid;
  v_nivel   smallint;
  n_casos   integer := 0;
  n_alertas integer := 0;
  n_eventos integer := 0;
  n_demandas integer := 0;
  n_compromisos integer := 0;
  n_hitos   integer := 0;
  n_docs    integer := 0;
begin
  if p_motivo is null or btrim(p_motivo) = '' then
    raise exception 'El motivo de la anulación es obligatorio'
      using errcode = '22023';
  end if;

  select nivel_clasificacion into v_nivel
    from core.casos
   where id = p_caso_id and anulado_en is null;

  if not found then
    raise exception 'El caso no existe o ya está anulado'
      using errcode = 'P0002';
  end if;

  perform core.exigir_anulacion(v_nivel);

  insert into core.anulaciones
    (id, entidad_tipo, entidad_id, motivo, anulado_por, estado)
  values
    (v_lote, 'caso', p_caso_id, p_motivo, v_usuario, 'VIGENTE');

  update core.casos
     set anulado_en = now(),
         anulado_por = v_usuario,
         anulacion_id = v_lote,
         motivo_anulacion = p_motivo
   where id = p_caso_id;
  get diagnostics n_casos = row_count;

  update core.caso_cronologia
     set anulado_en = now(), anulado_por = v_usuario,
         anulacion_id = v_lote, motivo_anulacion = p_motivo
   where caso_id = p_caso_id and anulado_en is null;
  get diagnostics n_eventos = row_count;

  update core.alertas_tempranas
     set anulado_en = now(), anulado_por = v_usuario,
         anulacion_id = v_lote, motivo_anulacion = p_motivo
   where caso_id = p_caso_id and anulado_en is null;
  get diagnostics n_alertas = row_count;

  update core.demandas
     set anulado_en = now(), anulado_por = v_usuario,
         anulacion_id = v_lote, motivo_anulacion = p_motivo
   where caso_id = p_caso_id and anulado_en is null;
  get diagnostics n_demandas = row_count;

  update core.compromisos
     set anulado_en = now(), anulado_por = v_usuario,
         anulacion_id = v_lote, motivo_anulacion = p_motivo
   where caso_id = p_caso_id and anulado_en is null;
  get diagnostics n_compromisos = row_count;

  update core.hitos_compromiso h
     set anulado_en = now(), anulado_por = v_usuario,
         anulacion_id = v_lote, motivo_anulacion = p_motivo
    from core.compromisos c
   where c.id = h.compromiso_id
     and c.caso_id = p_caso_id
     and h.anulado_en is null;
  get diagnostics n_hitos = row_count;

  update core.documentos
     set anulado_en = now(), anulado_por = v_usuario,
         anulacion_id = v_lote, motivo_anulacion = p_motivo
   where caso_id = p_caso_id and anulado_en is null;
  get diagnostics n_docs = row_count;

  return jsonb_build_object(
    'anulacionId', v_lote,
    'casos', n_casos,
    'alertas', n_alertas,
    'eventos', n_eventos,
    'demandas', n_demandas,
    'compromisos', n_compromisos,
    'hitos', n_hitos,
    'documentos', n_docs
  );
end $function$;

commit;
