import { leerCuerpoJson } from "@/lib/db/body";
import { jsonError } from "@/lib/db/errors";
import { jsonOk, requireSession } from "@/lib/db/http";
import { aplicarPropuestas } from "@/lib/db/repos/etl-corridas";
import { exigirPuedeEditar } from "@/lib/db/repos/extraccion";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

/**
 * `POST /api/v1/etl/propuestas/aplicar` con `{ ids?: string[], corridaId?: string }`.
 *
 * Aplica las propuestas aceptadas a su tabla destino. Cada propuesta se ejecuta
 * en su propio savepoint: si una falla, se marca `error` y las demás continúan.
 */
export async function POST(request: Request) {
  try {
    const session = requireSession(request);
    exigirPuedeEditar(session.roles, "SIN_PERMISO_ETL");
    const body = await leerCuerpoJson(request);
    const resultado = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) =>
        aplicarPropuestas(
          client,
          { usuarioId: session.uid, rolCodigo: session.rol },
          body,
        ),
    );
    return jsonOk(resultado);
  } catch (error) {
    return jsonError(error);
  }
}
