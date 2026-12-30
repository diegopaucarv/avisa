import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, requireSession } from "@/lib/db/http";
import {
  actualizarResponsableLocal,
  eliminarResponsableLocal,
} from "@/lib/db/repos/locales";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Contexto = { params: Promise<{ id: string; responsableId: string }> };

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

/** Edita un responsable del local (`PATCH /api/v1/locales/:id/responsables/:responsableId`). */
export async function PATCH(request: Request, context: Contexto) {
  try {
    const session = requireSession(request);
    const { id, responsableId } = await context.params;
    const body = await leerCuerpo(request);
    const ctx = { usuarioId: session.uid, rolCodigo: session.rol };

    const responsable = await withSession(ctx, (client) =>
      actualizarResponsableLocal(
        client,
        ctx,
        decodeURIComponent(id),
        decodeURIComponent(responsableId),
        body,
      ),
    );

    return jsonOk(responsable);
  } catch (error) {
    return jsonError(error);
  }
}

/**
 * Elimina un responsable del local
 * (`DELETE /api/v1/locales/:id/responsables/:responsableId`).
 *
 * `core.local_responsables` no tiene baja lógica: la RLS exige `puede_eliminar`
 * y nivel de clasificación 3. El repositorio audita el borrado.
 */
export async function DELETE(request: Request, context: Contexto) {
  try {
    const session = requireSession(request);
    const { id, responsableId } = await context.params;
    const ctx = { usuarioId: session.uid, rolCodigo: session.rol };

    const resultado = await withSession(ctx, (client) =>
      eliminarResponsableLocal(
        client,
        ctx,
        decodeURIComponent(id),
        decodeURIComponent(responsableId),
      ),
    );

    return jsonOk(resultado);
  } catch (error) {
    return jsonError(error);
  }
}
