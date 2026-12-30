import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, requireSession } from "@/lib/db/http";
import { getLocal, updateLocal } from "@/lib/db/repos/locales";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

/** Ficha de un local por su id o código (`LOC-…`). */
export async function GET(request: Request, context: RouteContext) {
  try {
    const session = requireSession(request);
    const { id } = await context.params;

    const local = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) => getLocal(client, id),
    );

    if (!local) {
      throw new ApiError(404, "El local no existe.", "NOT_FOUND");
    }

    return jsonOk(local);
  } catch (error) {
    return jsonError(error);
  }
}

/** Edición parcial de un local del directorio. */
export async function PATCH(request: Request, context: RouteContext) {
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
    const local = await withSession(ctx, (client) =>
      updateLocal(client, ctx, id, body),
    );

    return jsonOk(local);
  } catch (error) {
    return jsonError(error);
  }
}
