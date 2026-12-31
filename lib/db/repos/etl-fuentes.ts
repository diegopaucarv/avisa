import type { PoolClient } from "pg";

import {
  ReglaEtlError,
  validarEstadoFuente,
  validarFuenteInput,
  validarTipoFuente,
  validarUuid,
  type EstadoFuente,
  type TipoFuente,
} from "../../etl/reglas.ts";
import { auditChange } from "../audit";
import { ApiError } from "../errors";

export type FuenteAutorizada = {
  id: string;
  origen: string;
  tipo: TipoFuente;
  formatos: string[];
  estado: EstadoFuente;
  autorizadaPor: string | null;
  autorizadaEn: string;
  ultimaEjecucion: string | null;
  createdAt: string;
  updatedAt: string;
};

type FuenteRow = {
  id: string;
  origen: string;
  tipo: TipoFuente;
  formatos: unknown;
  estado: EstadoFuente;
  autorizada_por: string | null;
  autorizada_en: Date | string;
  ultima_ejecucion: Date | string | null;
  created_at: Date | string;
  updated_at: Date | string;
};

const FUENTE_SELECT = `
  id::text as id,
  origen,
  tipo,
  formatos,
  estado,
  autorizada_por::text as autorizada_por,
  autorizada_en,
  ultima_ejecucion,
  created_at,
  updated_at
`;

function aIso(valor: Date | string): string {
  return valor instanceof Date
    ? valor.toISOString()
    : new Date(valor).toISOString();
}

function aIsoOpcional(valor: Date | string | null): string | null {
  return valor === null ? null : aIso(valor);
}

function listaFormatos(valor: unknown): string[] {
  if (!Array.isArray(valor)) return [];
  return valor.filter((item): item is string => typeof item === "string");
}

function mapFuente(row: FuenteRow): FuenteAutorizada {
  return {
    id: row.id,
    origen: row.origen,
    tipo: row.tipo,
    formatos: listaFormatos(row.formatos),
    estado: row.estado,
    autorizadaPor: row.autorizada_por,
    autorizadaEn: aIso(row.autorizada_en),
    ultimaEjecucion: aIsoOpcional(row.ultima_ejecucion),
    createdAt: aIso(row.created_at),
    updatedAt: aIso(row.updated_at),
  };
}

function convertirRegla(error: unknown): never {
  if (error instanceof ReglaEtlError) {
    throw new ApiError(error.status, error.message, error.code);
  }
  throw error;
}

export type FuenteFiltros = {
  tipo?: string;
  estado?: string;
  q?: string;
};

export async function listarFuentes(
  client: PoolClient,
  filtros: FuenteFiltros = {},
): Promise<FuenteAutorizada[]> {
  let tipo: TipoFuente | null = null;
  let estado: EstadoFuente | null = null;
  try {
    if (filtros.tipo) tipo = validarTipoFuente(filtros.tipo);
    if (filtros.estado) estado = validarEstadoFuente(filtros.estado);
  } catch (error) {
    convertirRegla(error);
  }
  const q = filtros.q?.trim() || null;
  if (q && q.length > 200) {
    throw new ApiError(
      400,
      "La búsqueda no puede superar 200 caracteres.",
      "PARAMETRO_INVALIDO",
    );
  }

  const result = await client.query<FuenteRow>(
    `select ${FUENTE_SELECT}
       from core.fuente_autorizada
      where ($1::text is null or tipo = $1)
        and ($2::text is null or estado = $2)
        and ($3::text is null or origen ilike '%' || $3 || '%')
      order by origen asc, tipo asc`,
    [tipo, estado, q],
  );
  return result.rows.map(mapFuente);
}

async function leerFuente(
  client: PoolClient,
  id: string,
): Promise<FuenteRow | null> {
  const result = await client.query<FuenteRow>(
    `select ${FUENTE_SELECT}
       from core.fuente_autorizada
      where id = $1::uuid`,
    [id],
  );
  return result.rows[0] ?? null;
}

export async function obtenerFuente(
  client: PoolClient,
  id: string,
): Promise<FuenteAutorizada | null> {
  let fuenteId: string;
  try {
    fuenteId = validarUuid(id, "El identificador");
  } catch (error) {
    convertirRegla(error);
  }
  const row = await leerFuente(client, fuenteId);
  return row ? mapFuente(row) : null;
}

/**
 * Registra `ultima_ejecucion = now()` en la fuente. Devuelve `null` si la
 * fuente no existe (el llamador decide si es un error o un aviso).
 */
export async function marcarUltimaEjecucion(
  client: PoolClient,
  session: { usuarioId: string; rolCodigo: string },
  id: string,
): Promise<FuenteAutorizada | null> {
  let fuenteId: string;
  try {
    fuenteId = validarUuid(id, "El identificador");
  } catch (error) {
    convertirRegla(error);
  }
  const actual = await leerFuente(client, fuenteId);
  if (!actual) return null;
  const result = await client.query<FuenteRow>(
    `update core.fuente_autorizada
        set ultima_ejecucion = now(), updated_at = now()
      where id = $1::uuid
      returning ${FUENTE_SELECT}`,
    [fuenteId],
  );
  const row = result.rows[0];
  if (!row) return null;
  const fuente = mapFuente(row);
  await auditChange(client, {
    tabla: "core.fuente_autorizada",
    registroId: fuente.id,
    accion: "UPDATE",
    usuarioId: session.usuarioId,
    rolCodigo: session.rolCodigo,
    antes: mapFuente(actual) as unknown as Record<string, unknown>,
    despues: fuente as unknown as Record<string, unknown>,
  });
  return fuente;
}

