import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, requireSession } from "@/lib/db/http";
import { puedeGenerarIa } from "@/lib/db/repos/commitments-ia";
import { crearExtraccionAlertaIa } from "@/lib/db/repos/alerts-ia";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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
      crearExtraccionAlertaIa(client, ctx, body),
    );
    return jsonOk(resultado);
  } catch (error) {
    return jsonError(error);
  }
}
