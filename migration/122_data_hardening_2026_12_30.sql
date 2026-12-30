-- =============================================================================
-- 122 · Endurecimiento de datos (Slice 6)
--
-- Fecha: 2026-12-30
-- Estado: APLICABLE. Aditiva e idempotente.
--
-- ALCANCE (decisiones firmadas)
-- -----------------------------
-- · No se tocan los catálogos de estados del caso, compromiso ni hito.
-- · La PII sigue como deuda: no se reactiva enmascarado ni auditoría PII/G23.
-- · `alcance_id`/`alcance_override`, `gis.infraestructuras_puntos` y la
--   clasificación 1–3 quedan como están.
-- · «Naturaleza» y los compromisos históricos sin espacio quedan de lado.
-- · No se toca `core.hitos_compromiso.fecha_vencimiento`.
--
-- QUÉ HACE
-- --------
--   1. Backfill de `core.casos`:
--        · `tematica_id`        ← primera temática de una demanda del caso,
--                                 o «Gobernanza», o la primera del catálogo.
--        · `nivel_conflicto_id` ← último nivel del historial del caso, o
--                                 «Diferencia», o el primero del catálogo.
--        · `distrito_principal_id` ← distrito de un lugar del caso, o de una
--                                 alerta del caso, o el primer distrito de la
--                                 región principal, o el primer distrito del
--                                 catálogo (último recurso documentado).
--      Después aplica `SET NOT NULL` sólo si ya no quedan NULL.
--   2. Backfill de `core.alertas_tempranas`:
--        · `prioridad_id` ← «Seguimiento» (o la última del catálogo).
--        · `caso_id`      ← caso de una demanda o de un hecho de cronología
--                           vinculado a la alerta.
--      Después aplica `SET NOT NULL` sólo si ya no quedan NULL. Si quedan
--      alertas huérfanas, se avisa y no se fuerza la restricción.
--   3. Cierra brechas de RLS en:
--        · `core.evento_asistencia` (PII: dni; hereda clasificación del actor)
--        · `core.local_responsables` (PII: correo, teléfono)
--        · `core.locales` (PII: dirección, contacto_email)
--        · `territorio.infraestructura_punto` (PII: dirección, titular, nombre)
--        · `consultation.procesos` (nivel_clasificacion)
--        · `core.caso_nudo_critico` (nivel_clasificacion + anulado_en)
--        · `domain.regla_negocio` (nivel_clasificacion)
--        · particiones `agent.llm_call_*` (nivel_clasificacion)
--      Las tablas sin `nivel_clasificacion` exigen `core.clasificacion_max() >= 2`
--      para leer, de modo que `externo_publico` (nivel 1) no vea PII. Las
--      escrituras siguen el patrón `core.puede_crear/editar/eliminar()`.
--   4. Registra la migración en `core.migracion_log`.
--
-- REGLAS
-- ------
-- · Idempotente: updates condicionales, `if exists`, `drop policy if exists`,
--   `on conflict do nothing`.
-- · No borra datos. El backfill de `nivel_conflicto_id` dispara
--   `trg_caso_historial` y deja traza del cambio; el backfill de `casos` también
--   actualiza `fecha_ultima_actualizacion` por el trigger de toque.
-- · Reversible: ver bloque final (el backfill no se deshace solo).
-- =============================================================================

begin;

-- Contexto RLS: rol con lectura total y papelera abierta para que los UPDATE
-- alcancen también filas anuladas. `app.user_id` alimenta la auditoría/historial.
select set_config('app.rol_codigo', 'administrador', true),
       set_config('app.ver_anulados', 'on', true),
       set_config('app.user_id', '00000000-0000-0000-0000-000000000001', true);

-- =============================================================================
-- 1 · Backfill de core.casos
-- =============================================================================

