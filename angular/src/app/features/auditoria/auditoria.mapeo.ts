import { normalizarColeccion, type Coleccion } from '../../core/http/coleccion';
import { esRegistro, leer, numero, texto, type Registro } from '../../dominio/mapeo';
import { formatearFechaHora } from '../../shared/formato-fecha';

/** Fila de `audit.datos_personales_acceso`. */
export type AccesoPii = {
  id: string;
  ocurridoEn: string | null;
  usuario: string | null;
  operacion: string;
  actorUid: string | null;
  motivo: string | null;
  filasAfectadas: number;
  contexto: Registro;
};

/** Fila de `audit.descargas`. */
export type DescargaAuditoria = {
  id: string;
  ocurridoEn: string | null;
  usuarioId: string | null;
  usuarioNombre: string | null;
  usuarioRol: string | null;
  entidad: string;
  formato: string | null;
  filtros: Registro;
  filas: number | null;
  ip: string | null;
  userAgent: string | null;
};

export type ColeccionAccesos = Coleccion<AccesoPii>;
export type ColeccionDescargas = Coleccion<DescargaAuditoria>;

export const OPERACIONES_PII = [
  { valor: 'select_descifrado', etiqueta: 'Consulta descifrada' },
  { valor: 'select_reniec', etiqueta: 'Consulta RENIEC' },
  { valor: 'insert', etiqueta: 'Alta' },
  { valor: 'update', etiqueta: 'Modificación' },
  { valor: 'delete', etiqueta: 'Baja' },
  { valor: 'export', etiqueta: 'Exportación' },
] as const;

const ETIQUETAS_OPERACION: Record<string, string> = Object.fromEntries(
  OPERACIONES_PII.map((opcion) => [opcion.valor, opcion.etiqueta]),
);

export function etiquetaOperacion(valor: string | null): string {
  if (!valor) return '—';
  return ETIQUETAS_OPERACION[valor] ?? valor;
}

export function formatearJson(valor: unknown): string {
  if (valor === null || valor === undefined) return '—';
  if (typeof valor === 'string') return valor;
  try {
    return JSON.stringify(valor);
  } catch {
    return String(valor);
  }
}

export function fechaHora(valor: string | null | undefined): string {
  return formatearFechaHora(valor);
}

export function aAccesoPii(bruto: unknown): AccesoPii {
  const r = esRegistro(bruto) ? bruto : {};
  const contexto = leer(r, ['contexto']);
  return {
    id: texto(r, ['id']) ?? '',
    ocurridoEn: texto(r, ['ocurridoEn', 'ocurrido_en']),
    usuario: texto(r, ['usuario']),
    operacion: texto(r, ['operacion']) ?? '',
    actorUid: texto(r, ['actorUid', 'actor_uid']),
    motivo: texto(r, ['motivo']),
    filasAfectadas: numero(r, ['filasAfectadas', 'filas_afectadas']) ?? 0,
    contexto: esRegistro(contexto) ? contexto : {},
  };
}

export function aDescargaAuditoria(bruto: unknown): DescargaAuditoria {
  const r = esRegistro(bruto) ? bruto : {};
  const filtros = leer(r, ['filtros']);
  return {
    id: texto(r, ['id']) ?? '',
    ocurridoEn: texto(r, ['ocurridoEn', 'ocurrido_en']),
    usuarioId: texto(r, ['usuarioId', 'usuario_id']),
    usuarioNombre: texto(r, ['usuarioNombre', 'usuario_nombre']),
    usuarioRol: texto(r, ['usuarioRol', 'usuario_rol']),
    entidad: texto(r, ['entidad']) ?? '',
    formato: texto(r, ['formato']),
    filtros: esRegistro(filtros) ? filtros : {},
    filas: numero(r, ['filas']),
    ip: texto(r, ['ip']),
    userAgent: texto(r, ['userAgent', 'user_agent']),
  };
}

export function aColeccionAccesos(bruto: unknown): ColeccionAccesos {
  const coleccion = normalizarColeccion<unknown>(bruto);
  return { ...coleccion, elementos: coleccion.elementos.map(aAccesoPii) };
}

export function aColeccionDescargas(bruto: unknown): ColeccionDescargas {
  const coleccion = normalizarColeccion<unknown>(bruto);
  return { ...coleccion, elementos: coleccion.elementos.map(aDescargaAuditoria) };
}
