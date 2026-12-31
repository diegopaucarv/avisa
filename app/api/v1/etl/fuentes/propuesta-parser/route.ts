import { leerCuerpoJson } from "@/lib/db/body";
import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, requireSession } from "@/lib/db/http";
import { exigirPuedeEditar } from "@/lib/db/repos/extraccion";
import { proponerParsers } from "@/lib/extraccion/normativas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function errorDeSolicitud(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  if (error instanceof Error) {
    return new ApiError(422, error.message, "URL_INVALIDA");
  }
  return new ApiError(422, "No se pudo proponer los parsers.", "URL_INVALIDA");
}

/**
 * `POST /api/v1/etl/fuentes/propuesta-parser` con `{ url, usarIa?, contexto? }`.
 *
 * Propone configuraciones de parser (cascada determinista y, si la IA está
 * configurada, propuesta adicional de la IA) para extraer normativas de una
 * URL. No escribe en la base ni ejecuta el parser.
 */
export async function POST(request: Request) {
  try {
    const session = requireSession(request);
    exigirPuedeEditar(session.roles, "SIN_PERMISO_PARSER");
    const body = (await leerCuerpoJson(request)) as Record<string, unknown> | null;
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      throw new ApiError(422, "La solicitud debe ser un objeto JSON.", "CAMPO_INVALIDO");
    }
    if (typeof body.url !== "string" || !body.url.trim()) {
      throw new ApiError(422, "La URL es obligatoria.", "CAMPO_INVALIDO");
    }
    const propuesta = await proponerParsers(body.url, {
      usarIa: body.usarIa !== false,
      contexto: typeof body.contexto === "string" ? body.contexto : undefined,
    });
    return jsonOk({ propuesta });
  } catch (error) {
    return jsonError(errorDeSolicitud(error));
  }
}
