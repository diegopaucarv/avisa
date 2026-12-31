import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, requireSession } from "@/lib/db/http";
import { puedeGenerarIa } from "@/lib/db/repos/commitments-ia";
import { crearExtraccionActaReunion } from "@/lib/db/repos/reuniones-ia";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * `POST /api/v1/reuniones/ia/extraer-acta`
 *
 * Extrae propuestas mínimas para `core.reuniones_dialogo`,
 * `core.reunion_participantes` y `core.compromisos` desde el acta, ayuda
 * memoria o relatoría de una reunión.
 *
 * Cuerpo:
 * ```json
 * {
 *   "reunionId": "uuid",
 *   "documentoIds": ["uuid"],
 *   "documentos": [{ "titulo": "Acta", "texto": "..." }],
 *   "instruccion": "opcional"
 * }
 * ```
 *
 * Nunca escribe las tablas canónicas: devuelve propuestas con citas,
 * confianza y niveles HITL para que el usuario las revise y confirme.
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
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      throw new ApiError(400, "Solicitud inválida.", "INVALID_BODY");
    }

    const ctx = { usuarioId: session.uid, rolCodigo: session.rol };
    const resultado = await withSession(ctx, (client) =>
      crearExtraccionActaReunion(client, ctx, body),
    );
    return jsonOk(resultado);
  } catch (error) {
    return jsonError(error);
  }
}
