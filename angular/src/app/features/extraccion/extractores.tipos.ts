/**
 * Contrato de la API de extractores automáticos.
 *
 * Reúne los sobres de `/api/v1/extraccion/automatica`,
 * `/api/v1/extraccion/whatsapp/*`, `/api/v1/etl/corridas`,
 * `/api/v1/etl/propuestas` y `/api/v1/etl/fuentes`. Los tipos replican los
 * mappers de `lib/db/repos/extraccion-automatica.ts`, `etl-corridas.ts` y
 * `etl-fuentes.ts`.
 */

export const TIPOS_EXTRACCION = [
  'alertas_tempranas',
  'climas_sociales',
  'compromisos',
  'actas',
  'listas_asistencia',
  'normativas',
  'reportes_rapidos',
] as const;

export type TipoExtraccion = (typeof TIPOS_EXTRACCION)[number];

export type GrupoAutomatico = {
  readonly id: string;
  readonly nombre: string;
};

export type PalabrasClave = Record<TipoExtraccion, readonly string[]>;

export type CategoriaExtraccion = {
  readonly nombre: string;
  readonly tablaDestino: string;
  readonly traduccion: Readonly<Record<string, string>>;
};

export type CategoriasExtraccion = Record<TipoExtraccion, CategoriaExtraccion>;

export type ConfigAutomatica = {
  readonly activo: boolean;
  readonly cadaHoras: number;
  readonly grupos: readonly GrupoAutomatico[];
  readonly tipos: readonly TipoExtraccion[];
  readonly palabrasClave: PalabrasClave;
  readonly emojis: PalabrasClave;
  readonly categorias: CategoriasExtraccion;
  readonly desde: string | null;
  readonly hasta: string | null;
  readonly ultimaEjecucion: string | null;
  readonly actualizadoPor: string | null;
  readonly actualizadoEn: string | null;
  readonly proximaEjecucion: string | null;
};

export type CuerpoConfigAutomatica = {
  activo?: boolean;
  cadaHoras?: number;
  grupos?: readonly GrupoAutomatico[];
  tipos?: readonly TipoExtraccion[];
  palabrasClave?: Partial<Record<TipoExtraccion, readonly string[]>>;
  emojis?: Partial<Record<TipoExtraccion, readonly string[]>>;
  categorias?: Partial<Record<TipoExtraccion, CategoriaExtraccion>>;
  desde?: string | null;
  hasta?: string | null;
};

export type GrupoWhatsapp = {
  readonly id: string;
  readonly nombre: string;
  readonly participantes: number | null;
};

export type RespuestaGruposWhatsapp = {
  readonly grupos: readonly GrupoWhatsapp[];
  readonly origen: string;
};

export type ErrorGrupoWhatsapp = {
  readonly grupoId: string;
  readonly grupoNombre: string;
  readonly mensaje: string;
};

export type DetalleGrupoWhatsapp = {
  readonly id: string;
  readonly nombre: string;
  readonly mensajes: number;
  readonly propuestas: number;
  readonly filtrados: number;
  readonly duplicados: number;
  readonly truncado: boolean;
};

export type ResumenSincronizacion = {
  readonly corridaId: string;
  readonly origen: 'cron' | 'manual';
  readonly grupos: number;
  readonly mensajes: number;
  readonly propuestas: number;
  readonly filtrados: number;
  readonly duplicados: number;
  readonly tipos: readonly TipoExtraccion[];
  readonly desde: string;
  readonly hasta: string;
  readonly errores: readonly ErrorGrupoWhatsapp[];
  readonly detalleGrupos: readonly DetalleGrupoWhatsapp[];
};

export type SincronizacionOmitida = {
  readonly omitido: true;
  readonly motivo: string;
  readonly proximaEjecucion?: string | null;
};

export type RespuestaSincronizar = ResumenSincronizacion | SincronizacionOmitida;

export type EstadoCorrida = 'en_curso' | 'completada' | 'fallida' | 'cancelada';

/** Progreso visible de una corrida (`payloadJson.progreso`). */
export type ProgresoExtraccion = {
  readonly fase: 'descargando' | 'importando' | 'propuestas' | 'cerrando';
  readonly actual: number;
  readonly total: number;
  readonly mensaje: string;
};

export type CorridaEtl = {
  readonly id: string;
  readonly punto: string;
  readonly origen: string;
  readonly estado: EstadoCorrida;
  readonly propuestas: number;
  readonly aceptadas: number;
  readonly descartadas: number;
  readonly operadorId: string | null;
  readonly inicio: string;
  readonly fin: string | null;
  readonly error: string | null;
  readonly payloadJson: Record<string, unknown>;
};

export type EstadoPropuesta = 'pendiente' | 'aceptada' | 'descartada' | 'aplicada' | 'error';

export type PropuestaEtl = {
  readonly id: string;
  readonly corridaId: string;
  readonly punto: string;
  readonly tablaDestino: string;
  readonly datosJson: Record<string, unknown>;
  readonly confianza: number | null;
  readonly estado: EstadoPropuesta;
  readonly resultado: string | null;
  readonly resueltoPor: string | null;
  readonly resueltoEn: string | null;
  readonly createdAt: string;
};

export type CuerpoPropuestaPatch = {
  estado?: EstadoPropuesta;
  resultado?: string | null;
  datosJson?: Record<string, unknown>;
  confianza?: number | null;
};

export type ResultadoAplicacionPropuesta = {
  readonly id: string;
  readonly punto: string;
  readonly tablaDestino: string;
  readonly ok: boolean;
  readonly estado: string;
  readonly codigo: string | null;
  readonly resultado: string | null;
  readonly registroId: string | null;
};

export type RespuestaAplicar = {
  readonly aplicadas: number;
  readonly errores: number;
  readonly resultados: readonly ResultadoAplicacionPropuesta[];
  readonly corridaId: string | null;
};

export type CuerpoAplicar = {
  ids?: readonly string[];
  corridaId?: string;
};

export type FuenteAutorizada = {
  readonly id: string;
  readonly origen: string;
  readonly tipo: string;
  readonly formatos: readonly string[];
  readonly estado: string;
  readonly autorizadaPor: string | null;
  readonly autorizadaEn: string;
  readonly ultimaEjecucion: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
};

export type RespuestaFuentes = {
  readonly items: readonly FuenteAutorizada[];
  readonly total: number;
};

export type CuerpoFuente = {
  origen: string;
  tipo: string;
  formatos?: readonly string[];
  estado?: string;
};

export type RespuestaFuente = {
  readonly fuente: FuenteAutorizada;
};

export type RespuestaPaginada<T> = {
  readonly items: readonly T[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
  readonly pagina?: number;
  readonly tamanoPagina?: number;
};

export type ParametrosCorridas = {
  pagina: number;
  tamano: number;
  estado?: string;
};

export type ParametrosPropuestas = {
  pagina: number;
  tamano: number;
  estado?: string;
  punto?: string;
  corridaId?: string;
  corridaPunto?: string;
};
