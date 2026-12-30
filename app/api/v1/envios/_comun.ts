import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";

import type { SessionPayload } from "@/lib/db/auth";
import { ApiError } from "@/lib/db/errors";
import { requireSession } from "@/lib/db/http";

/**
 * Utilidades compartidas por las rutas de envíos y comunicaciones (PAN-09).
 *
 * La tabla `core.envios_comunicacion` no tiene RLS propia, así que la
 * autorización se replica aquí: los roles internos leen y los perfiles con
 * escritura registran. El remitente y su rol salen de la sesión firmada, nunca
 * del cuerpo de la petición.
 */

export const ROLES_LEEN_ENVIOS = new Set([
  "administrador",
  "direccion_oaipcs",
  "alta_direccion",
  "sectorista",
  "consulta_lectura",
  "auditor",
  "analista_cualitativo",
  "curador_politica",
  "servicio_agente",
]);

export const ROLES_ESCRIBEN_ENVIOS = new Set([
  "administrador",
  "direccion_oaipcs",
  "sectorista",
  "servicio_agente",
  "analista_cualitativo",
  "curador_politica",
]);

export const CANALES = ["Correo", "WhatsApp", "Otro"] as const;
export type CanalEnvio = (typeof CANALES)[number];

export const ESTADOS_ENTREGA = [
  "enviado",
  "entregado",
  "leido",
  "fallido",
  "sin_confirmar",
] as const;
export type EstadoEntrega = (typeof ESTADOS_ENTREGA)[number];

export function sesionLecturaEnvios(request: Request): SessionPayload {
  const session = requireSession(request);
  if (!ROLES_LEEN_ENVIOS.has(session.rol)) {
    throw new ApiError(
      403,
      "Su rol no tiene acceso al registro de envíos.",
      "FORBIDDEN",
    );
  }
  return session;
}

export function sesionEscrituraEnvios(request: Request): SessionPayload {
  const session = requireSession(request);
  if (!ROLES_ESCRIBEN_ENVIOS.has(session.rol)) {
    throw new ApiError(
      403,
      "Su rol no puede registrar envíos.",
      "FORBIDDEN",
    );
  }
  return session;
}

export async function leerCuerpo(
  request: Request,
): Promise<Record<string, unknown>> {
  let parsed: unknown;
  try {
    parsed = await request.json();
  } catch {
    throw new ApiError(400, "Solicitud inválida.", "INVALID_BODY");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new ApiError(400, "Solicitud inválida.", "INVALID_BODY");
  }
  return parsed as Record<string, unknown>;
}

function valorDe(
  body: Record<string, unknown>,
  claves: readonly string[],
): unknown {
  for (const clave of claves) {
    if (clave in body) return body[clave];
  }
  return undefined;
}

export function textoOpcional(
  body: Record<string, unknown>,
  claves: readonly string[],
  maximo: number,
  etiqueta: string,
): string | null {
  const valor = valorDe(body, claves);
  if (valor === undefined || valor === null) return null;
  if (typeof valor !== "string") {
    throw new ApiError(422, `${etiqueta} debe ser texto.`, "INVALID_INPUT");
  }
  const limpio = valor.trim();
  if (!limpio) return null;
  if (limpio.length > maximo) {
    throw new ApiError(
      422,
      `${etiqueta} no puede superar ${maximo} caracteres.`,
      "INVALID_INPUT",
    );
  }
  return limpio;
}

export function textoRequerido(
  body: Record<string, unknown>,
  claves: readonly string[],
  maximo: number,
  etiqueta: string,
): string {
  const valor = textoOpcional(body, claves, maximo, etiqueta);
  if (!valor) {
    throw new ApiError(422, `${etiqueta} es obligatorio.`, "INVALID_INPUT");
  }
  return valor;
}

export function normalizarCanal(valor: unknown): CanalEnvio {
  if (typeof valor !== "string" || !valor.trim()) {
    throw new ApiError(422, "El canal es obligatorio.", "INVALID_INPUT");
  }
  const limpio = valor.trim().toLowerCase();
  const canal = CANALES.find((opcion) => opcion.toLowerCase() === limpio);
  if (!canal) {
    throw new ApiError(
      422,
      "El canal debe ser Correo, WhatsApp u Otro.",
      "INVALID_INPUT",
    );
  }
  return canal;
}

export function normalizarEstado(valor: unknown): EstadoEntrega | null {
  if (valor === undefined || valor === null) return null;
  if (typeof valor !== "string") {
    throw new ApiError(
      422,
      "El estado de entrega debe ser texto.",
      "INVALID_INPUT",
    );
  }
  const limpio = valor.trim().toLowerCase();
  if (!limpio) return null;
  const estado = ESTADOS_ENTREGA.find((opcion) => opcion === limpio);
  if (!estado) {
    throw new ApiError(
      422,
      "El estado de entrega no es válido.",
      "INVALID_INPUT",
    );
  }
  return estado;
}

