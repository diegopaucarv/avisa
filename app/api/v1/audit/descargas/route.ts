import { jsonError } from "@/lib/db/errors";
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
} from "../_comun";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * `GET /api/v1/audit/descargas`
 *
 * Bitácora de descargas de datos (`audit.descargas`, migración 88), en sólo
 * lectura. La RLS de la tabla exige `core.puede_auditar()`; el rol se valida
 * antes de abrir la transacción.
 *
 * Filtros: `entidad`, `formato`, `usuario`, `desde`, `hasta`, `q` y la
 * paginación habitual (`pagina`/`page`, `tamano`/`pageSize`).
 */
export async function GET(request: Request) {
  try {
    const session = sesionAuditoria(request);
    const params = queryParams(request);
    const { page, pageSize } = leerPagina(params);

    const entidad = textoFiltro(params.get("entidad"), 80);
    const formato = textoFiltro(params.get("formato"), 20);
    const usuario = textoFiltro(params.get("usuario"), 120);
    const desde = fechaDia(params.get("desde"), "desde");
    const hasta = fechaDia(params.get("hasta"), "hasta");
    const q = textoFiltro(params.get("q"), 120);

    const filtro = new FiltroSql();
    if (entidad) filtro.agregar("entidad = $?", entidad);
    if (formato) filtro.agregar("formato = $?", formato);
    if (usuario) {
      filtro.agregar(
        "(usuario_nombre ilike $? or usuario_rol ilike $?)",
        `%${usuario}%`,
      );
    }
    if (desde) filtro.agregar("ocurrido_en >= $?::date", desde);
    if (hasta) {
      filtro.agregar("ocurrido_en < ($?::date + interval '1 day')", hasta);
    }
    if (q) {
      filtro.agregarBusqueda(
        [
          "usuario_nombre",
          "usuario_rol",
          "entidad",
          "formato",
          "filtros",
          "ip",
          "user_agent",
        ],
        q,
      );
    }

    const resultado = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      async (client) => {
        const totalRes = await client.query<{ total: string }>(
          `select count(*)::text as total
             from audit.descargas
             ${filtro.where}`,
          [...filtro.parametros],
        );
        const total = Number(totalRes.rows[0]?.total ?? 0);
        const offset = (page - 1) * pageSize;
        const filas = await client.query(
          `select id::text as id,
                  ocurrido_en as "ocurridoEn",
                  usuario_id::text as "usuarioId",
                  usuario_nombre as "usuarioNombre",
                  usuario_rol as "usuarioRol",
                  entidad,
                  formato,
                  filtros,
                  filas,
                  ip,
                  user_agent as "userAgent"
             from audit.descargas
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
