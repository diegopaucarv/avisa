import { leerCuerpoJson } from "@/lib/db/body";
import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, requireSession } from "@/lib/db/http";
import {
  actualizarPropuesta,
  eliminarPropuesta,
  obtenerPropuesta,
} from "@/lib/db/repos/etl-corridas";
import { exigirPuedeEditar } from "@/lib/db/repos/extraccion";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** `GET /api/v1/etl/propuestas/{id}` — devuelve una propuesta para prellenar el formulario. */
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const session = requireSession(request);
    const { id } = await context.params;
    const propuesta = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) => obtenerPropuesta(client, id),
    );
    if (!propuesta) {
      throw new ApiError(404, "La propuesta no existe.", "PROPUESTA_NO_ENCONTRADA");
    }
    return jsonOk({ propuesta });
  } catch (error) {
    return jsonError(error);
  }
}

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

/** `DELETE /api/v1/etl/propuestas/{id}` — elimina la propuesta. */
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
        eliminarPropuesta(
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
