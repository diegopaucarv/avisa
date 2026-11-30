import type { PoolClient } from "pg";

import { registrarDescarga } from "@/lib/db/auditoria-descargas";
import { ApiError, jsonError } from "@/lib/db/errors";
import { queryParams, requireSession } from "@/lib/db/http";
import { withSession } from "@/lib/db/tenant";
import { listActors } from "@/lib/db/repos/actors";
import { listAlerts } from "@/lib/db/repos/alerts";
import { listCases } from "@/lib/db/repos/cases";
import { listCommitments } from "@/lib/db/repos/commitments";
import { listDemandas } from "@/lib/db/repos/demandas";
import { listDocuments } from "@/lib/db/repos/documents";
import { listLocales } from "@/lib/db/repos/locales";
import {
  listNotifications,
  type NotificationListQuery,
} from "@/lib/db/repos/notifications";
import { listOrganizaciones } from "@/lib/db/repos/organizaciones";
import { listReportes } from "@/lib/db/repos/reportes";
import { resolveDataScope } from "@/lib/db/scope";
import {
  dumpBase,
  dumpEntidad,
  esFila,
  normalizar,
  serializarJson,
} from "@/lib/export/json";
import { generarPdf, type TablaPdf } from "@/lib/export/pdf";
import { escribirXlsx } from "@/lib/export/xlsx";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Formato = "json" | "excel" | "pdf";

type ConsultaLista = {
  page?: number;
  pageSize?: number;
  [filtro: string]: string | number | readonly string[] | undefined;
};
type Lector = (
  client: PoolClient,
  query: ConsultaLista,
) => Promise<{ items: unknown[]; total: number }>;

type Definicion = {
  titulo: string;
  listar: Lector;
  /**
   * Parámetros de la query string que el listado de la entidad sabe aplicar.
   * Se reenvían tal cual a su `listar`, igual que hace el endpoint de listado.
   */
  filtros?: readonly string[];
  /** Clave del repositorio cuando difiere del nombre del parámetro en la URL. */
  renombrar?: Readonly<Record<string, string>>;
};

/**
 * Los filtros de cada listado, con los mismos nombres que acepta su endpoint.
 * Se excluyen los booleanos de papelera porque dependen de la RLS y del rol.
 */
const FILTROS_CASOS = [
  "q",
  "estado",
  "riesgo",
  "prioridad",
  "nivel",
  "alcance",
  "tematica",
  "unidad",
  "region",
  "sinregion",
  "abiertos",
  "espacio",
  "sort",
] as const;

const FILTROS_ALERTAS = [
  "q",
  "caso",
  "sinCaso",
  "prioridad",
  "riesgo",
  "nivel",
  "estado",
  "distritoId",
  "archivados",
  "sort",
] as const;

const FILTROS_COMPROMISOS = [
  "q",
  "caso",
  "estado",
  "unidad",
  "tipo",
  "nivelGobierno",
  "atiendeGenero",
  "vencimiento_desde",
  "vencimiento_hasta",
] as const;

const FILTROS_DEMANDAS = ["q", "caso", "sinCaso", "estado", "sort"] as const;

/** Parámetros de control: nunca viajan como filtros del listado. */
const PARAMETROS_CONTROL = new Set([
  "entidad",
  "formato",
  "id",
  "ids",
  "pagina",
  "page",
  "tamano",
  "pageSize",
]);

const FECHA_ISO = /^\d{4}-\d{2}-\d{2}$/;

type TablaExportada = {
  clave: string;
  titulo: string;
  filas: unknown[];
};

const FORMATOS: readonly Formato[] = ["json", "excel", "pdf"];
const EXTENSIONES: Record<Formato, string> = {
  json: "json",
  excel: "xlsx",
  pdf: "pdf",
};
const TIPOS: Record<Formato, string> = {
  json: "application/json; charset=utf-8",
  excel: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pdf: "application/pdf",
};

const ALIAS: Record<string, string> = {
  caso: "casos",
  alerta: "alertas",
  compromiso: "compromisos",
  documento: "documentos",
  demanda: "demandas",
  actor: "actores",
  organizacion: "organizaciones",
  local: "locales",
  notificacion: "notificaciones",
  reporte: "reportes",
};

const TAMANO_LECTURA = 100;
const MAX_PAGINAS = 10_000;
/** Tope de columnas del PDF; por encima la tabla deja de ser legible. */
const MAX_COLUMNAS_PDF = 9;
/** A partir de aquí la hoja pasa a horizontal para que quepan las columnas. */
const COLUMNAS_HORIZONTAL = 5;

