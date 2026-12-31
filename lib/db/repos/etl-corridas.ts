import type { PoolClient } from "pg";

import {
  ReglaEtlError,
  validarAplicarInput,
  validarCorridaInput,
  validarEstadoCorrida,
  validarEstadoPropuesta,
  validarPropuestaPatch,
  validarPropuestasInput,
  validarUuid,
  type EstadoCorrida,
  type EstadoPropuesta,
} from "../../etl/reglas.ts";
import { auditChange } from "../audit";
import { ApiError } from "../errors";
import { createActor } from "./actors";
import { createAlert } from "./alerts";
import { createCase, updateCase } from "./cases";
import { createCommitment } from "./commitments";
import { createHito } from "./commitments-hitos";
import { createDocument } from "./documents";
import { createCaseEvent } from "./events";
import { crearReunion, type ReunionEntrada } from "./resultados";

export type EtlCorrida = {
  id: string;
  punto: string;
  origen: string;
  estado: EstadoCorrida;
  propuestas: number;
  aceptadas: number;
  descartadas: number;
  operadorId: string | null;
  inicio: string;
  fin: string | null;
  error: string | null;
  payloadJson: Record<string, unknown>;
};

export type EtlPropuesta = {
  id: string;
  corridaId: string;
  punto: string;
  tablaDestino: string;
  datosJson: Record<string, unknown>;
  confianza: number | null;
  estado: EstadoPropuesta;
  resultado: string | null;
  resueltoPor: string | null;
  resueltoEn: string | null;
  createdAt: string;
};

type CorridaRow = {
  id: string;
  punto: string;
  origen: string;
  estado: EstadoCorrida;
  propuestas: number;
  aceptadas: number;
  descartadas: number;
  operador_id: string | null;
  inicio: Date | string;
  fin: Date | string | null;
  error: string | null;
  payload_json: unknown;
};

type PropuestaRow = {
  id: string;
  corrida_id: string;
  punto: string;
  tabla_destino: string;
  datos_json: unknown;
  confianza: string | number | null;
  estado: EstadoPropuesta;
  resultado: string | null;
  resuelto_por: string | null;
  resuelto_en: Date | string | null;
  created_at: Date | string;
};

const CORRIDA_SELECT = `
  id::text as id,
  punto,
  origen,
  estado,
  propuestas,
  aceptadas,
  descartadas,
  operador_id::text as operador_id,
  inicio,
  fin,
  error,
  payload_json
`;

const PROPUESTA_SELECT = `
  id::text as id,
  corrida_id::text as corrida_id,
  punto,
  tabla_destino,
  datos_json,
  confianza,
  estado,
  resultado,
  resuelto_por::text as resuelto_por,
  resuelto_en,
  created_at
`;

function aIso(valor: Date | string): string {
  return valor instanceof Date
    ? valor.toISOString()
    : new Date(valor).toISOString();
}

function aIsoOpcional(valor: Date | string | null): string | null {
  return valor === null ? null : aIso(valor);
}

function objetoJson(valor: unknown): Record<string, unknown> {
  return valor !== null && typeof valor === "object" && !Array.isArray(valor)
    ? (valor as Record<string, unknown>)
    : {};
}

function mapCorrida(row: CorridaRow): EtlCorrida {
  return {
    id: row.id,
    punto: row.punto,
    origen: row.origen,
    estado: row.estado,
    propuestas: Number(row.propuestas),
    aceptadas: Number(row.aceptadas),
    descartadas: Number(row.descartadas),
    operadorId: row.operador_id,
    inicio: aIso(row.inicio),
    fin: aIsoOpcional(row.fin),
    error: row.error,
    payloadJson: objetoJson(row.payload_json),
  };
}

function mapPropuesta(row: PropuestaRow): EtlPropuesta {
  const confianza =
    row.confianza === null || row.confianza === undefined
      ? null
      : Number(row.confianza);
  return {
    id: row.id,
    corridaId: row.corrida_id,
    punto: row.punto,
    tablaDestino: row.tabla_destino,
    datosJson: objetoJson(row.datos_json),
    confianza: confianza !== null && Number.isFinite(confianza) ? confianza : null,
    estado: row.estado,
    resultado: row.resultado,
    resueltoPor: row.resuelto_por,
    resueltoEn: aIsoOpcional(row.resuelto_en),
    createdAt: aIso(row.created_at),
  };
}

