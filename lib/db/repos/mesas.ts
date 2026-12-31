import type { PoolClient } from "pg";
import { auditChange } from "../audit";
import { filtroTexto } from "../busqueda";
import { ApiError } from "../errors";
import { ordenTexto, parsearOrden } from "../orden";

/**
 * Mesas de diálogo (`core.mesas_dialogo`) y su caso espejo.
 *
 * Una mesa se relaciona con la base de casos por `mesas_dialogo.caso_id`, que
 * añade la migración 81. Mientras esa migración no se haya aplicado, las
 * consultas que tocan `caso_id` fallarían con 42703 (columna inexistente); la
 * detección se hace una vez por proceso con `information_schema` y la lectura se
 * degrada a ceros y `casoCodigo = null` en lugar de romper la pantalla.
 */

/** Alias de fila tal como la entrega `pg` (columnas ya en camelCase). */
type MesaFila = {
  id: string;
  codigo: string;
  titulo: string;
  tipoInstrumento: string | null;
  naturaleza: string | null;
  estadoVigencia: string | null;
  ambito: string | null;
  ambitoDetalle?: string | null;
  esNacional?: boolean | null;
  fechaInstalacion: string | null;
  fechaFinVigencia: string | null;
  miembros: number;
  compromisos: number;
  compromisosCumplidos: number;
  casoCodigo: string | null;
  priorizado?: boolean | null;
  priorizadoOrigen?: string | null;
  total?: number;
};

type MesaDetalleFila = MesaFila & {
  objetivo: string | null;
  baseLegal: string | null;
  fechaNorma: string | null;
  rolProduce: string | null;
  linkEvidencia: string | null;
  docDesignacion: string | null;
  origenDato: string | null;
  casoId: string | null;
  casoTitulo: string | null;
  casoEstado: string | null;
};

type IntegranteFila = {
  id: string;
  rol: string;
  nombre: string | null;
  docDesignacion: string | null;
  desde: string | null;
  hasta: string | null;
};

type CompromisoFila = {
  id: string;
  codigo: string;
  titulo: string;
  estado: string | null;
  area: string | null;
  fechaLimite: string | null;
  mesaCodigo: string | null;
  mesaTitulo: string | null;
  hitosTotal: number;
  hitosCumplidos: number;
  proximoHito: MesaHito | null;
  hitos?: MesaHito[] | null;
  total?: number;
};

type ResumenFila = {
  mesas: number;
  vigentes: number;
  porVencer: number;
  vencidas: number;
  miembros: number;
  compromisos: number;
};

export type MesaListQuery = {
  q?: string;
  vigencia?: string;
  naturaleza?: string;
  /** `true`/`false` para filtrar por la marca «Priorizado» (migración 108). */
  priorizado?: string;
  sort?: string;
  page?: number;
  pageSize?: number;
};

/** Columnas ordenables (`sort=columna:asc|desc`) sobre todos los registros. */
const SORTS_MESAS: Record<string, string> = {
  reciente: "m.updated_at",
  mesa: ordenTexto("m.nombre"),
  vigencia: ordenTexto("coalesce(m.estado_vigencia, '')"),
  ambito: ordenTexto("coalesce(m.ambito_departamento, '')"),
  miembros:
    "(select count(*)::int from core.mesa_miembros mm where mm.mesa_id = m.id)",
  priorizado: "coalesce(m.priorizado, false)",
};

export type MesaResumen = {
  mesas: number;
  vigentes: number;
  porVencer: number;
  vencidas: number;
  miembros: number;
  compromisos: number;
};

export type MesaListItem = {
  id: string;
  codigo: string;
  titulo: string;
  tipoInstrumento: string | null;
  naturaleza: string | null;
  estadoVigencia: string | null;
  /** Ámbito para mostrar: «Nacional» si `esNacional`, si no el texto crudo. */
  ambito: string | null;
  /** Texto crudo de `ambito_departamento`, aunque se muestre «Nacional». */
  ambitoDetalle: string | null;
  /** Mesa de alcance nacional (más de tres regiones o ámbito declarado). */
  esNacional: boolean;
  fechaInstalacion: string | null;
  fechaFinVigencia: string | null;
  miembros: number;
  compromisos: number;
  compromisosCumplidos: number;
  casoCodigo: string | null;
  /** Marca «Priorizado» del espacio de diálogo (migración 108). */
  priorizado: boolean;
  /** `MANUAL` o `AUTOMATICO`: origen de la marca «Priorizado». */
  priorizadoOrigen: string | null;
};

export type MesaListResult = {
  items: MesaListItem[];
  total: number;
  page: number;
  pageSize: number;
  resumen: MesaResumen;
};

