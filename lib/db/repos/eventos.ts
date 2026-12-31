import type { PoolClient } from "pg";

import { auditChange } from "../audit";
import { filtroTexto } from "../busqueda";
import { ApiError } from "../errors";
import { ordenTexto, parsearOrden } from "../orden";

/**
 * Eventos (sesiones) y asistencia por actor.
 *
 * `core.evento` es la dimensión canónica importada de `dim_eventos_final.csv`.
 * `core.evento_asistencia` guarda una fila por actor y evento; el cálculo de
 * participatividad se hará cuando Neon tenga cargado el hecho de asistencias.
 */
export type EventoListQuery = {
  q?: string;
  desde?: string;
  hasta?: string;
  /** Filtros por vínculo opcional (UUID). */
  casoId?: string;
  reunionId?: string;
  mesaId?: string;
  compromisoId?: string;
  sort?: string;
  page?: number;
  pageSize?: number;
};

export type EventoItem = {
  eventoCanonicoId: string;
  fecha: string | null;
  lugar: string | null;
  tema: string | null;
  totalAsistencias: number | null;
  actoresUnicos: number | null;
  totalFirmas: number | null;
  ospasDistintas: number | null;
  /** Vínculos opcionales del evento (migración 123). */
  casoId: string | null;
  reunionId: string | null;
  mesaId: string | null;
  compromisoId: string | null;
};

export type EventoListResult = {
  items: EventoItem[];
  total: number;
  page: number;
  pageSize: number;
  generatedAt: string;
};

export type AsistenciaEvento = {
  eventoCanonicoId: string;
  fecha: string | null;
  lugar: string | null;
  tema: string | null;
  asistio: boolean;
};

/** Contexto de escritura de la asistencia (mismo contrato que `withSession`). */
export type EventoWriteContext = {
  usuarioId: string;
  rolCodigo: string;
};

/** Fila de `core.evento_asistencia` con el nombre actual del actor. */
export type AsistenciaEventoItem = {
  eventoCanonicoId: string;
  actorUid: string;
  actorNombre: string | null;
  asistio: boolean;
  organizacionId: string | null;
  cargo: string | null;
  nombreOriginal: string | null;
  dni: string | null;
  fuente: string | null;
  creadoEn: string;
};

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Columnas ordenables (`sort=columna:asc|desc`) sobre todos los registros. */
const SORTS_EVENTOS: Record<string, string> = {
  reciente: "e.creado_en",
  tema_evento: ordenTexto("coalesce(e.tema_evento, '')"),
  fecha: "e.fecha_evento",
};

