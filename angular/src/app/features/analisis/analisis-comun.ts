import { normalizarColeccion } from '../../core/http/coleccion';

/** `total` del sobre paginado sin construir filas (consultas de indicadores). */
export function totalDe(bruto: unknown): number {
  return normalizarColeccion<unknown>(bruto).total;
}

export function esRegistro(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

export function texto(valor: unknown): string {
  return typeof valor === 'string' ? valor.trim() : '';
}

export function textoONull(valor: unknown): string | null {
  const limpio = texto(valor);
  return limpio ? limpio : null;
}

export function numero(valor: unknown): number {
  if (typeof valor === 'number' && Number.isFinite(valor)) return valor;
  const convertido = Number(valor);
  return Number.isFinite(convertido) ? convertido : 0;
}