-- 1.1 · Temática: la primera demanda del caso suele traer la temática real.
--       La temática está obsoleta como dimensión visible (migración 44), pero
--       la columna sigue siendo FK y el DDL v10 la exige NOT NULL.
update core.casos c
   set tematica_id = coalesce(
         (select d.tematica_id
            from core.demandas d
           where d.caso_id = c.id
             and d.tematica_id is not null
           order by d.fecha_registro nulls last, d.created_at, d.id
           limit 1),
         (select t.id
            from core.cat_tematicas t
           where t.nombre = 'Gobernanza'
           limit 1),
         (select min(t.id) from core.cat_tematicas t)
       )
 where c.tematica_id is null;

-- 1.2 · Nivel de conflicto: último nivel registrado en el historial; si no hay,
--       el nivel mínimo del catálogo («Diferencia»).
update core.casos c
   set nivel_conflicto_id = coalesce(
         (select h.nivel_conflicto_id
            from core.caso_estado_historial h
           where h.caso_id = c.id
             and h.nivel_conflicto_id is not null
           order by h.desde desc, h.id desc
           limit 1),
         (select nc.id
            from core.cat_niveles_conflicto nc
           where nc.codigo = 'Diferencia'
           limit 1),
         (select nc.id
            from core.cat_niveles_conflicto nc
           order by nc.orden, nc.id
           limit 1)
       )
 where c.nivel_conflicto_id is null;

-- 1.3 · Distrito principal: lugar del caso → alerta del caso → primer distrito
--       de la región principal → primer distrito del catálogo (último recurso).
--       El último recurso evita dejar NULL y permite aplicar el NOT NULL; debe
--       revisarse en QA si aparece.
update core.casos c
   set distrito_principal_id = coalesce(
         (select l.distrito_id
            from core.caso_lugares cl
            join territorio.lugares l on l.id = cl.lugar_id
           where cl.caso_id = c.id
           order by l.distrito_id
           limit 1),
         (select a.distrito_id
            from core.alertas_tempranas a
           where a.caso_id = c.id
             and a.distrito_id is not null
           order by a.created_at, a.id
           limit 1),
         (select d.id
            from core.distritos d
            join core.provincias p on p.id = d.provincia_id
           where p.region_id = coalesce(
                   c.region_principal_id,
                   (select cr.region_id
                      from core.caso_regiones cr
                     where cr.caso_id = c.id
                     order by cr.es_principal desc, cr.region_id
                     limit 1)
                 )
           order by d.id
           limit 1),
         (select d.id
            from core.distritos d
           order by d.id
           limit 1)
       )
 where c.distrito_principal_id is null;

-- 1.4 · NOT NULL condicionado: sólo si el backfill dejó la columna sin NULL.
do $$
declare
  v_null bigint;
begin
  if exists (
    select 1 from information_schema.columns
     where table_schema = 'core' and table_name = 'casos'
       and column_name = 'distrito_principal_id'
       and is_nullable = 'YES'
  ) then
    select count(*) into v_null from core.casos where distrito_principal_id is null;
    if v_null = 0 then
      alter table core.casos alter column distrito_principal_id set not null;
    else
      raise notice 'core.casos.distrito_principal_id: % filas siguen NULL; no se aplica NOT NULL', v_null;
    end if;
  end if;

  if exists (
    select 1 from information_schema.columns
     where table_schema = 'core' and table_name = 'casos'
       and column_name = 'tematica_id'
       and is_nullable = 'YES'
  ) then
    select count(*) into v_null from core.casos where tematica_id is null;
    if v_null = 0 then
      alter table core.casos alter column tematica_id set not null;
    else
      raise notice 'core.casos.tematica_id: % filas siguen NULL; no se aplica NOT NULL', v_null;
    end if;
  end if;

  if exists (
    select 1 from information_schema.columns
     where table_schema = 'core' and table_name = 'casos'
       and column_name = 'nivel_conflicto_id'
       and is_nullable = 'YES'
  ) then
    select count(*) into v_null from core.casos where nivel_conflicto_id is null;
    if v_null = 0 then
      alter table core.casos alter column nivel_conflicto_id set not null;
    else
      raise notice 'core.casos.nivel_conflicto_id: % filas siguen NULL; no se aplica NOT NULL', v_null;
    end if;
  end if;
end $$;

-- =============================================================================
-- 2 · Backfill de core.alertas_tempranas
-- =============================================================================

