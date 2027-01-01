import type { PoolClient } from "pg";
import { auditChange } from "../audit";
import { filtroTexto } from "../busqueda";
import { ApiError } from "../errors";
import { ordenTexto, parsearOrdenLegado } from "../orden";
import { anularRegistro, restaurarRegistro } from "./anulacion";
import { filtroRegionesSql } from "./regiones-filtro";

const DEMANDA_SELECT = `
  d.id,
  d.descripcion_demanda as descripcion,
  d.problema_3p as problema,
  d.propuesta_3p as propuesta,
  d.pedido_3p as pedido,
  replace(d.estado_atencion, '_', ' ') as estado,
  d.motivo_no_atencion as motivo,
  d.caso_id,
  c.codigo_caso as caso_code,
  c.nombre_caso as caso_titulo,
  d.alerta_id,
  to_char(ah.fecha_reporte, 'YYYY-MM-DD') as fecha_hecho,
  to_char(d.fecha_registro, 'YYYY-MM-DD') as fecha_registro,
  to_char(d.fecha_vencimiento_respuesta, 'YYYY-MM-DD') as fecha_vencimiento,
  d.tematica_id as tematica_id,
  te.nombre as tematica,
  d.origen_dato as origen,
  d.confidence::float8 as confianza,
  d.es_validado_humano as validado,
  d.nivel_clasificacion as clasificacion,
  d.afecta_diferenciadamente_mujeres as afecta_mujeres,
  d.documento_origen_id,
  d.anulado_en as anulado_en,
  d.motivo_anulacion as motivo_anulacion,
  d.anulado_por as anulado_por,
  ua.nombre as anulado_por_nombre,
  d.anulacion_id as anulacion_id,
  coalesce((
    select json_agg(
             json_build_object(
               'id', a.actor_uid::text,
               'nombre', a.nombre_actual,
               'rol', da.rol_en_demanda
             )
             order by a.nombre_actual
           )
      from core.demandas_actores da
      join core.actores a on a.actor_uid = da.actor_id
     where da.demanda_id = d.id
  ), '[]'::json) as actores
`;

const DEMANDA_FROM = `
  from core.demandas d
  left join core.casos c on c.id = d.caso_id
  left join core.alertas_tempranas ah on ah.id = d.alerta_id
  left join core.cat_tematicas te on te.id = d.tematica_id
  left join core.usuarios ua on ua.id = d.anulado_por
  left join core.regiones rp on rp.id = c.region_principal_id
  left join lateral (
    select rg.nombre
      from core.caso_regiones cr
      join core.regiones rg on rg.id = cr.region_id
     where cr.caso_id = c.id
     order by cr.es_principal desc, rg.nombre
     limit 1
  ) reg on true
`;

const DEMANDA_REGION = "coalesce(reg.nombre, rp.nombre)";

export type DemandaListQuery = {
  q?: string;
  caso?: string;
  sinCaso?: string;
  estado?: string;
  /** Región heredada del caso vinculado. */
  region?: string;
  /** Varias regiones (regiones del sectorista elegido en la cabecera). */
  regiones?: string[];
  sort?: string;
  /**
   * `true` lista la papelera: añade `anulado_en is not null`. Requiere abrir
   * la RLS con `withSession(..., { verAnulados: true })`; si no, la política
   * sigue ocultando las filas y el listado sale vacío.
   */
  incluirAnulados?: boolean;
  page?: number;
  pageSize?: number;
};

export type DemandaActor = {
  id: string;
  nombre: string;
  rol: string | null;
};

export type DemandaListItem = {
  id: string;
  descripcion: string | null;
  problema: string | null;
  propuesta: string | null;
  pedido: string | null;
  estado: string | null;
  motivo: string | null;
  casoId: string | null;
  casoCode: string | null;
  casoTitulo: string | null;
  alertaId: string | null;
  /**
   * Fecha del hecho que originó la demanda: la de su alerta (`fecha_reporte`).
   * Es la única fecha real del legado; `fechaRegistro` es el instante de carga.
   * `null` cuando la demanda no tiene alerta.
   */
  fechaHecho: string | null;
  fechaRegistro: string | null;
  fechaVencimiento: string | null;
  /** Id del catálogo `core.cat_tematicas` (integer); puede ser nulo en el legado. */
  tematicaId: number | null;
  /** Nombre de la temática (`core.cat_tematicas.nombre`). */
  tematica: string | null;
  origen: string | null;
  confianza: number | null;
  validado: boolean | null;
  clasificacion: number | null;
  afectaMujeres: boolean | null;
  documentoOrigenId: string | null;
  /** Fecha de anulación en ISO 8601, o `null` si la demanda está vigente. */
  anuladoEn: string | null;
  /** Motivo declarado al anular; sólo se puebla en la papelera. */
  motivoAnulacion: string | null;
  /** Usuario que anuló (id); sólo se puebla en la papelera. */
  anuladoPor: string | null;
  /** Nombre legible de quien anuló; `null` si no se puede resolver. */
  anuladoPorNombre: string | null;
  /** Lote de anulación al que pertenece la fila. */
  anulacionId: string | null;
  /** Actores que plantean o respaldan la demanda (`core.demandas_actores`). */
  actores: DemandaActor[];
};