function convertirRegla(error: unknown): never {
  if (error instanceof ReglaEtlError) {
    throw new ApiError(error.status, error.message, error.code);
  }
  throw error;
}

/* ── Corridas ────────────────────────────────────────────────────────────── */

export type CorridasQuery = {
  punto?: string;
  estado?: string;
  page?: number;
  pageSize?: number;
};

export type CorridasResultado = {
  items: EtlCorrida[];
  total: number;
  page: number;
  pageSize: number;
};

export async function listarCorridas(
  client: PoolClient,
  query: CorridasQuery = {},
): Promise<CorridasResultado> {
  const page = Math.max(1, Math.trunc(query.page ?? 1));
  const pageSize = Math.min(100, Math.max(1, Math.trunc(query.pageSize ?? 25)));
  const punto = query.punto?.trim() || null;
  if (punto && punto.length > 80) {
    throw new ApiError(
      400,
      "El punto no puede superar 80 caracteres.",
      "PARAMETRO_INVALIDO",
    );
  }
  let estado: EstadoCorrida | null = null;
  if (query.estado) {
    try {
      estado = validarEstadoCorrida(query.estado);
    } catch (error) {
      convertirRegla(error);
    }
  }

  const result = await client.query<CorridaRow & { total: number }>(
    `select ${CORRIDA_SELECT},
            count(*) over()::int as total
       from core.etl_corrida
      where ($1::text is null or punto = $1)
        and ($2::text is null or estado = $2)
      order by inicio desc, id desc
      limit $3 offset $4`,
    [punto, estado, pageSize, (page - 1) * pageSize],
  );

  return {
    items: result.rows.map(mapCorrida),
    total: result.rows[0]?.total ?? 0,
    page,
    pageSize,
  };
}

export async function crearCorrida(
  client: PoolClient,
  session: { usuarioId: string; rolCodigo: string },
  input: unknown,
  opciones: { operadorId?: string | null; id?: string } = {},
): Promise<EtlCorrida> {
  let datos: ReturnType<typeof validarCorridaInput>;
  try {
    datos = validarCorridaInput(input, { parcial: false });
  } catch (error) {
    convertirRegla(error);
  }

  let id: string | null = null;
  if (opciones.id) {
    try {
      id = validarUuid(opciones.id, "La corrida");
    } catch (error) {
      convertirRegla(error);
    }
  }

  const operadorId =
    opciones.operadorId === undefined ? session.usuarioId : opciones.operadorId;

  const result = await client.query<CorridaRow>(
    `insert into core.etl_corrida
       (id, punto, origen, estado, operador_id, payload_json)
     values (coalesce($1::uuid, gen_random_uuid()), $2, $3, 'en_curso', $4::uuid, $5::jsonb)
     returning ${CORRIDA_SELECT}`,
    [
      id,
      datos.punto,
      datos.origen ?? "manual",
      operadorId,
      JSON.stringify(datos.payloadJson ?? {}),
    ],
  );
  const corrida = mapCorrida(result.rows[0]);
  await auditChange(client, {
    tabla: "core.etl_corrida",
    registroId: corrida.id,
    accion: "INSERT",
    usuarioId: session.usuarioId,
    rolCodigo: session.rolCodigo,
    antes: null,
    despues: corrida as unknown as Record<string, unknown>,
  });
  return corrida;
}

