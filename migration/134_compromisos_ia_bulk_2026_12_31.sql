-- =============================================================================
-- 134 · Extracción masiva de compromisos desde PDFs (lotes + HITL)
--
-- Fecha: 2026-12-31
-- Estado: APLICABLE. Aditiva e idempotente.
--
-- POR QUÉ EXISTE
-- --------------
-- La extracción individual (`117_compromisos_ia_alta`) guarda una extracción
-- por compromiso. La extracción masiva desde relatorías necesita:
--
--   · agrupar varias extracciones en un lote (`core.compromiso_ia_lotes`),
--   · guardar por extracción el documento fuente, el orden, los campos
--     faltantes con nivel HITL, los campos no parseados, los inferidos, la
--     confianza y el origen,
--   · conservar la propuesta completa (`compromiso_propuesto`) para que la SPA
--     la revise y complete antes de crear el registro canónico.
--
-- La IA nunca escribe `core.compromisos`: todo queda en `borrador` hasta que
-- el usuario completa lo faltante y guarda el alta.
--
-- REGLAS
-- ------
-- · Aditiva e idempotente: `if not exists`, `add column if not exists`,
--   `drop policy if exists`, guardas.
-- · RLS y privilegios equivalentes a `117_compromisos_ia_alta`.
-- =============================================================================

begin;

select set_config('app.rol_codigo', 'administrador', true),
       set_config('app.ver_anulados', 'on', true);

-- -----------------------------------------------------------------------------
-- 1 · Lotes de extracción masiva
-- -----------------------------------------------------------------------------
create table if not exists core.compromiso_ia_lotes (
  id                    uuid        primary key default gen_random_uuid(),
  clase                 varchar(20) not null
                        check (clase in ('compromiso', 'accion_sensible', 'multisectorial')),
  instruccion           text,
  modelo                varchar(80),
  version_modelo        varchar(40),
  proveedor             varchar(80),
  estado                varchar(20) not null default 'borrador'
                        check (estado in ('borrador', 'revisado', 'cerrado')),
  metadatos             jsonb,
  uso                   jsonb,
  creado_por            uuid        references core.usuarios(id) on delete set null,
  creado_en             timestamptz not null default now(),
  nivel_clasificacion   smallint    not null default 2
                        references core.cat_clasificacion(nivel)
);

comment on table core.compromiso_ia_lotes is
  'Lote de extracción masiva de compromisos desde PDFs/relatorías. Agrupa extracciones en borrador para revisión HITL.';
comment on column core.compromiso_ia_lotes.uso is
  'Uso del proveedor: prompt_tokens, cached_tokens, completion_tokens, cost.';

create index if not exists ix_compromiso_ia_lotes_clase_creado
  on core.compromiso_ia_lotes (clase, creado_en desc);
create index if not exists ix_compromiso_ia_lotes_estado
  on core.compromiso_ia_lotes (estado);

-- -----------------------------------------------------------------------------
-- 2 · Columnas HITL y de lote en core.compromiso_ia_extracciones
-- -----------------------------------------------------------------------------
alter table core.compromiso_ia_extracciones
  add column if not exists lote_id uuid
    references core.compromiso_ia_lotes(id) on delete set null,
  add column if not exists documento_id uuid
    references core.documentos(id) on delete set null,
  add column if not exists orden integer,
  add column if not exists faltantes jsonb,
  add column if not exists campos_no_parseados jsonb,
  add column if not exists advertencias jsonb,
  add column if not exists campos_inferidos jsonb,
  add column if not exists confianza varchar(10),
  add column if not exists origen varchar(30),
  add column if not exists compromiso_propuesto jsonb;

comment on column core.compromiso_ia_extracciones.lote_id is
  'Lote de extracción masiva al que pertenece la propuesta (migración 134).';
comment on column core.compromiso_ia_extracciones.documento_id is
  'Documento fuente de la propuesta (relatoría, ayuda memoria, acta u oficio).';