export type DemandaListResult = {
  items: DemandaListItem[];
  total: number;
  page: number;
  pageSize: number;
  sinCasoTotal: number;
  vinculadasTotal: number;
  generatedAt: string;
};

const SORTS: Record<string, string> = {
  // Por defecto manda la última modificación; `oldest` conserva el criterio
  // heredado por fecha del hecho.
  recent: "d.updated_at desc nulls last, d.id asc",
  oldest:
    "ah.fecha_reporte asc nulls last, d.fecha_registro asc nulls last, d.id asc",
};

/** Columnas ordenables (`sort=columna:asc|desc`) sobre todos los registros. */
const SORTS_DEMANDAS: Record<string, string> = {
  reciente: "d.updated_at",
  descripcion: ordenTexto("coalesce(d.descripcion_demanda, d.problema_3p, '')"),
  problema: ordenTexto("coalesce(d.problema_3p, '')"),
  estado: ordenTexto("coalesce(d.estado_atencion, '')"),
  caso: ordenTexto("coalesce(c.codigo_caso, '')"),
  fecha: "coalesce(ah.fecha_reporte, d.fecha_registro)",
  mujeres: "d.afecta_diferenciadamente_mujeres",
  motivo: ordenTexto("coalesce(d.motivo_anulacion, '')"),
  anulado: "d.anulado_en",
  anulo: ordenTexto("coalesce(ua.nombre, '')"),
};

function ordenDemandas(sort: string | undefined): string {
  return parsearOrdenLegado(sort, SORTS_DEMANDAS, SORTS, SORTS.recent, {
    desempate: "d.id asc",
  });
}

function mapDemanda(row: Record<string, unknown>): DemandaListItem {
  return {
    id: row.id as string,
    descripcion: row.descripcion as string | null,
    problema: row.problema as string | null,
    propuesta: row.propuesta as string | null,
    pedido: row.pedido as string | null,
    estado: row.estado as string | null,
    motivo: row.motivo as string | null,
    casoId: row.caso_id as string | null,
    casoCode: row.caso_code as string | null,
    casoTitulo: row.caso_titulo as string | null,
    alertaId: row.alerta_id as string | null,
    fechaHecho: row.fecha_hecho as string | null,
    fechaRegistro: row.fecha_registro as string | null,
    fechaVencimiento: row.fecha_vencimiento as string | null,
    tematicaId: row.tematica_id as number | null,
    tematica: row.tematica as string | null,
    origen: row.origen as string | null,
    confianza: row.confianza as number | null,
    validado: row.validado as boolean | null,
    clasificacion: row.clasificacion as number | null,
    afectaMujeres: row.afecta_mujeres as boolean | null,
    documentoOrigenId: row.documento_origen_id as string | null,
    anuladoEn: isoOrNull(row.anulado_en),
    motivoAnulacion: row.motivo_anulacion as string | null,
    anuladoPor: row.anulado_por as string | null,
    anuladoPorNombre: row.anulado_por_nombre as string | null,
    anulacionId: row.anulacion_id as string | null,
    actores: mapActoresDemanda(row.actores),
  };
}

function mapActoresDemanda(valor: unknown): DemandaActor[] {
  if (!Array.isArray(valor)) return [];
  const actores: DemandaActor[] = [];
  for (const item of valor) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const fila = item as Record<string, unknown>;
    const id = typeof fila.id === "string" ? fila.id : null;
    const nombre = typeof fila.nombre === "string" ? fila.nombre : null;
    if (!id || !nombre) continue;
    actores.push({
      id,
      nombre,
      rol: typeof fila.rol === "string" ? fila.rol : null,
    });
  }
  return actores;
}

/**
 * `pg` devuelve `timestamptz` como `Date`; se normaliza a ISO para el payload.
 * Cualquier valor no convertible se trata como ausente.
 */
function isoOrNull(value: unknown): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/**
 * El catálogo escribe `En proceso`, con espacio (glosario §1.8; `CHECK` de la
 * migración 24). La API sigue aceptando la forma legada `En_proceso`, pero
 * normaliza siempre a la etiqueta con espacio, que es la única que la base
 * admite al escribir.
 */
function normalizeEstado(value: string): string {
  return value.trim().replace(/_/g, " ").replace(/\s+/g, " ");
}