export async function actualizarCorrida(
  client: PoolClient,
  session: { usuarioId: string; rolCodigo: string },
  id: string,
  input: unknown,
): Promise<EtlCorrida> {
  let corridaId: string;
  try {
    corridaId = validarUuid(id, "El identificador");
  } catch (error) {
    convertirRegla(error);
  }

  const actual = await client.query<CorridaRow>(
    `select ${CORRIDA_SELECT} from core.etl_corrida where id = $1::uuid`,
    [corridaId],
  );
  if (!actual.rows[0]) {
    throw new ApiError(404, "La corrida no existe.", "CORRIDA_NO_ENCONTRADA");
  }

  let datos: ReturnType<typeof validarCorridaInput>;
  try {
    datos = validarCorridaInput(input, { parcial: true });
  } catch (error) {
    convertirRegla(error);
  }

  const sets: string[] = [];
  const params: unknown[] = [];
  const add = (columna: string, valor: unknown, cast?: string) => {
    params.push(valor);
    sets.push(`${columna} = $${params.length}${cast ? `::${cast}` : ""}`);
  };
  if (datos.estado !== undefined) add("estado", datos.estado);
  if (datos.propuestas !== undefined) add("propuestas", datos.propuestas);
  if (datos.aceptadas !== undefined) add("aceptadas", datos.aceptadas);
  if (datos.descartadas !== undefined) add("descartadas", datos.descartadas);
  if (datos.fin !== undefined) add("fin", datos.fin, "timestamptz");
  if (datos.error !== undefined) add("error", datos.error);
  if (datos.payloadJson !== undefined) {
    add("payload_json", JSON.stringify(datos.payloadJson), "jsonb");
  }
  if (
    datos.estado !== undefined &&
    datos.estado !== "en_curso" &&
    datos.fin === undefined
  ) {
    sets.push("fin = now()");
  }
  if (sets.length === 0) {
    throw new ApiError(
      422,
      "No se indicaron campos para actualizar.",
      "SIN_CAMBIOS",
    );
  }
  params.push(corridaId);

  const result = await client.query<CorridaRow>(
    `update core.etl_corrida
        set ${sets.join(", ")}
      where id = $${params.length}::uuid
      returning ${CORRIDA_SELECT}`,
    params,
  );
  if (!result.rows[0]) {
    throw new ApiError(404, "La corrida no existe.", "CORRIDA_NO_ENCONTRADA");
  }
  const corrida = mapCorrida(result.rows[0]);
  await auditChange(client, {
    tabla: "core.etl_corrida",
    registroId: corrida.id,
    accion: "UPDATE",
    usuarioId: session.usuarioId,
    rolCodigo: session.rolCodigo,
    antes: mapCorrida(actual.rows[0]) as unknown as Record<string, unknown>,
    despues: corrida as unknown as Record<string, unknown>,
  });
  return corrida;
}

/* ── Propuestas ──────────────────────────────────────────────────────────── */

export type PropuestasQuery = {
  corridaId?: string;
  /** Punto de la corrida (`whatsapp`, `normativas`, …). */
  corridaPunto?: string;
  estado?: string;
  punto?: string;
  page?: number;
  pageSize?: number;
};

export type PropuestasResultado = {
  items: EtlPropuesta[];
  total: number;
  page: number;
  pageSize: number;
};

export async function listarPropuestas(
  client: PoolClient,
  query: PropuestasQuery = {},
): Promise<PropuestasResultado> {
  const page = Math.max(1, Math.trunc(query.page ?? 1));
  const pageSize = Math.min(100, Math.max(1, Math.trunc(query.pageSize ?? 25)));
  let corridaId: string | null = null;
  if (query.corridaId) {
    try {
      corridaId = validarUuid(query.corridaId, "La corrida");
    } catch (error) {
      convertirRegla(error);
    }
  }
  let estado: EstadoPropuesta | null = null;
  if (query.estado) {
    try {
      estado = validarEstadoPropuesta(query.estado);
    } catch (error) {
      convertirRegla(error);
    }
  }
  const punto = query.punto?.trim() || null;
  if (punto && punto.length > 80) {
    throw new ApiError(
      400,
      "El punto no puede superar 80 caracteres.",
      "PARAMETRO_INVALIDO",
    );
  }
  const corridaPunto = query.corridaPunto?.trim() || null;
  if (corridaPunto && corridaPunto.length > 80) {
    throw new ApiError(
      400,
      "El punto de la corrida no puede superar 80 caracteres.",
      "PARAMETRO_INVALIDO",
    );
  }

  const result = await client.query<PropuestaRow & { total: number }>(
    `select ${PROPUESTA_SELECT},
            count(*) over()::int as total
       from core.etl_propuesta
      where ($1::uuid is null or corrida_id = $1::uuid)
        and ($2::text is null or estado = $2)
        and ($3::text is null or punto = $3)
        and ($4::text is null or corrida_id in (
              select id from core.etl_corrida where punto = $4
            ))
      order by created_at desc, id desc
      limit $5 offset $6`,
    [corridaId, estado, punto, corridaPunto, pageSize, (page - 1) * pageSize],
  );

  return {
    items: result.rows.map(mapPropuesta),
    total: result.rows[0]?.total ?? 0,
    page,
    pageSize,
  };
}

