import { leerCuerpoJson } from "@/lib/db/body";
import { jsonError } from "@/lib/db/errors";
import {
  conAliasDePagina,
  jsonOk,
  leerPagina,
  queryParams,
  requireSession,
} from "@/lib/db/http";
import { crearCorrida, listarCorridas } from "@/lib/db/repos/etl-corridas";
import { exigirPuedeEditar } from "@/lib/db/repos/extraccion";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * `GET /api/v1/etl/corridas?punto=&estado=&pagina=&tamano=`
 *
 * Historial paginado de corridas ETL.
 */
export async function GET(request: Request) {
  try {
    const session = requireSession(request);
    const params = queryParams(request);
    const { page, pageSize } = leerPagina(params);
    const resultado = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) =>
        listarCorridas(client, {
          punto: params.get("punto") ?? undefined,
          estado: params.get("estado") ?? undefined,
          page,
          pageSize,
        }),
    );
    return jsonOk(conAliasDePagina(resultado));
  } catch (error) {
    return jsonError(error);
  }
}

/**
 * `POST /api/v1/etl/corridas` con `{ punto, origen?, payloadJson? }`.
 */
export async function POST(request: Request) {
  try {
    const session = requireSession(request);
    exigirPuedeEditar(session.roles, "SIN_PERMISO_ETL");
    const body = await leerCuerpoJson(request);
    const corrida = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) =>
        crearCorrida(
          client,
          { usuarioId: session.uid, rolCodigo: session.rol },
          body,
        ),
    );
    return jsonOk({ corrida }, 201);
  } catch (error) {
    return jsonError(error);
  }
}