export async function listDemandas(
  client: PoolClient,
  query: DemandaListQuery,
): Promise<DemandaListResult> {
  const params: unknown[] = [];
  const where: string[] = [];
  const bind = (value: unknown) => {
    params.push(value);
    return `$${params.length}`;
  };

  const porTexto = filtroTexto(
    [
      "coalesce(d.descripcion_demanda, '')",
      "coalesce(d.problema_3p, '')",
      "coalesce(d.pedido_3p, '')",
    ],
    query.q,
    bind,
  );
  if (porTexto) where.push(porTexto);
  if (query.caso) where.push(`c.codigo_caso = ${bind(query.caso)}`);
  if (query.sinCaso === "true") {
    where.push("d.caso_id is null");
  } else if (query.sinCaso === "false") {
    where.push("d.caso_id is not null");
  }
  if (query.estado) {
    where.push(`d.estado_atencion = ${bind(normalizeEstado(query.estado))}`);
  }
  const region = query.region?.trim();
  if (region) {
    where.push(
      `core.normalizar_ref(${DEMANDA_REGION}) = core.normalizar_ref(${bind(region)})`,
    );
  }
  const porRegiones = filtroRegionesSql(DEMANDA_REGION, query.regiones, bind);
  if (porRegiones) where.push(porRegiones);

  // Papelera: abrir la RLS es cosa de `app.ver_anulados`; aquí sólo se acota
  // el resultado a las filas anuladas. Sin `incluirAnulados` no se añade
  // `anulado_en is null`: `p_clasificacion` ya lo impone.
  if (query.incluirAnulados) {
    where.push("d.anulado_en is not null");
  }

  const page = Math.max(1, Math.trunc(query.page ?? 1));
  const pageSize = Math.min(100, Math.max(1, Math.trunc(query.pageSize ?? 25)));
  const order = ordenDemandas(query.sort);

  const sql = `
    select ${DEMANDA_SELECT},
           count(*) over()::int as total
    ${DEMANDA_FROM}
    ${where.length ? `where ${where.join(" and ")}` : ""}
    order by ${order}
    limit ${bind(pageSize)} offset ${bind((page - 1) * pageSize)}
  `;

  // Los totales de situación (huérfanas vs. vinculadas) son globales y no
  // dependen de los filtros de la petición: la interfaz los usa para ofrecer
  // "226 de 325 demandas sin caso" aunque el usuario esté filtrando.
  const [listed, counts] = await Promise.all([
    client.query(sql, params),
    client.query(
      `select count(*) filter (where caso_id is null)::int as sin_caso,
              count(*) filter (where caso_id is not null)::int as vinculadas
         from core.demandas`,
    ),
  ]);

  return {
    items: listed.rows.map(mapDemanda),
    total: listed.rows[0]?.total ?? 0,
    page,
    pageSize,
    sinCasoTotal: counts.rows[0]?.sin_caso ?? 0,
    vinculadasTotal: counts.rows[0]?.vinculadas ?? 0,
    generatedAt: new Date().toISOString(),
  };
}

/* ------------------------------------------------------------------ */
/* Escrituras                                                          */
/* ------------------------------------------------------------------ */

export type DemandaWriteContext = {
  usuarioId: string;
  rolCodigo: string;
};

const ESTADOS_ATENCION = [
  "Pendiente",
  "En proceso",
  "Atendida",
  "Desestimada",
] as const;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function invalid(): never {
  throw new ApiError(422, "Datos inválidos.", "INVALID_INPUT");
}

function asObject(body: unknown): Record<string, unknown> {
  if (!body || typeof body !== "object" || Array.isArray(body)) invalid();
  return body as Record<string, unknown>;
}

function has(body: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(body, key);
}

function isIsoDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

function requiredText(body: Record<string, unknown>, key: string): string {
  const value = body[key];
  if (typeof value !== "string") invalid();
  const trimmed = value.trim();
  if (!trimmed) invalid();
  return trimmed;
}

function optionalText(
  body: Record<string, unknown>,
  key: string,
): string | null | undefined {
  if (!has(body, key)) return undefined;
  const value = body[key];
  if (value === null) return null;
  if (typeof value !== "string") invalid();
  const trimmed = value.trim();
  if (!trimmed) invalid();
  return trimmed;
}

/**
 * Referencia a catálogo: acepta el id numérico del catálogo o un texto (id o
 * nombre). Se normaliza a texto para `resolveTematica`.
 */
function optionalRef(
  body: Record<string, unknown>,
  key: string,
): string | null | undefined {
  if (!has(body, key)) return undefined;
  const value = body[key];
  if (value === null) return null;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value !== "string") invalid();
  const trimmed = value.trim();
  if (!trimmed) invalid();
  return trimmed;
}

function optionalBoolean(
  body: Record<string, unknown>,
  key: string,
): boolean | undefined {
  if (!has(body, key)) return undefined;
  const value = body[key];
  if (value === null || value === undefined) return undefined;
  if (typeof value !== "boolean") invalid();
  return value;
}