export async function crearPropuestas(
  client: PoolClient,
  _session: { usuarioId: string; rolCodigo: string },
  input: unknown,
): Promise<EtlPropuesta[]> {
  let datos: ReturnType<typeof validarPropuestasInput>;
  try {
    datos = validarPropuestasInput(input);
  } catch (error) {
    convertirRegla(error);
  }

  const existe = await client.query(
    `select 1 from core.etl_corrida where id = $1::uuid`,
    [datos.corridaId],
  );
  if ((existe.rowCount ?? 0) === 0) {
    throw new ApiError(
      404,
      "La corrida indicada no existe.",
      "CORRIDA_NO_ENCONTRADA",
    );
  }

  const params: unknown[] = [];
  const filas: string[] = [];
  for (const propuesta of datos.propuestas) {
    const base = params.length;
    filas.push(
      `($${base + 1}::uuid, $${base + 2}, $${base + 3}, $${base + 4}::jsonb, ` +
        `$${base + 5}, 'pendiente')`,
    );
    params.push(
      datos.corridaId,
      propuesta.punto,
      propuesta.tablaDestino,
      JSON.stringify(propuesta.datosJson),
      propuesta.confianza,
    );
  }

  const result = await client.query<PropuestaRow>(
    `insert into core.etl_propuesta
       (corrida_id, punto, tabla_destino, datos_json, confianza, estado)
     values ${filas.join(", ")}
     returning ${PROPUESTA_SELECT}`,
    params,
  );

  await client.query(
    `update core.etl_corrida
        set propuestas = (select count(*)::int
                            from core.etl_propuesta
                           where corrida_id = $1::uuid)
      where id = $1::uuid`,
    [datos.corridaId],
  );

  return result.rows.map(mapPropuesta);
}

async function leerPropuesta(
  client: PoolClient,
  id: string,
): Promise<PropuestaRow | null> {
  const result = await client.query<PropuestaRow>(
    `select ${PROPUESTA_SELECT} from core.etl_propuesta where id = $1::uuid`,
    [id],
  );
  return result.rows[0] ?? null;
}

/** Lee una propuesta por id; `null` si no existe. */
export async function obtenerPropuesta(
  client: PoolClient,
  id: string,
): Promise<EtlPropuesta | null> {
  let propuestaId: string;
  try {
    propuestaId = validarUuid(id, "La propuesta");
  } catch (error) {
    convertirRegla(error);
  }
  const row = await leerPropuesta(client, propuestaId);
  return row ? mapPropuesta(row) : null;
}

async function actualizarPropuestaRow(
  client: PoolClient,
  session: { usuarioId: string; rolCodigo: string },
  actual: PropuestaRow,
  cambios: {
    estado?: EstadoPropuesta;
    resultado?: string | null;
    datosJson?: Record<string, unknown>;
    confianza?: number | null;
  },
): Promise<EtlPropuesta> {
  const sets: string[] = [];
  const params: unknown[] = [];
  const add = (columna: string, valor: unknown, cast?: string) => {
    params.push(valor);
    sets.push(`${columna} = $${params.length}${cast ? `::${cast}` : ""}`);
  };
  if (cambios.estado !== undefined) {
    add("estado", cambios.estado);
    if (cambios.estado === "pendiente") {
      sets.push("resuelto_por = null", "resuelto_en = null");
    } else {
      add("resuelto_por", session.usuarioId, "uuid");
      sets.push("resuelto_en = now()");
    }
  }
  if (cambios.resultado !== undefined) add("resultado", cambios.resultado);
  if (cambios.datosJson !== undefined) {
    add("datos_json", JSON.stringify(cambios.datosJson), "jsonb");
  }
  if (cambios.confianza !== undefined) add("confianza", cambios.confianza);

  if (sets.length === 0) {
    throw new ApiError(
      422,
      "No se indicaron campos para actualizar.",
      "SIN_CAMBIOS",
    );
  }
  params.push(actual.id);

  const result = await client.query<PropuestaRow>(
    `update core.etl_propuesta
        set ${sets.join(", ")}
      where id = $${params.length}::uuid
      returning ${PROPUESTA_SELECT}`,
    params,
  );
  const propuesta = mapPropuesta(result.rows[0]);
  await auditChange(client, {
    tabla: "core.etl_propuesta",
    registroId: propuesta.id,
    accion: "UPDATE",
    usuarioId: session.usuarioId,
    rolCodigo: session.rolCodigo,
    antes: mapPropuesta(actual) as unknown as Record<string, unknown>,
    despues: propuesta as unknown as Record<string, unknown>,
  });
  return propuesta;
}