export async function listarEventos(
  client: PoolClient,
  query: EventoListQuery,
): Promise<EventoListResult> {
  const params: unknown[] = [];
  const where: string[] = [];
  const bind = (value: unknown) => {
    params.push(value);
    return `$${params.length}`;
  };

  const porTexto = filtroTexto(
    ["e.evento_canonico_id", "coalesce(e.lugar_evento, '')", "coalesce(e.tema_evento, '')"],
    query.q,
    bind,
  );
  if (porTexto) where.push(porTexto);
  if (query.desde && ISO_DATE.test(query.desde)) {
    where.push(`e.fecha_evento >= ${bind(query.desde)}::date`);
  }
  if (query.hasta && ISO_DATE.test(query.hasta)) {
    where.push(`e.fecha_evento <= ${bind(query.hasta)}::date`);
  }
  if (query.casoId && UUID_RE.test(query.casoId)) {
    where.push(`e.caso_id = ${bind(query.casoId)}::uuid`);
  }
  if (query.reunionId && UUID_RE.test(query.reunionId)) {
    where.push(`e.reunion_id = ${bind(query.reunionId)}::uuid`);
  }
  if (query.mesaId && UUID_RE.test(query.mesaId)) {
    where.push(`e.mesa_id = ${bind(query.mesaId)}::uuid`);
  }
  if (query.compromisoId && UUID_RE.test(query.compromisoId)) {
    where.push(`e.compromiso_id = ${bind(query.compromisoId)}::uuid`);
  }

  const page = Math.max(1, Math.trunc(query.page ?? 1));
  const pageSize = Math.min(100, Math.max(1, Math.trunc(query.pageSize ?? 25)));
  const order = parsearOrden(
    query.sort,
    SORTS_EVENTOS,
    "e.creado_en desc nulls last, e.fecha_evento desc nulls last, e.evento_canonico_id",
    { desempate: "e.evento_canonico_id asc" },
  );

  const sql = `
    select e.evento_canonico_id,
           to_char(e.fecha_evento, 'YYYY-MM-DD') as fecha,
           e.lugar_evento,
           e.tema_evento,
           e.total_asistencias,
           e.actores_unicos,
           e.total_firmas,
           e.ospas_distintas,
           e.caso_id::text as caso_id,
           e.reunion_id::text as reunion_id,
           e.mesa_id::text as mesa_id,
           e.compromiso_id::text as compromiso_id,
           count(*) over()::int as total
      from core.evento e
      ${where.length ? `where ${where.join(" and ")}` : ""}
     order by ${order}
     limit ${bind(pageSize)} offset ${bind((page - 1) * pageSize)}
  `;

  const result = await client.query(sql, params);
  const total = result.rows[0]?.total ?? 0;

  return {
    items: result.rows.map((row) => ({
      eventoCanonicoId: row.evento_canonico_id as string,
      fecha: row.fecha as string | null,
      lugar: row.lugar_evento as string | null,
      tema: row.tema_evento as string | null,
      totalAsistencias:
        row.total_asistencias === null ? null : Number(row.total_asistencias),
      actoresUnicos: row.actores_unicos === null ? null : Number(row.actores_unicos),
      totalFirmas: row.total_firmas === null ? null : Number(row.total_firmas),
      ospasDistintas:
        row.ospas_distintas === null ? null : Number(row.ospas_distintas),
      casoId: (row.caso_id as string | null) ?? null,
      reunionId: (row.reunion_id as string | null) ?? null,
      mesaId: (row.mesa_id as string | null) ?? null,
      compromisoId: (row.compromiso_id as string | null) ?? null,
    })),
    total,
    page,
    pageSize,
    generatedAt: new Date().toISOString(),
  };
}

export async function listarAsistenciaActor(
  client: PoolClient,
  actorUid: string,
): Promise<AsistenciaEvento[]> {
  const result = await client.query(
    `select e.evento_canonico_id,
            to_char(e.fecha_evento, 'YYYY-MM-DD') as fecha,
            e.lugar_evento,
            e.tema_evento,
            a.asistio
       from core.evento_asistencia a
       join core.evento e on e.evento_canonico_id = a.evento_canonico_id
      where a.actor_uid = $1::uuid
      order by e.fecha_evento desc nulls last, e.evento_canonico_id`,
    [actorUid],
  );

  return result.rows.map((row) => ({
    eventoCanonicoId: row.evento_canonico_id as string,
    fecha: row.fecha as string | null,
    lugar: row.lugar_evento as string | null,
    tema: row.tema_evento as string | null,
    asistio: row.asistio === true,
  }));
}

/* ------------------------------------------------------------------ */
/* Asistencia a eventos (`core.evento_asistencia`)                     */
/* ------------------------------------------------------------------ */

/** Roles con `core.roles.puede_crear`/`puede_editar` (misma matriz que la RLS). */
const ROLES_ESCRITURA_ASISTENCIA = new Set([
  "administrador",
  "sectorista",
  "direccion_oaipcs",
  "servicio_agente",
  "auditor",
  "analista_cualitativo",
  "curador_politica",
]);

/** Roles con `core.roles.puede_eliminar = true`: sólo sectorista y administrador. */
const ROLES_ELIMINAR_ASISTENCIA = new Set(["administrador", "sectorista"]);

function puedeEditarAsistencia(rolCodigo: string): boolean {
  return ROLES_ESCRITURA_ASISTENCIA.has(rolCodigo);
}

function puedeEliminarAsistencia(rolCodigo: string): boolean {
  return ROLES_ELIMINAR_ASISTENCIA.has(rolCodigo);
}

