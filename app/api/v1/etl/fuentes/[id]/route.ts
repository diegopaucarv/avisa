import { leerCuerpoJson } from "@/lib/db/body";
import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, requireSession } from "@/lib/db/http";
import {
  actualizarFuente,
  eliminarFuente,
} from "@/lib/db/repos/etl-fuentes";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function exigirAdmin(roles: readonly string[]): void {
  if (!roles.includes("administrador")) {
    throw new ApiError(
      403,
      "Sólo administración puede configurar las fuentes autorizadas.",
      "SIN_PERMISO",
    );
  }
}

/**
 * `PATCH /api/v1/etl/fuentes/{id}` con `{ origen?, tipo?, formatos?, estado? }`.
 * Sólo administración.
 */
export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const session = requireSession(request);
    exigirAdmin(session.roles);
    const { id } = await context.params;
    const body = await leerCuerpoJson(request);
    const fuente = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) =>
        actualizarFuente(
          client,
          { usuarioId: session.uid, rolCodigo: session.rol },
          id,
          body,
        ),
    );
    return jsonOk({ fuente });
  } catch (error) {
    return jsonError(error);
  }
}

/**
 * `DELETE /api/v1/etl/fuentes/{id}`. Responde 204 sin cuerpo.
 * Sólo administración.
 */
export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const session = requireSession(request);
    exigirAdmin(session.roles);
    const { id } = await context.params;
    await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) =>
        eliminarFuente(
          client,
          { usuarioId: session.uid, rolCodigo: session.rol },
          id,
        ),
    );
    return new Response(null, {
      status: 204,
      headers: { "Cache-Control": "no-store, max-age=0" },
    });
  } catch (error) {
    return jsonError(error);
  }
}
