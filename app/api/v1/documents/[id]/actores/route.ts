import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, requireSession } from "@/lib/db/http";
import {
  createDocumentActor,
  listDocumentActors,
} from "@/lib/db/repos/documents";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

/**
 * `GET /api/v1/documents/:id/actores` → actores vinculados al documento.
 */
export async function GET(request: Request, context: RouteContext) {
  try {
    const session = requireSession(request);
    const { id } = await context.params;

    const items = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) => listDocumentActors(client, decodeURIComponent(id)),
    );

    return jsonOk({ items, total: items.length });
  } catch (error) {
    return jsonError(error);
  }
}

/**
 * `POST /api/v1/documents/:id/actores` → vincula un actor al documento.
 *
 * Cuerpo: `{ actorUid, rol?, esPrincipal? }`.
 */
export async function POST(request: Request, context: RouteContext) {
  try {
    const session = requireSession(request);
    const { id } = await context.params;

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new ApiError(400, "Solicitud inválida.", "INVALID_BODY");
    }

    const ctx = { usuarioId: session.uid, rolCodigo: session.rol };
    const actor = await withSession(ctx, (client) =>
      createDocumentActor(client, ctx, decodeURIComponent(id), body),
    );

    return jsonOk(actor, 201);
  } catch (error) {
    return jsonError(error);
  }
}
