import { ApiError, jsonError } from "@/lib/db/errors";
import {
  conAliasDePagina,
  jsonOk,
  leerPagina,
  queryParams,
} from "@/lib/db/http";
import { withSession } from "@/lib/db/tenant";

import {
  CANALES,
  ESTADOS_ENTREGA,
  fechaDia,
  fechaIsoOpcional,
  FiltroSql,
  generarCodigo,
  leerCuerpo,
  normalizarCanal,
  normalizarEstado,
  numeroOpcional,
  resolverEntidadId,
  sesionEscrituraEnvios,
  sesionLecturaEnvios,
  textoOpcional,
  textoRequerido,
  uuidFiltro,
} from "./_comun";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * `GET /api/v1/envios`
 *
 * Registro de envíos y comunicaciones (`core.envios_comunicacion`), paginado.
 * Filtros: `canal`, `entidadTipo`, `entidadId`, `estado`, `desde`, `hasta`,
 * `q` y `sort` (`fecha`, `canal`, `destinatario`, `resultado`, `estado`).
 */
export async function GET(request: Request) {
  try {
    const session = sesionLecturaEnvios(request);
    const params = queryParams(request);
    const { page, pageSize } = leerPagina(params);

    const canalBruto = params.get("canal")?.trim() ?? "";
    let canal: string | null = null;
    if (canalBruto) {
      const normalizado = CANALES.find(
        (opcion) => opcion.toLowerCase() === canalBruto.toLowerCase(),
      );
      if (!normalizado) {
        throw new ApiError(
          422,
          "El filtro «canal» debe ser Correo, WhatsApp u Otro.",
          "FILTRO_INVALIDO",
        );
      }
      canal = normalizado;
    }

    const estadoBruto = params.get("estado")?.trim().toLowerCase() ?? "";
    let estado: string | null = null;
    if (estadoBruto) {
      const normalizado = ESTADOS_ENTREGA.find(
        (opcion) => opcion === estadoBruto,
      );
      if (!normalizado) {
        throw new ApiError(
          422,
          "El filtro «estado» no es válido.",
          "FILTRO_INVALIDO",
        );
      }
      estado = normalizado;
    }

    const entidadTipo =
      params.get("entidadTipo")?.trim().toLowerCase() || null;
    const entidadId = uuidFiltro(params.get("entidadId"), "entidadId");
    const desde = fechaDia(params.get("desde"), "desde");
    const hasta = fechaDia(params.get("hasta"), "hasta");
    const q = params.get("q")?.trim() || null;

    const filtro = new FiltroSql();
    if (canal) filtro.agregar("e.canal = $?", canal);
    if (estado) filtro.agregar("e.estado_entrega = $?", estado);
    if (entidadTipo) filtro.agregar("e.entidad_tipo = $?", entidadTipo);
    if (entidadId) filtro.agregar("e.entidad_id = $?::uuid", entidadId);
    if (desde) filtro.agregar("e.fecha_envio >= $?::date", desde);
    if (hasta) {
      filtro.agregar("e.fecha_envio < ($?::date + interval '1 day')", hasta);
    }
    if (q) {
      filtro.agregarBusqueda(
        [
          "e.codigo",
          "e.destinatario_texto",
          "e.resultado",
          "e.observacion",
          "e.url_pdf",
        ],
        q,
      );
    }

    const orden = leerOrden(params.get("sort"));

    const resultado = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      async (client) => {
        const totalRes = await client.query<{ total: string }>(
          `select count(*)::text as total
             from core.envios_comunicacion e
             ${filtro.where}`,
          [...filtro.parametros],
        );
        const total = Number(totalRes.rows[0]?.total ?? 0);
        const offset = (page - 1) * pageSize;
        const filas = await client.query(
          `select e.id::text as id,
                  e.codigo,
                  e.fecha_envio as "fechaEnvio",
                  e.canal,
                  e.entidad_tipo as "entidadTipo",
                  e.entidad_id::text as "entidadId",
                  e.remitente_usuario_id::text as "remitenteUsuarioId",
                  u.nombre as "remitenteNombre",
                  e.rol_remitente as "rolRemitente",
                  e.destinatario_texto as destinatario,
                  e.url_pdf as documento,
                  e.resultado,
                  e.observacion,
                  e.id_externo as "idExterno",
                  e.plantilla_codigo as "plantillaCodigo",
                  e.estado_entrega as "estadoEntrega",
                  e.costo_estimado_usd::float8 as "costoEstimadoUsd",
                  e.actualizado_en as "actualizadoEn"
             from core.envios_comunicacion e
             left join core.usuarios u on u.id = e.remitente_usuario_id
             ${filtro.where}
            order by ${orden}
            limit $${filtro.parametros.length + 1}
           offset $${filtro.parametros.length + 2}`,
          [...filtro.parametros, pageSize, offset],
        );
        return {
          items: filas.rows,
          total,
          page,
          pageSize,
          generatedAt: new Date().toISOString(),
        };
      },
    );

    return jsonOk(conAliasDePagina(resultado));
  } catch (error) {
    return jsonError(error);
  }
}

