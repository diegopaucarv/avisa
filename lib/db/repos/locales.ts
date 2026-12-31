import type { PoolClient } from "pg";

import { auditChange } from "../audit";
import { filtroTexto } from "../busqueda";
import { nextSequentialCode } from "../codes";
import { ApiError } from "../errors";
import { ordenTexto, parsearOrden } from "../orden";

/**
 * Locales y sedes de reunión (`core.locales`).
 *
 * La tabla no tiene RLS ni clasificación: son datos operativos de dónde se
 * reúne un espacio de diálogo (Guía §8.2.5 y Anexo 16, columna «Lugar»). Aun
 * así la consulta pasa por `withSession` como el resto de la API para no abrir
 * una vía de acceso distinta al pool.
 *
 * `contacto_celular` y `contacto_email` son datos de contacto operativo del
 * local, no PII de actores; la pantalla los oculta a quien no puede ver PII.
 */
const LOCAL_SELECT = `
  l.id::text as id,
  l.codigo,
  l.nombre,
  l.distrito_id,
  d.nombre as distrito,
  p.nombre as provincia,
  rg.nombre as region,
  l.direccion,
  l.ubicacion_ref,
  l.aforo,
  l.ingresos,
  l.tiene_proyector,
  l.tiene_equipos_computo,
  l.tiene_audio_micro,
  l.contacto_nombre,
  l.contacto_celular,
  l.contacto_email,
  l.recomendacion,
  l.foto_url,
  l.activo
`;

const LOCAL_FROM = `
  from core.locales l
  left join core.distritos d on d.id = l.distrito_id
  left join core.provincias p on p.id = d.provincia_id
  left join core.regiones rg on rg.id = p.region_id
`;

export type LocalListQuery = {
  q?: string;
  /** `true`/`false` en texto; se ignora cualquier otro valor. */
  activo?: string;
  /**
   * `core.distritos.id` exacto. Desde `migration/48_locales_distritos.sql` los
   * 27 locales tienen `distrito_id`, así que el filtro devuelve filas. La UI no
   * lo ofrece por falta de control, no de dato: `locales.page.ts` filtra por
   * texto y disponibilidad.
   */
  distritoId?: string;
  sort?: string;
  page?: number;
  pageSize?: number;
};

/** Columnas ordenables (`sort=columna:asc|desc`) sobre todos los registros. */
const SORTS_LOCALES: Record<string, string> = {
  reciente: "l.updated_at",
  nombre: ordenTexto("l.nombre"),
  actualizado: "l.updated_at",
  region: ordenTexto("coalesce(rg.nombre, '')"),
  distrito: ordenTexto("coalesce(d.nombre, '')"),
  contacto: ordenTexto("coalesce(l.contacto_nombre, '')"),
  proyector: "l.tiene_proyector",
  computo: "l.tiene_equipos_computo",
  audio: "l.tiene_audio_micro",
  disponible: "l.activo",
};

/**
 * Fila de `core.local_responsables`: la relación 1→N que sustituye a las
 * columnas `contacto_*` del local. El contacto heredado se conserva abajo.
 */
export type ResponsableLocal = {
  id: string;
  nombre: string | null;
  correo: string | null;
  telefono: string | null;
};

export type LocalListItem = {
  id: string;
  codigo: string;
  nombre: string;
  distritoId: number | null;
  /**
   * Distrito, provincia y región se resuelven por la cadena local → distrito →
   * provincia → región; `null` si el local no tiene distrito asignado.
   */
  distrito: string | null;
  provincia: string | null;
  region: string | null;
  direccion: string | null;
  ubicacionRef: string | null;
  aforo: number | null;
  ingresos: string | null;
  tieneProyector: boolean | null;
  tieneEquiposComputo: boolean | null;
  tieneAudioMicro: boolean | null;
  /** Responsables relacionados (`core.local_responsables`); vacío si no hay. */
  responsables: ResponsableLocal[];
  /** Primer responsable aplanado; cae al contacto heredado si no hay. */
  responsable: string | null;
  correo: string | null;
  telefono: string | null;
  /** Contacto heredado: se conserva para no perder lo que la API ya exponía. */
  contactoNombre: string | null;
  contactoCelular: string | null;
  contactoEmail: string | null;
  recomendacion: string | null;
  fotoUrl: string | null;
  activo: boolean;
  /** Alias de `activo` con el vocabulario del modal (`disponible`). */
  disponible: boolean;
};