function optionalDate(
  body: Record<string, unknown>,
  key: string,
): string | null | undefined {
  if (!has(body, key)) return undefined;
  const value = body[key];
  if (value === null) return null;
  if (typeof value !== "string" || !isIsoDate(value)) invalid();
  return value;
}

function optionalUuid(
  body: Record<string, unknown>,
  key: string,
): string | null | undefined {
  if (!has(body, key)) return undefined;
  const value = body[key];
  if (value === null) return null;
  if (typeof value !== "string" || !UUID.test(value)) invalid();
  return value;
}

function validateEstadoAtencion(value: string): string {
  const normalized = normalizeEstado(value);
  if (!(ESTADOS_ATENCION as readonly string[]).includes(normalized)) invalid();
  return normalized;
}

const ROLES_DEMANDA = [
  "Formulador",
  "Coadyuvante",
  "Opositor",
  "Afectado",
] as const;

type ActorDemandaInput = { id: string; rol: string };

/** Lee `actores` del cuerpo: ids sueltos o `{ id, rol? }`. `undefined` si no llega. */
function leerActoresDemanda(
  body: Record<string, unknown>,
): ActorDemandaInput[] | undefined {
  if (!has(body, "actores")) return undefined;
  const value = body["actores"];
  if (value === null) return [];
  if (!Array.isArray(value)) invalid();
  const vistos = new Set<string>();
  const actores: ActorDemandaInput[] = [];
  for (const item of value) {
    let id: string | null = null;
    let rol = "Formulador";
    if (typeof item === "string") {
      id = item.trim();
    } else if (item && typeof item === "object" && !Array.isArray(item)) {
      const fila = item as Record<string, unknown>;
      const rawId = fila["id"] ?? fila["actorId"] ?? fila["actor_id"];
      if (typeof rawId === "string") id = rawId.trim();
      const rawRol = fila["rol"] ?? fila["rolEnDemanda"] ?? fila["rol_en_demanda"];
      if (typeof rawRol === "string" && rawRol.trim()) rol = rawRol.trim();
    }
    if (!id || !UUID.test(id)) invalid();
    if (!(ROLES_DEMANDA as readonly string[]).includes(rol)) invalid();
    const clave = id.toLowerCase();
    if (vistos.has(clave)) continue;
    vistos.add(clave);
    actores.push({ id, rol });
  }
  return actores;
}

async function validarActoresDemanda(
  client: PoolClient,
  actores: readonly ActorDemandaInput[],
): Promise<void> {
  if (actores.length === 0) return;
  const ids = actores.map((actor) => actor.id);
  const result = await client.query<{ id: string }>(
    `select actor_uid::text as id from core.actores where actor_uid = any($1::uuid[])`,
    [ids],
  );
  if (result.rows.length !== ids.length) {
    throw new ApiError(
      422,
      "Uno o más actores indicados no existen en el Directorio.",
      "ACTOR_NO_ENCONTRADO",
    );
  }
}

async function insertarActoresDemanda(
  client: PoolClient,
  demandaId: string,
  actores: readonly ActorDemandaInput[],
): Promise<void> {
  if (actores.length === 0) return;
  await client.query(
    `insert into core.demandas_actores (demanda_id, actor_id, rol_en_demanda)
     select $1::uuid, v.id, v.rol
       from unnest($2::uuid[], $3::text[]) as v(id, rol)
     on conflict (demanda_id, actor_id)
     do update set rol_en_demanda = excluded.rol_en_demanda`,
    [demandaId, actores.map((a) => a.id), actores.map((a) => a.rol)],
  );
}

async function reemplazarActoresDemanda(
  client: PoolClient,
  demandaId: string,
  actores: readonly ActorDemandaInput[],
): Promise<void> {
  await validarActoresDemanda(client, actores);
  if (actores.length === 0) {
    await client.query(
      `delete from core.demandas_actores where demanda_id = $1::uuid`,
      [demandaId],
    );
    return;
  }
  await client.query(
    `delete from core.demandas_actores
      where demanda_id = $1::uuid
        and not (actor_id = any($2::uuid[]))`,
    [demandaId, actores.map((a) => a.id)],
  );
  await insertarActoresDemanda(client, demandaId, actores);
}

async function resolveCasoId(client: PoolClient, ref: string): Promise<string> {
  const result = await client.query<{ id: string }>(
    `select id from core.casos where codigo_caso = $1 or id::text = $1 limit 1`,
    [ref],
  );
  const row = result.rows[0];
  if (!row) invalid();
  return row.id;
}

async function resolveTematica(
  client: PoolClient,
  ref: string,
): Promise<number> {
  const result = await client.query<{ id: number }>(
    `select id from core.cat_tematicas
      where id::text = $1 or lower(nombre) = lower($1)
      limit 1`,
    [ref],
  );
  const row = result.rows[0];
  if (!row) invalid();
  return row.id;
}

