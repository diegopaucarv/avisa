-- =============================================================================
-- 123 · Vínculos F1 restantes (Slice 5)
--
-- Fecha: 2026-12-30
-- Estado: APLICABLE. Aditiva e idempotente.
--
-- DECISIONES FIRMADAS
-- -------------------
-- · `compromiso ↔ reunión` es N:1 y ya vive en `core.compromisos.reunion_id`
--   (Slice 3). Aquí sólo se relaja el CHECK que impedía insertar un compromiso
--   con reunión cuando la reunión no tiene caso.
-- · `alcance_id`/`override`, `gis.infraestructuras_puntos`, la clasificación
--   1–3, los estados y la PII quedan como están.
-- · La taxonomía actual de `core.compromisos.clase` no se toca.
--
-- QUÉ HACE
-- --------
--   1. Relaja `chk_compromisos_caso_por_clase`:
--        clase='compromiso' ⇒ caso_id IS NOT NULL OR reunion_id IS NOT NULL.
--   2. Añade `core.reuniones_dialogo.mesa_id` (nullable, FK a
--      `core.mesas_dialogo(id)` ON DELETE SET NULL) + índice.
--   3. `core.documentos` multi-padre tipado: añade `mesa_id`, `compromiso_id`,
--      `alerta_id` y `demanda_id` (nullable, FK ON DELETE SET NULL) + índices.
--      DECISIÓN: se eligen FKs tipadas y no una tabla `core.documento_vinculo`
--      porque la migración 93 ya define ese nombre con otra forma
--      (`caso_id`/`alerta_id`) y no está aplicada en la base viva; crear una
--      tabla homónima con columnas distintas rompería la 93 si se aplicara
--      después. Las FKs tipadas son aditivas, compatibles con `caso_id` y
--      `reunion_id` existentes y siguen el patrón multi-padre de
--      `core.compromisos`.
--   4. `core.evento`: añade FKs opcionales a caso, reunión, mesa y compromiso
--      (nullable, ON DELETE SET NULL) + índices.
--   5. `core.compromiso_evento`: añade `evento_id` (text, FK a
--      `core.evento(evento_canonico_id)` ON DELETE SET NULL) + índice.
--      La PK de `core.evento` es `evento_canonico_id text`, no un uuid `id`.
--   6. `core.anulaciones`: CHECK de `entidad_tipo` + índice
--      `(entidad_tipo, entidad_id)`.
--   7. `core.adjunto`: amplía el CHECK de `entidad_tipo` con `actor` y
--      `organizacion`; retira el CHECK restrictivo heredado
--      `chk_adjunto_entidad_tipo` (sólo admitía `alerta`/`documento`).
--   8. Registra la migración en `core.migracion_log`.
--
-- REGLAS
-- ------
-- · Idempotente: `add column if not exists`, `create index if not exists`,
--   comprobación de constraints en `pg_constraint`, `on conflict do nothing`.
-- · No borra datos ni modifica filas existentes.
-- · Reversible: ver bloque final.
-- =============================================================================

begin;

-- =============================================================================
-- 1 · Relajar chk_compromisos_caso_por_clase
-- =============================================================================
do $$
begin
  -- Si existe la versión antigua (sin reunion_id), se retira para recrearla.
  if exists (
    select 1
      from pg_constraint
     where conrelid = 'core.compromisos'::regclass
       and conname = 'chk_compromisos_caso_por_clase'
  ) and not exists (
    select 1
      from pg_constraint
     where conrelid = 'core.compromisos'::regclass
       and conname = 'chk_compromisos_caso_por_clase'
       and pg_get_constraintdef(oid) like '%reunion_id%'
  ) then
    alter table core.compromisos
      drop constraint chk_compromisos_caso_por_clase;
  end if;

  if not exists (
    select 1
      from pg_constraint
     where conrelid = 'core.compromisos'::regclass
       and conname = 'chk_compromisos_caso_por_clase'
  ) then
    alter table core.compromisos
      add constraint chk_compromisos_caso_por_clase
      check (
        clase <> 'compromiso'
        or caso_id is not null
        or reunion_id is not null
      );
  end if;
end $$;

comment on constraint chk_compromisos_caso_por_clase on core.compromisos is
  'Un compromiso formal requiere caso o reunión de origen (D-03: reunión N:1).';

-- =============================================================================
-- 2 · core.reuniones_dialogo.mesa_id
-- =============================================================================
alter table core.reuniones_dialogo
  add column if not exists mesa_id uuid;