export function fechaIsoOpcional(
  body: Record<string, unknown>,
  claves: readonly string[],
): string | null {
  const valor = valorDe(body, claves);
  if (valor === undefined || valor === null) return null;
  if (typeof valor !== "string" || !valor.trim()) return null;
  const instante = new Date(valor.trim());
  if (Number.isNaN(instante.getTime())) {
    throw new ApiError(
      422,
      "La fecha de envío no es válida.",
      "INVALID_INPUT",
    );
  }
  return instante.toISOString();
}

export function numeroOpcional(
  body: Record<string, unknown>,
  claves: readonly string[],
  etiqueta: string,
): number | null {
  const valor = valorDe(body, claves);
  if (valor === undefined || valor === null || valor === "") return null;
  const numero =
    typeof valor === "number"
      ? valor
      : typeof valor === "string" && valor.trim()
        ? Number(valor)
        : Number.NaN;
  if (!Number.isFinite(numero) || numero < 0) {
    throw new ApiError(
      422,
      `${etiqueta} debe ser un número no negativo.`,
      "INVALID_INPUT",
    );
  }
  return numero;
}

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function esUuid(valor: string): boolean {
  return UUID.test(valor);
}

export function uuidFiltro(
  valor: string | null,
  etiqueta: string,
): string | null {
  if (!valor) return null;
  const limpio = valor.trim();
  if (!limpio) return null;
  if (!UUID.test(limpio)) {
    throw new ApiError(
      422,
      `${etiqueta} no es un identificador válido.`,
      "FILTRO_INVALIDO",
    );
  }
  return limpio;
}

export function fechaDia(
  valor: string | null,
  etiqueta: string,
): string | null {
  if (!valor) return null;
  const limpio = valor.trim();
  if (!limpio) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(limpio)) {
    throw new ApiError(
      422,
      `${etiqueta} debe tener el formato AAAA-MM-DD.`,
      "FILTRO_INVALIDO",
    );
  }
  const [anio, mes, dia] = limpio.split("-").map(Number);
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  if (
    fecha.getUTCFullYear() !== anio ||
    fecha.getUTCMonth() !== mes - 1 ||
    fecha.getUTCDate() !== dia
  ) {
    throw new ApiError(
      422,
      `${etiqueta} no es una fecha válida.`,
      "FILTRO_INVALIDO",
    );
  }
  return limpio;
}

export function generarCodigo(): string {
  const anio = new Date().getFullYear();
  return `ENV-${anio}-${randomUUID().slice(0, 8).toUpperCase()}`;
}

/**
 * Resuelve la referencia de entidad a su uuid. Acepta un uuid directo o el
 * código legible de la entidad (`AT-…`, `CS-…`, `MD-…`, etc.).
 */
export async function resolverEntidadId(
  client: PoolClient,
  entidadTipo: string | null,
  referencia: string,
): Promise<string> {
  if (esUuid(referencia)) return referencia;

  const consultas: Record<string, string> = {
    alerta: "select id::text as id from core.alertas_tempranas where codigo_alerta = $1 limit 1",
    caso: "select id::text as id from core.casos where codigo_caso = $1 limit 1",
    compromiso:
      "select id::text as id from core.compromisos where codigo_compromiso = $1 limit 1",
    documento: "select id::text as id from core.documentos where codigo = $1 limit 1",
    demanda: "select id::text as id from core.demandas where codigo_legado = $1 limit 1",
    reunion:
      "select id::text as id from core.reuniones_dialogo where codigo_reunion = $1 limit 1",
    mesa: "select id::text as id from core.mesas_dialogo where codigo = $1 limit 1",
  };

  const sql = entidadTipo ? consultas[entidadTipo] : undefined;
  if (!sql) {
    throw new ApiError(
      422,
      "Indique un tipo de entidad válido para resolver la referencia.",
      "INVALID_INPUT",
    );
  }

  const result = await client.query<{ id: string }>(sql, [referencia]);
  const id = result.rows[0]?.id;
  if (!id) {
    throw new ApiError(
      404,
      `No se encontró ${entidadTipo} con la referencia «${referencia}».`,
      "NOT_FOUND",
    );
  }
  return id;
}

/** Acumula condiciones parametrizadas sin interpolar valores en el SQL. */
export class FiltroSql {
  private readonly condiciones: string[] = [];
  private readonly valores: unknown[] = [];

  agregar(plantilla: string, valor: unknown): void {
    this.valores.push(valor);
    this.condiciones.push(
      plantilla.replaceAll("$?", `$${this.valores.length}`),
    );
  }

  agregarBusqueda(columnas: readonly string[], valor: string): void {
    this.valores.push(`%${valor}%`);
    const parametro = `$${this.valores.length}`;
    const partes = columnas.map(
      (columna) => `coalesce(${columna}::text, '') ilike ${parametro}`,
    );
    this.condiciones.push(`(${partes.join(" or ")})`);
  }

  get where(): string {
    return this.condiciones.length
      ? `where ${this.condiciones.join(" and ")}`
      : "";
  }

  get parametros(): readonly unknown[] {
    return this.valores;
  }
}
