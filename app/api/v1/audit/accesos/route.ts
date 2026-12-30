import { ApiError, jsonError } from "@/lib/db/errors";
import {
  conAliasDePagina,
  jsonOk,
  leerPagina,
  queryParams,
} from "@/lib/db/http";
import { withSession } from "@/lib/db/tenant";

import {
  fechaDia,
  FiltroSql,
  sesionAuditoria,
  textoFiltro,
  uuidFiltro,
} from "../_comun";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * `GET /api/v1/audit/accesos`
 *
 * Bitácora de accesos y escrituras sobre datos personales
 * (`audit.datos_personales_acceso`), en sólo lectura. La RLS de la tabla exige
 * `core.puede_auditar()`; el rol se valida antes de abrir la transacción.
 *
 * Filtros: `operacion`, `usuario`, `actorUid`, `desde`, `hasta`, `q` y la
 * paginación habitual (`pagina`/`page`, `tamano`/`pageSize`).
 */

const OPERACIONES = new Set([
  "select_descifrado",
  "select_reniec",
  "insert",
  "update",
  "delete",
  "export",
]);

export async function GET(request: Request) {
  try {
    const session = sesionAuditoria(request);
    const params = queryParams(request);
    const { page, pageSize } = leerPagina(params);

    const operacion = textoFiltro(params.get("operacion"), 40);
    if (operacion && !OPERACIONES.has(operacion)) {
      throw new ApiError(
        422,
        "El filtro «operacion» no es válido.",
        "FILTRO_INVALIDO",
      );
    }

    const usuario = textoFiltro(params.get("usuario"), 120);
    const actorUid = uuidFiltro(params.get("actorUid"), "actorUid");
    const desde = fechaDia(params.get("desde"), "desde");
    const hasta = fechaDia(params.get("hasta"), "hasta");
    const q = textoFiltro(params.get("q"), 120);

    const filtro = new FiltroSql();
    if (operacion) filtro.agregar("operacion = $?", operacion);
    if (usuario) filtro.agregar("usuario ilike $?", `%${usuario}%`);
    if (actorUid) filtro.agregar("actor_uid = $?::uuid", actorUid);
    if (desde) filtro.agregar("ocurrido_en >= $?::date", desde);
    if (hasta) {
      filtro.agregar("ocurrido_en < ($?::date + interval '1 day')", hasta);
    }
    if (q) {
      filtro.agregarBusqueda(["usuario", "motivo", "contexto", "actor_uid"], q);
    }

    const resultado = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      async (client) => {
        const totalRes = await client.query<{ total: string }>(
          `select count(*)::text as total
             from audit.datos_personales_acceso
             ${filtro.where}`,
          [...filtro.parametros],
        );
        const total = Number(totalRes.rows[0]?.total ?? 0);
        const offset = (page - 1) * pageSize;
        const filas = await client.query(
          `select id::text as id,
                  ocurrido_en as "ocurridoEn",
                  usuario,
                  operacion,
                  actor_uid::text as "actorUid",
                  motivo,
                  filas_afectadas as "filasAfectadas",
                  contexto
             from audit.datos_personales_acceso
             ${filtro.where}
            order by ocurrido_en desc, id desc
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