do $$
begin
  if not exists (
    select 1
      from pg_constraint
     where conrelid = 'core.reuniones_dialogo'::regclass
       and conname = 'reuniones_dialogo_mesa_id_fkey'
  ) then
    alter table core.reuniones_dialogo
      add constraint reuniones_dialogo_mesa_id_fkey
      foreign key (mesa_id)
      references core.mesas_dialogo(id)
      on delete set null;
  end if;
end $$;

create index if not exists ix_reuniones_dialogo_mesa_id
  on core.reuniones_dialogo (mesa_id);

comment on column core.reuniones_dialogo.mesa_id is
  'Mesa de diálogo a la que pertenece la reunión (opcional). FK a core.mesas_dialogo(id) ON DELETE SET NULL.';

-- =============================================================================
-- 3 · core.documentos: multi-padre tipado
-- =============================================================================
alter table core.documentos
  add column if not exists mesa_id uuid,
  add column if not exists compromiso_id uuid,
  add column if not exists alerta_id uuid,
  add column if not exists demanda_id uuid;

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conrelid = 'core.documentos'::regclass
       and conname = 'documentos_mesa_id_fkey'
  ) then
    alter table core.documentos
      add constraint documentos_mesa_id_fkey
      foreign key (mesa_id) references core.mesas_dialogo(id)
      on delete set null;
  end if;

  if not exists (
    select 1 from pg_constraint
     where conrelid = 'core.documentos'::regclass
       and conname = 'documentos_compromiso_id_fkey'
  ) then
    alter table core.documentos
      add constraint documentos_compromiso_id_fkey
      foreign key (compromiso_id) references core.compromisos(id)
      on delete set null;
  end if;

  if not exists (
    select 1 from pg_constraint
     where conrelid = 'core.documentos'::regclass
       and conname = 'documentos_alerta_id_fkey'
  ) then
    alter table core.documentos
      add constraint documentos_alerta_id_fkey
      foreign key (alerta_id) references core.alertas_tempranas(id)
      on delete set null;
  end if;

  if not exists (
    select 1 from pg_constraint
     where conrelid = 'core.documentos'::regclass
       and conname = 'documentos_demanda_id_fkey'
  ) then
    alter table core.documentos
      add constraint documentos_demanda_id_fkey
      foreign key (demanda_id) references core.demandas(id)
      on delete set null;
  end if;
end $$;

create index if not exists ix_documentos_mesa_id
  on core.documentos (mesa_id);
create index if not exists ix_documentos_compromiso_id
  on core.documentos (compromiso_id);
create index if not exists ix_documentos_alerta_id
  on core.documentos (alerta_id);
create index if not exists ix_documentos_demanda_id
  on core.documentos (demanda_id);

comment on column core.documentos.mesa_id is
  'Mesa de diálogo a la que se asocia el documento (opcional). FK ON DELETE SET NULL.';
comment on column core.documentos.compromiso_id is
  'Compromiso al que se asocia el documento (opcional). FK ON DELETE SET NULL.';
comment on column core.documentos.alerta_id is
  'Alerta temprana a la que se asocia el documento (opcional). FK ON DELETE SET NULL.';
comment on column core.documentos.demanda_id is
  'Demanda a la que se asocia el documento (opcional). FK ON DELETE SET NULL.';

-- =============================================================================
-- 4 · core.evento: FKs opcionales a caso/reunión/mesa/compromiso
-- =============================================================================
alter table core.evento
  add column if not exists caso_id uuid,
  add column if not exists reunion_id uuid,
  add column if not exists mesa_id uuid,
  add column if not exists compromiso_id uuid;

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conrelid = 'core.evento'::regclass
       and conname = 'evento_caso_id_fkey'
  ) then
    alter table core.evento
      add constraint evento_caso_id_fkey
      foreign key (caso_id) references core.casos(id)
      on delete set null;
  end if;

  if not exists (
    select 1 from pg_constraint
     where conrelid = 'core.evento'::regclass
       and conname = 'evento_reunion_id_fkey'
  ) then
    alter table core.evento
      add constraint evento_reunion_id_fkey
      foreign key (reunion_id) references core.reuniones_dialogo(id)
      on delete set null;
  end if;

  if not exists (
    select 1 from pg_constraint
     where conrelid = 'core.evento'::regclass
       and conname = 'evento_mesa_id_fkey'
  ) then
    alter table core.evento
      add constraint evento_mesa_id_fkey
      foreign key (mesa_id) references core.mesas_dialogo(id)
      on delete set null;
  end if;

  if not exists (
    select 1 from pg_constraint
     where conrelid = 'core.evento'::regclass
       and conname = 'evento_compromiso_id_fkey'
  ) then
    alter table core.evento
      add constraint evento_compromiso_id_fkey
      foreign key (compromiso_id) references core.compromisos(id)
      on delete set null;
  end if;