export type LocalListResult = {
  items: LocalListItem[];
  total: number;
  page: number;
  pageSize: number;
  generatedAt: string;
};

function mapLocal(
  row: Record<string, unknown>,
  responsables: ResponsableLocal[] = [],
): LocalListItem {
  const principal = responsables[0];
  const contactoNombre = row.contacto_nombre as string | null;
  const contactoCelular = row.contacto_celular as string | null;
  const contactoEmail = row.contacto_email as string | null;

  return {
    id: row.id as string,
    codigo: row.codigo as string,
    nombre: row.nombre as string,
    distritoId: row.distrito_id as number | null,
    distrito: row.distrito as string | null,
    provincia: row.provincia as string | null,
    region: row.region as string | null,
    direccion: row.direccion as string | null,
    ubicacionRef: row.ubicacion_ref as string | null,
    aforo: row.aforo as number | null,
    ingresos: row.ingresos as string | null,
    tieneProyector: row.tiene_proyector as boolean | null,
    tieneEquiposComputo: row.tiene_equipos_computo as boolean | null,
    tieneAudioMicro: row.tiene_audio_micro as boolean | null,
    responsables,
    responsable: principal?.nombre ?? contactoNombre,
    correo: principal?.correo ?? contactoEmail,
    telefono: principal?.telefono ?? contactoCelular,
    contactoNombre,
    contactoCelular,
    contactoEmail,
    recomendacion: row.recomendacion as string | null,
    fotoUrl: row.foto_url as string | null,
    activo: row.activo as boolean,
    disponible: row.activo as boolean,
  };
}

/** Acepta las grafías que usan los filtros de la API; cualquier otra se ignora. */
function leerBooleano(valor: string | undefined): boolean | undefined {
  if (!valor) return undefined;
  const limpio = valor.trim().toLowerCase();
  if (["true", "1", "si", "sí"].includes(limpio)) return true;
  if (["false", "0", "no"].includes(limpio)) return false;
  return undefined;
}

export async function listLocales(
  client: PoolClient,
  query: LocalListQuery,
): Promise<LocalListResult> {
  const params: unknown[] = [];
  const where: string[] = [];
  const bind = (value: unknown) => {
    params.push(value);
    return `$${params.length}`;
  };

  const porTexto = filtroTexto(
    [
      "l.nombre",
      "l.codigo",
      "coalesce(l.direccion, '')",
      "coalesce(d.nombre, '')",
    ],
    query.q,
    bind,
  );
  if (porTexto) where.push(porTexto);

  const activo = leerBooleano(query.activo);
  if (activo !== undefined) where.push(`l.activo = ${bind(activo)}`);

  const distritoId = query.distritoId?.trim();
  if (distritoId) {
    const id = Number(distritoId);
    if (Number.isInteger(id) && id > 0)
      where.push(`l.distrito_id = ${bind(id)}`);
  }

  const page = Math.max(1, Math.trunc(query.page ?? 1));
  const pageSize = Math.min(100, Math.max(1, Math.trunc(query.pageSize ?? 25)));
  // Orden por defecto: última modificación (migración 125).
  const order = parsearOrden(
    query.sort,
    SORTS_LOCALES,
    "l.updated_at desc nulls last, l.nombre asc, l.id asc",
    { desempate: "l.id asc" },
  );

  const sql = `
    select ${LOCAL_SELECT},
           count(*) over()::int as total
    ${LOCAL_FROM}
    ${where.length ? `where ${where.join(" and ")}` : ""}
    order by ${order}
    limit ${bind(pageSize)} offset ${bind((page - 1) * pageSize)}
  `;

  const result = await client.query(sql, params);
  const total = (result.rows[0]?.total as number | undefined) ?? 0;

  const ids = result.rows.map((row) => row.id as string);
  const responsablesPorLocal = await responsablesDeLocales(client, ids);

  return {
    items: result.rows.map((row) =>
      mapLocal(row, responsablesPorLocal.get(row.id as string) ?? []),
    ),
    total,
    page,
    pageSize,
    generatedAt: new Date().toISOString(),
  };
}