const ASISTENCIA_SELECT = `
  a.evento_canonico_id,
  a.actor_uid::text as actor_uid,
  ac.nombre_actual as actor_nombre,
  a.asistio,
  a.organizacion_id,
  a.cargo,
  a.nombre_original,
  a.dni,
  a.fuente,
  a.creado_en
`;

function asObject(body: unknown): Record<string, unknown> {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new ApiError(422, "Datos inválidos.", "INVALID_INPUT");
  }
  return body as Record<string, unknown>;
}

function has(body: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(body, key);
}

function textoOpcional(
  body: Record<string, unknown>,
  key: string,
  etiqueta: string,
  max: number,
): string | null | undefined {
  if (!has(body, key)) return undefined;
  const value = body[key];
  if (value === null) return null;
  if (typeof value !== "string") {
    throw new ApiError(
      422,
      `El campo «${etiqueta}» debe ser texto.`,
      "CAMPO_INVALIDO",
    );
  }
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.length > max) {
    throw new ApiError(
      422,
      `El campo «${etiqueta}» no puede superar ${max} caracteres.`,
      "CAMPO_INVALIDO",
    );
  }
  return trimmed;
}

function booleanoOpcional(
  body: Record<string, unknown>,
  key: string,
  etiqueta: string,
): boolean | undefined {
  if (!has(body, key)) return undefined;
  const value = body[key];
  if (typeof value !== "boolean") {
    throw new ApiError(
      422,
      `El campo «${etiqueta}» debe ser verdadero o falso.`,
      "CAMPO_INVALIDO",
    );
  }
  return value;
}

function mapAsistencia(row: Record<string, unknown>): AsistenciaEventoItem {
  const creado = row.creado_en;
  return {
    eventoCanonicoId: row.evento_canonico_id as string,
    actorUid: row.actor_uid as string,
    actorNombre: (row.actor_nombre as string | null) ?? null,
    asistio: row.asistio === true,
    organizacionId: (row.organizacion_id as string | null) ?? null,
    cargo: (row.cargo as string | null) ?? null,
    nombreOriginal: (row.nombre_original as string | null) ?? null,
    dni: (row.dni as string | null) ?? null,
    fuente: (row.fuente as string | null) ?? null,
    creadoEn:
      creado instanceof Date ? creado.toISOString() : String(creado ?? ""),
  };
}

async function resolverEventoId(
  client: PoolClient,
  eventoId: string,
): Promise<string | null> {
  const limpio = eventoId.trim();
  if (!limpio) return null;
  const result = await client.query<{ id: string }>(
    `select evento_canonico_id as id
       from core.evento
      where evento_canonico_id = $1
      limit 1`,
    [limpio],
  );
  return result.rows[0]?.id ?? null;
}

async function leerAsistenciaEvento(
  client: PoolClient,
  eventoId: string,
  actorUid: string,
): Promise<AsistenciaEventoItem> {
  const result = await client.query(
    `select ${ASISTENCIA_SELECT}
       from core.evento_asistencia a
       left join core.actores ac on ac.actor_uid = a.actor_uid
      where a.evento_canonico_id = $1
        and a.actor_uid = $2::uuid`,
    [eventoId, actorUid],
  );
  const row = result.rows[0] as Record<string, unknown> | undefined;
  if (!row) {
    throw new ApiError(
      404,
      "El asistente no existe en este evento.",
      "ASISTENCIA_NO_ENCONTRADA",
    );
  }
  return mapAsistencia(row);
}

/**
 * Asistentes de un evento (`core.evento_asistencia`). Devuelve `null` cuando el
 * evento no existe, para que la ruta responda 404.
 */
export async function listarAsistenciaEvento(
  client: PoolClient,
  eventoId: string,
): Promise<AsistenciaEventoItem[] | null> {
  const id = await resolverEventoId(client, eventoId);
  if (!id) return null;

  const result = await client.query(
    `select ${ASISTENCIA_SELECT}
       from core.evento_asistencia a
       left join core.actores ac on ac.actor_uid = a.actor_uid
      where a.evento_canonico_id = $1
      order by a.creado_en asc, a.actor_uid asc`,
    [id],
  );
  return result.rows.map((row) =>
    mapAsistencia(row as Record<string, unknown>),
  );
}