-- 2.1 · Prioridad: «Seguimiento» es la prioridad menos urgente del catálogo
--       (sin SLA). Si no existiera, se usa la última fila del catálogo.
update core.alertas_tempranas a
   set prioridad_id = coalesce(
         (select p.id
            from core.cat_prioridades_alerta p
           where p.codigo = 'Seguimiento'
           limit 1),
         (select p.id
            from core.cat_prioridades_alerta p
           order by p.id desc
           limit 1)
       )
 where a.prioridad_id is null;

-- 2.2 · Caso: demanda originada por la alerta o hecho de cronología vinculado.
--       No se inventa un caso para alertas huérfanas: si quedan, el NOT NULL
--       condicionado de abajo se omite y se avisa.
update core.alertas_tempranas a
   set caso_id = coalesce(
         (select d.caso_id
            from core.demandas d
           where d.alerta_id = a.id
             and d.caso_id is not null
           order by d.created_at, d.id
           limit 1),
         (select cc.caso_id
            from core.cronologia_vinculos cv
            join core.caso_cronologia cc on cc.id = cv.cronologia_id
           where cv.alerta_id = a.id
           order by cc.fecha_evento desc, cc.id
           limit 1)
       )
 where a.caso_id is null
   and (
     exists (
       select 1 from core.demandas d
        where d.alerta_id = a.id and d.caso_id is not null
     )
     or exists (
       select 1
         from core.cronologia_vinculos cv
         join core.caso_cronologia cc on cc.id = cv.cronologia_id
        where cv.alerta_id = a.id
     )
   );

-- 2.3 · NOT NULL condicionado.
do $$
declare
  v_null bigint;
begin
  if exists (
    select 1 from information_schema.columns
     where table_schema = 'core' and table_name = 'alertas_tempranas'
       and column_name = 'caso_id'
       and is_nullable = 'YES'
  ) then
    select count(*) into v_null from core.alertas_tempranas where caso_id is null;
    if v_null = 0 then
      alter table core.alertas_tempranas alter column caso_id set not null;
    else
      raise notice 'core.alertas_tempranas.caso_id: % alertas siguen sin caso; no se aplica NOT NULL', v_null;
    end if;
  end if;

  if exists (
    select 1 from information_schema.columns
     where table_schema = 'core' and table_name = 'alertas_tempranas'
       and column_name = 'prioridad_id'
       and is_nullable = 'YES'
  ) then
    select count(*) into v_null from core.alertas_tempranas where prioridad_id is null;
    if v_null = 0 then
      alter table core.alertas_tempranas alter column prioridad_id set not null;
    else
      raise notice 'core.alertas_tempranas.prioridad_id: % alertas siguen sin prioridad; no se aplica NOT NULL', v_null;
    end if;
  end if;
end $$;

-- =============================================================================
-- 3 · RLS en tablas con nivel_clasificacion
-- =============================================================================

-- 3.1 · consultation.procesos (nivel_clasificacion, sin anulado_en)
alter table consultation.procesos enable row level security;
alter table consultation.procesos force row level security;

drop policy if exists p_clasificacion on consultation.procesos;
create policy p_clasificacion on consultation.procesos
  as permissive for select to public
  using (nivel_clasificacion <= core.clasificacion_max());

drop policy if exists p_insert on consultation.procesos;
create policy p_insert on consultation.procesos
  as permissive for insert to public
  with check (core.clasificacion_max() >= 2 and nivel_clasificacion <= core.clasificacion_max());

drop policy if exists p_update on consultation.procesos;
create policy p_update on consultation.procesos
  as permissive for update to public
  using (core.clasificacion_max() >= 2 and nivel_clasificacion <= core.clasificacion_max())
  with check (nivel_clasificacion <= core.clasificacion_max());

drop policy if exists p_delete on consultation.procesos;
create policy p_delete on consultation.procesos
  as permissive for delete to public
  using (core.clasificacion_max() >= 3 and nivel_clasificacion <= core.clasificacion_max());

drop policy if exists r_rol_insert on consultation.procesos;
create policy r_rol_insert on consultation.procesos
  as restrictive for insert to public
  with check (core.puede_crear());