async function responsablesDeLocales(
  client: PoolClient,
  ids: string[],
): Promise<Map<string, ResponsableLocal[]>> {
  const responsablesPorLocal = new Map<string, ResponsableLocal[]>();
  if (ids.length === 0) return responsablesPorLocal;

  const responsables = await client.query(
    `
      select local_id::text as local_id,
             id::text as id,
             nombre,
             correo,
             telefono
        from core.local_responsables
       where local_id = any($1::uuid[])
       order by created_at asc
    `,
    [ids],
  );

  for (const fila of responsables.rows) {
    const localId = fila.local_id as string;
    const lista = responsablesPorLocal.get(localId) ?? [];
    lista.push({
      id: fila.id as string,
      nombre: fila.nombre as string | null,
      correo: fila.correo as string | null,
      telefono: fila.telefono as string | null,
    });
    responsablesPorLocal.set(localId, lista);
  }

  return responsablesPorLocal;
}

export async function getLocal(
  client: PoolClient,
  ref: string,
): Promise<LocalListItem | null> {
  const result = await client.query(
    `select ${LOCAL_SELECT}
       ${LOCAL_FROM}
      where l.id::text = $1 or l.codigo = $1
      limit 1`,
    [ref],
  );
  const row = result.rows[0];
  if (!row) return null;
  const responsables = await responsablesDeLocales(client, [row.id as string]);
  return mapLocal(row, responsables.get(row.id as string) ?? []);
}

export type LocalWriteContext = {
  usuarioId: string;
  rolCodigo: string;
};

function normalizarRef(value: string | null | undefined): string {
  const mapa: Record<string, string> = {
    á: "a",
    é: "e",
    í: "i",
    ó: "o",
    ú: "u",
    ü: "u",
    ñ: "n",
  };
  return (value ?? "")
    .toLowerCase()
    .replace(/[áéíóúüñ]/g, (c) => mapa[c] ?? c)
    .replace(/[\s_-]+/g, "");
}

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

function booleanoNullable(
  body: Record<string, unknown>,
  key: string,
  etiqueta: string,
): boolean | null | undefined {
  if (!has(body, key)) return undefined;
  const value = body[key];
  if (value === null) return null;
  if (typeof value !== "boolean") {
    throw new ApiError(
      422,
      `El campo «${etiqueta}» debe ser verdadero o falso.`,
      "CAMPO_INVALIDO",
    );
  }
  return value;
}

function leerAforo(
  body: Record<string, unknown>,
): number | null | undefined {
  if (!has(body, "aforo")) return undefined;
  const value = body.aforo;
  if (value === null) return null;
  let numero: number;
  if (typeof value === "number") {
    numero = value;
  } else if (typeof value === "string" && /^-?\d+$/.test(value.trim())) {
    numero = Number(value.trim());
  } else {
    throw new ApiError(
      422,
      "El aforo debe ser un número entero mayor o igual a cero.",
      "AFORO_INVALIDO",
    );
  }
  if (!Number.isInteger(numero) || numero < 0) {
    throw new ApiError(
      422,
      "El aforo debe ser un número entero mayor o igual a cero.",
      "AFORO_INVALIDO",
    );
  }
  return numero;
}

function leerDistritoRef(
  body: Record<string, unknown>,
): { present: boolean; ref: string | null } {
  if (has(body, "distritoId")) {
    const value = body.distritoId;
    if (value === null) return { present: true, ref: null };
    if (typeof value === "number" && Number.isFinite(value)) {
      return { present: true, ref: String(value) };
    }
    if (typeof value !== "string") {
      throw new ApiError(
        422,
        "El campo «distrito» debe ser texto o un identificador.",
        "CAMPO_INVALIDO",
      );
    }
    const trimmed = value.trim();
    return { present: true, ref: trimmed ? trimmed : null };
  }
  if (has(body, "distrito")) {
    const value = body.distrito;
    if (value === null) return { present: true, ref: null };
    if (typeof value !== "string") {
      throw new ApiError(
        422,
        "El campo «distrito» debe ser texto.",
        "CAMPO_INVALIDO",
      );
    }
    const trimmed = value.trim();
    return { present: true, ref: trimmed ? trimmed : null };
  }
  return { present: false, ref: null };
}

