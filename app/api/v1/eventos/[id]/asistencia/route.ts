import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, requireSession } from "@/lib/db/http";
import {
  crearAsistenciaEvento,
  listarAsistenciaEvento,
} from "@/lib/db/repos/eventos";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Contexto = { params: Promise<{ id: string }> };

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
 * Asistencia de un evento (`GET /api/v1/eventos/:id/asistencia`).
 *
 * `:id` es el `evento_canonico_id` de `core.evento`. Devuelve las filas de
 * `core.evento_asistencia` con el nombre actual del actor.
 */
export async function GET(request: Request, context: Contexto) {
  try {
    const session = requireSession(request);
    const { id } = await context.params;
    const eventoId = decodeURIComponent(id);

    const asistentes = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) => listarAsistenciaEvento(client, eventoId),
    );

    if (!asistentes) {
      throw new ApiError(404, "El evento no existe.", "NOT_FOUND");
    }

    return jsonOk({
      asistentes,
      items: asistentes,
      total: asistentes.length,
      generatedAt: new Date().toISOString(),
    });
  } catch (error) {
    return jsonError(error);
  }
}

/** Registra la asistencia de un actor (`POST /api/v1/eventos/:id/asistencia`). */
export async function POST(request: Request, context: Contexto) {
  try {
    const session = requireSession(request);
    const { id } = await context.params;
    const eventoId = decodeURIComponent(id);
    const body = await leerCuerpo(request);
    const ctx = { usuarioId: session.uid, rolCodigo: session.rol };

    const asistencia = await withSession(ctx, (client) =>
      crearAsistenciaEvento(client, ctx, eventoId, body),
    );

    return jsonOk(asistencia, 201);
  } catch (error) {
    return jsonError(error);
  }
}
