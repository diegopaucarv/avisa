import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, requireSession } from "@/lib/db/http";
import {
  crearResponsableLocal,
  listarResponsablesLocal,
} from "@/lib/db/repos/locales";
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
 * Responsables de un local (`GET /api/v1/locales/:id/responsables`).
 *
 * `:id` acepta el UUID del local o su código (`LOC-…`). Devuelve la lista de
 * `core.local_responsables`; la RLS exige clasificación ≥ 2 para leerla.
 */
export async function GET(request: Request, context: Contexto) {
  try {
    const session = requireSession(request);
    const { id } = await context.params;
    const localRef = decodeURIComponent(id);

    const responsables = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) => listarResponsablesLocal(client, localRef),
    );

    if (!responsables) {
      throw new ApiError(404, "El local no existe.", "NOT_FOUND");
    }

    return jsonOk({
      responsables,
      items: responsables,
      total: responsables.length,
      generatedAt: new Date().toISOString(),
    });
  } catch (error) {
    return jsonError(error);
  }
}

/** Añade un responsable al local (`POST /api/v1/locales/:id/responsables`). */
export async function POST(request: Request, context: Contexto) {
  try {
    const session = requireSession(request);
    const { id } = await context.params;
    const localRef = decodeURIComponent(id);
    const body = await leerCuerpo(request);
    const ctx = { usuarioId: session.uid, rolCodigo: session.rol };

    const responsable = await withSession(ctx, (client) =>
      crearResponsableLocal(client, ctx, localRef, body),
    );

    return jsonOk(responsable, 201);
  } catch (error) {
    return jsonError(error);
  }
}
