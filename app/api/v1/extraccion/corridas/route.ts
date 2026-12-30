import { jsonError } from "@/lib/db/errors";
import {
  conAliasDePagina,
  jsonOk,
  leerPagina,
  queryParams,
  requireSession,
} from "@/lib/db/http";
import { listarCorridas } from "@/lib/db/repos/etl-corridas";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * `GET /api/v1/extraccion/corridas?estado=&pagina=&tamano=`
 *
 * Atajo de `GET /api/v1/etl/corridas?punto=whatsapp` para la vista de
 * extracción. Si se envía `punto`, se respeta.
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
          punto: params.get("punto") ?? "whatsapp",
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
