/**
 * Reglas puras de la consola ETL (fuentes, corridas, propuestas y fragmentos).
 *
 * Este módulo no importa `next/server` ni módulos de la API para poder probarse
 * con `node --experimental-strip-types --test`. Los repositorios traducen
 * `ReglaEtlError` a `ApiError`.
 */

export class ReglaEtlError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, message: string, code: string) {
    super(message);
    this.name = "ReglaEtlError";
    this.status = status;
    this.code = code;
  }
}

export const TIPOS_FUENTE = [
  "repositorio",
  "correo",
  "whatsapp",
  "manual",
  "rss",
] as const;
export type TipoFuente = (typeof TIPOS_FUENTE)[number];

export const ESTADOS_FUENTE = ["activa", "suspendida"] as const;
export type EstadoFuente = (typeof ESTADOS_FUENTE)[number];

export const ESTADOS_CORRIDA = [
  "en_curso",
  "completada",
  "fallida",
  "cancelada",
] as const;
export type EstadoCorrida = (typeof ESTADOS_CORRIDA)[number];

export const ESTADOS_PROPUESTA = [
  "pendiente",
  "aceptada",
  "descartada",
  "aplicada",
  "error",
] as const;
export type EstadoPropuesta = (typeof ESTADOS_PROPUESTA)[number];

/** Puntos de extracción de la consola ETL (docs/08_requisitos_avanzado/13). */
export const PUNTOS_ETL = [
  "cronologia",
  "riesgo",
  "documento",
  "alerta",
  "acta",
  "compromiso",
  "actor",
  "matriz",
  "fragmento",
  "plantilla",
] as const;
export type PuntoEtl = (typeof PUNTOS_ETL)[number];

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FECHA_RE = /^\d{4}-\d{2}-\d{2}$/;

function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return (
    valor !== null &&
    typeof valor === "object" &&
    !Array.isArray(valor)
  );
}

function campoInvalido(mensaje: string): never {
  throw new ReglaEtlError(422, mensaje, "CAMPO_INVALIDO");
}

function leerTexto(
  valor: unknown,
  etiqueta: string,
  max: number,
  obligatorio: boolean,
): string | null {
  if (valor === undefined || valor === null) {
    if (obligatorio) campoInvalido(`${etiqueta} es obligatorio.`);
    return null;
  }
  if (typeof valor !== "string") {
    campoInvalido(`${etiqueta} debe ser texto.`);
  }
  const limpio = valor.trim();
  if (!limpio) {
    if (obligatorio) campoInvalido(`${etiqueta} es obligatorio.`);
    return null;
  }
  if (limpio.length > max) {
    campoInvalido(`${etiqueta} no puede superar ${max} caracteres.`);
  }
  return limpio;
}

function leerEntero(
  valor: unknown,
  etiqueta: string,
  minimo: number,
  maximo: number,
): number {
  if (typeof valor !== "number" || !Number.isInteger(valor)) {
    campoInvalido(`${etiqueta} debe ser un entero.`);
  }
  if (valor < minimo || valor > maximo) {
    campoInvalido(`${etiqueta} debe estar entre ${minimo} y ${maximo}.`);
  }
  return valor;
}

function leerBooleano(valor: unknown, etiqueta: string): boolean {
  if (typeof valor !== "boolean") {
    campoInvalido(`${etiqueta} debe ser booleano.`);
  }
  return valor;
}

function leerFecha(valor: unknown, etiqueta: string): string | null {
  if (valor === undefined || valor === null || valor === "") return null;
  if (typeof valor !== "string" || !FECHA_RE.test(valor.trim())) {
    campoInvalido(`${etiqueta} debe tener el formato YYYY-MM-DD.`);
  }
  const limpio = valor.trim();
  const [anio, mes, dia] = limpio.split("-").map(Number);
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  if (
    fecha.getUTCFullYear() !== anio ||
    fecha.getUTCMonth() !== mes - 1 ||
    fecha.getUTCDate() !== dia
  ) {
    campoInvalido(`${etiqueta} no es una fecha válida.`);
  }
  return limpio;
}

