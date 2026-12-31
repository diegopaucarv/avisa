import type { TipoEntidadVinculo } from './vinculo-entidad.component';

/**
 * Maestro único de emojis de la aplicación.
 *
 * Todos los emojis de entidades y secciones deben referenciarse desde aquí
 * (no escribir emojis literales en plantillas ni componentes).
 */
export const EMOJI_ENTIDAD: Record<TipoEntidadVinculo, string> = {
  actor: '👤',
  organizacion: '🏢',
  institucion: '🏛️',
  caso: '📁',
  alerta: '🔔',
  compromiso: '📝',
  local: '📍',
  reunion: '📅',
  mesa: '🗣️',
  demanda: '📌',
  documento: '📄',
  evento: '🗓️',
  producto: '📊',
  sugerencia: '💡',
  autoridad: '🏛️',
};

/** Emojis de secciones y acciones (alertas, casos, estados, etc.). */
export const EMOJI_SECCION = {
  situacion: '🔍',
  hechos: '🏗️',
  actores: '👥',
  demandas: '📌',
  riesgo: '⚠️',
  acciones: '🧭',
  caso: '📁',
  alerta: '🔔',
  ambito: '🌍',
  fecha: '📅',
  documento: '📎',
  reloj: '🕒',
  triaje: '🧪',
  editar: '✎',
  check: '✓',
  cerrar: '✕',
  menu: '☰',
  mapa: '📍',
  grafico: '📊',
  activo: '✅',
  inactivo: '❌',
  punto: '🟡',
  clima: '☁️',
  evento: '🗓️',
  producto: '📊',
  sugerencia: '💡',
  bandera: '⚑',
  notas: '📝',
} as const;

export type ClaveEmojiSeccion = keyof typeof EMOJI_SECCION;

/** Emoji canónico de una entidad. */
export function emojiEntidad(tipo: TipoEntidadVinculo): string {
  return EMOJI_ENTIDAD[tipo] ?? '•';
}

/** Emoji canónico de una sección/acción. */
export function emojiSeccion(clave: ClaveEmojiSeccion): string {
  return EMOJI_SECCION[clave];
}

/** Ruta de la vista de creación (ModalViewPage) por tipo de entidad. */
export const RUTA_CREAR_ENTIDAD: Record<TipoEntidadVinculo, string> = {
  caso: '/repositorios/casos/nuevo',
  alerta: '/repositorios/alertas?registrar=alerta',
  compromiso: '/entrada/compromisos/nuevo',
  documento: '/repositorios/documentos/nuevo',
  reunion: '/repositorios/reuniones/nueva',
  mesa: '/repositorios/mesas/nueva',
  actor: '/repositorios/directorio/actores/nuevo',
  organizacion: '/repositorios/directorio/organizaciones/nueva',
  institucion: '/repositorios/directorio/instituciones/nueva',
  local: '/repositorios/directorio/locales/nuevo',
  demanda: '/repositorios/casos/demandas/nueva',
  evento: '/repositorios/casos/eventos/nuevo',
  producto: '/repositorios/resultados/nuevo',
  sugerencia: '/gobierno-sugerencias/nueva',
  autoridad: '/repositorios/directorio/autoridades/nueva',
};

export function rutaCrearEntidad(tipo: TipoEntidadVinculo): string {
  return RUTA_CREAR_ENTIDAD[tipo] ?? '/';
}