export async function crearFuente(
  client: PoolClient,
  session: { usuarioId: string; rolCodigo: string },
  input: unknown,
): Promise<FuenteAutorizada> {
  let datos: ReturnType<typeof validarFuenteInput>;
  try {
    datos = validarFuenteInput(input, { parcial: false });
  } catch (error) {
    convertirRegla(error);
  }

  let row: FuenteRow;
  try {
    const result = await client.query<FuenteRow>(
      `insert into core.fuente_autorizada
         (origen, tipo, formatos, estado, autorizada_por)
       values ($1, $2, $3::jsonb, $4, $5::uuid)
       returning ${FUENTE_SELECT}`,
      [
        datos.origen,
        datos.tipo,
        JSON.stringify(datos.formatos ?? []),
        datos.estado ?? "activa",
        session.usuarioId,
      ],
    );
    row = result.rows[0];
  } catch (error) {
    if ((error as { code?: string }).code === "23505") {
      throw new ApiError(
        409,
        "Ya existe una fuente con ese origen y tipo.",
        "FUENTE_DUPLICADA",
      );
    }
    throw error;
  }

  const fuente = mapFuente(row);
  await auditChange(client, {
    tabla: "core.fuente_autorizada",
    registroId: fuente.id,
    accion: "INSERT",
    usuarioId: session.usuarioId,
    rolCodigo: session.rolCodigo,
    antes: null,
    despues: fuente as unknown as Record<string, unknown>,
  });
  return fuente;
}

export async function actualizarFuente(
  client: PoolClient,
  session: { usuarioId: string; rolCodigo: string },
  id: string,
  input: unknown,
): Promise<FuenteAutorizada> {
  let fuenteId: string;
  try {
    fuenteId = validarUuid(id, "El identificador");
  } catch (error) {
    convertirRegla(error);
  }

  const actual = await leerFuente(client, fuenteId);
  if (!actual) {
    throw new ApiError(404, "La fuente no existe.", "FUENTE_NO_ENCONTRADA");
  }

  let datos: ReturnType<typeof validarFuenteInput>;
  try {
    datos = validarFuenteInput(input, { parcial: true });
  } catch (error) {
    convertirRegla(error);
  }

  const sets: string[] = [];
  const params: unknown[] = [];
  const add = (columna: string, valor: unknown, cast?: string) => {
    params.push(valor);
    sets.push(`${columna} = $${params.length}${cast ? `::${cast}` : ""}`);
  };
  if (datos.origen !== undefined) add("origen", datos.origen);
  if (datos.tipo !== undefined) add("tipo", datos.tipo);
  if (datos.formatos !== undefined) {
    add("formatos", JSON.stringify(datos.formatos), "jsonb");
  }
  if (datos.estado !== undefined) add("estado", datos.estado);

  if (sets.length === 0) {
    throw new ApiError(
      422,
      "No se indicaron campos para actualizar.",
      "SIN_CAMBIOS",
    );
  }
  sets.push("updated_at = now()");
  params.push(fuenteId);

  let row: FuenteRow;
  try {
    const result = await client.query<FuenteRow>(
      `update core.fuente_autorizada
          set ${sets.join(", ")}
        where id = $${params.length}::uuid
        returning ${FUENTE_SELECT}`,
      params,
    );
    row = result.rows[0];
  } catch (error) {
    if ((error as { code?: string }).code === "23505") {
      throw new ApiError(
        409,
        "Ya existe una fuente con ese origen y tipo.",
        "FUENTE_DUPLICADA",
      );
    }
    throw error;
  }
  if (!row) {
    throw new ApiError(404, "La fuente no existe.", "FUENTE_NO_ENCONTRADA");
  }

  const fuente = mapFuente(row);
  await auditChange(client, {
    tabla: "core.fuente_autorizada",
    registroId: fuente.id,
    accion: "UPDATE",
    usuarioId: session.usuarioId,
    rolCodigo: session.rolCodigo,
    antes: mapFuente(actual) as unknown as Record<string, unknown>,
    despues: fuente as unknown as Record<string, unknown>,
  });
  return fuente;
}

export async function eliminarFuente(
  client: PoolClient,
  session: { usuarioId: string; rolCodigo: string },
  id: string,
): Promise<void> {
  let fuenteId: string;
  try {
    fuenteId = validarUuid(id, "El identificador");
  } catch (error) {
    convertirRegla(error);
  }

  const actual = await leerFuente(client, fuenteId);
  if (!actual) {
    throw new ApiError(404, "La fuente no existe.", "FUENTE_NO_ENCONTRADA");
  }

  const result = await client.query(
    `delete from core.fuente_autorizada
      where id = $1::uuid
      returning id`,
    [fuenteId],
  );
  if ((result.rowCount ?? 0) === 0) {
    throw new ApiError(404, "La fuente no existe.", "FUENTE_NO_ENCONTRADA");
  }

  await auditChange(client, {
    tabla: "core.fuente_autorizada",
    registroId: fuenteId,
    accion: "DELETE",
    usuarioId: session.usuarioId,
    rolCodigo: session.rolCodigo,
    antes: mapFuente(actual) as unknown as Record<string, unknown>,
    despues: null,
  });
}