function leerFechaHora(valor: unknown, etiqueta: string): string | null {
  if (valor === undefined || valor === null || valor === "") return null;
  if (typeof valor !== "string") {
    campoInvalido(`${etiqueta} debe ser una fecha ISO.`);
  }
  const fecha = new Date(valor);
  if (Number.isNaN(fecha.getTime())) {
    campoInvalido(`${etiqueta} no es una fecha válida.`);
  }
  return fecha.toISOString();
}

function leerJsonObjeto(
  valor: unknown,
  etiqueta: string,
): Record<string, unknown> | undefined {
  if (valor === undefined) return undefined;
  if (!esObjeto(valor)) {
    campoInvalido(`${etiqueta} debe ser un objeto JSON.`);
  }
  return valor;
}

export function validarUuid(valor: unknown, etiqueta: string): string {
  if (typeof valor !== "string" || !UUID_RE.test(valor.trim())) {
    campoInvalido(`${etiqueta} no es un UUID válido.`);
  }
  return valor.trim();
}

export function validarTipoFuente(valor: unknown): TipoFuente {
  if (
    typeof valor !== "string" ||
    !(TIPOS_FUENTE as readonly string[]).includes(valor.trim())
  ) {
    campoInvalido(
      `El tipo de fuente debe ser uno de: ${TIPOS_FUENTE.join(", ")}.`,
    );
  }
  return valor.trim() as TipoFuente;
}

export function validarEstadoFuente(valor: unknown): EstadoFuente {
  if (
    typeof valor !== "string" ||
    !(ESTADOS_FUENTE as readonly string[]).includes(valor.trim())
  ) {
    campoInvalido(
      `El estado de la fuente debe ser uno de: ${ESTADOS_FUENTE.join(", ")}.`,
    );
  }
  return valor.trim() as EstadoFuente;
}

export function validarEstadoCorrida(valor: unknown): EstadoCorrida {
  if (
    typeof valor !== "string" ||
    !(ESTADOS_CORRIDA as readonly string[]).includes(valor.trim())
  ) {
    campoInvalido(
      `El estado de la corrida debe ser uno de: ${ESTADOS_CORRIDA.join(", ")}.`,
    );
  }
  return valor.trim() as EstadoCorrida;
}

export function validarEstadoPropuesta(valor: unknown): EstadoPropuesta {
  if (
    typeof valor !== "string" ||
    !(ESTADOS_PROPUESTA as readonly string[]).includes(valor.trim())
  ) {
    campoInvalido(
      `El estado de la propuesta debe ser uno de: ${ESTADOS_PROPUESTA.join(", ")}.`,
    );
  }
  return valor.trim() as EstadoPropuesta;
}

export function validarFormatos(valor: unknown): string[] {
  if (valor === undefined || valor === null) return [];
  if (!Array.isArray(valor)) {
    campoInvalido("Los formatos deben ser una lista de textos.");
  }
  if (valor.length > 50) {
    campoInvalido("La fuente no puede declarar más de 50 formatos.");
  }
  const vistos = new Set<string>();
  const formatos: string[] = [];
  for (const item of valor) {
    if (typeof item !== "string") {
      campoInvalido("Cada formato debe ser texto.");
    }
    const limpio = item.trim();
    if (!limpio) {
      campoInvalido("Cada formato debe ser un texto no vacío.");
    }
    if (limpio.length > 64) {
      campoInvalido("Cada formato no puede superar 64 caracteres.");
    }
    const clave = limpio.toLowerCase();
    if (!vistos.has(clave)) {
      vistos.add(clave);
      formatos.push(limpio);
    }
  }
  return formatos;
}

export type FuenteInput = {
  origen?: string;
  tipo?: TipoFuente;
  formatos?: string[];
  estado?: EstadoFuente;
};

export function validarFuenteInput(
  input: unknown,
  opciones: { parcial: boolean },
): FuenteInput {
  if (!esObjeto(input)) {
    campoInvalido("La fuente debe ser un objeto JSON.");
  }
  const resultado: FuenteInput = {};

  if (!opciones.parcial || input.origen !== undefined) {
    resultado.origen =
      leerTexto(input.origen, "El origen", 255, true) ?? undefined;
  }
  if (!opciones.parcial || input.tipo !== undefined) {
    resultado.tipo = validarTipoFuente(input.tipo);
  }
  if (!opciones.parcial || input.formatos !== undefined) {
    resultado.formatos = validarFormatos(input.formatos);
  }
  if (!opciones.parcial || input.estado !== undefined) {
    resultado.estado =
      input.estado === undefined
        ? "activa"
        : validarEstadoFuente(input.estado);
  }
  return resultado;
}

