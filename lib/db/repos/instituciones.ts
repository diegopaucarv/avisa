import type { PoolClient } from "pg";

import { auditChange } from "../audit";
import { filtroTexto } from "../busqueda";
import { ApiError } from "../errors";
import { ordenTexto, parsearOrden } from "../orden";

/**
 * Instituciones públicas (entidades) y sus oficinas/direcciones (unidades
 * orgánicas). La tabla `core.institucion` se nutre de `core.entidades` y
 * `core.cat_unidades_organicas`; los contactos salen de
 * `core.vw_institucion_contactos` (actores públicos por dominio de correo).
 */
export type InstitucionListQuery = {
  q?: string;
  tipo?: string;
  entidad?: string;
  estado?: string;
  sort?: string;
  page?: number;
  pageSize?: number;
};

export type InstitucionItem = {
  id: string;
  clave: string;
  entidadId: number | null;
  unidadOrganicaId: number | null;
  siglas: string;
  nombre: string;
  tipo: "entidad" | "unidad";
  padreId: string | null;
  estado: string | null;
  contactos: number;
};

export type InstitucionContacto = {
  actorUid: string;
  nombre: string;
  cargo: string | null;
  email: string | null;
  telefono: string | null;
  activo: boolean;
};

export type InstitucionListResult = {
  items: InstitucionItem[];
  total: number;
  page: number;
  pageSize: number;
  generatedAt: string;
};

const SORTS_INSTITUCIONES: Record<string, string> = {
  reciente: "i.creado_en",
  siglas: ordenTexto("i.siglas"),
  nombre: ordenTexto("i.nombre"),
  tipo: ordenTexto("i.tipo"),
  estado: ordenTexto("coalesce(i.estado, '')"),
  contactos: "contactos",
};

function ordenInstituciones(sort: string | undefined): string {
  return parsearOrden(
    sort,
    SORTS_INSTITUCIONES,
    "i.creado_en desc nulls last, i.siglas asc",
    { desempate: "i.id asc" },
  );
}

function mapInstitucion(row: Record<string, unknown>): InstitucionItem {
  return {
    id: row.id as string,
    clave: row.clave as string,
    entidadId: row.entidad_id === null ? null : Number(row.entidad_id),
    unidadOrganicaId:
      row.unidad_organica_id === null ? null : Number(row.unidad_organica_id),
    siglas: row.siglas as string,
    nombre: row.nombre as string,
    tipo: row.tipo === "unidad" ? "unidad" : "entidad",
    padreId: row.padre_id as string | null,
    estado: row.estado as string | null,
    contactos: Number(row.contactos ?? 0),
  };
}

export async function listarInstituciones(
  client: PoolClient,
  query: InstitucionListQuery,
): Promise<InstitucionListResult> {
  const params: unknown[] = [];
  const where: string[] = [];
  const bind = (value: unknown) => {
    params.push(value);
    return `$${params.length}`;
  };

  const porTexto = filtroTexto(
    ["i.siglas", "i.nombre", "coalesce(i.estado, '')"],
    query.q,
    bind,
  );
  if (porTexto) where.push(porTexto);
  if (query.tipo?.trim()) where.push(`i.tipo = ${bind(query.tipo.trim())}`);
  if (query.entidad?.trim()) {
    const entidad = Number(query.entidad);
    if (Number.isInteger(entidad) && entidad > 0) {
      where.push(`i.entidad_id = ${bind(entidad)}`);
    }
  }
  if (query.estado?.trim()) {
    where.push(`core.normalizar_ref(coalesce(i.estado, '')) = core.normalizar_ref(${bind(query.estado.trim())})`);
  }

  const page = Math.max(1, Math.trunc(query.page ?? 1));
  const pageSize = Math.min(100, Math.max(1, Math.trunc(query.pageSize ?? 25)));
  const order = ordenInstituciones(query.sort);

  const sql = `
    select i.id::text as id,
           i.clave,
           i.entidad_id,
           i.unidad_organica_id,
           i.siglas,
           i.nombre,
           i.tipo,
           i.padre_id::text as padre_id,
           i.estado,
           (select count(*)::int
              from core.vw_institucion_contactos c
             where c.institucion_id = coalesce(
               (select e.id
                  from core.institucion e
                 where e.entidad_id = i.entidad_id and e.tipo = 'entidad'),
               i.id
             )) as contactos,
           count(*) over()::int as total
      from core.institucion i
      ${where.length ? `where ${where.join(" and ")}` : ""}
     order by ${order}
     limit ${bind(pageSize)} offset ${bind((page - 1) * pageSize)}
  `;

  const result = await client.query(sql, params);
  const total = result.rows[0]?.total ?? 0;

  return {
    items: result.rows.map(mapInstitucion),
    total,
    page,
    pageSize,
    generatedAt: new Date().toISOString(),
  };
}

