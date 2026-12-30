import { jsonError } from "@/lib/db/errors";
import { jsonOk, requireSession } from "@/lib/db/http";
import { eliminarCorrida } from "@/lib/db/repos/etl-corridas";
import { exigirPuedeEditar } from "@/lib/db/repos/extraccion";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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