export type MesaFicha = MesaListItem & {
  objetivo: string | null;
  baseLegal: string | null;
  fechaNorma: string | null;
  rolProduce: string | null;
  linkEvidencia: string | null;
  docDesignacion: string | null;
  origenDato: string | null;
};

export type MesaIntegrante = {
  id: string;
  rol: string;
  nombre: string | null;
  docDesignacion: string | null;
  desde: string | null;
  hasta: string | null;
};

export type MesaHito = {
  codigo: string | null;
  descripcion: string | null;
  estado: string | null;
  fecha: string | null;
};

export type MesaCompromiso = {
  id: string;
  codigo: string;
  titulo: string;
  estado: string | null;
  area: string | null;
  fechaLimite: string | null;
  mesaCodigo: string | null;
  mesaTitulo: string | null;
  hitosTotal: number;
  hitosCumplidos: number;
  proximoHito: MesaHito | null;
  /** Sólo en el detalle de la mesa; el listado lo omite para no inflar el sobre. */
  hitos?: MesaHito[];
};

export type MesaCaso = {
  codigo: string;
  estado: string | null;
  titulo: string | null;
};

export type MesaDetalle = {
  mesa: MesaFicha;
  caso: MesaCaso | null;
  integrantes: MesaIntegrante[];
  compromisos: MesaCompromiso[];
};

/**
 * `mesas_dialogo.caso_id` existe desde la migración 81.
 *
 * Sólo se recuerda el resultado positivo: una vez creada la columna no vuelve a
 * desaparecer, así que memorizar `true` evita consultar `information_schema` en
 * cada petición. El negativo no se guarda, de modo que un proceso que arrancó
 * antes de aplicar la migración se entera en la petición siguiente sin reiniciar.
 */
let vinculoCache: boolean | null = null;

export async function hayVinculoMesas(client: PoolClient): Promise<boolean> {
  if (vinculoCache === true) return true;
  const result = await client.query<{ existe: boolean }>(
    `select exists (
       select 1 from information_schema.columns
        where table_schema = 'core' and table_name = 'mesas_dialogo'
          and column_name = 'caso_id'
     ) as existe`,
  );
  const existe = result.rows[0]?.existe === true;
  if (existe) vinculoCache = true;
  return existe;
}

/**
 * `mesas_dialogo.es_nacional` llega con la migración 89. Mismo criterio que
 * `hayVinculoMesas`: sólo se memoriza el positivo y, contra una base sin la
 * columna, la lectura se degrada a `false` en vez de romper la pantalla.
 */
let nacionalCache: boolean | null = null;

export async function hayEsNacional(client: PoolClient): Promise<boolean> {
  if (nacionalCache === true) return true;
  const result = await client.query<{ existe: boolean }>(
    `select exists (
       select 1 from information_schema.columns
        where table_schema = 'core' and table_name = 'mesas_dialogo'
          and column_name = 'es_nacional'
     ) as existe`,
  );
  const existe = result.rows[0]?.existe === true;
  if (existe) nacionalCache = true;
  return existe;
}

/** `replace(codigo,'_',' ')`: la UI muestra el estado legible del catálogo. */
const HITOS_TOTAL = `(select count(*)::int
           from core.hitos_compromiso h
          where h.compromiso_id = cmp.id and h.anulado_en is null)`;

const HITOS_CUMPLIDOS = `(select count(*)::int
           from core.hitos_compromiso h
           join core.cat_estados_hito eh on eh.id = h.estado_id
          where h.compromiso_id = cmp.id and h.anulado_en is null
            and eh.codigo = 'Cumplido')`;

/** Primer hito no terminal; el modelo de seguimiento no guarda plazo por hito. */
const PROXIMO_HITO = `(
  select json_build_object(
           'codigo', h.codigo_hito,
           'descripcion', h.descripcion_hito,
           'estado', replace(eh.codigo, '_', ' '),
           'fecha', null::text
         )
    from core.hitos_compromiso h
    left join core.cat_estados_hito eh on eh.id = h.estado_id
   where h.compromiso_id = cmp.id and h.anulado_en is null
     and coalesce(eh.es_terminal, false) = false
   order by h.codigo_hito
   limit 1
)`;

const HITOS_JSON = `coalesce((
  select json_agg(json_build_object(
           'codigo', h.codigo_hito,
           'descripcion', h.descripcion_hito,
           'estado', replace(eh.codigo, '_', ' '),
           'fecha', null::text
         ) order by h.codigo_hito)
    from core.hitos_compromiso h
    left join core.cat_estados_hito eh on eh.id = h.estado_id
   where h.compromiso_id = cmp.id and h.anulado_en is null
), '[]'::json)`;