export async function actualizarPropuesta(
  client: PoolClient,
  session: { usuarioId: string; rolCodigo: string },
  id: string,
  input: unknown,
): Promise<EtlPropuesta> {
  let propuestaId: string;
  try {
    propuestaId = validarUuid(id, "El identificador");
  } catch (error) {
    convertirRegla(error);
  }

  const actual = await leerPropuesta(client, propuestaId);
  if (!actual) {
    throw new ApiError(
      404,
      "La propuesta no existe.",
      "PROPUESTA_NO_ENCONTRADA",
    );
  }

  let cambios: ReturnType<typeof validarPropuestaPatch>;
  try {
    cambios = validarPropuestaPatch(input);
  } catch (error) {
    convertirRegla(error);
  }

  const propuesta = await actualizarPropuestaRow(
    client,
    session,
    actual,
    cambios,
  );
  await recalcularContadoresCorrida(client, propuesta.corridaId);
  return propuesta;
}

/** Elimina una propuesta y recalcula los contadores de su corrida. */
export async function eliminarPropuesta(
  client: PoolClient,
  session: { usuarioId: string; rolCodigo: string },
  id: string,
): Promise<void> {
  let propuestaId: string;
  try {
    propuestaId = validarUuid(id, "El identificador");
  } catch (error) {
    convertirRegla(error);
  }

  const actual = await leerPropuesta(client, propuestaId);
  if (!actual) {
    throw new ApiError(
      404,
      "La propuesta no existe.",
      "PROPUESTA_NO_ENCONTRADA",
    );
  }

  await client.query(`delete from core.etl_propuesta where id = $1::uuid`, [
    propuestaId,
  ]);
  await auditChange(client, {
    tabla: "core.etl_propuesta",
    registroId: propuestaId,
    accion: "DELETE",
    usuarioId: session.usuarioId,
    rolCodigo: session.rolCodigo,
    antes: mapPropuesta(actual) as unknown as Record<string, unknown>,
    despues: null,
  });
  await recalcularContadoresCorrida(client, actual.corrida_id);
}

/** Elimina una corrida y, por cascada, sus propuestas. */
export async function eliminarCorrida(
  client: PoolClient,
  session: { usuarioId: string; rolCodigo: string },
  id: string,
): Promise<void> {
  let corridaId: string;
  try {
    corridaId = validarUuid(id, "El identificador");
  } catch (error) {
    convertirRegla(error);
  }

  const actual = await client.query<CorridaRow>(
    `select ${CORRIDA_SELECT} from core.etl_corrida where id = $1::uuid`,
    [corridaId],
  );
  if (!actual.rows[0]) {
    throw new ApiError(404, "La corrida no existe.", "CORRIDA_NO_ENCONTRADA");
  }

  await client.query(`delete from core.etl_corrida where id = $1::uuid`, [
    corridaId,
  ]);
  await auditChange(client, {
    tabla: "core.etl_corrida",
    registroId: corridaId,
    accion: "DELETE",
    usuarioId: session.usuarioId,
    rolCodigo: session.rolCodigo,
    antes: mapCorrida(actual.rows[0]) as unknown as Record<string, unknown>,
    despues: null,
  });
}

/** Lee una corrida por id; `null` si no existe. */
export async function obtenerCorrida(
  client: PoolClient,
  id: string,
): Promise<EtlCorrida | null> {
  let corridaId: string;
  try {
    corridaId = validarUuid(id, "El identificador");
  } catch (error) {
    convertirRegla(error);
  }
  const result = await client.query<CorridaRow>(
    `select ${CORRIDA_SELECT} from core.etl_corrida where id = $1::uuid`,
    [corridaId],
  );
  return result.rows[0] ? mapCorrida(result.rows[0]) : null;
}

/**
 * Marca una corrida en curso como cancelada. Es idempotente: si ya no está en
 * curso devuelve el estado actual. El proceso de extracción consulta este
 * estado entre grupos y lotes para detenerse.
 */