drop policy if exists r_rol_update on consultation.procesos;
create policy r_rol_update on consultation.procesos
  as restrictive for update to public
  using (core.puede_editar()) with check (core.puede_editar());

drop policy if exists r_rol_delete on consultation.procesos;
create policy r_rol_delete on consultation.procesos
  as restrictive for delete to public
  using (core.puede_eliminar());

-- 3.2 · core.caso_nudo_critico (nivel_clasificacion + anulado_en)
alter table core.caso_nudo_critico enable row level security;
alter table core.caso_nudo_critico force row level security;

drop policy if exists p_clasificacion on core.caso_nudo_critico;
create policy p_clasificacion on core.caso_nudo_critico
  as permissive for select to public
  using (nivel_clasificacion <= core.clasificacion_max() and anulado_en is null);

drop policy if exists p_anulados on core.caso_nudo_critico;
create policy p_anulados on core.caso_nudo_critico
  as permissive for select to public
  using (anulado_en is not null
         and nivel_clasificacion <= core.clasificacion_max()
         and current_setting('app.ver_anulados', true) = 'on');

drop policy if exists p_insert on core.caso_nudo_critico;
create policy p_insert on core.caso_nudo_critico
  as permissive for insert to public
  with check (core.clasificacion_max() >= 2 and nivel_clasificacion <= core.clasificacion_max());

drop policy if exists p_update on core.caso_nudo_critico;
create policy p_update on core.caso_nudo_critico
  as permissive for update to public
  using (core.clasificacion_max() >= 2 and nivel_clasificacion <= core.clasificacion_max())
  with check (nivel_clasificacion <= core.clasificacion_max());

drop policy if exists p_delete on core.caso_nudo_critico;
create policy p_delete on core.caso_nudo_critico
  as permissive for delete to public
  using (core.clasificacion_max() >= 3 and nivel_clasificacion <= core.clasificacion_max());

drop policy if exists r_rol_insert on core.caso_nudo_critico;
create policy r_rol_insert on core.caso_nudo_critico
  as restrictive for insert to public
  with check (core.puede_crear());

drop policy if exists r_rol_update on core.caso_nudo_critico;
create policy r_rol_update on core.caso_nudo_critico
  as restrictive for update to public
  using (core.puede_editar()) with check (core.puede_editar());

drop policy if exists r_rol_delete on core.caso_nudo_critico;
create policy r_rol_delete on core.caso_nudo_critico
  as restrictive for delete to public
  using (core.puede_eliminar());

drop policy if exists r_herencia on core.caso_nudo_critico;
create policy r_herencia on core.caso_nudo_critico
  as restrictive
  using (exists (
    select 1 from core.casos c
     where c.id = caso_id
       and c.nivel_clasificacion <= core.clasificacion_max()
  ));

-- 3.3 · domain.regla_negocio (nivel_clasificacion; mismo contrato que
--       domain.artefacto: lectura/alta/edición, sin DELETE)
alter table domain.regla_negocio enable row level security;
alter table domain.regla_negocio force row level security;

drop policy if exists p_clasificacion on domain.regla_negocio;
create policy p_clasificacion on domain.regla_negocio
  as permissive for select to public
  using (nivel_clasificacion <= core.clasificacion_max());

drop policy if exists p_insert on domain.regla_negocio;
create policy p_insert on domain.regla_negocio
  as permissive for insert to public
  with check (core.clasificacion_max() >= 2 and nivel_clasificacion <= core.clasificacion_max());

drop policy if exists p_update on domain.regla_negocio;
create policy p_update on domain.regla_negocio
  as permissive for update to public
  using (core.clasificacion_max() >= 2 and nivel_clasificacion <= core.clasificacion_max())
  with check (nivel_clasificacion <= core.clasificacion_max());

drop policy if exists r_rol_insert on domain.regla_negocio;
create policy r_rol_insert on domain.regla_negocio
  as restrictive for insert to public
  with check (core.puede_crear());

