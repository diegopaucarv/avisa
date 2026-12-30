import type { PoolClient } from "pg";

import {
  ReglaEtlError,
  validarFragmentosInput,
  validarUuid,
} from "../../etl/reglas.ts";
import { ApiError } from "../errors";

export type DocumentoFragmento = {
  id: string;
  documentoId: string;
  pagina: number | null;
  offsetInicio: number;
  offsetFin: number;
  hash: string | null;
  texto: string;
  createdAt: string;
};

type FragmentoRow = {
  id: string;
  documento_id: string;
  pagina: number | null;
  offset_inicio: number;
  offset_fin: number;
  hash: string | null;
  texto: string;
  created_at: Date | string;
};

const FRAGMENTO_SELECT = `
  id::text as id,
  documento_id::text as documento_id,
  pagina,
  offset_inicio,
  offset_fin,
  hash,
  texto,
  created_at
`;

function aIso(valor: Date | string): string {
  return valor instanceof Date
    ? valor.toISOString()
    : new Date(valor).toISOString();
}

function mapFragmento(row: FragmentoRow): DocumentoFragmento {
  return {
    id: row.id,
    documentoId: row.documento_id,
    pagina: row.pagina,
    offsetInicio: row.offset_inicio,
    offsetFin: row.offset_fin,
    hash: row.hash,
    texto: row.texto,
    createdAt: aIso(row.created_at),
  };
}

function convertirRegla(error: unknown): never {
  if (error instanceof ReglaEtlError) {
    throw new ApiError(error.status, error.message, error.code);
  }
  throw error;
}

export async function listarFragmentos(
  client: PoolClient,
  documentoId: string,
): Promise<DocumentoFragmento[]> {
  let id: string;
  try {
    id = validarUuid(documentoId, "El documento");
  } catch (error) {
    convertirRegla(error);
  }

  const result = await client.query<FragmentoRow>(
    `select ${FRAGMENTO_SELECT}
       from core.documento_fragmento
      where documento_id = $1::uuid
      order by offset_inicio asc, pagina asc nulls last, created_at asc`,
    [id],
  );
  return result.rows.map(mapFragmento);
}

export async function crearFragmentos(
  client: PoolClient,
  _session: { usuarioId: string; rolCodigo: string },
  input: unknown,
): Promise<DocumentoFragmento[]> {
  let datos: ReturnType<typeof validarFragmentosInput>;
  try {
    datos = validarFragmentosInput(input);
  } catch (error) {
    convertirRegla(error);
  }

  const existe = await client.query(
    `select 1 from core.documentos where id = $1::uuid`,
    [datos.documentoId],
  );
  if ((existe.rowCount ?? 0) === 0) {
    throw new ApiError(
      404,
      "El documento indicado no existe.",
      "DOCUMENTO_NO_ENCONTRADO",
    );
  }

  const params: unknown[] = [];
  const filas: string[] = [];
  for (const fragmento of datos.fragmentos) {
    const base = params.length;
    filas.push(
      `($${base + 1}::uuid, $${base + 2}, $${base + 3}, $${base + 4}, ` +
        `$${base + 5}, $${base + 6})`,
    );
    params.push(
      datos.documentoId,
      fragmento.pagina,
      fragmento.offsetInicio,
      fragmento.offsetFin,
      fragmento.hash,
      fragmento.texto,
    );
  }

  const result = await client.query<FragmentoRow>(
    `insert into core.documento_fragmento
       (documento_id, pagina, offset_inicio, offset_fin, hash, texto)
     values ${filas.join(", ")}
     returning ${FRAGMENTO_SELECT}`,
    params,
  );
  return result.rows.map(mapFragmento);
}
