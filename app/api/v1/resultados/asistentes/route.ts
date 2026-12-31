import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, requireSession } from "@/lib/db/http";
import {
  vincularAsistentes,
  type AsistenteEntrada,
} from "@/lib/db/repos/resultados";
import {
  guardarSesionesAsistencia,
  type AsistenteSesiones,
  type SesionAsistenciaEntrada,
} from "@/lib/db/repos/reuniones-ia";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * `POST /api/v1/resultados/asistentes`
 *
 * Cuerpo:
 * ```json
 * {
 *   "reunionId": "uuid",
 *   "asistentes": [
 *     { "nombre": "Quispe Ramos, Juan Carlos", "cargo": "Presidente", "actorId": "uuid" },
 *     { "nombre": "Sin coincidencia", "omitido": true }
 *   ]
 * }
 * ```
 *
 * Vincula en una sola transacción cada `actorId` a `core.reunion_participantes`
 * (UPSERT: la reunión no duplica a un actor) y devuelve el detalle por fila con
 * estado `vinculado` / `omitido` / `error`. No crea actores: el alta rápida la
 * hace la SPA contra `POST /api/v1/actors`, que ya valida la sesión y la PII.
 */
function leerSesiones(item: Record<string, unknown>): SesionAsistenciaEntrada[] {
  const crudo =
    item["sesiones"] ??
    item["presencias"] ??
    item["dias"] ??
    (Array.isArray(item["asistencia"]) ? item["asistencia"] : undefined);
  if (!Array.isArray(crudo)) return [];
  const sesiones: SesionAsistenciaEntrada[] = [];
  for (const entrada of crudo) {
    if (typeof entrada === "string") {
      const etiqueta = entrada.trim();
      if (etiqueta) sesiones.push({ etiqueta, fecha: null, asistio: true });
      continue;
    }
    if (!entrada || typeof entrada !== "object" || Array.isArray(entrada)) {
      continue;
    }
    const registro = entrada as Record<string, unknown>;
    const etiqueta =
      (typeof registro["etiqueta"] === "string" && registro["etiqueta"].trim()) ||
      (typeof registro["nombre"] === "string" && registro["nombre"].trim()) ||
      (typeof registro["sesion"] === "string" && registro["sesion"].trim()) ||
      (typeof registro["dia"] === "string" && registro["dia"].trim()) ||
      "Sesión";
    const fecha =
      typeof registro["fecha"] === "string" && registro["fecha"].trim()
        ? registro["fecha"].trim()
        : null;
    const asistio =
      registro["asistio"] === true ||
      registro["asistencia"] === true ||
      registro["presente"] === true;
    sesiones.push({ etiqueta, fecha, asistio });
  }
  return sesiones;
}

export async function POST(request: Request) {
  try {
    const session = requireSession(request);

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
    const reunionId =
      typeof registro["reunionId"] === "string"
        ? registro["reunionId"].trim()
        : "";
    const asistentesBrutos = registro["asistentes"];

    if (!reunionId) {
      throw new ApiError(
        422,
        "Falta la reunión a la que se vincula la lista.",
        "REUNION_REQUERIDA",
      );
    }
    if (!Array.isArray(asistentesBrutos)) {
      throw new ApiError(
        422,
        "La lista de asistentes no tiene el formato esperado.",
        "ASISTENTES_INVALIDO",
      );
    }

    const asistentes: AsistenteEntrada[] = [];
    const sesionesPorAsistente: AsistenteSesiones[] = [];
    for (const fila of asistentesBrutos) {
      const item = (fila && typeof fila === "object" ? fila : {}) as Record<
        string,
        unknown
      >;
      const sesiones = leerSesiones(item);
      const asistio =
        sesiones.length > 0
          ? sesiones.some((sesion) => sesion.asistio)
          : item["asistio"] === false || item["asistencia"] === false
            ? false
            : true;
      const actorId =
        typeof item["actorId"] === "string" ? item["actorId"] : null;
      asistentes.push({
        nombre: typeof item["nombre"] === "string" ? item["nombre"] : null,
        cargo: typeof item["cargo"] === "string" ? item["cargo"] : null,
        actorId,
        institucionUid:
          typeof item["institucionUid"] === "string"
            ? item["institucionUid"]
            : null,
        asistio,
        omitido: item["omitido"] === true,
      });
      sesionesPorAsistente.push({ actorId, sesiones });
    }

    const resultado = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      async (client) => {
        const vinculacion = await vincularAsistentes(
          client,
          { usuarioId: session.uid, rolCodigo: session.rol },
          reunionId,
          asistentes,
        );
        // La asistencia por sesión/día es un detalle adicional: si la tabla no
        // está disponible, la vinculación binaria ya quedó guardada.
        await guardarSesionesAsistencia(
          client,
          reunionId,
          sesionesPorAsistente,
        );
        return vinculacion;
      },
    );

    return jsonOk(resultado);
  } catch (error) {
    return jsonError(error);
  }
}
