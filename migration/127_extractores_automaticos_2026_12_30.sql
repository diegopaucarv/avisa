-- =============================================================================
-- 127 · Extractores automáticos y consola ETL (Fase 2)
--
-- Fecha: 2026-12-30
-- Estado: APLICABLE. Aditiva e idempotente.
--
-- POR QUÉ EXISTE
-- --------------
-- La consola ETL necesita persistir las fuentes autorizadas, los fragmentos de
-- documento, el historial de corridas y las propuestas que generan los puntos
-- de extracción. Además, la extracción automática de WhatsApp (cron) requiere
-- una configuración única con grupos, tipos y cadencia.
--
--   core.fuente_autorizada      · fuentes declaradas y su estado de autorización
--   core.documento_fragmento    · troceado de documentos con página/offset
--   core.etl_corrida            · historial de corridas por punto de extracción
--   core.etl_propuesta          · propuestas generadas por una corrida
--   avisa.extraccion_automatica · configuración única (id = 1) del cron de WhatsApp
--
-- No se toca `avisa.extraccion_config` (113) ni `avisa.extraccion_mensaje`
-- (113): la configuración de accesos y los mensajes importados siguen allí.
--
-- IDEMPOTENTE / ADITIVA
--   `create schema if not exists`, `create table if not exists`,
--   `create index if not exists`, `drop policy if exists` + `create policy`,
--   `insert ... on conflict do nothing`. No borra ni altera objetos existentes.
-- =============================================================================

begin;

create schema if not exists avisa;

