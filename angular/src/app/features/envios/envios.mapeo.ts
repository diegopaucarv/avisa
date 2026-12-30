import { normalizarColeccion, type Coleccion } from '../../core/http/coleccion';
import { esRegistro, numero, texto } from '../../dominio/mapeo';
import { formatearFechaHora } from '../../shared/formato-fecha';

/** Fila de `core.envios_comunicacion`. */
export type EnvioComunicacion = {
  id: string;
  codigo: string | null;
  fechaEnvio: string | null;
  canal: string;
  entidadTipo: string | null;
  entidadId: string | null;
  remitenteUsuarioId: string | null;
  remitenteNombre: string | null;
  rolRemitente: string | null;
  destinatario: string | null;
  documento: string | null;
  resultado: string | null;
  observacion: string | null;
  idExterno: string | null;
  plantillaCodigo: string | null;
  estadoEntrega: string | null;
  costoEstimadoUsd: number | null;
  actualizadoEn: string | null;
};

export type ColeccionEnvios = Coleccion<EnvioComunicacion>;

export const CANALES_ENVIO = [
  { valor: 'Correo', etiqueta: 'Correo' },
  { valor: 'WhatsApp', etiqueta: 'WhatsApp' },
  { valor: 'Otro', etiqueta: 'Otro' },
] as const;

export const ESTADOS_ENTREGA_ENVIO = [
  { valor: '', etiqueta: 'Sin estado' },
  { valor: 'enviado', etiqueta: 'Enviado' },
  { valor: 'entregado', etiqueta: 'Entregado' },
  { valor: 'leido', etiqueta: 'Leído' },
  { valor: 'fallido', etiqueta: 'Fallido' },
  { valor: 'sin_confirmar', etiqueta: 'Sin confirmar' },
] as const;

export const ENTIDADES_ENVIO = [
  { valor: '', etiqueta: 'Sin entidad' },
  { valor: 'alerta', etiqueta: 'Alerta temprana' },
  { valor: 'caso', etiqueta: 'Caso' },
  { valor: 'compromiso', etiqueta: 'Compromiso' },
  { valor: 'documento', etiqueta: 'Documento' },
  { valor: 'reunion', etiqueta: 'Reunión' },
  { valor: 'mesa', etiqueta: 'Mesa de diálogo' },
  { valor: 'otro', etiqueta: 'Otro' },
] as const;

const ETIQUETAS_CANAL: Record<string, string> = Object.fromEntries(
  CANALES_ENVIO.map((opcion) => [opcion.valor, opcion.etiqueta]),
);

const ETIQUETAS_ESTADO: Record<string, string> = Object.fromEntries(
  ESTADOS_ENTREGA_ENVIO.filter((opcion) => opcion.valor).map((opcion) => [
    opcion.valor,
    opcion.etiqueta,
  ]),
);

const ETIQUETAS_ENTIDAD: Record<string, string> = Object.fromEntries(
  ENTIDADES_ENVIO.filter((opcion) => opcion.valor).map((opcion) => [
    opcion.valor,
    opcion.etiqueta,
  ]),
);

export function etiquetaCanal(valor: string | null): string {
  if (!valor) return '—';
  return ETIQUETAS_CANAL[valor] ?? valor;
}

export function etiquetaEstadoEntrega(valor: string | null): string {
  if (!valor) return '—';
  return ETIQUETAS_ESTADO[valor] ?? valor;
}

export function etiquetaEntidad(valor: string | null): string {
  if (!valor) return '—';
  return ETIQUETAS_ENTIDAD[valor] ?? valor;
}

export function fechaHora(valor: string | null | undefined): string {
  return formatearFechaHora(valor);
}

export function aEnvioComunicacion(bruto: unknown): EnvioComunicacion {
  const r = esRegistro(bruto) ? bruto : {};
  return {
    id: texto(r, ['id']) ?? '',
    codigo: texto(r, ['codigo']),
    fechaEnvio: texto(r, ['fechaEnvio', 'fecha_envio']),
    canal: texto(r, ['canal']) ?? '',
    entidadTipo: texto(r, ['entidadTipo', 'entidad_tipo']),
    entidadId: texto(r, ['entidadId', 'entidad_id']),
    remitenteUsuarioId: texto(r, ['remitenteUsuarioId', 'remitente_usuario_id']),
    remitenteNombre: texto(r, ['remitenteNombre', 'remitente_nombre']),
    rolRemitente: texto(r, ['rolRemitente', 'rol_remitente']),
    destinatario: texto(r, [
      'destinatario',
      'destinatarioTexto',
      'destinatario_texto',
    ]),
    documento: texto(r, ['documento', 'urlPdf', 'url_pdf']),
    resultado: texto(r, ['resultado']),
    observacion: texto(r, ['observacion']),
    idExterno: texto(r, ['idExterno', 'id_externo']),
    plantillaCodigo: texto(r, ['plantillaCodigo', 'plantilla_codigo']),
    estadoEntrega: texto(r, ['estadoEntrega', 'estado_entrega']),
    costoEstimadoUsd: numero(r, ['costoEstimadoUsd', 'costo_estimado_usd']),
    actualizadoEn: texto(r, ['actualizadoEn', 'actualizado_en']),
  };
}

export function aColeccionEnvios(bruto: unknown): ColeccionEnvios {
  const coleccion = normalizarColeccion<unknown>(bruto);
  return { ...coleccion, elementos: coleccion.elementos.map(aEnvioComunicacion) };
}
