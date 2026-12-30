import { leerCuerpoJson } from "@/lib/db/body";
import { jsonError } from "@/lib/db/errors";
import { jsonOk, requireSession } from "@/lib/db/http";
import { actualizarPropuesta } from "@/lib/db/repos/etl-corridas";
import { exigirPuedeEditar } from "@/lib/db/repos/extraccion";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * `PATCH /api/v1/etl/propuestas/{id}` con
 * `{ estado?, resultado?, datosJson?, confianza? }`.
 */
export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const session = requireSession(request);
    exigirPuedeEditar(session.roles, "SIN_PERMISO_ETL");
    const { id } = await context.params;
    const body = await leerCuerpoJson(request);
    const propuesta = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) =>
        actualizarPropuesta(
          client,
          { usuarioId: session.uid, rolCodigo: session.rol },
          id,
          body,
        ),
    );
    return jsonOk({ propuesta });
  } catch (error) {
    return jsonError(error);
  }
}