create table if not exists core.migracion_log (
    clave       text        primary key,
    aplicada_en timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 1 · core.fuente_autorizada — fuentes autorizadas para la consola ETL
-- -----------------------------------------------------------------------------
create table if not exists core.fuente_autorizada (
    id                uuid        primary key default gen_random_uuid(),
    origen            text        not null
        check (char_length(btrim(origen)) between 1 and 255),
    tipo              text        not null
        check (tipo in ('repositorio', 'correo', 'whatsapp', 'manual', 'rss')),
    formatos          jsonb       not null default '[]'::jsonb
        check (jsonb_typeof(formatos) = 'array'),
    estado            text        not null default 'activa'
        check (estado in ('activa', 'suspendida')),
    autorizada_por    uuid        references core.usuarios(id) on delete set null,
    autorizada_en     timestamptz not null default now(),
    ultima_ejecucion  timestamptz,
    created_at        timestamptz not null default now(),
    updated_at        timestamptz not null default now(),
    constraint fuente_autorizada_origen_tipo_key unique (origen, tipo)
);

comment on table core.fuente_autorizada is
    'Fuentes autorizadas para la extracción de la consola ETL. La unicidad es '
    'por (origen, tipo); una fuente suspendida conserva su historial y no debe '
    'ejecutarse automáticamente.';
comment on column core.fuente_autorizada.id is
    'Identificador interno de la fuente autorizada.';
comment on column core.fuente_autorizada.origen is
    'Nombre o identificador de la fuente (repositorio, carpeta, grupo, remitente…).';
comment on column core.fuente_autorizada.tipo is
    'Tipo de fuente: repositorio, correo, whatsapp, manual o rss.';
comment on column core.fuente_autorizada.formatos is
    'Formatos admitidos de la fuente (array JSON de extensiones o MIME).';
comment on column core.fuente_autorizada.estado is
    'Estado de autorización: activa o suspendida.';
comment on column core.fuente_autorizada.autorizada_por is
    'Usuario que autorizó la fuente (core.usuarios.id).';
comment on column core.fuente_autorizada.autorizada_en is
    'Momento de la autorización.';
comment on column core.fuente_autorizada.ultima_ejecucion is
    'Última ejecución registrada para esta fuente.';
comment on column core.fuente_autorizada.created_at is
    'Momento de creación del registro.';
comment on column core.fuente_autorizada.updated_at is
    'Momento de la última modificación.';

create index if not exists ix_fuente_autorizada_tipo_estado
    on core.fuente_autorizada (tipo, estado);

-- -----------------------------------------------------------------------------
-- 2 · core.documento_fragmento — troceado de documentos
-- -----------------------------------------------------------------------------
create table if not exists core.documento_fragmento (
    id             uuid        primary key default gen_random_uuid(),
    documento_id   uuid        not null
        references core.documentos(id) on delete cascade,
    pagina         integer
        check (pagina is null or pagina >= 1),
    offset_inicio  integer     not null
        check (offset_inicio >= 0),
    offset_fin     integer     not null,
    hash           text
        check (hash is null or char_length(hash) <= 128),
    texto          text        not null
        check (char_length(texto) <= 200000),
    created_at     timestamptz not null default now(),
    constraint documento_fragmento_offset_check
        check (offset_fin >= offset_inicio)
);

comment on table core.documento_fragmento is
    'Fragmentos de un documento con página y offsets de caracteres. Permite '
    'citar evidencia textual sin duplicar el documento completo.';
comment on column core.documento_fragmento.id is
    'Identificador interno del fragmento.';
comment on column core.documento_fragmento.documento_id is
    'Documento al que pertenece el fragmento (core.documentos.id).';
comment on column core.documento_fragmento.pagina is
    'Página del documento (1-based) cuando aplica.';
comment on column core.documento_fragmento.offset_inicio is
    'Offset inicial del fragmento en el texto del documento.';
comment on column core.documento_fragmento.offset_fin is
    'Offset final del fragmento; debe ser mayor o igual al inicio.';
comment on column core.documento_fragmento.hash is
    'Hash opcional del contenido del fragmento para deduplicar.';
comment on column core.documento_fragmento.texto is
    'Texto del fragmento.';
comment on column core.documento_fragmento.created_at is
    'Momento de creación del fragmento.';

create index if not exists ix_documento_fragmento_documento_offset
    on core.documento_fragmento (documento_id, offset_inicio);

-- -----------------------------------------------------------------------------
-- 3 · core.etl_corrida — historial de corridas de extracción
-- -----------------------------------------------------------------------------
create table if not exists core.etl_corrida (
    id           uuid        primary key default gen_random_uuid(),
    punto        text        not null
        check (char_length(btrim(punto)) between 1 and 80),
    origen       text        not null default 'manual'
        check (char_length(btrim(origen)) between 1 and 80),
    estado       text        not null default 'en_curso'
        check (estado in ('en_curso', 'completada', 'fallida', 'cancelada')),
    propuestas   integer     not null default 0
        check (propuestas >= 0),
    aceptadas    integer     not null default 0
        check (aceptadas >= 0),
    descartadas  integer     not null default 0
        check (descartadas >= 0),
    operador_id  uuid        references core.usuarios(id) on delete set null,
    inicio       timestamptz not null default now(),
    fin          timestamptz,
    error        text,
    payload_json jsonb       not null default '{}'::jsonb
        check (jsonb_typeof(payload_json) = 'object')
);

comment on table core.etl_corrida is
    'Historial de corridas de extracción de la consola ETL. Cada corrida '
    'agrupa las propuestas generadas por un punto y su resultado.';
comment on column core.etl_corrida.id is
    'Identificador interno de la corrida.';
comment on column core.etl_corrida.punto is
    'Punto de extracción (cronologia, riesgo, documento, alerta, acta, '
    'compromiso, actor, matriz, fragmento, plantilla, whatsapp…).';
comment on column core.etl_corrida.origen is
    'Origen de la ejecución: manual, cron, etc.';
comment on column core.etl_corrida.estado is
    'Estado de la corrida: en_curso, completada, fallida o cancelada.';
comment on column core.etl_corrida.propuestas is
    'Total de propuestas generadas por la corrida.';
comment on column core.etl_corrida.aceptadas is
    'Propuestas aceptadas (incluye las ya aplicadas).';
comment on column core.etl_corrida.descartadas is
    'Propuestas descartadas.';
comment on column core.etl_corrida.operador_id is
    'Usuario que ejecutó la corrida; nulo si fue el cron.';
comment on column core.etl_corrida.inicio is
    'Momento de inicio de la corrida.';
comment on column core.etl_corrida.fin is
    'Momento de finalización de la corrida.';
comment on column core.etl_corrida.error is
    'Mensaje de error si la corrida falló.';
comment on column core.etl_corrida.payload_json is
    'Parámetros y metadatos de la corrida (rango de fechas, grupos, etc.).';

create index if not exists ix_etl_corrida_punto_inicio
    on core.etl_corrida (punto, inicio desc);
create index if not exists ix_etl_corrida_estado
    on core.etl_corrida (estado);

-- -----------------------------------------------------------------------------
-- 4 · core.etl_propuesta — propuestas generadas por una corrida
-- -----------------------------------------------------------------------------
create table if not exists core.etl_propuesta (
    id             uuid        primary key default gen_random_uuid(),
    corrida_id     uuid        not null
        references core.etl_corrida(id) on delete cascade,
    punto          text        not null
        check (char_length(btrim(punto)) between 1 and 80),
    tabla_destino  text        not null
        check (char_length(btrim(tabla_destino)) between 1 and 160),
    datos_json     jsonb       not null default '{}'::jsonb
        check (jsonb_typeof(datos_json) = 'object'),
    confianza      numeric(4,3)
        check (confianza is null or (confianza >= 0 and confianza <= 1)),
    estado         text        not null default 'pendiente'
        check (estado in ('pendiente', 'aceptada', 'descartada', 'aplicada', 'error')),
    resultado      text,
    resuelto_por   uuid        references core.usuarios(id) on delete set null,
    resuelto_en    timestamptz,
    created_at     timestamptz not null default now()
);

comment on table core.etl_propuesta is
    'Propuestas de escritura generadas por una corrida ETL. El operador las '
    'acepta o descarta; al aplicarlas se escriben en su tabla destino y se '
    'marca el resultado.';
comment on column core.etl_propuesta.id is
    'Identificador interno de la propuesta.';
comment on column core.etl_propuesta.corrida_id is
    'Corrida que generó la propuesta (core.etl_corrida.id).';
comment on column core.etl_propuesta.punto is
    'Punto de extracción que originó la propuesta.';
comment on column core.etl_propuesta.tabla_destino is
    'Tabla destino declarada por la propuesta (p. ej. core.casos).';
comment on column core.etl_propuesta.datos_json is
    'Datos propuestos para la tabla destino.';
comment on column core.etl_propuesta.confianza is
    'Confianza de la propuesta entre 0 y 1.';
comment on column core.etl_propuesta.estado is
    'Estado: pendiente, aceptada, descartada, aplicada o error.';
comment on column core.etl_propuesta.resultado is
    'Resumen o mensaje de error de la aplicación.';
comment on column core.etl_propuesta.resuelto_por is
    'Usuario que aceptó, descartó o aplicó la propuesta.';
comment on column core.etl_propuesta.resuelto_en is
    'Momento de la resolución.';
comment on column core.etl_propuesta.created_at is
    'Momento de creación de la propuesta.';

create index if not exists ix_etl_propuesta_corrida_estado
    on core.etl_propuesta (corrida_id, estado);
create index if not exists ix_etl_propuesta_punto
    on core.etl_propuesta (punto);

-- -----------------------------------------------------------------------------
-- 5 · avisa.extraccion_automatica — configuración única (id = 1)
-- -----------------------------------------------------------------------------
create table if not exists avisa.extraccion_automatica (
    id                smallint    primary key default 1
        check (id = 1),
    activo            boolean     not null default false,
    cada_horas        integer     not null default 6
        check (cada_horas between 1 and 168),
    grupos            jsonb       not null default '[]'::jsonb
        check (jsonb_typeof(grupos) = 'array'),
    tipos             jsonb       not null default '[]'::jsonb
        check (jsonb_typeof(tipos) = 'array'),
    desde             date,
    hasta             date,
    ultima_ejecucion  timestamptz,
    actualizado_por   uuid        references core.usuarios(id) on delete set null,
    actualizado_en    timestamptz not null default now(),
    constraint extraccion_automatica_rango_check
        check (desde is null or hasta is null or hasta >= desde)
);

comment on table avisa.extraccion_automatica is
    'Configuración de la extracción automática de WhatsApp (cron). Fila única '
    '(id = 1). Los grupos son un array de { id, nombre } o strings; los tipos '
    'son los puntos de extracción habilitados.';
comment on column avisa.extraccion_automatica.id is
    'Fila única: siempre 1.';
comment on column avisa.extraccion_automatica.activo is
    'Activa o desactiva la ejecución automática por cron.';
comment on column avisa.extraccion_automatica.cada_horas is
    'Cadencia mínima entre ejecuciones automáticas (1–168 horas).';
comment on column avisa.extraccion_automatica.grupos is
    'Grupos de WhatsApp configurados: array de { id, nombre } o strings.';
comment on column avisa.extraccion_automatica.tipos is
    'Tipos de extracción habilitados (alertas_tempranas, climas_sociales, '
    'compromisos, actas, listas_asistencia, normativas).';
comment on column avisa.extraccion_automatica.desde is
    'Fecha inicial del rango de mensajes; nula usa el mes actual.';
comment on column avisa.extraccion_automatica.hasta is
    'Fecha final del rango de mensajes; nula usa la fecha actual.';
comment on column avisa.extraccion_automatica.ultima_ejecucion is
    'Momento de la última ejecución automática.';
comment on column avisa.extraccion_automatica.actualizado_por is
    'Usuario que guardó la configuración.';
comment on column avisa.extraccion_automatica.actualizado_en is
    'Momento del último guardado de la configuración.';

insert into avisa.extraccion_automatica (id)
values (1)
on conflict (id) do nothing;

-- -----------------------------------------------------------------------------
-- 6 · RLS y políticas
-- -----------------------------------------------------------------------------
alter table core.fuente_autorizada enable row level security;
alter table core.fuente_autorizada force row level security;
alter table core.documento_fragmento enable row level security;
alter table core.documento_fragmento force row level security;
alter table core.etl_corrida enable row level security;
alter table core.etl_corrida force row level security;
alter table core.etl_propuesta enable row level security;
alter table core.etl_propuesta force row level security;
alter table avisa.extraccion_automatica enable row level security;
alter table avisa.extraccion_automatica force row level security;

do $$
begin
    -- fuente_autorizada: lectura desde clasificación 1; escritura sólo admin.
    execute 'drop policy if exists p_fuente_autorizada_select on core.fuente_autorizada';
    execute $f$
        create policy p_fuente_autorizada_select on core.fuente_autorizada
            as permissive for select to public
            using (core.clasificacion_max() >= 1)
    $f$;
    execute 'drop policy if exists p_fuente_autorizada_insert on core.fuente_autorizada';
    execute $f$
        create policy p_fuente_autorizada_insert on core.fuente_autorizada
            as permissive for insert to public
            with check (current_setting('app.rol_codigo', true) = 'administrador')
    $f$;
    execute 'drop policy if exists p_fuente_autorizada_update on core.fuente_autorizada';
    execute $f$
        create policy p_fuente_autorizada_update on core.fuente_autorizada
            as permissive for update to public
            using (current_setting('app.rol_codigo', true) = 'administrador')
            with check (current_setting('app.rol_codigo', true) = 'administrador')
    $f$;
    execute 'drop policy if exists p_fuente_autorizada_delete on core.fuente_autorizada';
    execute $f$
        create policy p_fuente_autorizada_delete on core.fuente_autorizada
            as permissive for delete to public
            using (current_setting('app.rol_codigo', true) = 'administrador')
    $f$;

    -- documento_fragmento: lectura desde clasificación 2; escritura con
    -- puede_editar; borrado con puede_eliminar.
    execute 'drop policy if exists p_documento_fragmento_select on core.documento_fragmento';
    execute $f$
        create policy p_documento_fragmento_select on core.documento_fragmento
            as permissive for select to public
            using (core.clasificacion_max() >= 2)
    $f$;
    execute 'drop policy if exists p_documento_fragmento_insert on core.documento_fragmento';
    execute $f$
        create policy p_documento_fragmento_insert on core.documento_fragmento
            as permissive for insert to public
            with check (core.puede_editar())
    $f$;
    execute 'drop policy if exists p_documento_fragmento_update on core.documento_fragmento';
    execute $f$
        create policy p_documento_fragmento_update on core.documento_fragmento
            as permissive for update to public
            using (core.puede_editar())
            with check (core.puede_editar())
    $f$;
    execute 'drop policy if exists p_documento_fragmento_delete on core.documento_fragmento';
    execute $f$
        create policy p_documento_fragmento_delete on core.documento_fragmento
            as permissive for delete to public
            using (core.puede_eliminar())
    $f$;

    -- etl_corrida: lectura desde clasificación 1; escritura con puede_editar.
    execute 'drop policy if exists p_etl_corrida_select on core.etl_corrida';
    execute $f$
        create policy p_etl_corrida_select on core.etl_corrida
            as permissive for select to public
            using (core.clasificacion_max() >= 1)
    $f$;
    execute 'drop policy if exists p_etl_corrida_insert on core.etl_corrida';
    execute $f$
        create policy p_etl_corrida_insert on core.etl_corrida
            as permissive for insert to public
            with check (core.puede_editar())
    $f$;
    execute 'drop policy if exists p_etl_corrida_update on core.etl_corrida';
    execute $f$
        create policy p_etl_corrida_update on core.etl_corrida
            as permissive for update to public
            using (core.puede_editar())
            with check (core.puede_editar())
    $f$;
    execute 'drop policy if exists p_etl_corrida_delete on core.etl_corrida';
    execute $f$
        create policy p_etl_corrida_delete on core.etl_corrida
            as permissive for delete to public
            using (core.puede_eliminar())
    $f$;

    -- etl_propuesta: mismo contrato que etl_corrida.
    execute 'drop policy if exists p_etl_propuesta_select on core.etl_propuesta';
    execute $f$
        create policy p_etl_propuesta_select on core.etl_propuesta
            as permissive for select to public
            using (core.clasificacion_max() >= 1)
    $f$;
    execute 'drop policy if exists p_etl_propuesta_insert on core.etl_propuesta';
    execute $f$
        create policy p_etl_propuesta_insert on core.etl_propuesta
            as permissive for insert to public
            with check (core.puede_editar())
    $f$;
    execute 'drop policy if exists p_etl_propuesta_update on core.etl_propuesta';
    execute $f$
        create policy p_etl_propuesta_update on core.etl_propuesta
            as permissive for update to public
            using (core.puede_editar())
            with check (core.puede_editar())
    $f$;
    execute 'drop policy if exists p_etl_propuesta_delete on core.etl_propuesta';
    execute $f$
        create policy p_etl_propuesta_delete on core.etl_propuesta
            as permissive for delete to public
            using (core.puede_eliminar())
    $f$;

    -- extraccion_automatica: lectura para quien puede editar; escritura admin.
    execute 'drop policy if exists p_extraccion_automatica_select on avisa.extraccion_automatica';
    execute $f$
        create policy p_extraccion_automatica_select on avisa.extraccion_automatica
            as permissive for select to public
            using (core.puede_editar())
    $f$;
    execute 'drop policy if exists p_extraccion_automatica_insert on avisa.extraccion_automatica';
    execute $f$
        create policy p_extraccion_automatica_insert on avisa.extraccion_automatica
            as permissive for insert to public
            with check (current_setting('app.rol_codigo', true) = 'administrador')
    $f$;
    execute 'drop policy if exists p_extraccion_automatica_update on avisa.extraccion_automatica';
    execute $f$
        create policy p_extraccion_automatica_update on avisa.extraccion_automatica
            as permissive for update to public
            using (current_setting('app.rol_codigo', true) = 'administrador')
            with check (current_setting('app.rol_codigo', true) = 'administrador')
    $f$;
    execute 'drop policy if exists p_extraccion_automatica_delete on avisa.extraccion_automatica';
    execute $f$
        create policy p_extraccion_automatica_delete on avisa.extraccion_automatica
            as permissive for delete to public
            using (current_setting('app.rol_codigo', true) = 'administrador')
    $f$;
end
$$;

-- -----------------------------------------------------------------------------
-- 7 · Privilegios para el rol de la aplicación (avisa_api hereda de avisa_app)
-- -----------------------------------------------------------------------------
do $$
begin
    if exists (select 1 from pg_roles where rolname = 'avisa_app') then
        execute 'grant usage on schema avisa to avisa_app';
        execute 'grant select, insert, update, delete on core.fuente_autorizada to avisa_app';
        execute 'grant select, insert, update, delete on core.documento_fragmento to avisa_app';
        execute 'grant select, insert, update, delete on core.etl_corrida to avisa_app';
        execute 'grant select, insert, update, delete on core.etl_propuesta to avisa_app';
        execute 'grant select, insert, update, delete on avisa.extraccion_automatica to avisa_app';
    else
        raise notice 'rol avisa_app ausente: no se otorgaron privilegios sobre la capa 127';
    end if;

    if exists (select 1 from pg_roles where rolname = 'avisa_api') then
        execute 'grant usage on schema avisa to avisa_api';
        execute 'grant select, insert, update, delete on core.fuente_autorizada to avisa_api';
        execute 'grant select, insert, update, delete on core.documento_fragmento to avisa_api';
        execute 'grant select, insert, update, delete on core.etl_corrida to avisa_api';
        execute 'grant select, insert, update, delete on core.etl_propuesta to avisa_api';
        execute 'grant select, insert, update, delete on avisa.extraccion_automatica to avisa_api';
    end if;
end
$$;

insert into core.migracion_log (clave)
values ('127_extractores_automaticos_2026_12_30')
on conflict (clave) do nothing;

-- -----------------------------------------------------------------------------
-- 8 · Guardas finales
-- -----------------------------------------------------------------------------
do $$
begin
    if to_regclass('core.fuente_autorizada') is null then
        raise exception 'no se creó core.fuente_autorizada';
    end if;
    if to_regclass('core.documento_fragmento') is null then
        raise exception 'no se creó core.documento_fragmento';
    end if;
    if to_regclass('core.etl_corrida') is null then
        raise exception 'no se creó core.etl_corrida';
    end if;
    if to_regclass('core.etl_propuesta') is null then
        raise exception 'no se creó core.etl_propuesta';
    end if;
    if to_regclass('avisa.extraccion_automatica') is null then
        raise exception 'no se creó avisa.extraccion_automatica';
    end if;
end
$$;

commit;

-- =============================================================================
--  Reversión manual (a mano, en su propia transacción)
-- =============================================================================
--
-- begin;
-- drop table if exists avisa.extraccion_automatica;
-- drop table if exists core.etl_propuesta;
-- drop table if exists core.etl_corrida;
-- drop table if exists core.documento_fragmento;
-- drop table if exists core.fuente_autorizada;
-- delete from core.migracion_log where clave = '127_extractores_automaticos_2026_12_30';
-- commit;
