import { leerCuerpoJson } from "@/lib/db/body";
import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, queryParams, requireSession } from "@/lib/db/http";
import { crearFuente, listarFuentes } from "@/lib/db/repos/etl-fuentes";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function exigirAdmin(roles: readonly string[]): void {
  if (!roles.includes("administrador")) {
    throw new ApiError(
      403,
      "Sólo administración puede configurar las fuentes autorizadas.",
      "SIN_PERMISO",
    );
  }
}

/**
 * `GET /api/v1/etl/fuentes?tipo=&estado=&q=`
 *
 * Lista las fuentes autorizadas. Cualquier sesión válida (RLS: clasificación
 * >= 1).
 */
export async function GET(request: Request) {
  try {
    const session = requireSession(request);
    const params = queryParams(request);
    const items = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) =>
        listarFuentes(client, {
          tipo: params.get("tipo") ?? undefined,
          estado: params.get("estado") ?? undefined,
          q: params.get("q") ?? undefined,
        }),
    );
    return jsonOk({ items, total: items.length });
  } catch (error) {
    return jsonError(error);
  }
}

/**
 * `POST /api/v1/etl/fuentes` con `{ origen, tipo, formatos?, estado? }`.
 * Sólo administración.
 */
export async function POST(request: Request) {
  try {
    const session = requireSession(request);
    exigirAdmin(session.roles);
    const body = await leerCuerpoJson(request);
    const fuente = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) =>
        crearFuente(
          client,
          { usuarioId: session.uid, rolCodigo: session.rol },
          body,
        ),
    );
    return jsonOk({ fuente }, 201);
  } catch (error) {
    return jsonError(error);
  }
}
