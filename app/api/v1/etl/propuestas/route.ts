import { leerCuerpoJson } from "@/lib/db/body";
import { jsonError } from "@/lib/db/errors";
import {
  conAliasDePagina,
  jsonOk,
  leerPagina,
  queryParams,
  requireSession,
} from "@/lib/db/http";
import {
  crearPropuestas,
  listarPropuestas,
} from "@/lib/db/repos/etl-corridas";
import { exigirPuedeEditar } from "@/lib/db/repos/extraccion";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * `GET /api/v1/etl/propuestas?corridaId=&estado=&punto=&pagina=&tamano=`
 */
export async function GET(request: Request) {
  try {
    const session = requireSession(request);
    const params = queryParams(request);
    const { page, pageSize } = leerPagina(params);
    const resultado = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) =>
        listarPropuestas(client, {
          corridaId: params.get("corridaId") ?? undefined,
          corridaPunto: params.get("corridaPunto") ?? undefined,
          estado: params.get("estado") ?? undefined,
          punto: params.get("punto") ?? undefined,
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
 * `POST /api/v1/etl/propuestas` con `{ corridaId, propuestas: [...] }`.
 */
export async function POST(request: Request) {
  try {
    const session = requireSession(request);
    exigirPuedeEditar(session.roles, "SIN_PERMISO_ETL");
    const body = await leerCuerpoJson(request, 2 * 1024 * 1024);
    const items = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) =>
        crearPropuestas(
          client,
          { usuarioId: session.uid, rolCodigo: session.rol },
          body,
        ),
    );
    return jsonOk({ items, total: items.length }, 201);
  } catch (error) {
    return jsonError(error);
  }
}
