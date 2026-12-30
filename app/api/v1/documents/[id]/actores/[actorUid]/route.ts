import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, requireSession } from "@/lib/db/http";
import {
  deleteDocumentActor,
  updateDocumentActor,
} from "@/lib/db/repos/documents";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string; actorUid: string }> };

/**
 * `PATCH /api/v1/documents/:id/actores/:actorUid` → edita rol / esPrincipal.
 */
export async function PATCH(request: Request, context: RouteContext) {
  try {
    const session = requireSession(request);
    const { id, actorUid } = await context.params;

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new ApiError(400, "Solicitud inválida.", "INVALID_BODY");
    }

    const ctx = { usuarioId: session.uid, rolCodigo: session.rol };
    const actor = await withSession(ctx, (client) =>
      updateDocumentActor(
        client,
        ctx,
        decodeURIComponent(id),
        decodeURIComponent(actorUid),
        body,
      ),
    );

    return jsonOk(actor);
  } catch (error) {
    return jsonError(error);
  }
}

/**
 * `DELETE /api/v1/documents/:id/actores/:actorUid` → desvincula el actor.
 */
export async function DELETE(request: Request, context: RouteContext) {
  try {
    const session = requireSession(request);
    const { id, actorUid } = await context.params;

    const ctx = { usuarioId: session.uid, rolCodigo: session.rol };
    await withSession(ctx, (client) =>
      deleteDocumentActor(
        client,
        ctx,
        decodeURIComponent(id),
        decodeURIComponent(actorUid),
      ),
    );

    return jsonOk({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