async function resolveDistritoId(
  client: PoolClient,
  ref: string,
  provincia: string | null,
  region: string | null,
): Promise<number> {
  const result = await client.query<{
    id: number;
    provincia: string | null;
    region: string | null;
  }>(
    `select d.id, p.nombre as provincia, r.nombre as region
       from core.distritos d
       left join core.provincias p on p.id = d.provincia_id
       left join core.regiones r on r.id = p.region_id
      where d.id::text = $1
         or core.normalizar_ref(d.nombre) = core.normalizar_ref($1)`,
    [ref],
  );
  let rows = result.rows;
  if (rows.length === 0) {
    throw new ApiError(
      422,
      "El distrito indicado no existe.",
      "DISTRITO_NO_ENCONTRADO",
    );
  }
  if (rows.length > 1) {
    const prov = normalizarRef(provincia);
    const reg = normalizarRef(region);
    if (prov) rows = rows.filter((row) => normalizarRef(row.provincia) === prov);
    if (reg) rows = rows.filter((row) => normalizarRef(row.region) === reg);
    if (rows.length === 0) {
      throw new ApiError(
        422,
        "El distrito indicado no coincide con la provincia o región.",
        "DISTRITO_NO_ENCONTRADO",
      );
    }
    if (rows.length > 1) {
      throw new ApiError(
        422,
        "El distrito indicado es ambiguo; indica su id.",
        "DISTRITO_AMBIGUO",
      );
    }
  }
  return rows[0].id;
}

function leerDisponible(
  body: Record<string, unknown>,
): boolean | undefined {
  if (has(body, "disponible")) {
    return booleanoOpcional(body, "disponible", "disponible");
  }
  if (has(body, "activo")) {
    return booleanoOpcional(body, "activo", "activo");
  }
  return undefined;
}

export async function createLocal(
  client: PoolClient,
  ctx: LocalWriteContext,
  body: unknown,
): Promise<LocalListItem> {
  const input = asObject(body);
  const nombre = textoRequerido(
    input,
    "nombre",
    "El nombre del local es obligatorio.",
  );
  const codigoInput = textoOpcional(input, "codigo", "código");
  const codigo =
    codigoInput ??
    (await nextSequentialCode(client, "core.locales", "codigo", "LOC-", 3));
  if (codigoInput) {
    const duplicado = await client.query(
      `select 1 from core.locales where codigo = $1`,
      [codigo],
    );
    if (duplicado.rowCount) {
      throw new ApiError(
        409,
        "Ya existe un local con ese código.",
        "CODIGO_DUPLICADO",
      );
    }
  }

  const distritoRef = leerDistritoRef(input);
  const provincia = textoOpcional(input, "provincia", "provincia") ?? null;
  const region = textoOpcional(input, "region", "región") ?? null;
  const distritoId =
    distritoRef.present && distritoRef.ref
      ? await resolveDistritoId(client, distritoRef.ref, provincia, region)
      : null;
  const direccion =
    textoOpcional(input, "direccion", "dirección") ?? null;
  const ubicacionRef =
    textoOpcional(input, "ubicacionRef", "referencia de ubicación") ?? null;
  const aforo = leerAforo(input) ?? null;
  const ingresos = textoOpcional(input, "ingresos", "ingresos") ?? null;
  const tieneProyector =
    booleanoNullable(input, "tieneProyector", "tiene proyector") ?? null;
  const tieneEquiposComputo =
    booleanoNullable(
      input,
      "tieneEquiposComputo",
      "tiene equipos de cómputo",
    ) ?? null;
  const tieneAudioMicro =
    booleanoNullable(input, "tieneAudioMicro", "tiene audio y micrófono") ??
    null;
  const contactoNombre =
    textoOpcional(input, "contactoNombre", "nombre de contacto") ?? null;
  const contactoCelular =
    textoOpcional(input, "contactoCelular", "celular de contacto") ?? null;
  const contactoEmail =
    textoOpcional(input, "contactoEmail", "correo de contacto") ?? null;
  const recomendacion =
    textoOpcional(input, "recomendacion", "recomendación") ?? null;
  const activo = leerDisponible(input) ?? true;

  const inserted = await client.query(
    `insert into core.locales
       (codigo, nombre, distrito_id, direccion, ubicacion_ref, aforo, ingresos,
        tiene_proyector, tiene_equipos_computo, tiene_audio_micro,
        contacto_nombre, contacto_celular, contacto_email, recomendacion, activo)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
     returning *`,
    [
      codigo,
      nombre,
      distritoId,
      direccion,
      ubicacionRef,
      aforo,
      ingresos,
      tieneProyector,
      tieneEquiposComputo,
      tieneAudioMicro,
      contactoNombre,
      contactoCelular,
      contactoEmail,
      recomendacion,
      activo,
    ],
  );
  const row = inserted.rows[0] as Record<string, unknown>;
  const id = row.id as string;
  await auditChange(client, {
    tabla: "core.locales",
    registroId: id,
    accion: "INSERT",
    usuarioId: ctx.usuarioId,
    rolCodigo: ctx.rolCodigo,
    despues: row,
  });

  const local = await getLocal(client, id);
  if (!local) throw new Error("No se pudo leer el local recién creado.");
  return local;
}