export async function getInstitucion(
  client: PoolClient,
  ref: string,
): Promise<InstitucionItem | null> {
  const result = await client.query(
    `select i.id::text as id,
            i.clave,
            i.entidad_id,
            i.unidad_organica_id,
            i.siglas,
            i.nombre,
            i.tipo,
            i.padre_id::text as padre_id,
            i.estado,
            (select count(*)::int
               from core.vw_institucion_contactos c
              where c.institucion_id = coalesce(
                (select e.id
                   from core.institucion e
                  where e.entidad_id = i.entidad_id and e.tipo = 'entidad'),
                i.id
              )) as contactos
       from core.institucion i
      where i.id::text = $1 or i.clave = $1
      limit 1`,
    [ref],
  );
  const row = result.rows[0];
  return row ? mapInstitucion(row) : null;
}

export type InstitucionWriteContext = {
  usuarioId: string;
  rolCodigo: string;
};

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function asObject(body: unknown): Record<string, unknown> {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new ApiError(422, "Datos inválidos.", "INVALID_INPUT");
  }
  return body as Record<string, unknown>;
}

function has(body: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(body, key);
}

function textoRequerido(
  body: Record<string, unknown>,
  key: string,
  mensaje: string,
): string {
  const value = body[key];
  if (typeof value !== "string" || !value.trim()) {
    throw new ApiError(422, mensaje, "CAMPO_REQUERIDO");
  }
  return value.trim();
}

function textoOpcional(
  body: Record<string, unknown>,
  key: string,
  etiqueta: string,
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
  return trimmed ? trimmed : null;
}

function uuidOpcional(
  body: Record<string, unknown>,
  key: string,
  etiqueta: string,
): string | null | undefined {
  if (!has(body, key)) return undefined;
  const value = body[key];
  if (value === null) return null;
  if (typeof value !== "string") {
    throw new ApiError(
      422,
      `El campo «${etiqueta}» no es un identificador válido.`,
      "UUID_INVALIDO",
    );
  }
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (!UUID_RE.test(trimmed)) {
    throw new ApiError(
      422,
      `El campo «${etiqueta}» no es un identificador válido.`,
      "UUID_INVALIDO",
    );
  }
  return trimmed;
}

function normalizarTipoInstitucion(value: string): "entidad" | "unidad" {
  const clave = value.trim().toLowerCase();
  if (clave === "entidad" || clave === "unidad") return clave;
  throw new ApiError(
    422,
    "El tipo de la institución debe ser «entidad» o «unidad».",
    "TIPO_INVALIDO",
  );
}

async function exigirPermiso(
  client: PoolClient,
  accion: "crear" | "editar",
): Promise<void> {
  const result = await client.query<{ puede: boolean }>(
    `select core.puede_${accion}() as puede`,
  );
  if (result.rows[0]?.puede !== true) {
    throw new ApiError(
      403,
      accion === "crear"
        ? "Su rol no puede crear instituciones."
        : "Su rol no puede editar instituciones.",
      "SIN_PERMISO",
    );
  }
}