async function fetchDemandaRow(
  client: PoolClient,
  ref: string,
): Promise<Record<string, any> | undefined> {
  const result = await client.query(
    `select * from core.demandas where id::text = $1 limit 1`,
    [ref],
  );
  return result.rows[0] as Record<string, any> | undefined;
}

async function getDemandaById(
  client: PoolClient,
  id: string,
): Promise<DemandaListItem | null> {
  const result = await client.query(
    `select ${DEMANDA_SELECT}
     ${DEMANDA_FROM}
     where d.id::text = $1
     limit 1`,
    [id],
  );
  const row = result.rows[0];
  return row ? mapDemanda(row) : null;
}

export async function createDemanda(
  client: PoolClient,
  ctx: DemandaWriteContext,
  body: unknown,
): Promise<DemandaListItem> {
  const input = asObject(body);

  const descripcion = requiredText(input, "descripcion");

  const casoCode = optionalText(input, "casoCode");
  const casoId = casoCode ? await resolveCasoId(client, casoCode) : null;

  const alertaId = optionalUuid(input, "alertaId");
  const problema = optionalText(input, "problema");
  const propuesta = optionalText(input, "propuesta");
  const pedido = optionalText(input, "pedido");

  const estadoRaw = optionalText(input, "estado");
  const estado = validateEstadoAtencion(estadoRaw ?? "Pendiente");

  const motivo = optionalText(input, "motivo");
  const fechaRegistro = optionalDate(input, "fechaRegistro");
  const fechaVencimiento = optionalDate(input, "fechaVencimiento");

  // La temática es obligatoria en el alta: se acepta `tematicaId` (id o nombre)
  // o, por compatibilidad, `tematica` con el nombre del catálogo.
  const tematicaIdRef = optionalRef(input, "tematicaId");
  const tematicaNombreRef = optionalText(input, "tematica");
  const tematicaRef =
    tematicaIdRef !== undefined ? tematicaIdRef : tematicaNombreRef;
  if (tematicaRef === undefined || tematicaRef === null) {
    throw new ApiError(
      422,
      "La temática es obligatoria: envía «tematicaId» (o «tematica»).",
      "TEMATICA_REQUERIDA",
    );
  }
  const tematicaId = await resolveTematica(client, tematicaRef);

  const afectaMujeres = optionalBoolean(input, "afectaMujeres") ?? false;
  const actores = leerActoresDemanda(input);

  const inserted = (
    await client.query(
      `insert into core.demandas
         (caso_id, alerta_id, descripcion_demanda, problema_3p, propuesta_3p,
          pedido_3p, estado_atencion, motivo_no_atencion, fecha_registro,
          fecha_vencimiento_respuesta, tematica_id,
          afecta_diferenciadamente_mujeres, origen_dato)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9::date, $10::date, $11, $12,
               'MANUAL')
       returning *`,
      [
        casoId,
        alertaId ?? null,
        descripcion,
        problema ?? null,
        propuesta ?? null,
        pedido ?? null,
        estado,
        motivo ?? null,
        fechaRegistro ?? null,
        fechaVencimiento ?? null,
        tematicaId,
        afectaMujeres,
      ],
    )
  ).rows[0] as Record<string, any>;

  await auditChange(client, {
    tabla: "core.demandas",
    registroId: inserted.id as string,
    accion: "INSERT",
    usuarioId: ctx.usuarioId,
    rolCodigo: ctx.rolCodigo,
    despues: inserted,
  });

  if (actores && actores.length > 0) {
    await validarActoresDemanda(client, actores);
    await insertarActoresDemanda(client, inserted.id as string, actores);
  }

  const detail = await getDemandaById(client, inserted.id as string);
  if (!detail) throw new Error("No se pudo leer la demanda recién creada.");
  return detail;
}

