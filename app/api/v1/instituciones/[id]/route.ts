import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, requireSession } from "@/lib/db/http";
import { getInstitucion, updateInstitucion } from "@/lib/db/repos/instituciones";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

/** Ficha de una institución por su id o clave. */
export async function GET(request: Request, context: RouteContext) {
  try {
    const session = requireSession(request);
    const { id } = await context.params;

    const institucion = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) => getInstitucion(client, id),
    );

    if (!institucion) {
      throw new ApiError(404, "La institución no existe.", "NOT_FOUND");
    }

    return jsonOk(institucion);
  } catch (error) {
    return jsonError(error);
  }
}

/** Edición parcial de una institución pública o unidad orgánica. */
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
    const institucion = await withSession(ctx, (client) =>
      updateInstitucion(client, ctx, id, body),
    );

    return jsonOk(institucion);
  } catch (error) {
    return jsonError(error);
  }
}