drop policy if exists r_rol_update on domain.regla_negocio;
create policy r_rol_update on domain.regla_negocio
  as restrictive for update to public
  using (core.puede_editar()) with check (core.puede_editar());

-- 3.4 · Particiones agent.llm_call_* (mismo contrato que agent.llm_call)
do $$
declare
  p record;
begin
  if to_regclass('agent.llm_call') is null then
    raise notice 'agent.llm_call ausente: no se aplicó RLS a sus particiones';
    return;
  end if;

  for p in
    select c.relname
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      join pg_inherits i on i.inhrelid = c.oid
     where n.nspname = 'agent'
       and i.inhparent = to_regclass('agent.llm_call')
       and c.relkind = 'r'
  loop
    execute format('alter table agent.%I enable row level security', p.relname);
    execute format('alter table agent.%I force row level security', p.relname);

    execute format('drop policy if exists p_clasificacion on agent.%I', p.relname);
    execute format(
      'create policy p_clasificacion on agent.%I as permissive for select to public '
      'using (nivel_clasificacion <= core.clasificacion_max())', p.relname);

    execute format('drop policy if exists p_insert on agent.%I', p.relname);
    execute format(
      'create policy p_insert on agent.%I as permissive for insert to public '
      'with check (core.clasificacion_max() >= 2 and nivel_clasificacion <= core.clasificacion_max())', p.relname);

    execute format('drop policy if exists p_update on agent.%I', p.relname);
    execute format(
      'create policy p_update on agent.%I as permissive for update to public '
      'using (core.clasificacion_max() >= 2 and nivel_clasificacion <= core.clasificacion_max()) '
      'with check (nivel_clasificacion <= core.clasificacion_max())', p.relname);

    execute format('drop policy if exists p_delete on agent.%I', p.relname);
    execute format(
      'create policy p_delete on agent.%I as permissive for delete to public '
      'using (core.clasificacion_max() >= 3 and nivel_clasificacion <= core.clasificacion_max())', p.relname);

    execute format('drop policy if exists r_rol_insert on agent.%I', p.relname);
    execute format(
      'create policy r_rol_insert on agent.%I as restrictive for insert to public '
      'with check (core.puede_crear())', p.relname);

    execute format('drop policy if exists r_rol_update on agent.%I', p.relname);
    execute format(
      'create policy r_rol_update on agent.%I as restrictive for update to public '
      'using (core.puede_editar()) with check (core.puede_editar())', p.relname);

    execute format('drop policy if exists r_rol_delete on agent.%I', p.relname);
    execute format(
      'create policy r_rol_delete on agent.%I as restrictive for delete to public '
      'using (core.puede_eliminar())', p.relname);
  end loop;
end $$;

-- =============================================================================
-- 4 · RLS en tablas con PII sin nivel_clasificacion
-- =============================================================================

-- 4.1 · core.evento_asistencia (dni): hereda la clasificación del actor.
alter table core.evento_asistencia enable row level security;
alter table core.evento_asistencia force row level security;

drop policy if exists p_clasificacion on core.evento_asistencia;
create policy p_clasificacion on core.evento_asistencia
  as permissive for select to public
  using (core.clasificacion_max() >= 2
         and exists (
           select 1 from core.actores a
            where a.actor_uid = evento_asistencia.actor_uid
              and a.nivel_clasificacion <= core.clasificacion_max()
         ));

drop policy if exists p_insert on core.evento_asistencia;
create policy p_insert on core.evento_asistencia
  as permissive for insert to public
  with check (core.clasificacion_max() >= 2
              and exists (
                select 1 from core.actores a
                 where a.actor_uid = evento_asistencia.actor_uid
                   and a.nivel_clasificacion <= core.clasificacion_max()
              ));

drop policy if exists p_update on core.evento_asistencia;
create policy p_update on core.evento_asistencia
  as permissive for update to public
  using (core.clasificacion_max() >= 2
         and exists (
           select 1 from core.actores a
            where a.actor_uid = evento_asistencia.actor_uid
              and a.nivel_clasificacion <= core.clasificacion_max()
         ))
  with check (exists (
    select 1 from core.actores a
     where a.actor_uid = evento_asistencia.actor_uid
       and a.nivel_clasificacion <= core.clasificacion_max()
  ));

