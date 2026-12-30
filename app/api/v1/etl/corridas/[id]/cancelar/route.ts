import { jsonError } from "@/lib/db/errors";
import { jsonOk, requireSession } from "@/lib/db/http";
import { cancelarCorrida } from "@/lib/db/repos/etl-corridas";
import { exigirPuedeEditar } from "@/lib/db/repos/extraccion";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * `POST /api/v1/etl/corridas/{id}/cancelar` — marca una corrida en curso como
 * cancelada. El proceso de extracción consulta ese estado entre grupos y lotes
 * para detenerse. Es idempotente: si la corrida ya terminó devuelve su estado.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const session = requireSession(request);
    exigirPuedeEditar(session.roles, "SIN_PERMISO_ETL");
    const { id } = await context.params;
    const corrida = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) =>
        cancelarCorrida(
          client,
          { usuarioId: session.uid, rolCodigo: session.rol },
          id,
        ),
    );
    return jsonOk({ corrida });
  } catch (error) {
    return jsonError(error);
  }
}
