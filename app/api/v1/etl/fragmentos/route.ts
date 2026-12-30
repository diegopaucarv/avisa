import { leerCuerpoJson } from "@/lib/db/body";
import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, queryParams, requireSession } from "@/lib/db/http";
import {
  crearFragmentos,
  listarFragmentos,
} from "@/lib/db/repos/etl-fragmentos";
import { exigirPuedeEditar } from "@/lib/db/repos/extraccion";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * `GET /api/v1/etl/fragmentos?documentoId={uuid}`
 */
export async function GET(request: Request) {
  try {
    const session = requireSession(request);
    const params = queryParams(request);
    const documentoId = params.get("documentoId")?.trim() ?? "";
    if (!documentoId) {
      throw new ApiError(
        400,
        "El parámetro «documentoId» es obligatorio.",
        "PARAMETRO_INVALIDO",
      );
    }
    const items = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) => listarFragmentos(client, documentoId),
    );
    return jsonOk({ items, total: items.length });
  } catch (error) {
    return jsonError(error);
  }
}

/**
 * `POST /api/v1/etl/fragmentos` con `{ documentoId, fragmentos: [...] }`.
 */
export async function POST(request: Request) {
  try {
    const session = requireSession(request);
    exigirPuedeEditar(session.roles, "SIN_PERMISO_ETL");
    const body = await leerCuerpoJson(request, 2 * 1024 * 1024);
    const items = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) =>
        crearFragmentos(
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
