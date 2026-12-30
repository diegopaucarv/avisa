import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, requireSession } from "@/lib/db/http";
import {
  crearAliasActor,
  listarAliasActor,
  type ActorScope,
} from "@/lib/db/repos/actors";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Contexto = { params: Promise<{ uid: string }> };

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
 * Alias de un actor (`GET /api/v1/actors/:uid/alias`).
 *
 * Expone `core.actor_alias` con su tipo, fuente, confianza y si un analista lo
 * validó. La RLS de la tabla hereda la clasificación del actor.
 */
export async function GET(request: Request, context: Contexto) {
  try {
    const session = requireSession(request);
    const { uid } = await context.params;
    const actorRef = decodeURIComponent(uid);

    const alias = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) => listarAliasActor(client, actorRef),
    );

    if (!alias) {
      throw new ApiError(404, "El actor no existe.", "NOT_FOUND");
    }

    return jsonOk({
      alias,
      total: alias.length,
      generatedAt: new Date().toISOString(),
    });
  } catch (error) {
    return jsonError(error);
  }
}

/** Crea un alias para el actor (`POST /api/v1/actors/:uid/alias`). */
export async function POST(request: Request, context: Contexto) {
  try {
    const session = requireSession(request);
    const { uid } = await context.params;
    const actorRef = decodeURIComponent(uid);
    const body = await leerCuerpo(request);
    const scope: ActorScope = {
      usuarioId: session.uid,
      rolCodigo: session.rol,
      roles: session.roles,
    };

    const alias = await withSession(scope, (client) =>
      crearAliasActor(client, scope, actorRef, body),
    );

    return jsonOk(alias, 201);
  } catch (error) {
    return jsonError(error);
  }
}
