-- =============================================================================
-- 131 · Categorías configurables de la extracción automática
-- =============================================================================
-- Cada tipo de extracción puede definir:
--   · nombre        — etiqueta visible en la UI,
--   · tablaDestino  — tabla donde se aplicarán las propuestas,
--   · traduccion    — mapa `campo del reporte -> atributo de la tabla`.
--
-- `categorias` es un objeto `{ tipo: { nombre, tablaDestino, traduccion } }`.
-- Los tipos omitidos usan la categoría por defecto del código.
-- =============================================================================

begin;

alter table avisa.extraccion_automatica
  add column if not exists categorias jsonb not null default '{}'::jsonb;

do $$
begin
  if not exists (
    select 1
      from pg_constraint
     where conrelid = 'avisa.extraccion_automatica'::regclass
       and conname = 'extraccion_automatica_categorias_check'
  ) then
    alter table avisa.extraccion_automatica
      add constraint extraccion_automatica_categorias_check
      check (jsonb_typeof(categorias) = 'object');
  end if;
end $$;

comment on column avisa.extraccion_automatica.categorias is
  'Categorías configurables por tipo: { tipo: { nombre, tablaDestino, traduccion } }. '
  'Los tipos omitidos usan la categoría por defecto del código.';

commit;
