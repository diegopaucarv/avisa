import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, requireSession } from "@/lib/db/http";
import {
  actualizarAliasActor,
  eliminarAliasActor,
  type ActorScope,
} from "@/lib/db/repos/actors";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Contexto = { params: Promise<{ uid: string; aliasId: string }> };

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

/** Edita un alias del actor (`PATCH /api/v1/actors/:uid/alias/:aliasId`). */
export async function PATCH(request: Request, context: Contexto) {
  try {
    const session = requireSession(request);
    const { uid, aliasId } = await context.params;
    const body = await leerCuerpo(request);
    const scope: ActorScope = {
      usuarioId: session.uid,
      rolCodigo: session.rol,
      roles: session.roles,
    };

    const alias = await withSession(scope, (client) =>
      actualizarAliasActor(
        client,
        scope,
        decodeURIComponent(uid),
        decodeURIComponent(aliasId),
        body,
      ),
    );

    return jsonOk(alias);
  } catch (error) {
    return jsonError(error);
  }
}

/**
 * Elimina un alias del actor (`DELETE /api/v1/actors/:uid/alias/:aliasId`).
 *
 * `core.actor_alias` no tiene baja lógica: la RLS exige `puede_eliminar` y
 * nivel de clasificación 3. El repositorio audita el borrado en `audit.cambios`.
 */
export async function DELETE(request: Request, context: Contexto) {
  try {
    const session = requireSession(request);
    const { uid, aliasId } = await context.params;
    const scope: ActorScope = {
      usuarioId: session.uid,
      rolCodigo: session.rol,
      roles: session.roles,
    };

    await withSession(scope, (client) =>
      eliminarAliasActor(
        client,
        scope,
        decodeURIComponent(uid),
        decodeURIComponent(aliasId),
      ),
    );

    return jsonOk({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