drop policy if exists p_delete on core.evento_asistencia;
create policy p_delete on core.evento_asistencia
  as permissive for delete to public
  using (core.clasificacion_max() >= 3
         and exists (
           select 1 from core.actores a
            where a.actor_uid = evento_asistencia.actor_uid
              and a.nivel_clasificacion <= core.clasificacion_max()
         ));

drop policy if exists r_rol_insert on core.evento_asistencia;
create policy r_rol_insert on core.evento_asistencia
  as restrictive for insert to public
  with check (core.puede_crear());

drop policy if exists r_rol_update on core.evento_asistencia;
create policy r_rol_update on core.evento_asistencia
  as restrictive for update to public
  using (core.puede_editar()) with check (core.puede_editar());

drop policy if exists r_rol_delete on core.evento_asistencia;
create policy r_rol_delete on core.evento_asistencia
  as restrictive for delete to public
  using (core.puede_eliminar());

-- 4.2 · core.local_responsables (correo, telefono)
alter table core.local_responsables enable row level security;
alter table core.local_responsables force row level security;

drop policy if exists p_clasificacion on core.local_responsables;
create policy p_clasificacion on core.local_responsables
  as permissive for select to public
  using (core.clasificacion_max() >= 2);

drop policy if exists p_insert on core.local_responsables;
create policy p_insert on core.local_responsables
  as permissive for insert to public
  with check (core.clasificacion_max() >= 2);

drop policy if exists p_update on core.local_responsables;
create policy p_update on core.local_responsables
  as permissive for update to public
  using (core.clasificacion_max() >= 2)
  with check (core.clasificacion_max() >= 2);

drop policy if exists p_delete on core.local_responsables;
create policy p_delete on core.local_responsables
  as permissive for delete to public
  using (core.clasificacion_max() >= 3);

drop policy if exists r_rol_insert on core.local_responsables;
create policy r_rol_insert on core.local_responsables
  as restrictive for insert to public
  with check (core.puede_crear());

drop policy if exists r_rol_update on core.local_responsables;
create policy r_rol_update on core.local_responsables
  as restrictive for update to public
  using (core.puede_editar()) with check (core.puede_editar());

drop policy if exists r_rol_delete on core.local_responsables;
create policy r_rol_delete on core.local_responsables
  as restrictive for delete to public
  using (core.puede_eliminar());

-- 4.3 · core.locales (direccion, contacto_email)
alter table core.locales enable row level security;
alter table core.locales force row level security;

drop policy if exists p_clasificacion on core.locales;
create policy p_clasificacion on core.locales
  as permissive for select to public
  using (core.clasificacion_max() >= 2);

drop policy if exists p_insert on core.locales;
create policy p_insert on core.locales
  as permissive for insert to public
  with check (core.clasificacion_max() >= 2);

drop policy if exists p_update on core.locales;
create policy p_update on core.locales
  as permissive for update to public
  using (core.clasificacion_max() >= 2)
  with check (core.clasificacion_max() >= 2);

drop policy if exists p_delete on core.locales;
create policy p_delete on core.locales
  as permissive for delete to public
  using (core.clasificacion_max() >= 3);

drop policy if exists r_rol_insert on core.locales;
create policy r_rol_insert on core.locales
  as restrictive for insert to public
  with check (core.puede_crear());

drop policy if exists r_rol_update on core.locales;
create policy r_rol_update on core.locales
  as restrictive for update to public
  using (core.puede_editar()) with check (core.puede_editar());

drop policy if exists r_rol_delete on core.locales;
create policy r_rol_delete on core.locales
  as restrictive for delete to public
  using (core.puede_eliminar());

-- 4.4 · territorio.infraestructura_punto (direccion, direccion_predio, titular)
alter table territorio.infraestructura_punto enable row level security;
alter table territorio.infraestructura_punto force row level security;

drop policy if exists p_clasificacion on territorio.infraestructura_punto;
create policy p_clasificacion on territorio.infraestructura_punto
  as permissive for select to public
  using (core.clasificacion_max() >= 2);

