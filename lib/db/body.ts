import { ApiError } from "./errors";

/**
 * Lee un cuerpo JSON objeto con límite de tamaño. Los errores se responden en
 * español y con códigos estables (`INVALID_BODY`, `LOTE_DEMASIADO_GRANDE`).
 */
export async function leerCuerpoJson(
  request: Request,
  maxBytes = 256 * 1024,
): Promise<Record<string, unknown>> {
  let raw: string;
  try {
    raw = await request.text();
  } catch {
    throw new ApiError(400, "Solicitud inválida.", "INVALID_BODY");
  }
  if (Buffer.byteLength(raw, "utf8") > maxBytes) {
    throw new ApiError(
      413,
      `El cuerpo supera el límite de ${Math.round(maxBytes / 1024)} KB.`,
      "LOTE_DEMASIADO_GRANDE",
    );
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new ApiError(400, "Solicitud inválida.", "INVALID_BODY");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new ApiError(400, "Solicitud inválida.", "INVALID_BODY");
  }
  return parsed as Record<string, unknown>;
}
