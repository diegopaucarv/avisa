import type { PoolClient } from "pg";

import { ApiError } from "../errors";
import {
  MAX_INSTRUCCION,
  asObject,
  cargarDocumentoFuenteLargo,
  optionalText,
  puedeGenerarIa,
  textoDeBuffer,
  type IaWriteContext,
} from "./commitments-ia";
import { exigirFeatureFlag } from "./feature-flags";
import {
  extraerActaDocumentosIa,
  type DocumentoActa,
  type ResultadoExtraccionActa,
  type SesionAsistenciaPropuesta,
} from "../../ia/extraccion-acta";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const MAX_DOCUMENTOS_ACTA = 10;
const MAX_TEXTO_ACTA = 200_000;

export type ResultadoExtraccionActaRepo = ResultadoExtraccionActa & {
  extraccionId: string | null;
};

export type SesionAsistenciaEntrada = SesionAsistenciaPropuesta;

export type AsistenteSesiones = {
  actorId: string | null;
  sesiones: readonly SesionAsistenciaEntrada[];
};

/**
 * Documentos de una reunión que sirven para extraer el acta: acta, ayuda
 * memoria, relatoría o reporte de actividad. Si no hay ninguno con esos tipos,
 * se cae a cualquier documento vinculado a la reunión.
 */
export async function cargarDocumentosReunion(
  client: PoolClient,
  reunionId: string,
  documentoIds: readonly string[] = [],
): Promise<DocumentoActa[]> {
  const ids = documentoIds.map((id) => id.trim()).filter(Boolean);
  if (ids.length > 0) {
    const documentos: DocumentoActa[] = [];
    for (const id of ids.slice(0, MAX_DOCUMENTOS_ACTA)) {
      const fuente = await cargarDocumentoFuenteLargo(client, id, MAX_TEXTO_ACTA);
      documentos.push({
        titulo: fuente.titulo,
        texto: fuente.texto,
        fecha: fuente.fecha,
        documentoId: fuente.documentoId,
      });
    }
    return documentos;
  }

  if (!UUID_RE.test(reunionId)) {
    throw new ApiError(
      400,
      "El identificador de la reunión no es válido.",
      "REUNION_INVALIDA",
    );
  }

  const consulta = async (soloTiposActa: boolean): Promise<string[]> => {
    const filtroTipo = soloTiposActa
      ? "and td.codigo in ('acta', 'ayuda_memoria', 'relatoria', 'reporte_actividad')"
      : "";
    const result = await client.query<{ id: string }>(
      `select d.id::text as id
         from core.documentos d
         left join core.cat_tipos_documento td on td.id = d.tipo_id
        where d.reunion_id = $1::uuid
          and d.anulado_en is null
          ${filtroTipo}
        order by d.fecha desc nulls last, d.created_at desc
        limit $2`,
      [reunionId, MAX_DOCUMENTOS_ACTA],
    );
    return result.rows.map((fila) => fila.id);
  };

  let idsReunion = await consulta(true);
  if (idsReunion.length === 0) idsReunion = await consulta(false);

  const documentos: DocumentoActa[] = [];
  for (const id of idsReunion) {
    const fuente = await cargarDocumentoFuenteLargo(client, id, MAX_TEXTO_ACTA);
    documentos.push({
      titulo: fuente.titulo,
      texto: fuente.texto,
      fecha: fuente.fecha,
      documentoId: fuente.documentoId,
    });
  }
  return documentos;
}

function parsearDocumentosInline(
  valor: unknown,
): DocumentoActa[] {
  if (!Array.isArray(valor)) return [];
  const documentos: DocumentoActa[] = [];
  for (const crudo of valor.slice(0, MAX_DOCUMENTOS_ACTA)) {
    if (!crudo || typeof crudo !== "object" || Array.isArray(crudo)) continue;
    const registro = crudo as Record<string, unknown>;
    const titulo = optionalText(registro, "titulo") ?? "Documento";
    const fecha = optionalText(registro, "fecha") ?? null;
    const documentoId = optionalText(registro, "documentoId") ?? null;
    const texto = optionalText(registro, "texto");
    if (texto) {
      documentos.push({
        titulo,
        texto: texto.slice(0, MAX_TEXTO_ACTA),
        fecha,
        documentoId,
      });
      continue;
    }
    const contenidoBase64 = optionalText(registro, "contenidoBase64");
    if (contenidoBase64) {
      const mime = optionalText(registro, "mime") ?? "application/pdf";
      let textoArchivo = "";
      try {
        textoArchivo = textoDeBuffer(
          Buffer.from(contenidoBase64, "base64"),
          mime,
        );
      } catch {
        textoArchivo = "";
      }
      if (textoArchivo.trim()) {
        documentos.push({
          titulo,
          texto: textoArchivo.slice(0, MAX_TEXTO_ACTA),
          fecha,
          documentoId,
        });
      }
    }
  }
  return documentos;
}