export type CorridaInput = {
  punto?: string;
  origen?: string;
  estado?: EstadoCorrida;
  propuestas?: number;
  aceptadas?: number;
  descartadas?: number;
  fin?: string | null;
  error?: string | null;
  payloadJson?: Record<string, unknown>;
};

export function validarCorridaInput(
  input: unknown,
  opciones: { parcial: boolean },
): CorridaInput {
  if (!esObjeto(input)) {
    campoInvalido("La corrida debe ser un objeto JSON.");
  }
  const resultado: CorridaInput = {};

  if (!opciones.parcial || input.punto !== undefined) {
    resultado.punto =
      leerTexto(input.punto, "El punto", 80, true) ?? undefined;
  }
  if (!opciones.parcial || input.origen !== undefined) {
    resultado.origen =
      leerTexto(input.origen, "El origen", 80, false) ?? "manual";
  }
  if (input.estado !== undefined) {
    resultado.estado = validarEstadoCorrida(input.estado);
  }
  if (input.propuestas !== undefined) {
    resultado.propuestas = leerEntero(
      input.propuestas,
      "El total de propuestas",
      0,
      1_000_000,
    );
  }
  if (input.aceptadas !== undefined) {
    resultado.aceptadas = leerEntero(
      input.aceptadas,
      "Las propuestas aceptadas",
      0,
      1_000_000,
    );
  }
  if (input.descartadas !== undefined) {
    resultado.descartadas = leerEntero(
      input.descartadas,
      "Las propuestas descartadas",
      0,
      1_000_000,
    );
  }
  if (input.fin !== undefined) {
    resultado.fin = leerFechaHora(input.fin, "El fin");
  }
  if (input.error !== undefined) {
    resultado.error = leerTexto(input.error, "El error", 4000, false);
  }
  if (input.payloadJson !== undefined) {
    resultado.payloadJson = leerJsonObjeto(
      input.payloadJson,
      "El payload de la corrida",
    );
  }
  return resultado;
}

export type PropuestaInput = {
  punto: string;
  tablaDestino: string;
  datosJson: Record<string, unknown>;
  confianza: number | null;
};

function leerConfianza(valor: unknown): number | null {
  if (valor === undefined || valor === null) return null;
  if (typeof valor !== "number" || !Number.isFinite(valor)) {
    campoInvalido("La confianza debe ser un número entre 0 y 1.");
  }
  if (valor < 0 || valor > 1) {
    campoInvalido("La confianza debe estar entre 0 y 1.");
  }
  return Math.round(valor * 1000) / 1000;
}

export function validarPropuestaItem(item: unknown): PropuestaInput {
  if (!esObjeto(item)) {
    campoInvalido("Cada propuesta debe ser un objeto JSON.");
  }
  return {
    punto: leerTexto(item.punto, "El punto", 80, true) as string,
    tablaDestino:
      leerTexto(item.tablaDestino, "La tabla destino", 160, true) as string,
    datosJson: leerJsonObjeto(item.datosJson, "Los datos de la propuesta") ?? {},
    confianza: leerConfianza(item.confianza),
  };
}

export type PropuestasInput = {
  corridaId: string;
  propuestas: PropuestaInput[];
};

export function validarPropuestasInput(input: unknown): PropuestasInput {
  if (!esObjeto(input)) {
    campoInvalido("La solicitud debe ser un objeto JSON.");
  }
  const corridaId = validarUuid(input.corridaId, "La corrida");
  if (!Array.isArray(input.propuestas)) {
    campoInvalido("Las propuestas deben ser una lista.");
  }
  if (input.propuestas.length < 1 || input.propuestas.length > 500) {
    campoInvalido("El lote debe tener entre 1 y 500 propuestas.");
  }
  return {
    corridaId,
    propuestas: input.propuestas.map(validarPropuestaItem),
  };
}

