import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, requireSession } from "@/lib/db/http";
import {
  deleteDemandaEvidencia,
  updateDemandaEvidencia,
} from "@/lib/db/repos/demandas";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string; evidenciaId: string }>;
};

/**
 * `PATCH /api/v1/demandas/:id/evidencias/:evidenciaId` → edita la evidencia.
 */
export async function PATCH(request: Request, context: RouteContext) {
  try {
    const session = requireSession(request);
    const { id, evidenciaId } = await context.params;

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new ApiError(400, "Solicitud inválida.", "INVALID_BODY");
    }

    const ctx = { usuarioId: session.uid, rolCodigo: session.rol };
    const evidencia = await withSession(ctx, (client) =>
      updateDemandaEvidencia(
        client,
        ctx,
        decodeURIComponent(id),
        decodeURIComponent(evidenciaId),
        body,
      ),
    );

    return jsonOk(evidencia);
  } catch (error) {
    return jsonError(error);
  }
}

/**
 * `DELETE /api/v1/demandas/:id/evidencias/:evidenciaId` → elimina la evidencia.
 */
export async function DELETE(request: Request, context: RouteContext) {
  try {
    const session = requireSession(request);
    const { id, evidenciaId } = await context.params;

    const ctx = { usuarioId: session.uid, rolCodigo: session.rol };
    await withSession(ctx, (client) =>
      deleteDemandaEvidencia(
        client,
        ctx,
        decodeURIComponent(id),
        decodeURIComponent(evidenciaId),
      ),
    );

    return jsonOk({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