function mapMesa(row: MesaFila): MesaListItem {
  return {
    id: row.id,
    codigo: row.codigo,
    titulo: row.titulo,
    tipoInstrumento: row.tipoInstrumento,
    naturaleza: row.naturaleza,
    estadoVigencia: row.estadoVigencia,
    ambito: row.ambito,
    ambitoDetalle: row.ambitoDetalle ?? row.ambito ?? null,
    esNacional: row.esNacional === true,
    fechaInstalacion: row.fechaInstalacion,
    fechaFinVigencia: row.fechaFinVigencia,
    miembros: Number(row.miembros ?? 0),
    compromisos: Number(row.compromisos ?? 0),
    compromisosCumplidos: Number(row.compromisosCumplidos ?? 0),
    casoCodigo: row.casoCodigo ?? null,
    priorizado: row.priorizado === true,
    priorizadoOrigen: (row.priorizadoOrigen as string | null) ?? null,
  };
}

function mapCompromiso(
  row: CompromisoFila,
  incluirHitos: boolean,
): MesaCompromiso {
  const compromiso: MesaCompromiso = {
    id: row.id,
    codigo: row.codigo,
    titulo: row.titulo,
    estado: row.estado,
    area: row.area,
    fechaLimite: row.fechaLimite,
    mesaCodigo: row.mesaCodigo ?? null,
    mesaTitulo: row.mesaTitulo ?? null,
    hitosTotal: Number(row.hitosTotal ?? 0),
    hitosCumplidos: Number(row.hitosCumplidos ?? 0),
    proximoHito: row.proximoHito ?? null,
  };
  if (incluirHitos) compromiso.hitos = row.hitos ?? [];
  return compromiso;
}

/** Cifras de la franja de indicadores: siempre globales, sin filtros. */
async function resumenMesas(
  client: PoolClient,
  vinculo: boolean,
): Promise<MesaResumen> {
  const compromisosSql = vinculo
    ? `(select count(*)::int
          from core.compromisos c
          join core.mesas_dialogo m2 on m2.caso_id = c.caso_id
         where c.anulado_en is null)`
    : `0`;

  const result = await client.query<ResumenFila>(`
    select (count(*))::int as mesas,
           (count(*) filter (
              where core.normalizar_ref(m.estado_vigencia) = core.normalizar_ref('Vigente')
            ))::int as vigentes,
           (count(*) filter (
              where core.normalizar_ref(m.estado_vigencia) = core.normalizar_ref('Por vencer')
            ))::int as "porVencer",
           (count(*) filter (
              where core.normalizar_ref(m.estado_vigencia) = core.normalizar_ref('Vencido')
            ))::int as vencidas,
           (select count(*)::int from core.mesa_miembros) as miembros,
           ${compromisosSql} as compromisos
      from core.mesas_dialogo m
  `);

  const row = result.rows[0];
  return {
    mesas: Number(row?.mesas ?? 0),
    vigentes: Number(row?.vigentes ?? 0),
    porVencer: Number(row?.porVencer ?? 0),
    vencidas: Number(row?.vencidas ?? 0),
    miembros: Number(row?.miembros ?? 0),
    compromisos: Number(row?.compromisos ?? 0),
  };
}