async function validarPadreInstitucion(
  client: PoolClient,
  padreId: string,
  actualId: string | null,
): Promise<void> {
  if (actualId && padreId === actualId) {
    throw new ApiError(
      422,
      "Una institución no puede ser su propia padre.",
      "PADRE_INVALIDO",
    );
  }
  const existe = await client.query(
    `select 1 from core.institucion where id = $1::uuid`,
    [padreId],
  );
  if (!existe.rowCount) {
    throw new ApiError(
      422,
      "La institución padre no existe.",
      "PADRE_NO_ENCONTRADO",
    );
  }
  if (actualId) {
    const ciclo = await client.query(
      `with recursive descendientes as (
         select id from core.institucion where padre_id = $1::uuid
         union
         select i.id
           from core.institucion i
           join descendientes d on i.padre_id = d.id
       )
       select 1 from descendientes where id = $2::uuid limit 1`,
      [actualId, padreId],
    );
    if (ciclo.rowCount) {
      throw new ApiError(
        422,
        "La institución padre no puede ser descendiente de la propia institución.",
        "PADRE_INVALIDO",
      );
    }
  }
}

export async function createInstitucion(
  client: PoolClient,
  ctx: InstitucionWriteContext,
  body: unknown,
): Promise<InstitucionItem> {
  await exigirPermiso(client, "crear");
  const input = asObject(body);
  const siglas = textoRequerido(
    input,
    "siglas",
    "Las siglas de la institución son obligatorias.",
  );
  const nombre = textoRequerido(
    input,
    "nombre",
    "El nombre de la institución es obligatorio.",
  );
  const tipoRaw = textoOpcional(input, "tipo", "tipo");
  const tipo =
    tipoRaw === null || tipoRaw === undefined
      ? "entidad"
      : normalizarTipoInstitucion(tipoRaw);
  const claveInput = textoOpcional(input, "clave", "clave");
  if (claveInput) {
    const duplicada = await client.query(
      `select 1 from core.institucion where clave = $1`,
      [claveInput],
    );
    if (duplicada.rowCount) {
      throw new ApiError(
        409,
        "Ya existe una institución con esa clave.",
        "CLAVE_DUPLICADA",
      );
    }
  }
  const padreId = uuidOpcional(input, "padreId", "institución padre");
  if (padreId) await validarPadreInstitucion(client, padreId, null);
  const estado = textoOpcional(input, "estado", "estado");
  const estadoFinal = estado === undefined ? "Activo" : estado;

  const inserted = await client.query(
    `insert into core.institucion (clave, siglas, nombre, tipo, padre_id, estado)
     values (coalesce($1, 'manual:' || gen_random_uuid()::text), $2, $3, $4, $5, $6)
     returning id`,
    [claveInput ?? null, siglas, nombre, tipo, padreId ?? null, estadoFinal],
  );
  const id = inserted.rows[0]?.id as string;
  await auditChange(client, {
    tabla: "core.institucion",
    registroId: id,
    accion: "INSERT",
    usuarioId: ctx.usuarioId,
    rolCodigo: ctx.rolCodigo,
    despues: {
      clave: claveInput ?? null,
      siglas,
      nombre,
      tipo,
      padreId: padreId ?? null,
      estado: estadoFinal,
    },
  });

  const institucion = await getInstitucion(client, id);
  if (!institucion) {
    throw new Error("No se pudo leer la institución recién creada.");
  }
  return institucion;
}