export async function updateDemanda(
  client: PoolClient,
  ctx: DemandaWriteContext,
  ref: string,
  body: unknown,
): Promise<DemandaListItem> {
  const input = asObject(body);
  const current = await fetchDemandaRow(client, ref);
  if (!current) {
    throw new ApiError(404, "La demanda no existe.", "NOT_FOUND");
  }

  const sets: string[] = [];
  const params: unknown[] = [];
  const add = (column: string, value: unknown, cast = "") => {
    params.push(value);
    sets.push(`${column} = $${params.length}${cast}`);
  };

  const descripcion = optionalText(input, "descripcion");
  if (descripcion !== undefined) add("descripcion_demanda", descripcion);

  const casoCode = optionalText(input, "casoCode");
  if (casoCode !== undefined) {
    add(
      "caso_id",
      casoCode === null ? null : await resolveCasoId(client, casoCode),
    );
  }

  const alertaId = optionalUuid(input, "alertaId");
  if (alertaId !== undefined) add("alerta_id", alertaId);

  const problema = optionalText(input, "problema");
  if (problema !== undefined) add("problema_3p", problema);

  const propuesta = optionalText(input, "propuesta");
  if (propuesta !== undefined) add("propuesta_3p", propuesta);

  const pedido = optionalText(input, "pedido");
  if (pedido !== undefined) add("pedido_3p", pedido);

  const estadoRaw = optionalText(input, "estado");
  if (estadoRaw === null) invalid();
  if (estadoRaw !== undefined) {
    add("estado_atencion", validateEstadoAtencion(estadoRaw));
  }

  const motivo = optionalText(input, "motivo");
  if (motivo !== undefined) add("motivo_no_atencion", motivo);

  const fechaRegistro = optionalDate(input, "fechaRegistro");
  if (fechaRegistro !== undefined) {
    add("fecha_registro", fechaRegistro, "::date");
  }

  const fechaVencimiento = optionalDate(input, "fechaVencimiento");
  if (fechaVencimiento !== undefined) {
    add("fecha_vencimiento_respuesta", fechaVencimiento, "::date");
  }

  const tematicaIdRef = optionalRef(input, "tematicaId");
  const tematicaNombreRef = optionalText(input, "tematica");
  const tematicaRef =
    tematicaIdRef !== undefined ? tematicaIdRef : tematicaNombreRef;
  if (tematicaRef !== undefined) {
    // En edición sólo se rechaza si el campo llega explícitamente nulo.
    if (tematicaRef === null) {
      throw new ApiError(
        422,
        "La temática no puede quedar vacía: envía un «tematicaId» válido.",
        "TEMATICA_REQUERIDA",
      );
    }
    add("tematica_id", await resolveTematica(client, tematicaRef));
  }

  const afectaMujeres = optionalBoolean(input, "afectaMujeres");
  if (afectaMujeres !== undefined) {
    add("afecta_diferenciadamente_mujeres", afectaMujeres);
  }

  const actores = leerActoresDemanda(input);

  if (sets.length === 0 && actores === undefined) invalid();

  let updated: Record<string, any> | undefined = current;
  if (sets.length > 0) {
    params.push(current.id);
    updated = (
      await client.query(
        `update core.demandas
            set ${sets.join(", ")}
          where id = $${params.length}
          returning *`,
        params,
      )
    ).rows[0] as Record<string, any> | undefined;
    if (!updated) {
      throw new ApiError(404, "La demanda no existe.", "NOT_FOUND");
    }
  }

  await auditChange(client, {
    tabla: "core.demandas",
    registroId: current.id as string,
    accion: "UPDATE",
    usuarioId: ctx.usuarioId,
    rolCodigo: ctx.rolCodigo,
    antes: current,
    despues: updated,
  });

  if (actores !== undefined) {
    await reemplazarActoresDemanda(client, current.id as string, actores);
  }

  const detail = await getDemandaById(client, current.id as string);
  if (!detail) throw new Error("No se pudo leer la demanda actualizada.");
  return detail;
}

export async function deleteDemanda(
  client: PoolClient,
  ctx: DemandaWriteContext,
  ref: string,
  motivo?: string,
): Promise<void> {
  const current = await fetchDemandaRow(client, ref);
  if (!current) {
    throw new ApiError(404, "La demanda no existe.", "NOT_FOUND");
  }

  const anulacion = await anularRegistro(
    client,
    "demandas",
    String(current.id),
    motivo,
  );

  await auditChange(client, {
    tabla: "core.demandas",
    registroId: current.id as string,
    accion: "DELETE",
    usuarioId: ctx.usuarioId,
    rolCodigo: ctx.rolCodigo,
    antes: current,
    despues: { anuladoEn: anulacion.anuladoEn, motivo: anulacion.motivo },
  });
}

export async function restoreDemanda(
  client: PoolClient,
  ref: string,
): Promise<void> {
  const current = await fetchDemandaRow(client, ref);
  if (!current) {
    throw new ApiError(404, "La demanda no existe.", "NOT_FOUND");
  }

  await restaurarRegistro(client, "demandas", String(current.id));
}

/* ------------------------------------------------------------------ */
/* Evidencias de demanda (`core.demandas_evidencias`)                 */
/* ------------------------------------------------------------------ */

export const FUENTES_EVIDENCIA = [
  "Medios",
  "Institucional",
  "Relacionamiento",
] as const;

export type FuenteEvidencia = (typeof FUENTES_EVIDENCIA)[number];

export type DemandaEvidencia = {
  id: string;
  demandaId: string;
  fuenteTipo: FuenteEvidencia;
  urlReferencia: string | null;
  archivoAdjuntoUrl: string | null;
  fechaIncorporacion: string | null;
};

const EVIDENCIA_SELECT = `
  e.id,
  e.demanda_id,
  e.fuente_tipo,
  e.url_referencia,
  e.archivo_adjunto_url,
  to_char(e.fecha_incorporacion, 'YYYY-MM-DD') as fecha_incorporacion
`;