drop policy if exists p_insert on territorio.infraestructura_punto;
create policy p_insert on territorio.infraestructura_punto
  as permissive for insert to public
  with check (core.clasificacion_max() >= 2);

drop policy if exists p_update on territorio.infraestructura_punto;
create policy p_update on territorio.infraestructura_punto
  as permissive for update to public
  using (core.clasificacion_max() >= 2)
  with check (core.clasificacion_max() >= 2);

drop policy if exists p_delete on territorio.infraestructura_punto;
create policy p_delete on territorio.infraestructura_punto
  as permissive for delete to public
  using (core.clasificacion_max() >= 3);

drop policy if exists r_rol_insert on territorio.infraestructura_punto;
create policy r_rol_insert on territorio.infraestructura_punto
  as restrictive for insert to public
  with check (core.puede_crear());

drop policy if exists r_rol_update on territorio.infraestructura_punto;
create policy r_rol_update on territorio.infraestructura_punto
  as restrictive for update to public
  using (core.puede_editar()) with check (core.puede_editar());

drop policy if exists r_rol_delete on territorio.infraestructura_punto;
create policy r_rol_delete on territorio.infraestructura_punto
  as restrictive for delete to public
  using (core.puede_eliminar());

-- =============================================================================
-- 5 · Privilegios de lectura para avisa_app / avisa_api
-- =============================================================================
do $$
declare
  t text;
begin
  if exists (select 1 from pg_roles where rolname = 'avisa_app') then
    foreach t in array array[
      'core.evento_asistencia',
      'core.local_responsables',
      'core.locales',
      'territorio.infraestructura_punto',
      'consultation.procesos',
      'core.caso_nudo_critico',
      'domain.regla_negocio'
    ]
    loop
      execute format('grant select on %s to avisa_app', t);
    end loop;
  end if;

  if exists (select 1 from pg_roles where rolname = 'avisa_api') then
    foreach t in array array[
      'core.evento_asistencia',
      'core.local_responsables',
      'core.locales',
      'territorio.infraestructura_punto',
      'consultation.procesos',
      'core.caso_nudo_critico',
      'domain.regla_negocio'
    ]
    loop
      execute format('grant select on %s to avisa_api', t);
    end loop;
  end if;

  if to_regclass('agent.llm_call') is not null then
    for t in
      select format('agent.%I', c.relname)
        from pg_class c
        join pg_namespace n on n.oid = c.relnamespace
        join pg_inherits i on i.inhrelid = c.oid
       where n.nspname = 'agent'
         and i.inhparent = to_regclass('agent.llm_call')
         and c.relkind = 'r'
    loop
      if exists (select 1 from pg_roles where rolname = 'avisa_app') then
        execute format('grant select on %s to avisa_app', t);
      end if;
      if exists (select 1 from pg_roles where rolname = 'avisa_api') then
        execute format('grant select on %s to avisa_api', t);
      end if;
    end loop;
  end if;
end $$;

-- =============================================================================
-- 6 · Registro
-- =============================================================================
insert into core.migracion_log (clave, aplicada_en)
values ('122_data_hardening_2026_12_30', now())
on conflict (clave) do nothing;

commit;

