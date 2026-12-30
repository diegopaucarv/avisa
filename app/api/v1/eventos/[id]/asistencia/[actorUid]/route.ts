import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, requireSession } from "@/lib/db/http";
import {
  actualizarAsistenciaEvento,
  eliminarAsistenciaEvento,
} from "@/lib/db/repos/eventos";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Contexto = { params: Promise<{ id: string; actorUid: string }> };

async function leerCuerpo(request: Request): Promise<Record<string, unknown>> {
  let parsed: unknown;
  try {
    parsed = await request.json();
  } catch {
    throw new ApiError(400, "Solicitud inválida.", "INVALID_BODY");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new ApiError(400, "Solicitud inválida.", "INVALID_BODY");
  }
  return parsed as Record<string, unknown>;
}

/**
 * Edita la asistencia de un actor
 * (`PATCH /api/v1/eventos/:id/asistencia/:actorUid`).
 */
export async function PATCH(request: Request, context: Contexto) {
  try {
    const session = requireSession(request);
    const { id, actorUid } = await context.params;
    const body = await leerCuerpo(request);
    const ctx = { usuarioId: session.uid, rolCodigo: session.rol };

    const asistencia = await withSession(ctx, (client) =>
      actualizarAsistenciaEvento(
        client,
        ctx,
        decodeURIComponent(id),
        decodeURIComponent(actorUid),
        body,
      ),
    );

    return jsonOk(asistencia);
  } catch (error) {
    return jsonError(error);
  }
}

/**
 * Elimina la asistencia de un actor
 * (`DELETE /api/v1/eventos/:id/asistencia/:actorUid`).
 *
 * `core.evento_asistencia` no tiene baja lógica: la RLS exige `puede_eliminar`
 * y nivel de clasificación 3. El repositorio audita el borrado.
 */
export async function DELETE(request: Request, context: Contexto) {
  try {
    const session = requireSession(request);
    const { id, actorUid } = await context.params;
    const ctx = { usuarioId: session.uid, rolCodigo: session.rol };

    const resultado = await withSession(ctx, (client) =>
      eliminarAsistenciaEvento(
        client,
        ctx,
        decodeURIComponent(id),
        decodeURIComponent(actorUid),
      ),
    );

    return jsonOk(resultado);
  } catch (error) {
    return jsonError(error);
  }
}