async function asegurarTablaExtraccionActa(client: PoolClient): Promise<boolean> {
  await client.query("savepoint sp_reunion_ia_tabla");
  try {
    await client.query(
      `create table if not exists core.reunion_ia_extracciones (
         id uuid primary key default gen_random_uuid(),
         reunion_id uuid references core.reuniones_dialogo(id) on delete cascade,
         estado text not null default 'borrador',
         propuesta jsonb not null,
         modelo text,
         version_modelo text,
         proveedor text,
         uso jsonb,
         creado_por uuid,
         creado_en timestamptz not null default now()
       )`,
    );
    await client.query("release savepoint sp_reunion_ia_tabla");
    return true;
  } catch {
    await client.query("rollback to savepoint sp_reunion_ia_tabla");
    await client.query("release savepoint sp_reunion_ia_tabla");
    return false;
  }
}

async function persistirExtraccionActa(
  client: PoolClient,
  ctx: IaWriteContext,
  reunionId: string | null,
  resultado: ResultadoExtraccionActa,
): Promise<string | null> {
  const disponible = await asegurarTablaExtraccionActa(client);
  if (!disponible) return null;
  await client.query("savepoint sp_reunion_ia_insert");
  try {
    const insert = await client.query<{ id: string }>(
      `insert into core.reunion_ia_extracciones
         (reunion_id, estado, propuesta, modelo, version_modelo, proveedor,
          uso, creado_por)
       values ($1::uuid, 'borrador', $2::jsonb, $3, $4, $5, $6::jsonb, $7::uuid)
       returning id::text as id`,
      [
        reunionId,
        JSON.stringify(resultado),
        resultado.modelo,
        resultado.versionModelo,
        resultado.proveedor,
        resultado.uso ? JSON.stringify(resultado.uso) : null,
        ctx.usuarioId,
      ],
    );
    await client.query("release savepoint sp_reunion_ia_insert");
    return insert.rows[0]?.id ?? null;
  } catch {
    await client.query("rollback to savepoint sp_reunion_ia_insert");
    await client.query("release savepoint sp_reunion_ia_insert");
    return null;
  }
}

/**
 * Extrae propuestas de acta para una reunión y las devuelve sin escribir las
 * tablas canónicas. La propuesta se guarda (si la tabla de auditoría está
 * disponible) con estado `borrador`.
 */
export async function crearExtraccionActaReunion(
  client: PoolClient,
  ctx: IaWriteContext,
  body: unknown,
): Promise<ResultadoExtraccionActaRepo> {
  if (!puedeGenerarIa(ctx.rolCodigo)) {
    throw new ApiError(
      403,
      "Sin permiso para generar extracciones de IA.",
      "SIN_PERMISO",
    );
  }
  await exigirFeatureFlag(client, "ia_chat");

  const input = asObject(body);
  const reunionId = optionalText(input, "reunionId") ?? null;
  const instruccion = optionalText(input, "instruccion") ?? null;
  if (instruccion && instruccion.length > MAX_INSTRUCCION) {
    throw new ApiError(
      422,
      "La instrucción supera el máximo permitido.",
      "INVALID_INPUT",
    );
  }

  const documentoIds = Array.isArray(input.documentoIds)
    ? input.documentoIds
        .map((item) => (typeof item === "string" ? item.trim() : ""))
        .filter(Boolean)
    : [];

  const documentos: DocumentoActa[] = [];
  if (reunionId) {
    documentos.push(
      ...(await cargarDocumentosReunion(client, reunionId, documentoIds)),
    );
  } else if (documentoIds.length > 0) {
    for (const id of documentoIds.slice(0, MAX_DOCUMENTOS_ACTA)) {
      const fuente = await cargarDocumentoFuenteLargo(client, id, MAX_TEXTO_ACTA);
      documentos.push({
        titulo: fuente.titulo,
        texto: fuente.texto,
        fecha: fuente.fecha,
        documentoId: fuente.documentoId,
      });
    }
  }
  documentos.push(...parsearDocumentosInline(input.documentos));

  if (documentos.length === 0) {
    throw new ApiError(
      422,
      "No hay documentos (acta, ayuda memoria o relatoría) para procesar.",
      "DOCUMENTOS_REQUERIDOS",
    );
  }

  const resultado = await extraerActaDocumentosIa({
    documentos,
    instruccion,
    reunionId,
  });
  if (!resultado) {
    throw new ApiError(
      503,
      "No se pudo procesar el acta con IA. Verifica la configuración del proveedor o intenta de nuevo.",
      "IA_NO_DISPONIBLE",
    );
  }

  const extraccionId = await persistirExtraccionActa(
    client,
    ctx,
    reunionId,
    resultado,
  );
  return { ...resultado, extraccionId };
}