export async function listMesas(
  client: PoolClient,
  filtros: MesaListQuery = {},
): Promise<MesaListResult> {
  const vinculo = await hayVinculoMesas(client);
  const nacional = await hayEsNacional(client);

  const params: unknown[] = [];
  const where: string[] = [];
  const bind = (value: unknown) => {
    params.push(value);
    return `$${params.length}`;
  };

  const porTexto = filtroTexto(
    ["m.codigo", "m.titulo", "m.ambito_departamento"],
    filtros.q,
    bind,
  );
  if (porTexto) where.push(porTexto);
  if (filtros.vigencia) {
    where.push(
      `core.normalizar_ref(m.estado_vigencia) = core.normalizar_ref(${bind(filtros.vigencia)})`,
    );
  }
  if (filtros.naturaleza) {
    where.push(
      `core.normalizar_ref(m.naturaleza) = core.normalizar_ref(${bind(filtros.naturaleza)})`,
    );
  }
  if (filtros.priorizado !== undefined) {
    const valor = filtros.priorizado.trim().toLowerCase();
    if (valor === "true" || valor === "1") where.push("m.priorizado = true");
    else if (valor === "false" || valor === "0") where.push("m.priorizado = false");
  }

  const page = Math.max(1, Math.trunc(filtros.page ?? 1));
  const pageSize = Math.min(
    100,
    Math.max(1, Math.trunc(filtros.pageSize ?? 25)),
  );

  // Sin el vínculo (migración 81 pendiente) no hay caso al que unir compromisos.
  const compromisosSql = vinculo
    ? `(select count(*)::int
          from core.compromisos c
         where c.caso_id = m.caso_id and c.anulado_en is null)`
    : `0`;
  const cumplidosSql = vinculo
    ? `(select count(*)::int
          from core.compromisos c
          join core.cat_estados_compromiso ec on ec.id = c.estado_id
         where c.caso_id = m.caso_id and c.anulado_en is null
           and ec.codigo = 'Cumplido')`
    : `0`;
  const casoCodigoSql = vinculo
    ? `(select c.codigo_caso from core.casos c where c.id = m.caso_id)`
    : `null::text`;

  // Con la columna de la migración 89 la mesa nacional se muestra como
  // «Nacional» y conserva el texto crudo en `ambitoDetalle`; sin ella, ambos
  // campos caen al texto de siempre para no romper una base sin migrar.
  const ambitoSql = nacional
    ? `case when m.es_nacional then 'Nacional' else m.ambito_departamento end as ambito`
    : `m.ambito_departamento as ambito`;
  const esNacionalSql = nacional
    ? `m.es_nacional as "esNacional"`
    : `false as "esNacional"`;
  const sorts: Record<string, string> = {
    ...SORTS_MESAS,
    compromisos: compromisosSql,
  };
  const order = parsearOrden(filtros.sort, sorts, "m.updated_at desc nulls last, m.codigo asc", {
    desempate: "m.id asc",
  });

  const sql = `
    select m.id,
           m.codigo,
           m.titulo,
           m.tipo_instrumento as "tipoInstrumento",
           m.naturaleza,
           m.estado_vigencia as "estadoVigencia",
           ${ambitoSql},
           m.ambito_departamento as "ambitoDetalle",
           ${esNacionalSql},
           to_char(m.fecha_instalacion, 'YYYY-MM-DD') as "fechaInstalacion",
           to_char(m.fecha_fin_vigencia, 'YYYY-MM-DD') as "fechaFinVigencia",
           (select count(*)::int
              from core.mesa_miembros mm
             where mm.mesa_id = m.id) as miembros,
           ${compromisosSql} as compromisos,
           ${cumplidosSql} as "compromisosCumplidos",
           ${casoCodigoSql} as "casoCodigo",
           coalesce(m.priorizado, false) as priorizado,
           m.priorizado_origen as "priorizadoOrigen",
           count(*) over()::int as total
      from core.mesas_dialogo m
      ${where.length ? `where ${where.join(" and ")}` : ""}
     order by ${order}
     limit ${bind(pageSize)} offset ${bind((page - 1) * pageSize)}
  `;

  const result = await client.query<MesaFila>(sql, params);
  const resumen = await resumenMesas(client, vinculo);

  return {
    items: result.rows.map(mapMesa),
    total: result.rows[0]?.total ?? 0,
    page,
    pageSize,
    resumen,
  };
}

async function compromisosDeCaso(
  client: PoolClient,
  casoId: string,
  mesaCodigo: string,
  mesaTitulo: string,
): Promise<MesaCompromiso[]> {
  const result = await client.query<CompromisoFila>(
    `select cmp.id,
            cmp.codigo_compromiso as codigo,
            cmp.accion_compromiso as titulo,
            replace(ec.codigo, '_', ' ') as estado,
            uo.siglas as area,
            null::text as "fechaLimite",
            ${HITOS_TOTAL} as "hitosTotal",
            ${HITOS_CUMPLIDOS} as "hitosCumplidos",
            ${PROXIMO_HITO} as "proximoHito",
            ${HITOS_JSON} as hitos
       from core.compromisos cmp
       left join core.cat_estados_compromiso ec on ec.id = cmp.estado_id
       left join core.cat_unidades_organicas uo on uo.id = cmp.unidad_responsable_id
      where cmp.caso_id = $1
        and cmp.anulado_en is null
      order by cmp.fecha_inicio desc nulls last, cmp.codigo_compromiso`,
    [casoId],
  );

  return result.rows.map((row) => ({
    ...mapCompromiso(row, true),
    mesaCodigo,
    mesaTitulo,
  }));
}