export async function updateLocal(
  client: PoolClient,
  ctx: LocalWriteContext,
  ref: string,
  body: unknown,
): Promise<LocalListItem> {
  const input = asObject(body);
  const currentResult = await client.query<Record<string, unknown>>(
    `select * from core.locales where id::text = $1 or codigo = $1 limit 1`,
    [ref],
  );
  const current = currentResult.rows[0];
  if (!current) {
    throw new ApiError(404, "El local no existe.", "NOT_FOUND");
  }
  const id = current.id as string;

  const sets: string[] = [];
  const params: unknown[] = [];
  const add = (column: string, value: unknown) => {
    params.push(value);
    sets.push(`${column} = $${params.length}`);
  };

  const codigo = textoOpcional(input, "codigo", "código");
  if (codigo !== undefined) {
    if (codigo === null) {
      throw new ApiError(
        422,
        "El código del local es obligatorio.",
        "CAMPO_REQUERIDO",
      );
    }
    if (codigo !== current.codigo) {
      const duplicado = await client.query(
        `select 1 from core.locales where codigo = $1 and id <> $2`,
        [codigo, id],
      );
      if (duplicado.rowCount) {
        throw new ApiError(
          409,
          "Ya existe un local con ese código.",
          "CODIGO_DUPLICADO",
        );
      }
      add("codigo", codigo);
    }
  }

  const nombre = textoOpcional(input, "nombre", "nombre");
  if (nombre !== undefined) {
    if (nombre === null) {
      throw new ApiError(
        422,
        "El nombre del local es obligatorio.",
        "CAMPO_REQUERIDO",
      );
    }
    add("nombre", nombre);
  }

  const distritoRef = leerDistritoRef(input);
  if (distritoRef.present) {
    if (distritoRef.ref === null) {
      add("distrito_id", null);
    } else {
      const provincia = textoOpcional(input, "provincia", "provincia") ?? null;
      const region = textoOpcional(input, "region", "región") ?? null;
      add(
        "distrito_id",
        await resolveDistritoId(client, distritoRef.ref, provincia, region),
      );
    }
  }

  const direccion = textoOpcional(input, "direccion", "dirección");
  if (direccion !== undefined) add("direccion", direccion);
  const ubicacionRef = textoOpcional(
    input,
    "ubicacionRef",
    "referencia de ubicación",
  );
  if (ubicacionRef !== undefined) add("ubicacion_ref", ubicacionRef);
  const aforo = leerAforo(input);
  if (aforo !== undefined) add("aforo", aforo);
  const ingresos = textoOpcional(input, "ingresos", "ingresos");
  if (ingresos !== undefined) add("ingresos", ingresos);
  const tieneProyector = booleanoNullable(
    input,
    "tieneProyector",
    "tiene proyector",
  );
  if (tieneProyector !== undefined) add("tiene_proyector", tieneProyector);
  const tieneEquiposComputo = booleanoNullable(
    input,
    "tieneEquiposComputo",
    "tiene equipos de cómputo",
  );
  if (tieneEquiposComputo !== undefined) {
    add("tiene_equipos_computo", tieneEquiposComputo);
  }
  const tieneAudioMicro = booleanoNullable(
    input,
    "tieneAudioMicro",
    "tiene audio y micrófono",
  );
  if (tieneAudioMicro !== undefined) add("tiene_audio_micro", tieneAudioMicro);
  const contactoNombre = textoOpcional(
    input,
    "contactoNombre",
    "nombre de contacto",
  );
  if (contactoNombre !== undefined) add("contacto_nombre", contactoNombre);
  const contactoCelular = textoOpcional(
    input,
    "contactoCelular",
    "celular de contacto",
  );
  if (contactoCelular !== undefined) add("contacto_celular", contactoCelular);
  const contactoEmail = textoOpcional(
    input,
    "contactoEmail",
    "correo de contacto",
  );
  if (contactoEmail !== undefined) add("contacto_email", contactoEmail);
  const recomendacion = textoOpcional(
    input,
    "recomendacion",
    "recomendación",
  );
  if (recomendacion !== undefined) add("recomendacion", recomendacion);
  const disponible = leerDisponible(input);
  if (disponible !== undefined) add("activo", disponible);

  if (sets.length === 0) {
    throw new ApiError(422, "No hay cambios para guardar.", "SIN_CAMBIOS");
  }
  params.push(id);
  const updated = await client.query(
    `update core.locales
        set ${sets.join(", ")}, updated_at = now()
      where id = $${params.length}
      returning *`,
    params,
  );
  const row = updated.rows[0] as Record<string, unknown>;
  await auditChange(client, {
    tabla: "core.locales",
    registroId: id,
    accion: "UPDATE",
    usuarioId: ctx.usuarioId,
    rolCodigo: ctx.rolCodigo,
    antes: current,
    despues: row,
  });

  const local = await getLocal(client, id);
  if (!local) throw new Error("No se pudo leer el local actualizado.");
  return local;
}