/**
 * `POST /api/v1/envios`
 *
 * Registra un envío o comunicación. El remitente y su rol se toman de la
 * sesión; el cuerpo sólo aporta los datos del envío. Para correo y WhatsApp la
 * SPA reutiliza `POST /v1/mensajes/correo` y `POST /v1/alerts/{id}/whatsapp`
 * antes de registrar aquí el resultado.
 */
export async function POST(request: Request) {
  try {
    const session = sesionEscrituraEnvios(request);
    const body = await leerCuerpo(request);

    const canal = normalizarCanal(body["canal"]);
    const destinatario = textoRequerido(
      body,
      ["destinatario", "destinatarioTexto", "destinatario_texto"],
      500,
      "El destinatario",
    );
    const documento = textoOpcional(
      body,
      ["documento", "urlPdf", "url_pdf"],
      500,
      "El documento",
    );
    const resultado = textoRequerido(
      body,
      ["resultado"],
      255,
      "El resultado",
    );
    const observacion = textoOpcional(
      body,
      ["observacion"],
      2000,
      "La observación",
    );
    const entidadTipo =
      textoOpcional(
        body,
        ["entidadTipo", "entidad_tipo"],
        30,
        "El tipo de entidad",
      )?.toLowerCase() ?? null;
    const entidadRef = textoOpcional(
      body,
      ["entidadId", "entidad_id"],
      80,
      "La entidad",
    );
    if (entidadRef && !entidadTipo) {
      throw new ApiError(
        422,
        "Indique el tipo de entidad para resolver la referencia.",
        "INVALID_INPUT",
      );
    }
    const estadoEntrega = normalizarEstado(
      body["estadoEntrega"] ?? body["estado_entrega"],
    );
    const idExterno = textoOpcional(
      body,
      ["idExterno", "id_externo"],
      120,
      "El identificador externo",
    );
    const plantillaCodigo = textoOpcional(
      body,
      ["plantillaCodigo", "plantilla_codigo"],
      80,
      "El código de plantilla",
    );
    const costoEstimadoUsd = numeroOpcional(
      body,
      ["costoEstimadoUsd", "costo_estimado_usd"],
      "El costo estimado",
    );
    const fechaEnvio = fechaIsoOpcional(body, ["fechaEnvio", "fecha_envio"]);
    const codigo =
      textoOpcional(body, ["codigo"], 50, "El código") ?? generarCodigo();

    const envio = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      async (client) => {
        let entidadId: string | null = null;
        let observacionFinal = observacion;
        if (entidadRef) {
          if (entidadTipo === "otro") {
            observacionFinal = observacionFinal
              ? `${observacionFinal} · Referencia: ${entidadRef}`
              : `Referencia: ${entidadRef}`;
          } else {
            entidadId = await resolverEntidadId(client, entidadTipo, entidadRef);
          }
        }

        const insert = await client.query(
          `insert into core.envios_comunicacion
             (codigo, fecha_envio, canal, entidad_tipo, entidad_id,
              remitente_usuario_id, rol_remitente, destinatario_texto,
              url_pdf, resultado, observacion, id_externo, plantilla_codigo,
              estado_entrega, costo_estimado_usd, actualizado_en)
           values
             ($1, coalesce($2::timestamptz, now()), $3, $4, $5::uuid,
              $6::uuid, $7, $8, $9, $10, $11, $12, $13, $14, $15, now())
           returning id::text as id,
                     codigo,
                     fecha_envio as "fechaEnvio",
                     canal,
                     entidad_tipo as "entidadTipo",
                     entidad_id::text as "entidadId",
                     remitente_usuario_id::text as "remitenteUsuarioId",
                     rol_remitente as "rolRemitente",
                     destinatario_texto as destinatario,
                     url_pdf as documento,
                     resultado,
                     observacion,
                     id_externo as "idExterno",
                     plantilla_codigo as "plantillaCodigo",
                     estado_entrega as "estadoEntrega",
                     costo_estimado_usd::float8 as "costoEstimadoUsd",
                     actualizado_en as "actualizadoEn"`,
          [
            codigo,
            fechaEnvio,
            canal,
            entidadTipo,
            entidadId,
            session.uid,
            session.rol,
            destinatario,
            documento,
            resultado,
            observacionFinal,
            idExterno,
            plantillaCodigo,
            estadoEntrega,
            costoEstimadoUsd,
          ],
        );
        return { ...insert.rows[0], remitenteNombre: session.nom ?? null };
      },
    );

    return jsonOk({ envio }, 201);
  } catch (error) {
    return jsonError(error);
  }
}

const ORDEN_ENVIOS: Record<string, string> = {
  fecha: "e.fecha_envio",
  canal: "e.canal",
  destinatario: "e.destinatario_texto",
  resultado: "e.resultado",
  estado: "e.estado_entrega",
};

function leerOrden(sort: string | null): string {
  if (!sort) return "e.fecha_envio desc, e.id desc";
  const [clave, direccion] = sort.split(":");
  const columna = ORDEN_ENVIOS[clave ?? ""];
  if (!columna) return "e.fecha_envio desc, e.id desc";
  const sentido = direccion?.toLowerCase() === "asc" ? "asc" : "desc";
  return `${columna} ${sentido} nulls last, e.id desc`;
}