export async function getMesaDetalle(
  client: PoolClient,
  codigo: string,
): Promise<MesaDetalle | null> {
  const vinculo = await hayVinculoMesas(client);
  const nacional = await hayEsNacional(client);

  const ambitoSql = nacional
    ? `case when m.es_nacional then 'Nacional' else m.ambito_departamento end as ambito`
    : `m.ambito_departamento as ambito`;
  const esNacionalSql = nacional
    ? `m.es_nacional as "esNacional"`
    : `false as "esNacional"`;

  const camposCaso = vinculo
    ? `m.caso_id as "casoId",
       c.codigo_caso as "casoCodigo",
       c.nombre_caso as "casoTitulo",
       replace(ec2.codigo, '_', ' ') as "casoEstado"`
    : `null::uuid as "casoId",
       null::text as "casoCodigo",
       null::text as "casoTitulo",
       null::text as "casoEstado"`;

  const contadoresCaso = vinculo
    ? `(select count(*)::int
          from core.compromisos c
         where c.caso_id = m.caso_id and c.anulado_en is null) as compromisos,
       (select count(*)::int
          from core.compromisos c
          join core.cat_estados_compromiso ec on ec.id = c.estado_id
         where c.caso_id = m.caso_id and c.anulado_en is null
           and ec.codigo = 'Cumplido') as "compromisosCumplidos"`
    : `0 as compromisos, 0 as "compromisosCumplidos"`;

  const joinsCaso = vinculo
    ? `left join core.casos c on c.id = m.caso_id
       left join core.cat_estados_caso ec2 on ec2.id = c.estado_id`
    : "";

  const result = await client.query<MesaDetalleFila>(
    `select m.id,
            m.codigo,
            m.titulo,
            m.tipo_instrumento as "tipoInstrumento",
            m.naturaleza,
            m.estado_vigencia as "estadoVigencia",
            ${ambitoSql},
            m.ambito_departamento as "ambitoDetalle",
            ${esNacionalSql},
            to_char(m.fecha_instalacion, 'YYYY-MM-DD') as "fechaInstalacion",
            to_char(m.fecha_fin_vigencia, 'YYYY-MM-DD') as "fechaFinVigencia",
            m.objetivo,
            m.base_legal as "baseLegal",
            to_char(m.fecha_norma, 'YYYY-MM-DD') as "fechaNorma",
            m.rol_produce as "rolProduce",
            m.link_evidencia as "linkEvidencia",
            m.doc_designacion as "docDesignacion",
            m.origen_dato as "origenDato",
            coalesce(m.priorizado, false) as priorizado,
            m.priorizado_origen as "priorizadoOrigen",
            (select count(*)::int
               from core.mesa_miembros mm
              where mm.mesa_id = m.id) as miembros,
            ${contadoresCaso},
            ${camposCaso}
       from core.mesas_dialogo m
       ${joinsCaso}
      where core.normalizar_ref(m.codigo) = core.normalizar_ref($1)`,
    [codigo],
  );

  const row = result.rows[0];
  if (!row) return null;

  const integrantesResult = await client.query<IntegranteFila>(
    `select mm.id,
            mm.rol,
            coalesce(mm.nombre_texto, act.nombre_actual) as nombre,
            mm.doc_designacion as "docDesignacion",
            to_char(mm.valid_from, 'YYYY-MM-DD') as desde,
            to_char(mm.valid_to, 'YYYY-MM-DD') as hasta
       from core.mesa_miembros mm
       left join core.actores act on act.actor_uid = mm.actor_uid
      where mm.mesa_id = $1
      order by case mm.rol
                 when 'Presidente' then 1
                 when 'Secretario_tecnico' then 2
                 when 'Titular' then 3
                 when 'Alterno' then 4
                 else 5
               end,
               coalesce(mm.nombre_texto, act.nombre_actual)`,
    [row.id],
  );

  const compromisos =
    vinculo && row.casoId
      ? await compromisosDeCaso(client, row.casoId, row.codigo, row.titulo)
      : [];

  const caso: MesaCaso | null =
    row.casoCodigo !== null
      ? {
          codigo: row.casoCodigo,
          estado: row.casoEstado,
          titulo: row.casoTitulo,
        }
      : null;

  return {
    mesa: {
      ...mapMesa(row),
      objetivo: row.objetivo,
      baseLegal: row.baseLegal,
      fechaNorma: row.fechaNorma,
      rolProduce: row.rolProduce,
      linkEvidencia: row.linkEvidencia,
      docDesignacion: row.docDesignacion,
      origenDato: row.origenDato,
    },
    caso,
    integrantes: integrantesResult.rows,
    compromisos,
  };
}

export type MesaWriteContext = {
  usuarioId: string;
  rolCodigo: string;
};

const NATURALEZAS_MESA = ["Permanente", "Temporal", "No definida"] as const;
const ESTADOS_VIGENCIA_MESA = [
  "Vigente",
  "Por vencer",
  "Vencido",
  "Permanente",
  "Sin fecha",
] as const;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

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

function isIsoDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

