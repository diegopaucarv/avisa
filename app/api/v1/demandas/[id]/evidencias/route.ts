import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, requireSession } from "@/lib/db/http";
import {
  createDemandaEvidencia,
  listDemandaEvidencias,
} from "@/lib/db/repos/demandas";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

/**
 * `GET /api/v1/demandas/:id/evidencias` → evidencias de la demanda.
 */
export async function GET(request: Request, context: RouteContext) {
  try {
    const session = requireSession(request);
    const { id } = await context.params;

    const items = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) => listDemandaEvidencias(client, decodeURIComponent(id)),
    );

    return jsonOk({ items, total: items.length });
  } catch (error) {
    return jsonError(error);
  }
}

/**
 * `POST /api/v1/demandas/:id/evidencias` → registra una evidencia.
 *
 * Cuerpo: `{ fuenteTipo, urlReferencia?, archivoAdjuntoUrl?, fechaIncorporacion? }`.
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
    const evidencia = await withSession(ctx, (client) =>
      createDemandaEvidencia(client, ctx, decodeURIComponent(id), body),
    );

    return jsonOk(evidencia, 201);
  } catch (error) {
    return jsonError(error);
  }
}