export async function cancelarCorrida(
  client: PoolClient,
  session: { usuarioId: string; rolCodigo: string },
  id: string,
): Promise<EtlCorrida> {
  let corridaId: string;
  try {
    corridaId = validarUuid(id, "El identificador");
  } catch (error) {
    convertirRegla(error);
  }
  const actual = await client.query<CorridaRow>(
    `select ${CORRIDA_SELECT} from core.etl_corrida where id = $1::uuid`,
    [corridaId],
  );
  if (!actual.rows[0]) {
    throw new ApiError(404, "La corrida no existe.", "CORRIDA_NO_ENCONTRADA");
  }
  const previa = mapCorrida(actual.rows[0]);
  if (previa.estado !== "en_curso") return previa;

  const result = await client.query<CorridaRow>(
    `update core.etl_corrida
        set estado = 'cancelada',
            fin = coalesce(fin, now()),
            error = coalesce(error, 'Cancelada por el usuario.')
      where id = $1::uuid
      returning ${CORRIDA_SELECT}`,
    [corridaId],
  );
  const corrida = mapCorrida(result.rows[0]);
  await auditChange(client, {
    tabla: "core.etl_corrida",
    registroId: corridaId,
    accion: "UPDATE",
    usuarioId: session.usuarioId,
    rolCodigo: session.rolCodigo,
    antes: previa as unknown as Record<string, unknown>,
    despues: corrida as unknown as Record<string, unknown>,
  });
  return corrida;
}

/** Actualiza el progreso visible de una corrida (`payload_json.progreso`). */
export async function actualizarProgresoCorrida(
  client: PoolClient,
  id: string,
  progreso: Record<string, unknown>,
): Promise<void> {
  await client.query(
    `update core.etl_corrida
        set payload_json = jsonb_set(
              coalesce(payload_json, '{}'::jsonb),
              '{progreso}',
              $2::jsonb,
              true
            )
      where id = $1::uuid`,
    [id, JSON.stringify(progreso)],
  );
}

async function recalcularContadoresCorrida(
  client: PoolClient,
  corridaId: string,
): Promise<void> {
  await client.query(
    `update core.etl_corrida c
        set propuestas = agg.total,
            aceptadas = agg.aceptadas,
            descartadas = agg.descartadas
       from (
         select count(*)::int as total,
                count(*) filter (where estado in ('aceptada', 'aplicada'))::int as aceptadas,
                count(*) filter (where estado = 'descartada')::int as descartadas
           from core.etl_propuesta
          where corrida_id = $1::uuid
       ) agg
      where c.id = $1::uuid`,
    [corridaId],
  );
}

/* ── Aplicación de propuestas ────────────────────────────────────────────── */

export type ResultadoAplicacionPropuesta = {
  id: string;
  punto: string;
  tablaDestino: string;
  ok: boolean;
  estado: EstadoPropuesta;
  codigo: string | null;
  resultado: string;
  registroId: string | null;
};

export type AplicarPropuestasResultado = {
  aplicadas: number;
  errores: number;
  resultados: ResultadoAplicacionPropuesta[];
  corridaId: string | null;
};

function textoOpcional(
  datos: Record<string, unknown>,
  claves: readonly string[],
): string | null {
  for (const clave of claves) {
    const valor = datos[clave];
    if (typeof valor === "string" && valor.trim()) return valor.trim();
  }
  return null;
}

type ResultadoAplicacion = {
  tabla: string;
  registroId: string | null;
  resumen: string;
};