-- =============================================================================
--  Reversión manual (a mano, en su propia transacción)
-- =============================================================================
-- ADVERTENCIA: el backfill de datos no se deshace solo; los valores rellenados
-- (temática, nivel de conflicto, distrito, prioridad y caso de alertas) quedan.
--
-- begin;
-- alter table core.casos alter column distrito_principal_id drop not null;
-- alter table core.casos alter column tematica_id drop not null;
-- alter table core.casos alter column nivel_conflicto_id drop not null;
-- alter table core.alertas_tempranas alter column caso_id drop not null;
-- alter table core.alertas_tempranas alter column prioridad_id drop not null;
--
-- drop policy if exists p_clasificacion on consultation.procesos;
-- drop policy if exists p_insert on consultation.procesos;
-- drop policy if exists p_update on consultation.procesos;
-- drop policy if exists p_delete on consultation.procesos;
-- drop policy if exists r_rol_insert on consultation.procesos;
-- drop policy if exists r_rol_update on consultation.procesos;
-- drop policy if exists r_rol_delete on consultation.procesos;
-- alter table consultation.procesos disable row level security;
--
-- drop policy if exists p_clasificacion on core.caso_nudo_critico;
-- drop policy if exists p_anulados on core.caso_nudo_critico;
-- drop policy if exists p_insert on core.caso_nudo_critico;
-- drop policy if exists p_update on core.caso_nudo_critico;
-- drop policy if exists p_delete on core.caso_nudo_critico;
-- drop policy if exists r_rol_insert on core.caso_nudo_critico;
-- drop policy if exists r_rol_update on core.caso_nudo_critico;
-- drop policy if exists r_rol_delete on core.caso_nudo_critico;
-- drop policy if exists r_herencia on core.caso_nudo_critico;
-- alter table core.caso_nudo_critico disable row level security;
--
-- drop policy if exists p_clasificacion on domain.regla_negocio;
-- drop policy if exists p_insert on domain.regla_negocio;
-- drop policy if exists p_update on domain.regla_negocio;
-- drop policy if exists r_rol_insert on domain.regla_negocio;
-- drop policy if exists r_rol_update on domain.regla_negocio;
-- alter table domain.regla_negocio disable row level security;
--
-- drop policy if exists p_clasificacion on core.evento_asistencia;
-- drop policy if exists p_insert on core.evento_asistencia;
-- drop policy if exists p_update on core.evento_asistencia;
-- drop policy if exists p_delete on core.evento_asistencia;
-- drop policy if exists r_rol_insert on core.evento_asistencia;
-- drop policy if exists r_rol_update on core.evento_asistencia;
-- drop policy if exists r_rol_delete on core.evento_asistencia;
-- alter table core.evento_asistencia disable row level security;
--
-- drop policy if exists p_clasificacion on core.local_responsables;
-- drop policy if exists p_insert on core.local_responsables;
-- drop policy if exists p_update on core.local_responsables;
-- drop policy if exists p_delete on core.local_responsables;
-- drop policy if exists r_rol_insert on core.local_responsables;
-- drop policy if exists r_rol_update on core.local_responsables;
-- drop policy if exists r_rol_delete on core.local_responsables;
-- alter table core.local_responsables disable row level security;
--
-- drop policy if exists p_clasificacion on core.locales;
-- drop policy if exists p_insert on core.locales;
-- drop policy if exists p_update on core.locales;
-- drop policy if exists p_delete on core.locales;
-- drop policy if exists r_rol_insert on core.locales;
-- drop policy if exists r_rol_update on core.locales;
-- drop policy if exists r_rol_delete on core.locales;
-- alter table core.locales disable row level security;
--
-- drop policy if exists p_clasificacion on territorio.infraestructura_punto;
-- drop policy if exists p_insert on territorio.infraestructura_punto;
-- drop policy if exists p_update on territorio.infraestructura_punto;
-- drop policy if exists p_delete on territorio.infraestructura_punto;
-- drop policy if exists r_rol_insert on territorio.infraestructura_punto;
-- drop policy if exists r_rol_update on territorio.infraestructura_punto;
-- drop policy if exists r_rol_delete on territorio.infraestructura_punto;
-- alter table territorio.infraestructura_punto disable row level security;
--
-- -- Particiones agent.llm_call_*: repetir por cada partición existente
-- -- drop policy if exists p_clasificacion on agent.llm_call_202611;
-- -- drop policy if exists p_insert on agent.llm_call_202611;
-- -- drop policy if exists p_update on agent.llm_call_202611;
-- -- drop policy if exists p_delete on agent.llm_call_202611;
-- -- drop policy if exists r_rol_insert on agent.llm_call_202611;
-- -- drop policy if exists r_rol_update on agent.llm_call_202611;
-- -- drop policy if exists r_rol_delete on agent.llm_call_202611;
-- -- alter table agent.llm_call_202611 disable row level security;
--
-- delete from core.migracion_log where clave = '122_data_hardening_2026_12_30';
-- commit;