end $$;

create index if not exists ix_evento_caso_id
  on core.evento (caso_id);
create index if not exists ix_evento_reunion_id
  on core.evento (reunion_id);
create index if not exists ix_evento_mesa_id
  on core.evento (mesa_id);
create index if not exists ix_evento_compromiso_id
  on core.evento (compromiso_id);

comment on column core.evento.caso_id is
  'Caso vinculado al evento (opcional). FK ON DELETE SET NULL.';
comment on column core.evento.reunion_id is
  'Reunión de diálogo vinculada al evento (opcional). FK ON DELETE SET NULL.';
comment on column core.evento.mesa_id is
  'Mesa de diálogo vinculada al evento (opcional). FK ON DELETE SET NULL.';
comment on column core.evento.compromiso_id is
  'Compromiso vinculado al evento (opcional). FK ON DELETE SET NULL.';

-- =============================================================================
-- 5 · core.compromiso_evento.evento_id
-- =============================================================================
alter table core.compromiso_evento
  add column if not exists evento_id text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conrelid = 'core.compromiso_evento'::regclass
       and conname = 'compromiso_evento_evento_id_fkey'
  ) then
    alter table core.compromiso_evento
      add constraint compromiso_evento_evento_id_fkey
      foreign key (evento_id)
      references core.evento(evento_canonico_id)
      on delete set null;
  end if;
end $$;

create index if not exists ix_compromiso_evento_evento_id
  on core.compromiso_evento (evento_id);

comment on column core.compromiso_evento.evento_id is
  'Evento canónico relacionado (opcional). FK a core.evento(evento_canonico_id) ON DELETE SET NULL.';

-- =============================================================================
-- 6 · core.anulaciones: CHECK de entidad_tipo + índice
-- =============================================================================
do $$
begin
  if exists (
    select 1
      from pg_constraint
     where conrelid = 'core.anulaciones'::regclass
       and conname = 'chk_anulaciones_entidad_tipo'
  ) and not exists (
    select 1
      from pg_constraint
     where conrelid = 'core.anulaciones'::regclass
       and conname = 'chk_anulaciones_entidad_tipo'
       and pg_get_constraintdef(oid) like '%compromiso%'
  ) then
    alter table core.anulaciones
      drop constraint chk_anulaciones_entidad_tipo;
  end if;

  if not exists (
    select 1
      from pg_constraint
     where conrelid = 'core.anulaciones'::regclass
       and conname = 'chk_anulaciones_entidad_tipo'
  ) then
    alter table core.anulaciones
      add constraint chk_anulaciones_entidad_tipo
      check (
        entidad_tipo in (
          'alerta',
          'caso',
          'cronologia',
          'demanda',
          'documento',
          'compromiso',
          'hito',
          'medio',
          'normativa',
          'otro_documento',
          'nudo_critico'
        )
      );
  end if;
end $$;

create index if not exists ix_anulaciones_entidad
  on core.anulaciones (entidad_tipo, entidad_id);

comment on constraint chk_anulaciones_entidad_tipo on core.anulaciones is
  'Tipos de entidad admitidos en el vínculo genérico de anulación.';

-- =============================================================================
-- 7 · core.adjunto: ampliar CHECK de entidad_tipo (actor/organizacion)
-- =============================================================================
do $$
begin
  -- CHECK restrictivo heredado: sólo admitía alerta/documento y contradecía al
  -- CHECK principal de 7 tipos. Se retira para dejar un único CHECK canónico.
  if exists (
    select 1
      from pg_constraint
     where conrelid = 'core.adjunto'::regclass
       and conname = 'chk_adjunto_entidad_tipo'
  ) then
    alter table core.adjunto
      drop constraint chk_adjunto_entidad_tipo;
  end if;

  if exists (
    select 1
      from pg_constraint
     where conrelid = 'core.adjunto'::regclass
       and conname = 'adjunto_entidad_tipo_check'
  ) and not exists (
    select 1
      from pg_constraint
     where conrelid = 'core.adjunto'::regclass
       and conname = 'adjunto_entidad_tipo_check'
       and pg_get_constraintdef(oid) like '%organizacion%'
  ) then
    alter table core.adjunto
      drop constraint adjunto_entidad_tipo_check;
  end if;

  if not exists (
    select 1
      from pg_constraint
     where conrelid = 'core.adjunto'::regclass
       and conname = 'adjunto_entidad_tipo_check'
  ) then
    alter table core.adjunto
      add constraint adjunto_entidad_tipo_check
      check (
        entidad_tipo in (
          'alerta',
          'caso',
          'compromiso',
          'demanda',
          'documento',
          'hito',
          'reunion',
          'actor',
          'organizacion'
        )
      );
  end if;
