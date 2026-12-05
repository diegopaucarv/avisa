-- =============================================================================
-- 93 · Vínculo explícito documento → caso / alerta (brecha 16)
--
-- Fecha: 2026-11-30
--
-- POR QUÉ EXISTE
-- --------------
-- `core.documentos.caso_id` guarda UN caso, y muchas veces viene en NULL: en la
-- foto del 2026-11-30 hay 78 documentos vigentes sin caso. Un documento de una
-- alerta puede pertenecer al caso de la alerta, a otra alerta y, en el futuro,
-- a más de un expediente, pero el modelo actual sólo admite un `caso_id` por
-- documento y ninguna relación con alertas.
--
-- Esta migración añade SÓLO una tabla puente, aditiva:
--
--   core.documento_vinculo · una fila por (documento → caso y/o alerta)
--
-- Reglas de la tabla:
--   · `documento_id` es obligatorio; el caso y/o la alerta son opcionales pero
--     al menos uno de los dos debe estar presente (CHECK).
--   · `anulado_en` permite dar de baja un vínculo sin borrar la fila.
--   · No se modifica `core.documentos`: no se borra ni se le añaden columnas.
--
-- QUIÉN ESCRIBE
-- -------------
-- Por ahora la carga la hacen los scripts operativos con el rol dueño
-- (`scripts/datos/vincular_documentos_huerfanos.mjs`). La tabla NO tiene RLS ni
-- privilegios para `avisa_app`: cuando la API empiece a usarla habrá que
-- decidir su política de acceso en una migración aparte. Se deja así a
-- propósito para no abrir una superficie nueva sin revisión.
--
-- IDEMPOTENTE / ADITIVA
--   `create table if not exists`, `comment on ...` (idempotente) y
--   `create index if not exists`. Re-ejecutar no tiene efecto acumulativo.
--
-- REVERSIÓN MANUAL (en su propia transacción)
--   begin;
--   drop table if exists core.documento_vinculo;
--   delete from core.migracion_log where clave = '93_documento_vinculo_2026_11_30';
--   commit;
-- =============================================================================

begin;

create schema if not exists core;

-- Las dos tablas referenciadas deben existir. Si no, conviene fallar con un
-- mensaje accionable y no crear una puente que apunte a nada.
do $$
begin
  if to_regclass('core.documentos') is null then
    raise exception
      'core.documentos no existe: no se puede crear core.documento_vinculo';
  end if;
  if to_regclass('core.casos') is null then
    raise exception
      'core.casos no existe: no se puede crear core.documento_vinculo';
  end if;
  if to_regclass('core.alertas_tempranas') is null then
    raise exception
      'core.alertas_tempranas no existe: no se puede crear core.documento_vinculo';
  end if;
end
$$;

create table if not exists core.documento_vinculo (
    id          uuid        primary key default gen_random_uuid(),
    documento_id uuid       not null references core.documentos(id),
    caso_id     uuid        references core.casos(id),
    alerta_id   uuid        references core.alertas_tempranas(id),
    created_at  timestamptz not null default now(),
    created_by  uuid,
    anulado_en  timestamptz,
    constraint documento_vinculo_destino_check
        check (caso_id is not null or alerta_id is not null)
);

comment on table core.documento_vinculo is
    'Vínculo explícito de un documento con un caso y/o una alerta. Nace para '
    'asociar los documentos que hoy no tienen caso (core.documentos.caso_id en '
    'NULL) sin tocar core.documentos. Cada fila es un vínculo; anulado_en da de '
    'baja el vínculo sin borrar la fila. Al menos uno de caso_id o alerta_id '
    'debe estar presente. Sin RLS ni privilegios para avisa_app todavía: la '
    'carga la hace el rol dueño con scripts/datos/vincular_documentos_huerfanos.mjs.';

comment on column core.documento_vinculo.documento_id is
    'Documento vinculado (FK a core.documentos.id).';
comment on column core.documento_vinculo.caso_id is
    'Caso al que se asocia el documento. NULL si el vínculo es sólo con una alerta.';
comment on column core.documento_vinculo.alerta_id is
    'Alerta a la que se asocia el documento. NULL si el vínculo es sólo con un caso.';
comment on column core.documento_vinculo.created_by is
    'Usuario que registró el vínculo; sin FK para no acoplar la puente a core.usuarios.';
comment on column core.documento_vinculo.anulado_en is
    'Baja lógica del vínculo. NULL = vigente.';
comment on column core.documento_vinculo.id is
    'Identificador interno del vínculo.';

-- Índices pedidos por el diagnóstico: se consultará por documento (ficha del
-- documento), por caso (expediente) y por alerta.
-- La unicidad del vínculo vigente NO se impone con un índice único porque las
-- columnas opcionales admiten NULL (que no colisiona en un unique clásico); el
-- cargador comprueba la existencia previa dentro de la transacción.
create index if not exists documento_vinculo_documento_idx
    on core.documento_vinculo (documento_id);
create index if not exists documento_vinculo_caso_idx
    on core.documento_vinculo (caso_id);
create index if not exists documento_vinculo_alerta_idx
    on core.documento_vinculo (alerta_id);

insert into core.migracion_log (clave)
values ('93_documento_vinculo_2026_11_30')
on conflict (clave) do nothing;

commit;

-- =============================================================================
--  Comprobaciones útiles (sólo lectura)
-- =============================================================================
--   select count(*) from core.documento_vinculo;                     -- 0 al crear
--   select count(*) from core.documento_vinculo where anulado_en is null;
--   select conname, pg_get_constraintdef(oid)
--     from pg_constraint
--    where conrelid = 'core.documento_vinculo'::regclass;
