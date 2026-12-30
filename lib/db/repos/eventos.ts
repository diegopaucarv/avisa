import type { PoolClient } from "pg";

import { filtroTexto } from "../busqueda";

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

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
     order by e.fecha_evento desc nulls last, e.evento_canonico_id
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
