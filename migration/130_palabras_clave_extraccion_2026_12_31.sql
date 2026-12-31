-- =============================================================================
-- 130 · Palabras clave configurables por tipo de extracción automática
-- =============================================================================
-- La extracción de WhatsApp filtraba con listas fijas en el código. Ahora cada
-- tipo (`alertas_tempranas`, `climas_sociales`, ...) puede tener su propia
-- lista de palabras clave, editable desde la vista de Extractores.
--
-- `palabras_clave` es un objeto `{ tipo: [palabra, ...] }`. Si un tipo no está
-- presente (o la columna está vacía), el código usa la lista por defecto.
-- =============================================================================

begin;

alter table avisa.extraccion_automatica
  add column if not exists palabras_clave jsonb not null default '{}'::jsonb;

alter table avisa.extraccion_automatica
  add column if not exists emojis jsonb not null default '{}'::jsonb;

do $$
begin
  if not exists (
    select 1
      from pg_constraint
     where conrelid = 'avisa.extraccion_automatica'::regclass
       and conname = 'extraccion_automatica_palabras_clave_check'
  ) then
    alter table avisa.extraccion_automatica
      add constraint extraccion_automatica_palabras_clave_check
      check (jsonb_typeof(palabras_clave) = 'object');
  end if;
  if not exists (
    select 1
      from pg_constraint
     where conrelid = 'avisa.extraccion_automatica'::regclass
       and conname = 'extraccion_automatica_emojis_check'
  ) then
    alter table avisa.extraccion_automatica
      add constraint extraccion_automatica_emojis_check
      check (jsonb_typeof(emojis) = 'object');
  end if;
end $$;

comment on column avisa.extraccion_automatica.palabras_clave is
  'Palabras clave configurables por tipo de extracción: { tipo: [palabra, ...] }. '
  'Los tipos omitidos usan la lista por defecto del código.';
comment on column avisa.extraccion_automatica.emojis is
  'Emojis marcadores configurables por tipo: { tipo: [emoji, ...] }. Se combinan '
  'con AND con las palabras clave; los tipos omitidos usan los de por defecto.';

commit;