/* ------------------------------------------------------------------ */
/* Responsables del local (`core.local_responsables`)                 */
/* ------------------------------------------------------------------ */

const RESPONSABLE_UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Roles con `core.roles.puede_crear`/`puede_editar` (misma matriz que la RLS). */
const ROLES_ESCRITURA_RESPONSABLES = new Set([
  "administrador",
  "sectorista",
  "direccion_oaipcs",
  "servicio_agente",
  "auditor",
  "analista_cualitativo",
  "curador_politica",
]);

/** Roles con `core.roles.puede_eliminar = true`: sólo sectorista y administrador. */
const ROLES_ELIMINAR_RESPONSABLES = new Set(["administrador", "sectorista"]);

function puedeEditarResponsable(rolCodigo: string): boolean {
  return ROLES_ESCRITURA_RESPONSABLES.has(rolCodigo);
}

function puedeEliminarResponsable(rolCodigo: string): boolean {
  return ROLES_ELIMINAR_RESPONSABLES.has(rolCodigo);
}

async function resolverLocalId(
  client: PoolClient,
  ref: string,
): Promise<string | null> {
  const limpio = ref.trim();
  if (!limpio) return null;
  const result = await client.query<{ id: string }>(
    `select id::text as id
       from core.locales
      where id::text = $1 or codigo = $1
      limit 1`,
    [limpio],
  );
  return result.rows[0]?.id ?? null;
}

function mapResponsable(row: Record<string, unknown>): ResponsableLocal {
  return {
    id: row.id as string,
    nombre: (row.nombre as string | null) ?? null,
    correo: (row.correo as string | null) ?? null,
    telefono: (row.telefono as string | null) ?? null,
  };
}