export type PropuestaPatch = {
  estado?: EstadoPropuesta;
  resultado?: string | null;
  datosJson?: Record<string, unknown>;
  confianza?: number | null;
};

export function validarPropuestaPatch(input: unknown): PropuestaPatch {
  if (!esObjeto(input)) {
    campoInvalido("La solicitud debe ser un objeto JSON.");
  }
  const resultado: PropuestaPatch = {};
  if (input.estado !== undefined) {
    resultado.estado = validarEstadoPropuesta(input.estado);
  }
  if (input.resultado !== undefined) {
    resultado.resultado = leerTexto(
      input.resultado,
      "El resultado",
      4000,
      false,
    );
  }
  if (input.datosJson !== undefined) {
    resultado.datosJson = leerJsonObjeto(
      input.datosJson,
      "Los datos de la propuesta",
    );
  }
  if (input.confianza !== undefined) {
    resultado.confianza = leerConfianza(input.confianza);
  }
  return resultado;
}

export type FragmentoInput = {
  pagina: number | null;
  offsetInicio: number;
  offsetFin: number;
  hash: string | null;
  texto: string;
};

export function validarFragmentoItem(item: unknown): FragmentoInput {
  if (!esObjeto(item)) {
    campoInvalido("Cada fragmento debe ser un objeto JSON.");
  }
  const pagina =
    item.pagina === undefined || item.pagina === null
      ? null
      : leerEntero(item.pagina, "La página", 1, 1_000_000);
  const offsetInicio = leerEntero(
    item.offsetInicio,
    "El offset de inicio",
    0,
    100_000_000,
  );
  const offsetFin = leerEntero(
    item.offsetFin,
    "El offset de fin",
    0,
    100_000_000,
  );
  if (offsetFin < offsetInicio) {
    campoInvalido("El offset de fin no puede ser menor que el de inicio.");
  }
  const texto = leerTexto(item.texto, "El texto", 200_000, true) as string;
  const hash = leerTexto(item.hash, "El hash", 128, false);
  return { pagina, offsetInicio, offsetFin, hash, texto };
}

export type FragmentosInput = {
  documentoId: string;
  fragmentos: FragmentoInput[];
};

export function validarFragmentosInput(input: unknown): FragmentosInput {
  if (!esObjeto(input)) {
    campoInvalido("La solicitud debe ser un objeto JSON.");
  }
  const documentoId = validarUuid(input.documentoId, "El documento");
  if (!Array.isArray(input.fragmentos)) {
    campoInvalido("Los fragmentos deben ser una lista.");
  }
  if (input.fragmentos.length < 1 || input.fragmentos.length > 500) {
    campoInvalido("El lote debe tener entre 1 y 500 fragmentos.");
  }
  return {
    documentoId,
    fragmentos: input.fragmentos.map(validarFragmentoItem),
  };
}

export type AplicarInput = {
  ids?: string[];
  corridaId?: string;
};

export function validarAplicarInput(input: unknown): AplicarInput {
  if (!esObjeto(input)) {
    campoInvalido("La solicitud debe ser un objeto JSON.");
  }
  const resultado: AplicarInput = {};
  if (input.ids !== undefined) {
    if (!Array.isArray(input.ids)) {
      campoInvalido("Los ids deben ser una lista.");
    }
    if (input.ids.length < 1 || input.ids.length > 500) {
      campoInvalido("La lista de ids debe tener entre 1 y 500 elementos.");
    }
    resultado.ids = input.ids.map((id) => validarUuid(id, "El id"));
  }
  if (input.corridaId !== undefined && input.corridaId !== null) {
    resultado.corridaId = validarUuid(input.corridaId, "La corrida");
  }
  if (!resultado.ids && !resultado.corridaId) {
    campoInvalido("Debes indicar «ids» o «corridaId».");
  }
  return resultado;
}

export function validarBooleano(valor: unknown, etiqueta: string): boolean {
  return leerBooleano(valor, etiqueta);
}

export function validarFechaISO(valor: unknown, etiqueta: string): string | null {
  return leerFecha(valor, etiqueta);
}