comment on column core.compromiso_ia_extracciones.faltantes is
  'Campos faltantes con nivel HITL: [{campo, nivel, motivo, sugerencia}].';
comment on column core.compromiso_ia_extracciones.campos_no_parseados is
  'Datos presentes en el documento que no cupieron en el esquema: [{texto, campo_sugerido, motivo}].';
comment on column core.compromiso_ia_extracciones.campos_inferidos is
  'Campos que el LLM dedujo en lugar de leer explícitamente.';
comment on column core.compromiso_ia_extracciones.compromiso_propuesto is
  'Valores propuestos para core.compromisos (snake_case), sin ids ni campos generados.';

create index if not exists ix_compromiso_ia_extracciones_lote
  on core.compromiso_ia_extracciones (lote_id, orden)
  where lote_id is not null;
create index if not exists ix_compromiso_ia_extracciones_documento
  on core.compromiso_ia_extracciones (documento_id)
  where documento_id is not null;

-- -----------------------------------------------------------------------------
-- 3 · RLS de core.compromiso_ia_lotes (equivalente a 117 §3)
-- -----------------------------------------------------------------------------
alter table core.compromiso_ia_lotes enable row level security;
alter table core.compromiso_ia_lotes force row level security;

drop policy if exists p_clasificacion on core.compromiso_ia_lotes;
create policy p_clasificacion on core.compromiso_ia_lotes
  as permissive for select to public
  using (nivel_clasificacion <= core.clasificacion_max());

drop policy if exists p_insert on core.compromiso_ia_lotes;
create policy p_insert on core.compromiso_ia_lotes
  as permissive for insert to public
  with check (
    core.clasificacion_max() >= 2
    and nivel_clasificacion <= core.clasificacion_max()
  );

drop policy if exists p_update on core.compromiso_ia_lotes;
create policy p_update on core.compromiso_ia_lotes
  as permissive for update to public
  using (
    core.clasificacion_max() >= 2
    and nivel_clasificacion <= core.clasificacion_max()
  )
  with check (nivel_clasificacion <= core.clasificacion_max());

drop policy if exists r_rol_insert on core.compromiso_ia_lotes;
create policy r_rol_insert on core.compromiso_ia_lotes
  as restrictive for insert to public
  with check (core.puede_crear());

drop policy if exists r_rol_update on core.compromiso_ia_lotes;
create policy r_rol_update on core.compromiso_ia_lotes
  as restrictive for update to public
  using (core.puede_editar())
  with check (core.puede_editar());

-- -----------------------------------------------------------------------------
-- 4 · Privilegios para avisa_app / avisa_api
-- -----------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'avisa_app') then
    execute 'grant select, insert, update on core.compromiso_ia_lotes to avisa_app';
  else
    raise notice 'rol avisa_app ausente: no se otorgaron privilegios sobre la capa 134';
  end if;
  if exists (select 1 from pg_roles where rolname = 'avisa_api') then
    execute 'grant select, insert, update on core.compromiso_ia_lotes to avisa_api';
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- 5 · Registro de la migración
-- -----------------------------------------------------------------------------
insert into core.migracion_log (clave)
values ('134_compromisos_ia_bulk_2026_12_31')
on conflict (clave) do nothing;

commit;

-- -----------------------------------------------------------------------------
-- Cómo revertir (manual, fuera de la migración)
-- -----------------------------------------------------------------------------
-- alter table core.compromiso_ia_extracciones
--   drop column if exists compromiso_propuesto,
--   drop column if exists origen,
--   drop column if exists confianza,
--   drop column if exists campos_inferidos,
--   drop column if exists advertencias,
--   drop column if exists campos_no_parseados,
--   drop column if exists faltantes,
--   drop column if exists orden,
--   drop column if exists documento_id,
--   drop column if exists lote_id;
-- drop table if exists core.compromiso_ia_lotes;
-- delete from core.migracion_log where clave = '134_compromisos_ia_bulk_2026_12_31';