function leerTextoResponsable(
  input: Record<string, unknown>,
  key: string,
  etiqueta: string,
  max: number,
): string | null | undefined {
  const valor = textoOpcional(input, key, etiqueta);
  if (valor === undefined || valor === null) return valor;
  if (valor.length > max) {
    throw new ApiError(
      422,
      `El campo «${etiqueta}» no puede superar ${max} caracteres.`,
      "CAMPO_INVALIDO",
    );
  }
  return valor;
}

/**
 * Responsables de un local (`core.local_responsables`). Devuelve `null` cuando
 * el local no existe, para que la ruta responda 404.
 */
export async function listarResponsablesLocal(
  client: PoolClient,
  ref: string,
): Promise<ResponsableLocal[] | null> {
  const localId = await resolverLocalId(client, ref);
  if (!localId) return null;

  const result = await client.query(
    `select id::text as id, nombre, correo, telefono
       from core.local_responsables
      where local_id = $1::uuid
      order by created_at asc, id asc`,
    [localId],
  );
  return result.rows.map((row) =>
    mapResponsable(row as Record<string, unknown>),
  );
}

/** Añade un responsable al local. Al menos uno de nombre/correo/teléfono. */
export async function crearResponsableLocal(
  client: PoolClient,
  ctx: LocalWriteContext,
  ref: string,
  body: unknown,
): Promise<ResponsableLocal> {
  if (!puedeEditarResponsable(ctx.rolCodigo)) {
    throw new ApiError(
      403,
      "Sin permiso para añadir responsables al local.",
      "SIN_PERMISO",
    );
  }
  const input = asObject(body);
  const localId = await resolverLocalId(client, ref);
  if (!localId) {
    throw new ApiError(404, "El local no existe.", "NOT_FOUND");
  }

  const nombre = leerTextoResponsable(input, "nombre", "nombre", 255) ?? null;
  const correo = leerTextoResponsable(input, "correo", "correo", 255) ?? null;
  const telefono =
    leerTextoResponsable(input, "telefono", "teléfono", 50) ?? null;
  if (!nombre && !correo && !telefono) {
    throw new ApiError(
      422,
      "Indique al menos el nombre, correo o teléfono del responsable.",
      "CAMPO_REQUERIDO",
    );
  }

  const inserted = await client.query(
    `insert into core.local_responsables (local_id, nombre, correo, telefono)
     values ($1::uuid, $2, $3, $4)
     returning id::text as id, nombre, correo, telefono`,
    [localId, nombre, correo, telefono],
  );
  const row = inserted.rows[0] as Record<string, unknown>;
  const responsable = mapResponsable(row);

  await auditChange(client, {
    tabla: "core.local_responsables",
    registroId: responsable.id,
    accion: "INSERT",
    usuarioId: ctx.usuarioId,
    rolCodigo: ctx.rolCodigo,
    despues: { local_id: localId, nombre, correo, telefono },
  });
  return responsable;
}