/** Registra la asistencia de un actor a un evento. */
export async function crearAsistenciaEvento(
  client: PoolClient,
  ctx: EventoWriteContext,
  eventoId: string,
  body: unknown,
): Promise<AsistenciaEventoItem> {
  if (!puedeEditarAsistencia(ctx.rolCodigo)) {
    throw new ApiError(
      403,
      "Sin permiso para registrar asistentes al evento.",
      "SIN_PERMISO",
    );
  }
  const input = asObject(body);
  const id = await resolverEventoId(client, eventoId);
  if (!id) {
    throw new ApiError(404, "El evento no existe.", "NOT_FOUND");
  }

  const actorUid =
    typeof input.actorUid === "string" ? input.actorUid.trim() : "";
  if (!actorUid) {
    throw new ApiError(422, "El actor es obligatorio.", "CAMPO_REQUERIDO");
  }
  if (!UUID_RE.test(actorUid)) {
    throw new ApiError(
      422,
      "El identificador del actor no es válido.",
      "ACTOR_INVALIDO",
    );
  }

  const asistio = booleanoOpcional(input, "asistio", "asistió") ?? true;
  const organizacionId =
    textoOpcional(input, "organizacionId", "organización", 255) ?? null;
  const cargo = textoOpcional(input, "cargo", "cargo", 255) ?? null;
  const nombreOriginal =
    textoOpcional(input, "nombreOriginal", "nombre original", 255) ?? null;
  const dni = textoOpcional(input, "dni", "DNI", 20) ?? null;
  const fuente = textoOpcional(input, "fuente", "fuente", 255) ?? null;

  try {
    await client.query(
      `insert into core.evento_asistencia
         (evento_canonico_id, actor_uid, asistio, organizacion_id, cargo,
          nombre_original, dni, fuente)
       values ($1, $2::uuid, $3, $4, $5, $6, $7, $8)`,
      [
        id,
        actorUid,
        asistio,
        organizacionId,
        cargo,
        nombreOriginal,
        dni,
        fuente,
      ],
    );
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === "23505") {
      throw new ApiError(
        409,
        "El actor ya está registrado en la asistencia de este evento.",
        "ASISTENCIA_DUPLICADA",
      );
    }
    if (code === "23503") {
      throw new ApiError(
        422,
        "El actor indicado no existe en el directorio.",
        "ACTOR_NO_ENCONTRADO",
      );
    }
    throw error;
  }

  const item = await leerAsistenciaEvento(client, id, actorUid);
  await auditChange(client, {
    tabla: "core.evento_asistencia",
    registroId: `${id}:${actorUid}`,
    accion: "INSERT",
    usuarioId: ctx.usuarioId,
    rolCodigo: ctx.rolCodigo,
    despues: {
      evento_canonico_id: id,
      actor_uid: actorUid,
      asistio,
      organizacion_id: organizacionId,
      cargo,
      nombre_original: nombreOriginal,
      dni,
      fuente,
    },
  });
  return item;
}

