import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, queryParams, requireSession } from "@/lib/db/http";
import { puedeGenerarIa } from "@/lib/db/repos/commitments-ia";
import {
  actualizarEstadoExtraccionIa,
  crearLoteExtraccionCompromisosIa,
  listarExtraccionesIaBulk,
} from "@/lib/db/repos/commitments-ia-bulk";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Extracción masiva de compromisos desde PDFs/relatorías.
 *
 * `POST /api/v1/commitments/ia/extraer-pdf`
 *   body: { clase, instruccion?, documentos: [{ documentoId } | { titulo, texto, fecha }] }
 *   → crea un lote y una propuesta en borrador por compromiso. Nunca escribe
 *     `core.compromisos`.
 *
 * `GET /api/v1/commitments/ia/extraer-pdf?loteId=&estado=&clase=&limite=`
 *   → lista las propuestas persistidas para revisión.
 *
 * `PATCH /api/v1/commitments/ia/extraer-pdf`
 *   body: { extraccionId, estado: 'aprobada' | 'rechazada' | 'aplicada' | 'borrador' }
 *   → cambia el estado de revisión de una propuesta.
 */
export async function POST(request: Request) {
  try {
    const session = requireSession(request);
    if (!puedeGenerarIa(session.rol)) {
      throw new ApiError(
        403,
        "Sin permiso para generar extracciones de IA.",
        "SIN_PERMISO",
      );
    }
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new ApiError(400, "Solicitud inválida.", "INVALID_BODY");
    }
    const ctx = { usuarioId: session.uid, rolCodigo: session.rol };
    const resultado = await withSession(ctx, (client) =>
      crearLoteExtraccionCompromisosIa(client, ctx, body),
    );
    return jsonOk(resultado);
  } catch (error) {
    return jsonError(error);
  }
}

export async function GET(request: Request) {
  try {
    const session = requireSession(request);
    if (!puedeGenerarIa(session.rol)) {
      throw new ApiError(
        403,
        "Sin permiso para consultar extracciones de IA.",
        "SIN_PERMISO",
      );
    }
    const params = queryParams(request);
    const extraccionId = params.get("extraccionId") ?? undefined;
    const loteId = params.get("loteId") ?? undefined;
    const estado = params.get("estado") ?? undefined;
    const clase = params.get("clase") ?? undefined;
    const limiteRaw = params.get("limite");
    const limite = limiteRaw ? Number(limiteRaw) : undefined;
    const items = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) =>
        listarExtraccionesIaBulk(client, {
          extraccionId,
          loteId,
          estado,
          clase,
          limite: Number.isFinite(limite) ? limite : undefined,
        }),
    );
    return jsonOk({ items, total: items.length });
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const session = requireSession(request);
    if (!puedeGenerarIa(session.rol)) {
      throw new ApiError(
        403,
        "Sin permiso para modificar extracciones de IA.",
        "SIN_PERMISO",
      );
    }
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new ApiError(400, "Solicitud inválida.", "INVALID_BODY");
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      throw new ApiError(400, "Solicitud inválida.", "INVALID_BODY");
    }
    const registro = body as Record<string, unknown>;
    const extraccionId =
      typeof registro.extraccionId === "string"
        ? registro.extraccionId.trim()
        : "";
    const estado = typeof registro.estado === "string" ? registro.estado.trim() : "";
    if (!extraccionId || !estado) {
      throw new ApiError(
        422,
        "Debe indicar extraccionId y estado.",
        "INVALID_INPUT",
      );
    }
    const ctx = { usuarioId: session.uid, rolCodigo: session.rol };
    const resultado = await withSession(ctx, (client) =>
      actualizarEstadoExtraccionIa(client, ctx, extraccionId, estado),
    );
    return jsonOk(resultado);
  } catch (error) {
    return jsonError(error);
  }
}