/** Edita un responsable del local. Sólo toca los campos enviados. */
export async function actualizarResponsableLocal(
  client: PoolClient,
  ctx: LocalWriteContext,
  ref: string,
  responsableId: string,
  body: unknown,
): Promise<ResponsableLocal> {
  if (!puedeEditarResponsable(ctx.rolCodigo)) {
    throw new ApiError(
      403,
      "Sin permiso para editar responsables del local.",
      "SIN_PERMISO",
    );
  }
  const input = asObject(body);
  const localId = await resolverLocalId(client, ref);
  if (!localId) {
    throw new ApiError(404, "El local no existe.", "NOT_FOUND");
  }
  if (!RESPONSABLE_UUID_RE.test(responsableId)) {
    throw new ApiError(404, "El responsable no existe.", "NOT_FOUND");
  }

  const currentResult = await client.query(
    `select id::text as id, nombre, correo, telefono
       from core.local_responsables
      where id = $1::uuid and local_id = $2::uuid`,
    [responsableId, localId],
  );
  const current = currentResult.rows[0] as Record<string, unknown> | undefined;
  if (!current) {
    throw new ApiError(404, "El responsable no existe.", "NOT_FOUND");
  }

  const sets: string[] = [];
  const params: unknown[] = [];
  const add = (column: string, value: unknown) => {
    params.push(value);
    sets.push(`${column} = $${params.length}`);
  };

  const nombre = leerTextoResponsable(input, "nombre", "nombre", 255);
  if (nombre !== undefined) add("nombre", nombre);
  const correo = leerTextoResponsable(input, "correo", "correo", 255);
  if (correo !== undefined) add("correo", correo);
  const telefono = leerTextoResponsable(input, "telefono", "teléfono", 50);
  if (telefono !== undefined) add("telefono", telefono);

  if (sets.length === 0) {
    throw new ApiError(422, "No hay cambios para guardar.", "SIN_CAMBIOS");
  }

  const resultanteNombre =
    nombre !== undefined ? nombre : ((current.nombre as string | null) ?? null);
  const resultanteCorreo =
    correo !== undefined ? correo : ((current.correo as string | null) ?? null);
  const resultanteTelefono =
    telefono !== undefined
      ? telefono
      : ((current.telefono as string | null) ?? null);
  if (!resultanteNombre && !resultanteCorreo && !resultanteTelefono) {
    throw new ApiError(
      422,
      "Indique al menos el nombre, correo o teléfono del responsable.",
      "CAMPO_REQUERIDO",
    );
  }

  params.push(responsableId, localId);
  const updated = await client.query(
    `update core.local_responsables
        set ${sets.join(", ")}
      where id = $${params.length - 1}::uuid
        and local_id = $${params.length}::uuid
      returning id::text as id, nombre, correo, telefono`,
    params,
  );
  const row = updated.rows[0] as Record<string, unknown> | undefined;
  if (!row) {
    throw new ApiError(404, "El responsable no existe.", "NOT_FOUND");
  }
  const responsable = mapResponsable(row);

  await auditChange(client, {
    tabla: "core.local_responsables",
    registroId: responsable.id,
    accion: "UPDATE",
    usuarioId: ctx.usuarioId,
    rolCodigo: ctx.rolCodigo,
    antes: {
      local_id: localId,
      nombre: current.nombre,
      correo: current.correo,
      telefono: current.telefono,
    },
    despues: {
      local_id: localId,
      nombre: responsable.nombre,
      correo: responsable.correo,
      telefono: responsable.telefono,
    },
  });
  return responsable;
}

/** Elimina un responsable del local. La tabla no tiene baja lógica. */
export async function eliminarResponsableLocal(
  client: PoolClient,
  ctx: LocalWriteContext,
  ref: string,
  responsableId: string,
): Promise<{ id: string; eliminado: boolean }> {
  if (!puedeEliminarResponsable(ctx.rolCodigo)) {
    throw new ApiError(
      403,
      "Sin permiso para eliminar responsables del local.",
      "SIN_PERMISO",
    );
  }
  const localId = await resolverLocalId(client, ref);
  if (!localId) {
    throw new ApiError(404, "El local no existe.", "NOT_FOUND");
  }
  if (!RESPONSABLE_UUID_RE.test(responsableId)) {
    throw new ApiError(404, "El responsable no existe.", "NOT_FOUND");
  }

  const currentResult = await client.query(
    `select id::text as id, nombre, correo, telefono
       from core.local_responsables
      where id = $1::uuid and local_id = $2::uuid`,
    [responsableId, localId],
  );
  const current = currentResult.rows[0] as Record<string, unknown> | undefined;
  if (!current) {
    throw new ApiError(404, "El responsable no existe.", "NOT_FOUND");
  }

  await client.query(
    `delete from core.local_responsables
      where id = $1::uuid and local_id = $2::uuid`,
    [responsableId, localId],
  );

  await auditChange(client, {
    tabla: "core.local_responsables",
    registroId: responsableId,
    accion: "DELETE",
    usuarioId: ctx.usuarioId,
    rolCodigo: ctx.rolCodigo,
    antes: {
      local_id: localId,
      nombre: current.nombre,
      correo: current.correo,
      telefono: current.telefono,
    },
  });
  return { id: responsableId, eliminado: true };
}