end $$;

create index if not exists ix_adjunto_entidad
  on core.adjunto (entidad_tipo, entidad_id)
  where anulado_en is null;

comment on constraint adjunto_entidad_tipo_check on core.adjunto is
  'Tipos de entidad admitidos para adjuntos (incluye actor y organizacion).';

-- =============================================================================
-- 8 · Registro
-- =============================================================================
insert into core.migracion_log (clave, aplicada_en)
values ('123_f1_links_2026_12_30', now())
on conflict (clave) do nothing;

commit;

-- =============================================================================
--  Reversión manual (a mano, en su propia transacción)
-- =============================================================================
-- begin;
-- -- 7 · adjunto
-- alter table core.adjunto drop constraint if exists adjunto_entidad_tipo_check;
-- alter table core.adjunto
--   add constraint adjunto_entidad_tipo_check
--   check (entidad_tipo in ('alerta','compromiso','hito','documento','reunion','caso','demanda'));
-- -- 6 · anulaciones
-- drop index if exists core.ix_anulaciones_entidad;
-- alter table core.anulaciones drop constraint if exists chk_anulaciones_entidad_tipo;
-- -- 5 · compromiso_evento
-- drop index if exists core.ix_compromiso_evento_evento_id;
-- alter table core.compromiso_evento drop constraint if exists compromiso_evento_evento_id_fkey;
-- alter table core.compromiso_evento drop column if exists evento_id;
-- -- 4 · evento
-- drop index if exists core.ix_evento_compromiso_id;
-- drop index if exists core.ix_evento_mesa_id;
-- drop index if exists core.ix_evento_reunion_id;
-- drop index if exists core.ix_evento_caso_id;
-- alter table core.evento drop constraint if exists evento_compromiso_id_fkey;
-- alter table core.evento drop constraint if exists evento_mesa_id_fkey;
-- alter table core.evento drop constraint if exists evento_reunion_id_fkey;
-- alter table core.evento drop constraint if exists evento_caso_id_fkey;
-- alter table core.evento drop column if exists compromiso_id;
-- alter table core.evento drop column if exists mesa_id;
-- alter table core.evento drop column if exists reunion_id;
-- alter table core.evento drop column if exists caso_id;
-- -- 3 · documentos
-- drop index if exists core.ix_documentos_demanda_id;
-- drop index if exists core.ix_documentos_alerta_id;
-- drop index if exists core.ix_documentos_compromiso_id;
-- drop index if exists core.ix_documentos_mesa_id;
-- alter table core.documentos drop constraint if exists documentos_demanda_id_fkey;
-- alter table core.documentos drop constraint if exists documentos_alerta_id_fkey;
-- alter table core.documentos drop constraint if exists documentos_compromiso_id_fkey;
-- alter table core.documentos drop constraint if exists documentos_mesa_id_fkey;
-- alter table core.documentos drop column if exists demanda_id;
-- alter table core.documentos drop column if exists alerta_id;
-- alter table core.documentos drop column if exists compromiso_id;
-- alter table core.documentos drop column if exists mesa_id;
-- -- 2 · reuniones_dialogo
-- drop index if exists core.ix_reuniones_dialogo_mesa_id;
-- alter table core.reuniones_dialogo drop constraint if exists reuniones_dialogo_mesa_id_fkey;
-- alter table core.reuniones_dialogo drop column if exists mesa_id;
-- -- 1 · compromisos
-- alter table core.compromisos drop constraint if exists chk_compromisos_caso_por_clase;
-- alter table core.compromisos
--   add constraint chk_compromisos_caso_por_clase
--   check (clase <> 'compromiso' or caso_id is not null);
-- -- 8 · registro
-- delete from core.migracion_log where clave = '123_f1_links_2026_12_30';
-- commit;