/** Edita la asistencia de un actor. Sólo toca los campos enviados. */
export async function actualizarAsistenciaEvento(
  client: PoolClient,
  ctx: EventoWriteContext,
  eventoId: string,
  actorUid: string,
  body: unknown,
): Promise<AsistenciaEventoItem> {
  if (!puedeEditarAsistencia(ctx.rolCodigo)) {
    throw new ApiError(
      403,
      "Sin permiso para editar la asistencia del evento.",
      "SIN_PERMISO",
    );
  }
  const input = asObject(body);
  const id = await resolverEventoId(client, eventoId);
  if (!id) {
    throw new ApiError(404, "El evento no existe.", "NOT_FOUND");
  }
  if (!UUID_RE.test(actorUid)) {
    throw new ApiError(
      422,
      "El identificador del actor no es válido.",
      "ACTOR_INVALIDO",
    );
  }

  const actual = await leerAsistenciaEvento(client, id, actorUid);

  const sets: string[] = [];
  const params: unknown[] = [];
  const add = (column: string, value: unknown) => {
    params.push(value);
    sets.push(`${column} = $${params.length}`);
  };

  const asistio = booleanoOpcional(input, "asistio", "asistió");
  if (asistio !== undefined) add("asistio", asistio);
  const organizacionId = textoOpcional(
    input,
    "organizacionId",
    "organización",
    255,
  );
  if (organizacionId !== undefined) add("organizacion_id", organizacionId);
  const cargo = textoOpcional(input, "cargo", "cargo", 255);
  if (cargo !== undefined) add("cargo", cargo);
  const nombreOriginal = textoOpcional(
    input,
    "nombreOriginal",
    "nombre original",
    255,
  );
  if (nombreOriginal !== undefined) add("nombre_original", nombreOriginal);
  const dni = textoOpcional(input, "dni", "DNI", 20);
  if (dni !== undefined) add("dni", dni);
  const fuente = textoOpcional(input, "fuente", "fuente", 255);
  if (fuente !== undefined) add("fuente", fuente);

  if (sets.length === 0) {
    throw new ApiError(422, "No hay cambios para guardar.", "SIN_CAMBIOS");
  }

  params.push(id, actorUid);
  await client.query(
    `update core.evento_asistencia
        set ${sets.join(", ")}
      where evento_canonico_id = $${params.length - 1}
        and actor_uid = $${params.length}::uuid`,
    params,
  );

  const item = await leerAsistenciaEvento(client, id, actorUid);
  await auditChange(client, {
    tabla: "core.evento_asistencia",
    registroId: `${id}:${actorUid}`,
    accion: "UPDATE",
    usuarioId: ctx.usuarioId,
    rolCodigo: ctx.rolCodigo,
    antes: {
      evento_canonico_id: id,
      actor_uid: actorUid,
      asistio: actual.asistio,
      organizacion_id: actual.organizacionId,
      cargo: actual.cargo,
      nombre_original: actual.nombreOriginal,
      dni: actual.dni,
      fuente: actual.fuente,
    },
    despues: {
      evento_canonico_id: id,
      actor_uid: actorUid,
      asistio: item.asistio,
      organizacion_id: item.organizacionId,
      cargo: item.cargo,
      nombre_original: item.nombreOriginal,
      dni: item.dni,
      fuente: item.fuente,
    },
  });
  return item;
}

/** Elimina la asistencia de un actor al evento. La tabla no tiene baja lógica. */
export async function eliminarAsistenciaEvento(
  client: PoolClient,
  ctx: EventoWriteContext,
  eventoId: string,
  actorUid: string,
): Promise<{ eventoCanonicoId: string; actorUid: string; eliminado: boolean }> {
  if (!puedeEliminarAsistencia(ctx.rolCodigo)) {
    throw new ApiError(
      403,
      "Sin permiso para eliminar asistentes del evento.",
      "SIN_PERMISO",
    );
  }
  const id = await resolverEventoId(client, eventoId);
  if (!id) {
    throw new ApiError(404, "El evento no existe.", "NOT_FOUND");
  }
  if (!UUID_RE.test(actorUid)) {
    throw new ApiError(
      422,
      "El identificador del actor no es válido.",
      "ACTOR_INVALIDO",
    );
  }

  const actual = await leerAsistenciaEvento(client, id, actorUid);
  const result = await client.query(
    `delete from core.evento_asistencia
      where evento_canonico_id = $1
        and actor_uid = $2::uuid`,
    [id, actorUid],
  );
  if (result.rowCount === 0) {
    throw new ApiError(
      404,
      "El asistente no existe en este evento.",
      "ASISTENCIA_NO_ENCONTRADA",
    );
  }

  await auditChange(client, {
    tabla: "core.evento_asistencia",
    registroId: `${id}:${actorUid}`,
    accion: "DELETE",
    usuarioId: ctx.usuarioId,
    rolCodigo: ctx.rolCodigo,
    antes: {
      evento_canonico_id: id,
      actor_uid: actorUid,
      asistio: actual.asistio,
      organizacion_id: actual.organizacionId,
      cargo: actual.cargo,
      nombre_original: actual.nombreOriginal,
      dni: actual.dni,
      fuente: actual.fuente,
    },
  });
  return { eventoCanonicoId: id, actorUid, eliminado: true };
}