async function aplicarPropuesta(
  client: PoolClient,
  session: { usuarioId: string; rolCodigo: string },
  propuesta: EtlPropuesta,
): Promise<ResultadoAplicacion> {
  const datos = propuesta.datosJson;
  switch (propuesta.punto) {
    case "cronologia": {
      const casoCode = textoOpcional(datos, [
        "casoCode",
        "caso",
        "caso_codigo",
      ]);
      if (!casoCode) {
        throw new ApiError(
          422,
          "El punto «cronologia» requiere «casoCode» en datosJson.",
          "CASO_REQUERIDO",
        );
      }
      const item = await createCaseEvent(client, session, casoCode, datos);
      return {
        tabla: "core.caso_cronologia",
        registroId: item.id,
        resumen: `Evento creado en core.caso_cronologia (${item.id}).`,
      };
    }
    case "riesgo": {
      const casoCode = textoOpcional(datos, [
        "casoCode",
        "caso",
        "caso_codigo",
      ]);
      if (casoCode) {
        const res = await updateCase(client, session, casoCode, datos);
        return {
          tabla: "core.casos",
          registroId: res.case.id,
          resumen: `Caso actualizado (${res.case.code}).`,
        };
      }
      const res = await createCase(client, session, datos);
      return {
        tabla: "core.casos",
        registroId: res.case.id,
        resumen: `Caso creado (${res.case.code}).`,
      };
    }
    case "documento": {
      const res = await createDocument(client, session, datos);
      const id = res.document?.id ?? null;
      return {
        tabla: "core.documentos",
        registroId: id,
        resumen: `Documento creado${id ? ` (${id})` : ""}.`,
      };
    }
    case "alerta": {
      // Aceptar una propuesta de alerta equivale a aprobarla: se registra en el
      // paso de aprobación definitiva (3) salvo que el borrador indique otro.
      const res = await createAlert(client, session, {
        ...datos,
        pasoActual: datos.pasoActual ?? 3,
      });
      return {
        tabla: "core.alertas_tempranas",
        registroId: res.alert.id,
        resumen: `Alerta creada y aprobada (${res.alert.codigo}).`,
      };
    }
    case "acta": {
      const reunion = await crearReunion(
        client,
        session,
        datos as unknown as ReunionEntrada,
      );
      let compromisos = 0;
      if (Array.isArray(datos.compromisos)) {
        for (const item of datos.compromisos) {
          if (!item || typeof item !== "object" || Array.isArray(item)) continue;
          await createCommitment(client, session, {
            ...(item as Record<string, unknown>),
            reunionId: reunion.id,
          });
          compromisos += 1;
        }
      }
      return {
        tabla: "core.reuniones_dialogo",
        registroId: reunion.id,
        resumen:
          `Reunión creada (${reunion.codigo ?? reunion.id})` +
          (compromisos ? `; ${compromisos} compromiso(s).` : "."),
      };
    }
    case "compromiso": {
      const res = await createCommitment(client, session, datos);
      const id = res.commitment.id;
      let hitos = 0;
      if (Array.isArray(datos.hitos)) {
        for (const hito of datos.hitos) {
          if (!hito || typeof hito !== "object" || Array.isArray(hito)) continue;
          await createHito(client, session, id, hito);
          hitos += 1;
        }
      }
      return {
        tabla: "core.compromisos",
        registroId: id,
        resumen:
          `Compromiso creado (${res.commitment.codigo})` +
          (hitos ? `; ${hitos} hito(s).` : "."),
      };
    }
    case "actor": {
      const res = await createActor(client, session, datos);
      return {
        tabla: "core.actores",
        registroId: res.id,
        resumen: `Actor creado (${res.nombre}).`,
      };
    }
    case "matriz": {
      const lista = Array.isArray(datos.compromisos)
        ? datos.compromisos
        : datos.compromiso
          ? [datos.compromiso]
          : null;
      if (!lista) {
        throw new ApiError(
          422,
          "El punto «matriz» requiere «compromisos» o «compromiso» en datosJson.",
          "NO_IMPLEMENTADO",
        );
      }
      const ids: string[] = [];
      for (const item of lista) {
        if (!item || typeof item !== "object" || Array.isArray(item)) continue;
        const registro = item as Record<string, unknown>;
        const cuerpo =
          registro.compromiso &&
          typeof registro.compromiso === "object" &&
          !Array.isArray(registro.compromiso)
            ? (registro.compromiso as Record<string, unknown>)
            : registro;
        const res = await createCommitment(client, session, cuerpo);
        ids.push(res.commitment.id);
        if (Array.isArray(registro.hitos)) {
          for (const hito of registro.hitos) {
            if (!hito || typeof hito !== "object" || Array.isArray(hito)) continue;
            await createHito(client, session, res.commitment.id, hito);
          }
        }
      }
      return {
        tabla: "core.compromisos",
        registroId: ids[0] ?? null,
        resumen: `Matriz aplicada: ${ids.length} compromiso(s).`,
      };
    }
    case "fragmento":
      throw new ApiError(
        501,
        "El punto «fragmento» está bloqueado: la aplicación automática de fragmentos no está implementada.",
        "NO_IMPLEMENTADO",
      );
    case "plantilla":
      throw new ApiError(
        501,
        "El punto «plantilla» está bloqueado: la aplicación automática de plantillas no está implementada.",
        "NO_IMPLEMENTADO",
      );
    default:
      throw new ApiError(
        501,
        `El punto «${propuesta.punto}» no tiene aplicación automática implementada.`,
        "NO_IMPLEMENTADO",
      );
  }
}