function fechaOpcional(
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
      `El campo «${etiqueta}» debe ser una fecha válida (AAAA-MM-DD).`,
      "FECHA_INVALIDA",
    );
  }
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (!isIsoDate(trimmed)) {
    throw new ApiError(
      422,
      `El campo «${etiqueta}» debe ser una fecha válida (AAAA-MM-DD).`,
      "FECHA_INVALIDA",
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

function normalizarNaturaleza(value: string): string {
  const clave = normalizarRef(value);
  const encontrada = NATURALEZAS_MESA.find(
    (opcion) => normalizarRef(opcion) === clave,
  );
  if (!encontrada) {
    throw new ApiError(
      422,
      "La naturaleza debe ser «Permanente», «Temporal» o «No definida».",
      "NATURALEZA_INVALIDA",
    );
  }
  return encontrada;
}

function normalizarEstadoVigencia(value: string): string {
  const clave = normalizarRef(value);
  const encontrado = ESTADOS_VIGENCIA_MESA.find(
    (opcion) => normalizarRef(opcion) === clave,
  );
  if (!encontrado) {
    throw new ApiError(
      422,
      "El estado de vigencia debe ser «Vigente», «Por vencer», «Vencido», «Permanente» o «Sin fecha».",
      "VIGENCIA_INVALIDA",
    );
  }
  return encontrado;
}

async function resolveCasoMesa(
  client: PoolClient,
  ref: string,
): Promise<{ id: string; nivelClasificacion: number }> {
  const result = await client.query<{
    id: string;
    nivel_clasificacion: number | null;
  }>(
    `select id, nivel_clasificacion
       from core.casos
      where codigo_caso = $1 or id::text = $1
      limit 1`,
    [ref],
  );
  const row = result.rows[0];
  if (!row) {
    throw new ApiError(
      422,
      "El caso indicado no existe.",
      "CASO_NO_ENCONTRADO",
    );
  }
  const nivel = Number(row.nivel_clasificacion ?? 2);
  return {
    id: row.id,
    nivelClasificacion:
      Number.isInteger(nivel) && nivel >= 1 && nivel <= 3 ? nivel : 2,
  };
}

async function casoYaVinculado(
  client: PoolClient,
  casoId: string,
  mesaId: string | null,
): Promise<string | null> {
  const result = await client.query<{ codigo: string }>(
    `select codigo
       from core.mesas_dialogo
      where caso_id = $1
        and ($2::uuid is null or id <> $2::uuid)
      limit 1`,
    [casoId, mesaId],
  );
  return result.rows[0]?.codigo ?? null;
}

export async function createMesa(
  client: PoolClient,
  ctx: MesaWriteContext,
  body: unknown,
): Promise<MesaFicha> {
  const input = asObject(body);
  const codigo = textoRequerido(
    input,
    "codigo",
    "El código de la mesa es obligatorio.",
  );
  const titulo = textoRequerido(
    input,
    "titulo",
    "El título de la mesa es obligatorio.",
  );
  const tipoInstrumento =
    textoOpcional(input, "tipoInstrumento", "tipo de instrumento") ?? null;
  const naturalezaRaw = textoOpcional(input, "naturaleza", "naturaleza");
  const naturaleza =
    naturalezaRaw === null || naturalezaRaw === undefined
      ? "No definida"
      : normalizarNaturaleza(naturalezaRaw);
  const estadoRaw = textoOpcional(
    input,
    "estadoVigencia",
    "estado de vigencia",
  );
  const estadoVigencia =
    estadoRaw === null || estadoRaw === undefined
      ? "Sin fecha"
      : normalizarEstadoVigencia(estadoRaw);
  const ambito = textoOpcional(input, "ambito", "ámbito") ?? null;
  const esNacional =
    booleanoOpcional(input, "esNacional", "es nacional") ?? false;
  const fechaInstalacion =
    fechaOpcional(input, "fechaInstalacion", "fecha de instalación") ?? null;
  const fechaFinVigencia =
    fechaOpcional(input, "fechaFinVigencia", "fecha de fin de vigencia") ??
    null;
  if (
    fechaInstalacion &&
    fechaFinVigencia &&
    fechaFinVigencia < fechaInstalacion
  ) {
    throw new ApiError(
      422,
      "La fecha de fin de vigencia no puede ser anterior a la fecha de instalación.",
      "FECHAS_INVALIDAS",
    );
  }
  const objetivo = textoOpcional(input, "objetivo", "objetivo") ?? null;
  const baseLegal = textoOpcional(input, "baseLegal", "base legal") ?? null;
  const fechaNorma =
    fechaOpcional(input, "fechaNorma", "fecha de la norma") ?? null;
  const rolProduce =
    textoOpcional(input, "rolProduce", "rol que produce") ?? null;
  const linkEvidencia =
    textoOpcional(input, "linkEvidencia", "enlace de evidencia") ?? null;
  const docDesignacion =
    textoOpcional(input, "docDesignacion", "documento de designación") ??
    null;
  const priorizadoPresente = has(input, "priorizado");
  const priorizado =
    booleanoOpcional(input, "priorizado", "priorizado") ?? false;
  const priorizadoOrigen = priorizadoPresente ? "MANUAL" : "AUTOMATICO";
  const casoCodigo = textoOpcional(input, "casoCodigo", "código de caso");
  const caso = casoCodigo ? await resolveCasoMesa(client, casoCodigo) : null;
  if (caso) {
    const vinculada = await casoYaVinculado(client, caso.id, null);
    if (vinculada) {
      throw new ApiError(
        409,
        `El caso ya está vinculado a la mesa ${vinculada}.`,
        "CASO_YA_VINCULADO",
      );
    }
  }
  const nivelClasificacion = caso?.nivelClasificacion ?? 2;

  const duplicada = await client.query(
    `select 1 from core.mesas_dialogo where codigo = $1`,
    [codigo],
  );
  if (duplicada.rowCount) {
    throw new ApiError(
      409,
      "Ya existe una mesa con ese código.",
      "CODIGO_DUPLICADO",
    );
  }

  const inserted = await client.query(
    `insert into core.mesas_dialogo
       (codigo, titulo, tipo_instrumento, naturaleza, estado_vigencia,
        ambito_departamento, es_nacional, fecha_instalacion, fecha_fin_vigencia,
        objetivo, base_legal, fecha_norma, rol_produce, link_evidencia,
        doc_designacion, priorizado, priorizado_origen, caso_id,
        origen_dato, nivel_clasificacion)
     values ($1, $2, $3, $4, $5, $6, $7, $8::date, $9::date, $10, $11, $12::date,
             $13, $14, $15, $16, $17, $18, 'MANUAL', $19)
     returning *`,
    [
      codigo,
      titulo,
      tipoInstrumento,
      naturaleza,
      estadoVigencia,
      ambito,
      esNacional,
      fechaInstalacion,
      fechaFinVigencia,
      objetivo,
      baseLegal,
      fechaNorma,
      rolProduce,
      linkEvidencia,
      docDesignacion,
      priorizado,
      priorizadoOrigen,
      caso?.id ?? null,
      nivelClasificacion,
    ],
  );
  const row = inserted.rows[0] as Record<string, unknown>;
  const id = row.id as string;
  await auditChange(client, {
    tabla: "core.mesas_dialogo",
    registroId: id,
    accion: "INSERT",
    usuarioId: ctx.usuarioId,
    rolCodigo: ctx.rolCodigo,
    despues: row,
  });

  const detalle = await getMesaDetalle(client, codigo);
  if (!detalle) throw new Error("No se pudo leer la mesa recién creada.");
  return detalle.mesa;
}

export async function updateMesa(
  client: PoolClient,
  ctx: MesaWriteContext,
  codigoRef: string,
  body: unknown,
): Promise<MesaFicha> {
  const input = asObject(body);
  const currentResult = await client.query<Record<string, unknown>>(
    `select id, codigo, titulo, tipo_instrumento, naturaleza, estado_vigencia,
            ambito_departamento, es_nacional,
            to_char(fecha_instalacion, 'YYYY-MM-DD') as fecha_instalacion,
            to_char(fecha_fin_vigencia, 'YYYY-MM-DD') as fecha_fin_vigencia,
            objetivo, base_legal,
            to_char(fecha_norma, 'YYYY-MM-DD') as fecha_norma,
            rol_produce, link_evidencia, doc_designacion,
            priorizado, priorizado_origen, caso_id, origen_dato,
            nivel_clasificacion
       from core.mesas_dialogo
      where core.normalizar_ref(codigo) = core.normalizar_ref($1)
      limit 1`,
    [codigoRef],
  );
  const current = currentResult.rows[0];
  if (!current) {
    throw new ApiError(404, "La mesa no existe.", "NOT_FOUND");
  }
  const id = current.id as string;

  const sets: string[] = [];
  const params: unknown[] = [];
  const add = (column: string, value: unknown, cast = "") => {
    params.push(value);
    sets.push(`${column} = $${params.length}${cast}`);
  };

  let nuevoCodigo = current.codigo as string;
  const codigo = textoOpcional(input, "codigo", "código");
  if (codigo !== undefined) {
    if (codigo === null) {
      throw new ApiError(
        422,
        "El código de la mesa es obligatorio.",
        "CAMPO_REQUERIDO",
      );
    }
    if (codigo !== nuevoCodigo) {
      const duplicada = await client.query(
        `select 1 from core.mesas_dialogo where codigo = $1 and id <> $2`,
        [codigo, id],
      );
      if (duplicada.rowCount) {
        throw new ApiError(
          409,
          "Ya existe una mesa con ese código.",
          "CODIGO_DUPLICADO",
        );
      }
      add("codigo", codigo);
      nuevoCodigo = codigo;
    }
  }

  const titulo = textoOpcional(input, "titulo", "título");
  if (titulo !== undefined) {
    if (titulo === null) {
      throw new ApiError(
        422,
        "El título de la mesa es obligatorio.",
        "CAMPO_REQUERIDO",
      );
    }
    add("titulo", titulo);
  }

  const tipoInstrumento = textoOpcional(
    input,
    "tipoInstrumento",
    "tipo de instrumento",
  );
  if (tipoInstrumento !== undefined) add("tipo_instrumento", tipoInstrumento);

  const naturalezaRaw = textoOpcional(input, "naturaleza", "naturaleza");
  if (naturalezaRaw !== undefined) {
    add(
      "naturaleza",
      naturalezaRaw === null ? "No definida" : normalizarNaturaleza(naturalezaRaw),
    );
  }

  const estadoRaw = textoOpcional(
    input,
    "estadoVigencia",
    "estado de vigencia",
  );
  if (estadoRaw !== undefined) {
    add(
      "estado_vigencia",
      estadoRaw === null ? "Sin fecha" : normalizarEstadoVigencia(estadoRaw),
    );
  }

  const ambito = textoOpcional(input, "ambito", "ámbito");
  if (ambito !== undefined) add("ambito_departamento", ambito);

  const esNacional = booleanoOpcional(input, "esNacional", "es nacional");
  if (esNacional !== undefined) add("es_nacional", esNacional);

  const fechaInstalacion = fechaOpcional(
    input,
    "fechaInstalacion",
    "fecha de instalación",
  );
  const fechaFinVigencia = fechaOpcional(
    input,
    "fechaFinVigencia",
    "fecha de fin de vigencia",
  );
  const instalacionEfectiva =
    fechaInstalacion !== undefined
      ? fechaInstalacion
      : (current.fecha_instalacion as string | null);
  const finEfectivo =
    fechaFinVigencia !== undefined
      ? fechaFinVigencia
      : (current.fecha_fin_vigencia as string | null);
  if (
    instalacionEfectiva &&
    finEfectivo &&
    finEfectivo < instalacionEfectiva
  ) {
    throw new ApiError(
      422,
      "La fecha de fin de vigencia no puede ser anterior a la fecha de instalación.",
      "FECHAS_INVALIDAS",
    );
  }
  if (fechaInstalacion !== undefined) {
    add("fecha_instalacion", fechaInstalacion, "::date");
  }
  if (fechaFinVigencia !== undefined) {
    add("fecha_fin_vigencia", fechaFinVigencia, "::date");
  }

  const objetivo = textoOpcional(input, "objetivo", "objetivo");
  if (objetivo !== undefined) add("objetivo", objetivo);
  const baseLegal = textoOpcional(input, "baseLegal", "base legal");
  if (baseLegal !== undefined) add("base_legal", baseLegal);
  const fechaNorma = fechaOpcional(input, "fechaNorma", "fecha de la norma");
  if (fechaNorma !== undefined) add("fecha_norma", fechaNorma, "::date");
  const rolProduce = textoOpcional(input, "rolProduce", "rol que produce");
  if (rolProduce !== undefined) add("rol_produce", rolProduce);
  const linkEvidencia = textoOpcional(
    input,
    "linkEvidencia",
    "enlace de evidencia",
  );
  if (linkEvidencia !== undefined) add("link_evidencia", linkEvidencia);
  const docDesignacion = textoOpcional(
    input,
    "docDesignacion",
    "documento de designación",
  );
  if (docDesignacion !== undefined) add("doc_designacion", docDesignacion);

  const priorizado = booleanoOpcional(input, "priorizado", "priorizado");
  if (priorizado !== undefined) {
    add("priorizado", priorizado);
    add("priorizado_origen", "MANUAL");
  }

  const casoCodigo = textoOpcional(input, "casoCodigo", "código de caso");
  if (casoCodigo !== undefined) {
    if (casoCodigo === null) {
      add("caso_id", null);
    } else {
      const caso = await resolveCasoMesa(client, casoCodigo);
      const vinculada = await casoYaVinculado(client, caso.id, id);
      if (vinculada) {
        throw new ApiError(
          409,
          `El caso ya está vinculado a la mesa ${vinculada}.`,
          "CASO_YA_VINCULADO",
        );
      }
      add("caso_id", caso.id);
    }
  }

  if (sets.length === 0) {
    throw new ApiError(422, "No hay cambios para guardar.", "SIN_CAMBIOS");
  }
  sets.push("updated_at = now()");
  params.push(id);
  const updated = await client.query(
    `update core.mesas_dialogo
        set ${sets.join(", ")}
      where id = $${params.length}
      returning *`,
    params,
  );
  const row = updated.rows[0] as Record<string, unknown>;
  await auditChange(client, {
    tabla: "core.mesas_dialogo",
    registroId: id,
    accion: "UPDATE",
    usuarioId: ctx.usuarioId,
    rolCodigo: ctx.rolCodigo,
    antes: current,
    despues: row,
  });

  const detalle = await getMesaDetalle(client, nuevoCodigo);
  if (!detalle) throw new Error("No se pudo leer la mesa actualizada.");
  return detalle.mesa;
}