/** Alias corto para consumidores que ya usan `crearExtraccionActa`. */
export const crearExtraccionActa = crearExtraccionActaReunion;

async function asegurarTablaSesiones(client: PoolClient): Promise<boolean> {
  await client.query("savepoint sp_reunion_sesiones_tabla");
  try {
    await client.query(
      `create table if not exists core.reunion_asistencia_sesion (
         reunion_id uuid not null references core.reuniones_dialogo(id) on delete cascade,
         actor_uid uuid not null references core.actores(actor_uid) on delete cascade,
         sesion text not null,
         fecha date,
         asistio boolean not null default true,
         creado_en timestamptz not null default now(),
         primary key (reunion_id, actor_uid, sesion)
       )`,
    );
    await client.query("release savepoint sp_reunion_sesiones_tabla");
    return true;
  } catch {
    await client.query("rollback to savepoint sp_reunion_sesiones_tabla");
    await client.query("release savepoint sp_reunion_sesiones_tabla");
    return false;
  }
}

/**
 * Guarda la asistencia por sesión/día de cada participante. Es best-effort:
 * si la tabla de sesiones no está disponible, la asistencia binaria de
 * `core.reunion_participantes` sigue siendo la fuente de verdad.
 */
export async function guardarSesionesAsistencia(
  client: PoolClient,
  reunionId: string,
  asistentes: readonly AsistenteSesiones[],
): Promise<number> {
  const conSesiones = asistentes.filter(
    (asistente) =>
      !!asistente.actorId && asistente.sesiones.length > 0,
  );
  if (conSesiones.length === 0) return 0;
  if (!UUID_RE.test(reunionId)) return 0;

  const disponible = await asegurarTablaSesiones(client);
  if (!disponible) return 0;

  let guardadas = 0;
  for (const asistente of conSesiones) {
    const actorId = asistente.actorId as string;
    if (!UUID_RE.test(actorId)) continue;
    await client.query("savepoint sp_reunion_sesiones_actor");
    try {
      await client.query(
        `delete from core.reunion_asistencia_sesion
          where reunion_id = $1::uuid and actor_uid = $2::uuid`,
        [reunionId, actorId],
      );
      for (const sesion of asistente.sesiones) {
        const etiqueta = sesion.etiqueta.trim().slice(0, 120) || "Sesión";
        await client.query(
          `insert into core.reunion_asistencia_sesion
             (reunion_id, actor_uid, sesion, fecha, asistio)
           values ($1::uuid, $2::uuid, $3, $4::date, $5)
           on conflict (reunion_id, actor_uid, sesion) do update
             set fecha = excluded.fecha,
                 asistio = excluded.asistio`,
          [reunionId, actorId, etiqueta, sesion.fecha, sesion.asistio],
        );
        guardadas += 1;
      }
      await client.query("release savepoint sp_reunion_sesiones_actor");
    } catch {
      await client.query("rollback to savepoint sp_reunion_sesiones_actor");
      await client.query("release savepoint sp_reunion_sesiones_actor");
    }
  }
  return guardadas;
}

/**
 * Lee las sesiones de asistencia guardadas para una reunión. Si la tabla no
 * existe devuelve un mapa vacío (compatibilidad con instalaciones antiguas).
 */
export async function listarSesionesAsistenciaReunion(
  client: PoolClient,
  reunionId: string,
): Promise<Map<string, SesionAsistenciaEntrada[]>> {
  const mapa = new Map<string, SesionAsistenciaEntrada[]>();
  if (!UUID_RE.test(reunionId)) return mapa;

  const existe = await client.query<{ reg: string | null }>(
    `select to_regclass('core.reunion_asistencia_sesion')::text as reg`,
  );
  if (!existe.rows[0]?.reg) return mapa;

  const result = await client.query<{
    actor_uid: string;
    sesion: string;
    fecha: string | null;
    asistio: boolean;
  }>(
    `select actor_uid::text as actor_uid,
            sesion,
            to_char(fecha, 'YYYY-MM-DD') as fecha,
            asistio
       from core.reunion_asistencia_sesion
      where reunion_id = $1::uuid
      order by actor_uid, fecha nulls last, sesion`,
    [reunionId],
  );
  for (const fila of result.rows) {
    const lista = mapa.get(fila.actor_uid) ?? [];
    lista.push({
      etiqueta: fila.sesion,
      fecha: fila.fecha,
      asistio: fila.asistio,
    });
    mapa.set(fila.actor_uid, lista);
  }
  return mapa;
}
