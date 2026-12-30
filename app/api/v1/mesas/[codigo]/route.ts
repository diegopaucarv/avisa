import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, requireSession } from "@/lib/db/http";
import { getMesaDetalle, updateMesa } from "@/lib/db/repos/mesas";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Ficha de una mesa de diálogo por su código (`OAIPCS-001`).
 *
 * Devuelve `{ mesa, caso, integrantes, compromisos }`. `caso` es `null` mientras
 * la migración 81 no haya vinculado la mesa con su caso espejo, y en ese caso
 * `compromisos` viene vacío: la ficha declara la ausencia en vez de inventarla.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ codigo: string }> },
) {
  try {
    const session = requireSession(request);
    // Next 16 entrega los parámetros de ruta como Promise y ya decodificados.
    // No se vuelve a llamar `decodeURIComponent`: un `%` suelto en el código
    // lanzaría `URIError` y la respuesta sería un 500 en vez de un 404.
    const { codigo } = await context.params;

    const detalle = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) => getMesaDetalle(client, codigo),
    );

    if (!detalle) {
      throw new ApiError(404, "La mesa no existe.", "NOT_FOUND");
    }

    return jsonOk(detalle);
  } catch (error) {
    return jsonError(error);
  }
}

/**
 * Edición de una mesa de diálogo por su código.
 *
 * Acepta cambios parciales de los campos del modal canónico. Si cambia el
 * código, la respuesta devuelve la ficha con el código nuevo.
 */
export async function PATCH(
  request: Request,
  context: { params: Promise<{ codigo: string }> },
) {
  try {
    const session = requireSession(request);
    const { codigo } = await context.params;

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new ApiError(400, "Solicitud inválida.", "INVALID_BODY");
    }

    const ctx = { usuarioId: session.uid, rolCodigo: session.rol };
    const mesa = await withSession(ctx, (client) =>
      updateMesa(client, ctx, codigo, body),
    );

    return jsonOk(mesa);
  } catch (error) {
    return jsonError(error);
  }
}