function mapDemandaEvidencia(row: Record<string, any>): DemandaEvidencia {
  return {
    id: row.id as string,
    demandaId: row.demanda_id as string,
    fuenteTipo: row.fuente_tipo as FuenteEvidencia,
    urlReferencia: (row.url_referencia as string | null) ?? null,
    archivoAdjuntoUrl: (row.archivo_adjunto_url as string | null) ?? null,
    fechaIncorporacion: (row.fecha_incorporacion as string | null) ?? null,
  };
}

function normalizeFuenteEvidencia(value: unknown): FuenteEvidencia {
  if (typeof value !== "string" || !value.trim()) {
    throw new ApiError(
      422,
      "La fuente de la evidencia es obligatoria.",
      "INVALID_INPUT",
    );
  }
  const key = value.trim().toLowerCase();
  const match = FUENTES_EVIDENCIA.find(
    (fuente) => fuente.toLowerCase() === key,
  );
  if (!match) {
    throw new ApiError(
      422,
      "La fuente debe ser Medios, Institucional o Relacionamiento.",
      "INVALID_INPUT",
    );
  }
  return match;
}

function optionalEvidenciaText(
  body: Record<string, unknown>,
  keys: readonly string[],
): string | null | undefined {
  const key = keys.find((candidate) => has(body, candidate));
  if (!key) return undefined;
  const value = body[key];
  if (value === null) return null;
  if (typeof value !== "string") invalid();
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function optionalEvidenciaFuente(
  body: Record<string, unknown>,
): FuenteEvidencia | undefined {
  const key = has(body, "fuenteTipo")
    ? "fuenteTipo"
    : has(body, "fuente_tipo")
      ? "fuente_tipo"
      : null;
  if (!key) return undefined;
  return normalizeFuenteEvidencia(body[key]);
}

function optionalEvidenciaFecha(
  body: Record<string, unknown>,
): string | null | undefined {
  const key = has(body, "fechaIncorporacion")
    ? "fechaIncorporacion"
    : has(body, "fecha_incorporacion")
      ? "fecha_incorporacion"
      : null;
  if (!key) return undefined;
  const value = body[key];
  if (value === null) return null;
  if (typeof value !== "string" || !isIsoDate(value)) {
    throw new ApiError(
      422,
      "La fecha de incorporación debe tener formato AAAA-MM-DD.",
      "INVALID_INPUT",
    );
  }
  return value;
}

async function resolveDemandaIdOr404(
  client: PoolClient,
  ref: string,
): Promise<string> {
  const current = await fetchDemandaRow(client, ref);
  if (!current) {
    throw new ApiError(404, "La demanda no existe.", "NOT_FOUND");
  }
  return String(current.id);
}

async function fetchDemandaEvidenciaRow(
  client: PoolClient,
  demandaId: string,
  evidenciaId: string,
): Promise<Record<string, any> | undefined> {
  const result = await client.query(
    `select ${EVIDENCIA_SELECT}
       from core.demandas_evidencias e
      where e.id = $1 and e.demanda_id = $2
      limit 1`,
    [evidenciaId, demandaId],
  );
  return result.rows[0] as Record<string, any> | undefined;
}

export async function listDemandaEvidencias(
  client: PoolClient,
  ref: string,
): Promise<DemandaEvidencia[]> {
  const demandaId = await resolveDemandaIdOr404(client, ref);
  const result = await client.query(
    `select ${EVIDENCIA_SELECT}
       from core.demandas_evidencias e
      where e.demanda_id = $1
      order by e.fecha_incorporacion desc, e.id`,
    [demandaId],
  );
  return result.rows.map((row) =>
    mapDemandaEvidencia(row as Record<string, any>),
  );
}

export async function createDemandaEvidencia(
  client: PoolClient,
  ctx: DemandaWriteContext,
  ref: string,
  body: unknown,
): Promise<DemandaEvidencia> {
  const demandaId = await resolveDemandaIdOr404(client, ref);
  const input = asObject(body);

  const fuenteKey = has(input, "fuenteTipo")
    ? "fuenteTipo"
    : has(input, "fuente_tipo")
      ? "fuente_tipo"
      : null;
  if (!fuenteKey) {
    throw new ApiError(
      422,
      "La fuente de la evidencia es obligatoria.",
      "INVALID_INPUT",
    );
  }
  const fuenteTipo = normalizeFuenteEvidencia(input[fuenteKey]);
  const urlReferencia =
    optionalEvidenciaText(input, ["urlReferencia", "url_referencia"]) ?? null;
  const archivoAdjuntoUrl =
    optionalEvidenciaText(input, ["archivoAdjuntoUrl", "archivo_adjunto_url"]) ??
    null;
  const fechaIncorporacion =
    optionalEvidenciaFecha(input) ?? null;

  const inserted = await client.query(
    `insert into core.demandas_evidencias
       (demanda_id, fuente_tipo, url_referencia, archivo_adjunto_url, fecha_incorporacion)
     values ($1, $2, $3, $4, coalesce($5::date, current_date))
     returning id, demanda_id, fuente_tipo, url_referencia, archivo_adjunto_url,
               to_char(fecha_incorporacion, 'YYYY-MM-DD') as fecha_incorporacion`,
    [demandaId, fuenteTipo, urlReferencia, archivoAdjuntoUrl, fechaIncorporacion],
  );
  const mapped = mapDemandaEvidencia(inserted.rows[0] as Record<string, any>);

  await auditChange(client, {
    tabla: "core.demandas_evidencias",
    registroId: mapped.id,
    accion: "INSERT",
    usuarioId: ctx.usuarioId,
    rolCodigo: ctx.rolCodigo,
    despues: mapped,
  });

  return mapped;
}

export async function updateDemandaEvidencia(
  client: PoolClient,
  ctx: DemandaWriteContext,
  ref: string,
  evidenciaId: string,
  body: unknown,
): Promise<DemandaEvidencia> {
  const demandaId = await resolveDemandaIdOr404(client, ref);
  if (!UUID.test(evidenciaId.trim())) {
    throw new ApiError(
      422,
      "El identificador de la evidencia no es válido.",
      "INVALID_INPUT",
    );
  }
  const id = evidenciaId.trim();
  const existing = await fetchDemandaEvidenciaRow(client, demandaId, id);
  if (!existing) {
    throw new ApiError(404, "La evidencia no existe.", "NOT_FOUND");
  }

  const input = asObject(body);
  const fuenteTipo = optionalEvidenciaFuente(input);
  const urlReferencia = optionalEvidenciaText(input, [
    "urlReferencia",
    "url_referencia",
  ]);
  const archivoAdjuntoUrl = optionalEvidenciaText(input, [
    "archivoAdjuntoUrl",
    "archivo_adjunto_url",
  ]);
  const fechaIncorporacion = optionalEvidenciaFecha(input);

  const sets: string[] = [];
  const params: unknown[] = [];
  const add = (column: string, value: unknown, cast = "") => {
    params.push(value);
    sets.push(`${column} = $${params.length}${cast}`);
  };
  if (fuenteTipo !== undefined) add("fuente_tipo", fuenteTipo);
  if (urlReferencia !== undefined) add("url_referencia", urlReferencia);
  if (archivoAdjuntoUrl !== undefined) {
    add("archivo_adjunto_url", archivoAdjuntoUrl);
  }
  if (fechaIncorporacion === null) {
    throw new ApiError(
      422,
      "La fecha de incorporación es obligatoria.",
      "INVALID_INPUT",
    );
  }
  if (fechaIncorporacion !== undefined) {
    add("fecha_incorporacion", fechaIncorporacion, "::date");
  }

  if (sets.length === 0) {
    return mapDemandaEvidencia(existing);
  }

  params.push(id, demandaId);
  const updated = await client.query(
    `update core.demandas_evidencias
        set ${sets.join(", ")}
      where id = $${params.length - 1} and demanda_id = $${params.length}
      returning id`,
    params,
  );
  if (updated.rowCount === 0) {
    throw new ApiError(404, "La evidencia no existe.", "NOT_FOUND");
  }

  const detail = await fetchDemandaEvidenciaRow(client, demandaId, id);
  const mapped = mapDemandaEvidencia(detail ?? existing);

  await auditChange(client, {
    tabla: "core.demandas_evidencias",
    registroId: mapped.id,
    accion: "UPDATE",
    usuarioId: ctx.usuarioId,
    rolCodigo: ctx.rolCodigo,
    antes: mapDemandaEvidencia(existing),
    despues: mapped,
  });

  return mapped;
}

export async function deleteDemandaEvidencia(
  client: PoolClient,
  ctx: DemandaWriteContext,
  ref: string,
  evidenciaId: string,
): Promise<void> {
  const demandaId = await resolveDemandaIdOr404(client, ref);
  if (!UUID.test(evidenciaId.trim())) {
    throw new ApiError(
      422,
      "El identificador de la evidencia no es válido.",
      "INVALID_INPUT",
    );
  }
  const id = evidenciaId.trim();
  const existing = await fetchDemandaEvidenciaRow(client, demandaId, id);
  if (!existing) {
    throw new ApiError(404, "La evidencia no existe.", "NOT_FOUND");
  }

  await client.query(
    `delete from core.demandas_evidencias where id = $1 and demanda_id = $2`,
    [id, demandaId],
  );

  const antes = mapDemandaEvidencia(existing);
  await auditChange(client, {
    tabla: "core.demandas_evidencias",
    registroId: antes.id,
    accion: "DELETE",
    usuarioId: ctx.usuarioId,
    rolCodigo: ctx.rolCodigo,
    antes,
  });
}
