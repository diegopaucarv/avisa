import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, requireSession } from "@/lib/db/http";
import { eliminarCorrida, obtenerCorrida } from "@/lib/db/repos/etl-corridas";
import { exigirPuedeEditar } from "@/lib/db/repos/extraccion";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * `GET /api/v1/etl/corridas/{id}` — devuelve una corrida con su progreso
 * (`payloadJson.progreso`) para el polling de la SPA.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const session = requireSession(request);
    const { id } = await context.params;
    const corrida = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) => obtenerCorrida(client, id),
    );
    if (!corrida) {
      throw new ApiError(404, "La corrida no existe.", "CORRIDA_NO_ENCONTRADA");
    }
    return jsonOk({ corrida });
  } catch (error) {
    return jsonError(error);
  }
}

/**
 * `DELETE /api/v1/etl/corridas/{id}` — elimina una corrida y, por cascada,
 * sus propuestas.
 */
export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const session = requireSession(request);
    exigirPuedeEditar(session.roles, "SIN_PERMISO_ETL");
    const { id } = await context.params;
    await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) =>
        eliminarCorrida(
          client,
          { usuarioId: session.uid, rolCodigo: session.rol },
          id,
        ),
    );
    return jsonOk({ eliminada: true });
  } catch (error) {
    return jsonError(error);
  }
}
