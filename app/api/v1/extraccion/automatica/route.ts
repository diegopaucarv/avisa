import { leerCuerpoJson } from "@/lib/db/body";
import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, requireSession } from "@/lib/db/http";
import {
  guardarConfigAutomatica,
  leerConfigAutomatica,
} from "@/lib/db/repos/extraccion-automatica";
import { exigirPuedeEditar } from "@/lib/db/repos/extraccion";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * `GET /api/v1/extraccion/automatica`
 *
 * Devuelve la configuración de la extracción automática de WhatsApp (fila
 * única). Requiere un rol con `puede_editar`.
 */
export async function GET(request: Request) {
  try {
    const session = requireSession(request);
    exigirPuedeEditar(session.roles, "SIN_PERMISO_CONFIG");
    const config = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) => leerConfigAutomatica(client),
    );
    return jsonOk(config);
  } catch (error) {
    return jsonError(error);
  }
}

/**
 * `PATCH /api/v1/extraccion/automatica` con
 * `{ activo?, cadaHoras?, grupos?, tipos?, desde?, hasta? }`.
 * Sólo administración.
 */
export async function PATCH(request: Request) {
  try {
    const session = requireSession(request);
    if (!session.roles.includes("administrador")) {
      throw new ApiError(
        403,
        "Sólo administración puede configurar la extracción automática.",
        "SIN_PERMISO",
      );
    }
    const body = await leerCuerpoJson(request);
    const config = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) =>
        guardarConfigAutomatica(
          client,
          { usuarioId: session.uid, rolCodigo: session.rol },
          body,
        ),
    );
    return jsonOk(config);
  } catch (error) {
    return jsonError(error);
  }
}