const FECHA_DIA = new Intl.DateTimeFormat("es-PE", {
  timeZone: "America/Lima",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});
const FECHA_HORA = new Intl.DateTimeFormat("es-PE", {
  timeZone: "America/Lima",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

/**
 * Campos que no se imprimen: identificadores internos, enlaces y textos largos.
 * El JSON y el Excel los conservan; el PDF es una pieza para leer en papel.
 */
const CAMPOS_OCULTOS_PDF = new Set([
  "id",
  "anulacionId",
  "anuladoPor",
  "enlaceAnalisis",
  "fuenteUrl",
  "plantillaWhatsapp",
  "hechosRecientes",
  "situacionActual",
  "accionesOaipcs",
  "descripcionLarga",
  "observacionesInternas",
]);

/** Orden de columnas por entidad; el resto se añade detrás en orden natural. */
const ORDEN_PREFERIDO: Record<string, readonly string[]> = {
  casos: [
    "codigo",
    "titulo",
    "estado",
    "riesgo",
    "prioridad",
    "nivelConflicto",
    "etapa",
    "region",
    "distrito",
    "inicio",
    "actualizado",
    "demandas",
  ],
  alertas: [
    "codigo",
    "titulo",
    "estado",
    "riesgo",
    "region",
    "provincia",
    "distrito",
    "fechaReporte",
    "casoCodigo",
    "ultimoRevisor",
    "ultimaModificacion",
  ],
  actores: [
    "nombre",
    "apellidos",
    "cargo",
    "organizacion",
    "organizacionNombre",
    "tipo",
    "region",
    "activo",
  ],
  organizaciones: ["nombre", "abreviatura", "tipo", "region", "activo"],
  compromisos: [
    "codigo",
    "casoCodigo",
    "descripcion",
    "responsable",
    "fechaCompromiso",
    "fechaVencimiento",
    "estado",
  ],
  demandas: [
    "codigo",
    "casoCodigo",
    "descripcion",
    "estado",
    "origen",
    "fecha",
  ],
  documentos: ["titulo", "tipo", "fecha", "casoCodigo", "alertaCodigo"],
  locales: ["nombre", "tipo", "region", "provincia", "distrito", "direccion"],
};

/** Etiquetas completas donde el troceado por palabras no basta. */
const ETIQUETAS: Record<string, string> = {
  codigo: "Código",
  codigoCaso: "Caso",
  codigoAlerta: "Alerta",
  casoCodigo: "Caso",
  casoTitulo: "Título del caso",
  casoId: "Caso",
  enlaceAnalisis: "Enlace de análisis",
  distritoUbigeo: "Ubigeo del distrito",
  nivelConflicto: "Nivel de conflictividad",
  nivelRiesgo: "Nivel de riesgo",
  unidadResponsable: "Unidad responsable",
  anuladoEn: "Anulado el",
  motivoAnulacion: "Motivo de anulación",
  fechaReporte: "Fecha de reporte",
  fechaValidacion: "Fecha de validación",
  fechaAprobacion: "Fecha de aprobación",
  ultimoRevisor: "Último revisor",
  ultimaModificacion: "Última modificación",
  modificadoPor: "Modificado por",
  fechaUltimaActualizacion: "Última actualización",
  sectorista: "Sectorista",
  sectoristaNombre: "Sectorista",
  organizacionNombre: "Organización",
  fechaCompromiso: "Fecha del compromiso",
  fechaVencimiento: "Fecha de vencimiento",
  dni: "DNI",
  ruc: "RUC",
};

/** Acentos que el troceado automático no puede adivinar. */
const PALABRAS: Record<string, string> = {
  codigo: "código",
  region: "región",
  ultima: "última",
  ultimo: "último",
  actualizacion: "actualización",
  descripcion: "descripción",
  informacion: "información",
  revision: "revisión",
  geografia: "geografía",
  ambito: "ámbito",
  numero: "número",
  anio: "año",
  telefono: "teléfono",
  direccion: "dirección",
  organizacion: "organización",
  institucion: "institución",
  ubicacion: "ubicación",
  validacion: "validación",
  aprobacion: "aprobación",
  anulacion: "anulación",
  modificacion: "modificación",
  clasificacion: "clasificación",
  identificacion: "identificación",
  participacion: "participación",
  convocatoria: "convocatoria",
};

function etiquetaDeCampo(clave: string): string {
  const directa = ETIQUETAS[clave];
  if (directa) return directa;

  const palabras = clave
    .replace(/[_-]+/g, " ")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .split(" ")
    .filter(Boolean)
    .map((palabra) => PALABRAS[palabra] ?? palabra);

  const texto = palabras.join(" ");
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/**
 * Adapta el `listar` de un repositorio —que tipa su propia consulta— al lector
 * genérico de la exportación. Los filtros ya pasan por la lista blanca de la
 * entidad, así que aquí sólo se reenvía la consulta sin reinterpretarla.
 */
function lector<T>(
  listar: (
    client: PoolClient,
    query: T,
  ) => Promise<{ items: unknown[]; total: number }>,
): Lector {
  return (client, query) => listar(client, query as unknown as T);
}

/**
 * Los repos trabajan con nombres en inglés pero todo el contrato de la API y la
 * UI usan español. Este registro es el único punto donde se emparejan.
 */
function registro(sesion: {
  uid: string;
  rol: string;
}): Record<string, Definicion> {
  return {
    casos: {
      titulo: "Casos",
      listar: lector(listCases),
      filtros: FILTROS_CASOS,
    },
    alertas: {
      titulo: "Alertas",
      listar: lector(listAlerts),
      filtros: FILTROS_ALERTAS,
      // El listado llama `incluirArchivados` a lo que en la URL es `archivados`.
      renombrar: { archivados: "incluirArchivados" },
    },
    compromisos: {
      titulo: "Compromisos",
      listar: lector(listCommitments),
      filtros: FILTROS_COMPROMISOS,
      renombrar: {
        vencimiento_desde: "vencimientoDesde",
        vencimiento_hasta: "vencimientoHasta",
      },
    },
    documentos: { titulo: "Documentos", listar: lector(listDocuments) },
    demandas: {
      titulo: "Demandas",
      listar: lector(listDemandas),
      filtros: FILTROS_DEMANDAS,
    },
    actores: { titulo: "Actores", listar: lector(listActors) },
    organizaciones: {
      titulo: "Organizaciones",
      listar: lector(listOrganizaciones),
    },
    locales: { titulo: "Locales", listar: lector(listLocales) },
    notificaciones: {
      titulo: "Notificaciones",
      listar: lector<NotificationListQuery>((client, query) =>
        listNotifications(
          client,
          { usuarioId: sesion.uid, rolCodigo: sesion.rol },
          query,
        ),
      ),
    },
    reportes: {
      titulo: "Registro de reportes (Anexo 17)",
      listar: lector(listReportes),
    },
  };
}

function claveDeEntidad(valor: string): string {
  const normalizada = valor.trim().toLowerCase();
  return ALIAS[normalizada] ?? normalizada;
}

/**
 * Recoge de la URL sólo los filtros que la entidad declara. Los parámetros de
 * control (`entidad`, `formato`, `id`, paginación) y los valores vacíos quedan
 * fuera: `entidad=base` exporta la base completa sin filtrar.
 */
function recogerFiltros(
  params: URLSearchParams,
  definicion: Definicion | undefined,
): Record<string, string> {
  const filtros: Record<string, string> = {};
  if (!definicion?.filtros) return filtros;

  for (const clave of definicion.filtros) {
    if (PARAMETROS_CONTROL.has(clave)) continue;
    const valor = params.get(clave)?.trim();
    if (!valor) continue;
    filtros[definicion.renombrar?.[clave] ?? clave] = valor;
  }

  return filtros;
}

/**
 * El rango de vencimiento de compromisos llega con el contrato del listado
 * (`YYYY-MM-DD`). Se valida aquí para que un valor mal escrito no llegue al SQL
 * y para no exportar un rango silenciosamente distinto al de la pantalla.
 */
function validarRangoVencimiento(filtros: Record<string, string>): void {
  const desde = filtros["vencimientoDesde"];
  const hasta = filtros["vencimientoHasta"];

  for (const [clave, valor] of [
    ["vencimiento_desde", desde],
    ["vencimiento_hasta", hasta],
  ] as const) {
    if (!valor) continue;
    const fecha = new Date(`${valor}T00:00:00Z`);
    if (
      !FECHA_ISO.test(valor) ||
      Number.isNaN(fecha.getTime()) ||
      fecha.toISOString().slice(0, 10) !== valor
    ) {
      throw new ApiError(
        400,
        `El parámetro ${clave} debe ser una fecha válida en formato YYYY-MM-DD.`,
        "INVALID_DATE",
      );
    }
  }

  if (desde && hasta && desde > hasta) {
    throw new ApiError(
      400,
      "El rango de vencimiento está invertido: `vencimiento_desde` no puede ser posterior a `vencimiento_hasta`.",
      "INVALID_DATE_RANGE",
    );
  }
}

function leerFormato(valor: string | null): Formato {
  if (valor && (FORMATOS as readonly string[]).includes(valor)) {
    return valor as Formato;
  }
  throw new ApiError(
    400,
    "Formato no válido. Use json, excel o pdf.",
    "FORMATO_INVALIDO",
  );
}

/**
 * Recorre las páginas del repositorio hasta agotar `total`, reenviando en cada
 * página los filtros vigentes de la vista. El tope de 100 por página lo imponen
 * las propias listas; el límite de páginas evita un bucle infinito si el total
 * cambiara durante la lectura.
 *
 * `extra` lleva los recortes que no vienen de la query string sino de la sesión
 * (hoy, las regiones del sectorista). Se mezcla antes que `filtros` para que un
 * filtro explícito de la URL, si lo hubiera, gane.
 */
async function leerTodas(
  client: PoolClient,
  listar: Lector,
  filtros: Readonly<Record<string, string>> = {},
  extra: Readonly<Record<string, string | readonly string[]>> = {},
): Promise<unknown[]> {
  const filas: unknown[] = [];
  let pagina = 1;
  let total = Number.POSITIVE_INFINITY;

  while (pagina <= MAX_PAGINAS && filas.length < total) {
    const resultado = await listar(client, {
      ...extra,
      ...filtros,
      page: pagina,
      pageSize: TAMANO_LECTURA,
    });
    if (resultado.items.length === 0) break;

    filas.push(...resultado.items);
    total = resultado.total;

    if (resultado.items.length < TAMANO_LECTURA) break;
    pagina += 1;
  }

  return filas;
}

function filtrarPorId(filas: readonly unknown[], id: string | null): unknown[] {
  if (!id) return [...filas];
  return filas.filter(
    (fila) => esFila(fila) && String(fila["id"] ?? "") === id,
  );
}

/**
 * Campos que identifican una fila al exportar sólo la selección.
 *
 * Se compara contra una lista explícita y no contra cualquier campo de texto:
 * el id de una organización aparece también como `organizacionAnclaUid` en
 * sus actores y los incluiría por error.
 */
const CLAVES_SELECCION: Record<string, readonly string[]> = {
  casos: ["code", "codigo", "id"],
  reportes: ["codigoReporte", "codigo_reporte"],
  alertas: ["id", "codigo"],
  compromisos: ["id", "codigo"],
  documentos: ["id", "codigo"],
  demandas: ["id"],
  actores: ["id"],
  organizaciones: ["id"],
  locales: ["id"],
  notificaciones: ["id"],
};

/**
 * Recorta la exportación a los registros seleccionados en la tabla.
 *
 * Cada entidad expone su identificador con otro nombre (`id`, `code`,
 * `codigoReporte`…), de ahí el mapa de claves.
 */
function filtrarPorIds(
  filas: readonly unknown[],
  ids: ReadonlySet<string>,
  claves: readonly string[],
): unknown[] {
  if (ids.size === 0) return [...filas];
  return filas.filter(
    (fila) =>
      esFila(fila) &&
      claves.some((clave) => {
        const valor = fila[clave];
        return typeof valor === "string" && ids.has(valor);
      }),
  );
}

function filasObjeto(filas: readonly unknown[]): Record<string, unknown>[] {
  return filas.filter(esFila);
}

function columnasPdf(
  filas: readonly Record<string, unknown>[],
  clave: string,
): string[] {
  const vistas = new Set<string>();
  const claves: string[] = [];

  for (const fila of filas) {
    for (const campo of Object.keys(fila)) {
      if (vistas.has(campo)) continue;
      vistas.add(campo);
      claves.push(campo);
    }
  }

  // Campos que no aportan en una tabla impresa: identificadores internos,
  // URLs y textos largos (el JSON y el Excel los conservan completos).
  const utiles = claves.filter(
    (campo) =>
      !CAMPOS_OCULTOS_PDF.has(campo) &&
      filas.some((fila) => celdaPdf(fila[campo]) !== ""),
  );

  const preferidas = ORDEN_PREFERIDO[clave] ?? [];
  const ordenadas = [
    ...preferidas.filter((campo) => utiles.includes(campo)),
    ...utiles.filter((campo) => !preferidas.includes(campo)),
  ];

  return ordenadas.slice(0, MAX_COLUMNAS_PDF);
}

function celdaPdf(valor: unknown): string {
  const normalizado = normalizar(valor);
  if (normalizado === null || normalizado === undefined) return "";
  if (typeof normalizado === "boolean") return normalizado ? "Sí" : "No";
  if (typeof normalizado === "number") {
    return Number.isFinite(normalizado)
      ? normalizado.toLocaleString("es-PE")
      : String(normalizado);
  }
  if (typeof normalizado === "string") {
    return textoCelda(normalizado);
  }
  if (Array.isArray(normalizado)) {
    return normalizado
      .map((item) => celdaPdf(item))
      .filter(Boolean)
      .join("; ");
  }
  if (typeof normalizado === "object") {
    // Objetos anidados (p. ej. `geografia`): se aplanan a los valores legibles.
    return Object.values(normalizado as Record<string, unknown>)
      .map((item) => celdaPdf(item))
      .filter(Boolean)
      .join(" · ");
  }
  return String(normalizado);
}

/** Fecha ISO del API → `dd/mm/aaaa` (y `hh:mm` si trae hora distinta de cero). */
function fechaPdf(valor: string): string {
  if (!/^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2})?/.test(valor)) return valor;
  const fecha = new Date(valor);
  if (Number.isNaN(fecha.getTime())) return valor;
  if (/^\d{4}-\d{2}-\d{2}$/.test(valor)) return FECHA_DIA.format(fecha);
  return `${FECHA_DIA.format(fecha)} ${FECHA_HORA.format(fecha)}`;
}

/** Recorta textos largos; la celda impresa no debe ocupar media página. */
function textoCelda(valor: string): string {
  const texto = fechaPdf(valor);
  const LIMITE = 240;
  const plano = texto.replace(/\s+/g, " ").trim();
  return plano.length > LIMITE
    ? `${plano.slice(0, LIMITE - 1).trimEnd()}…`
    : plano;
}

function tablaParaPdf(tabla: TablaExportada, clave: string): TablaPdf {
  const filas = filasObjeto(tabla.filas);
  const columnas = columnasPdf(filas, clave);

  if (columnas.length === 0) {
    return { titulo: tabla.titulo, columnas: [], filas: [] };
  }

  return {
    titulo: tabla.titulo,
    columnas: columnas.map((columna) => ({
      titulo: etiquetaDeCampo(columna),
      ...(columna === "codigo" || columna === "casoCodigo"
        ? { ancho: 1.2 }
        : {}),
    })),
    filas: filas.map((fila) =>
      columnas.map((columna) => celdaPdf(fila[columna])),
    ),
  };
}

function fechaArchivo(fecha: Date): string {
  return fecha.toISOString().slice(0, 10);
}

function respuesta(bytes: Uint8Array, tipo: string, nombre: string): Response {
  return new Response(bytes, {
    status: 200,
    headers: {
      "Content-Type": tipo,
      "Content-Disposition": `attachment; filename="${nombre}"`,
      "Cache-Control": "no-store, max-age=0",
    },
  });
}

export async function GET(request: Request) {
  try {
    const sesion = requireSession(request);
    const params = queryParams(request);
    const formato = leerFormato(params.get("formato"));

    const entidadBruta = (params.get("entidad") ?? "").trim();
    if (!entidadBruta) {
      throw new ApiError(
        400,
        "Indique la entidad a exportar (o «base»).",
        "ENTIDAD_INVALIDA",
      );
    }

    const esBase = entidadBruta.toLowerCase() === "base";
    const claveEntidad = esBase ? "base" : claveDeEntidad(entidadBruta);
    const id = params.get("id")?.trim() || null;
    const ids = new Set(
      (params.get("ids") ?? "")
        .split(",")
        .map((valor) => valor.trim())
        .filter(Boolean),
    );

    // Se guarda lo aplicado para auditar la descarga fuera de la transacción.
    let filtrosAuditoria: Record<string, string> = {};

    // Ámbito territorial por defecto: la exportación debe entregar lo mismo que
    // la pantalla. El listado (`/v1/cases`) inyecta las regiones del sectorista
    // y la exportación no lo hacía, así que un sectorista podía bajar casos de
    // otras regiones filtrando por `entidad=casos`. Un filtro territorial
    // explícito en la URL (`region`, `sinregion`, `alcance=todos`) manda, igual
    // que en el listado.
    const scope = resolveDataScope(sesion);
    const pidioTerritorio =
      Boolean(params.get("region")) ||
      Boolean(params.get("sinregion")) ||
      params.get("alcance") === "todos";
    const recorteTerritorial: Record<string, readonly string[]> =
      scope.mode === "regions" && !pidioTerritorio && scope.regiones.length > 0
        ? { regiones: scope.regiones }
        : {};

    const { tablas, titulo } = await withSession(
      { usuarioId: sesion.uid, rolCodigo: sesion.rol },
      async (client) => {
        const entidades = registro(sesion);

        if (esBase) {
          const todas: TablaExportada[] = [];
          for (const [clave, definicion] of Object.entries(entidades)) {
            const filas = filtrarPorId(
              await leerTodas(client, definicion.listar),
              id,
            );
            todas.push({ clave, titulo: definicion.titulo, filas });
          }
          return { tablas: todas, titulo: "Respaldo de la base" };
        }

        const definicion = entidades[claveEntidad];
        if (!definicion) {
          throw new ApiError(
            400,
            `Entidad desconocida: ${entidadBruta}.`,
            "ENTIDAD_INVALIDA",
          );
        }

        const filtros = recogerFiltros(params, definicion);
        validarRangoVencimiento(filtros);
        filtrosAuditoria = filtros;

        const filas = filtrarPorIds(
          filtrarPorId(
            await leerTodas(
              client,
              definicion.listar,
              filtros,
              claveEntidad === "casos" ? recorteTerritorial : {},
            ),
            id,
          ),
          ids,
          CLAVES_SELECCION[claveEntidad] ?? ["id"],
        );
        return {
          tablas: [
            { clave: claveEntidad, titulo: definicion.titulo, filas },
          ] satisfies TablaExportada[],
          titulo: definicion.titulo,
        };
      },
    );

    const generadoEn = new Date();
    const nombre = `avisa_${claveEntidad}_${fechaArchivo(generadoEn)}.${
      EXTENSIONES[formato]
    }`;

    const totalFilas = tablas.reduce(
      (suma, tabla) => suma + tabla.filas.length,
      0,
    );

    let cuerpo: Uint8Array;

    if (formato === "json") {
      if (esBase) {
        const mapa: Record<string, readonly unknown[]> = {};
        for (const tabla of tablas) mapa[tabla.clave] = tabla.filas;
        cuerpo = serializarJson(dumpBase(mapa, generadoEn));
      } else {
        cuerpo = serializarJson(
          dumpEntidad(claveEntidad, tablas[0]?.filas ?? [], generadoEn),
        );
      }
    } else if (formato === "excel") {
      cuerpo = escribirXlsx(
        tablas.map((tabla) => ({
          nombre: tabla.titulo,
          filas: filasObjeto(tabla.filas),
        })),
      );
    } else {
      const conTabla = tablas.map((tabla) => {
        const pdf = tablaParaPdf(tabla, tabla.clave);
        return { pdf, columnas: pdf.columnas?.length ?? 0 };
      });
      const ancho = Math.max(0, ...conTabla.map((item) => item.columnas));

      cuerpo = generarPdf({
        titulo: esBase ? "AVISA - Respaldo de la base" : `AVISA - ${titulo}`,
        subtitulo: `${totalFilas} registro${
          totalFilas === 1 ? "" : "s"
        } en ${tablas.length} entidad${tablas.length === 1 ? "" : "es"}`,
        generadoEn,
        // Tablas anchas en horizontal: en vertical perderían legibilidad.
        orientacion: ancho > COLUMNAS_HORIZONTAL ? "landscape" : "portrait",
        tablas: conTabla.map((item) => item.pdf),
      });
    }

    const filtrosDescarga: Record<string, string> = { ...filtrosAuditoria };
    if (id) filtrosDescarga.id = id;
    if (ids.size > 0) filtrosDescarga.ids = [...ids].join(",");

    await registrarDescarga(request, sesion, {
      entidad: claveEntidad,
      // La extensión del archivo Excel es `xlsx`, no `excel`.
      formato: formato === "excel" ? "xlsx" : formato,
      filtros: filtrosDescarga,
      filas: totalFilas,
    });

    return respuesta(cuerpo, TIPOS[formato], nombre);
  } catch (error) {
    return jsonError(error);
  }
}