export async function updateInstitucion(
  client: PoolClient,
  ctx: InstitucionWriteContext,
  ref: string,
  body: unknown,
): Promise<InstitucionItem> {
  await exigirPermiso(client, "editar");
  const input = asObject(body);
  const currentResult = await client.query<Record<string, unknown>>(
    `select * from core.institucion where id::text = $1 or clave = $1 limit 1`,
    [ref],
  );
  const current = currentResult.rows[0];
  if (!current) {
    throw new ApiError(404, "La institución no existe.", "NOT_FOUND");
  }
  const id = current.id as string;

  const sets: string[] = [];
  const params: unknown[] = [];
  const add = (column: string, value: unknown) => {
    params.push(value);
    sets.push(`${column} = $${params.length}`);
  };

  const clave = textoOpcional(input, "clave", "clave");
  if (clave !== undefined) {
    if (clave === null) {
      throw new ApiError(
        422,
        "La clave de la institución es obligatoria.",
        "CAMPO_REQUERIDO",
      );
    }
    if (clave !== current.clave) {
      const duplicada = await client.query(
        `select 1 from core.institucion where clave = $1 and id <> $2`,
        [clave, id],
      );
      if (duplicada.rowCount) {
        throw new ApiError(
          409,
          "Ya existe una institución con esa clave.",
          "CLAVE_DUPLICADA",
        );
      }
      add("clave", clave);
    }
  }

  const siglas = textoOpcional(input, "siglas", "siglas");
  if (siglas !== undefined) {
    if (siglas === null) {
      throw new ApiError(
        422,
        "Las siglas de la institución son obligatorias.",
        "CAMPO_REQUERIDO",
      );
    }
    add("siglas", siglas);
  }
  const nombre = textoOpcional(input, "nombre", "nombre");
  if (nombre !== undefined) {
    if (nombre === null) {
      throw new ApiError(
        422,
        "El nombre de la institución es obligatorio.",
        "CAMPO_REQUERIDO",
      );
    }
    add("nombre", nombre);
  }
  const tipoRaw = textoOpcional(input, "tipo", "tipo");
  if (tipoRaw !== undefined) {
    if (tipoRaw === null) {
      throw new ApiError(
        422,
        "El tipo de la institución es obligatorio.",
        "CAMPO_REQUERIDO",
      );
    }
    add("tipo", normalizarTipoInstitucion(tipoRaw));
  }
  const padreId = uuidOpcional(input, "padreId", "institución padre");
  if (padreId !== undefined) {
    if (padreId === null) {
      add("padre_id", null);
    } else {
      await validarPadreInstitucion(client, padreId, id);
      add("padre_id", padreId);
    }
  }
  const estado = textoOpcional(input, "estado", "estado");
  if (estado !== undefined) add("estado", estado);

  if (sets.length === 0) {
    throw new ApiError(422, "No hay cambios para guardar.", "SIN_CAMBIOS");
  }
  params.push(id);
  const updated = await client.query(
    `update core.institucion
        set ${sets.join(", ")}
      where id = $${params.length}
      returning *`,
    params,
  );
  const row = updated.rows[0] as Record<string, unknown>;
  await auditChange(client, {
    tabla: "core.institucion",
    registroId: id,
    accion: "UPDATE",
    usuarioId: ctx.usuarioId,
    rolCodigo: ctx.rolCodigo,
    antes: current,
    despues: row,
  });

  const institucion = await getInstitucion(client, id);
  if (!institucion) {
    throw new Error("No se pudo leer la institución actualizada.");
  }
  return institucion;
}

export async function listarContactosInstitucion(
  client: PoolClient,
  institucionId: string,
): Promise<InstitucionContacto[]> {
  const result = await client.query(
    `select c.actor_uid::text as actor_uid,
            c.nombre_actual as nombre,
            c.cargo_actual as cargo,
            c.email_contacto as email,
            c.telefono_contacto as telefono,
            c.activo
       from core.vw_institucion_contactos c
      where c.institucion_id = coalesce(
        (select e.id
           from core.institucion e
          where e.entidad_id = (select entidad_id from core.institucion where id = $1::uuid)
            and e.tipo = 'entidad'),
        $1::uuid
      )
      order by c.nombre_actual asc`,
    [institucionId],
  );

  return result.rows.map((row) => ({
    actorUid: row.actor_uid as string,
    nombre: row.nombre as string,
    cargo: row.cargo as string | null,
    email: row.email as string | null,
    telefono: row.telefono as string | null,
    activo: row.activo === true,
  }));
}