export async function aplicarPropuestas(
  client: PoolClient,
  session: { usuarioId: string; rolCodigo: string },
  input: unknown,
): Promise<AplicarPropuestasResultado> {
  let datos: ReturnType<typeof validarAplicarInput>;
  try {
    datos = validarAplicarInput(input);
  } catch (error) {
    convertirRegla(error);
  }

  let rows: PropuestaRow[];
  if (datos.ids && datos.ids.length > 0) {
    const result = await client.query<PropuestaRow>(
      `select ${PROPUESTA_SELECT}
         from core.etl_propuesta
        where id = any($1::uuid[])
        order by created_at asc, id asc`,
      [datos.ids],
    );
    rows = result.rows;
  } else {
    const result = await client.query<PropuestaRow>(
      `select ${PROPUESTA_SELECT}
         from core.etl_propuesta
        where corrida_id = $1::uuid
          and estado = 'aceptada'
        order by created_at asc, id asc`,
      [datos.corridaId],
    );
    rows = result.rows;
  }

  const resultados: ResultadoAplicacionPropuesta[] = [];
  const corridasAfectadas = new Set<string>();

  for (const row of rows) {
    const propuesta = mapPropuesta(row);
    corridasAfectadas.add(propuesta.corridaId);

    // Con `ids` explícitos la selección del usuario equivale a aceptarla: se
    // aplican también las propuestas en `pendiente`. Sin `ids` (por corrida)
    // sólo se aplican las que ya están en `aceptada`.
    const seleccionExplicita = Boolean(datos.ids && datos.ids.length > 0);
    const aplicable =
      propuesta.estado === "aceptada" ||
      (seleccionExplicita && propuesta.estado === "pendiente");
    if (!aplicable) {
      resultados.push({
        id: propuesta.id,
        punto: propuesta.punto,
        tablaDestino: propuesta.tablaDestino,
        ok: false,
        estado: propuesta.estado,
        codigo: "NO_ACEPTADA",
        resultado: "La propuesta no está aceptada; no se aplicó.",
        registroId: null,
      });
      continue;
    }

    await client.query("savepoint sp_etl_propuesta");
    try {
      const aplicado = await aplicarPropuesta(client, session, propuesta);
      await client.query("release savepoint sp_etl_propuesta");

      const actualizada = await actualizarPropuestaRow(client, session, row, {
        estado: "aplicada",
        resultado: aplicado.resumen,
      });
      resultados.push({
        id: propuesta.id,
        punto: propuesta.punto,
        tablaDestino: aplicado.tabla,
        ok: true,
        estado: actualizada.estado,
        codigo: null,
        resultado: aplicado.resumen,
        registroId: aplicado.registroId,
      });
    } catch (error) {
      await client.query("rollback to savepoint sp_etl_propuesta");
      const mensaje =
        error instanceof ApiError
          ? error.message
          : error instanceof Error
            ? error.message
            : "No se pudo aplicar la propuesta.";
      const actualizada = await actualizarPropuestaRow(client, session, row, {
        estado: "error",
        resultado: mensaje,
      });
      resultados.push({
        id: propuesta.id,
        punto: propuesta.punto,
        tablaDestino: propuesta.tablaDestino,
        ok: false,
        estado: actualizada.estado,
        codigo: error instanceof ApiError ? (error.code ?? null) : null,
        resultado: mensaje,
        registroId: null,
      });
    }
  }

  for (const corridaId of corridasAfectadas) {
    await recalcularContadoresCorrida(client, corridaId);
  }

  if (datos.corridaId) {
    const conteo = await client.query<{
      pendientes: number;
      errores: number;
    }>(
      `select count(*) filter (where estado in ('pendiente', 'aceptada'))::int as pendientes,
              count(*) filter (where estado = 'error')::int as errores
         from core.etl_propuesta
        where corrida_id = $1::uuid`,
      [datos.corridaId],
    );
    const pendientes = conteo.rows[0]?.pendientes ?? 0;
    const errores = conteo.rows[0]?.errores ?? 0;
    if (pendientes === 0) {
      if (errores > 0) {
        await client.query(
          `update core.etl_corrida
              set estado = 'fallida',
                  fin = coalesce(fin, now()),
                  error = $2
            where id = $1::uuid`,
          [datos.corridaId, `${errores} propuesta(s) con error.`],
        );
      } else {
        await client.query(
          `update core.etl_corrida
              set estado = 'completada',
                  fin = coalesce(fin, now()),
                  error = null
            where id = $1::uuid`,
          [datos.corridaId],
        );
      }
    }
  }

  const aplicadas = resultados.filter((item) => item.ok).length;
  return {
    aplicadas,
    errores: resultados.length - aplicadas,
    resultados,
    corridaId: datos.corridaId ?? null,
  };
}
