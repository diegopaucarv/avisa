import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, requireSession } from "@/lib/db/http";
import { puedeGenerarIa } from "@/lib/db/repos/commitments-ia";
import {
  esTipoProductoIa,
  generarBorradorProducto,
  type ContextoProductoIa,
} from "@/lib/ia/generacion-productos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_TEXTO = 120_000;

function textoOpcional(valor: unknown): string | null {
  if (typeof valor !== "string") return null;
  const limpio = valor.trim();
  return limpio ? limpio.slice(0, 255) : null;
}

function leerContexto(bruto: unknown): ContextoProductoIa {
  if (!bruto || typeof bruto !== "object" || Array.isArray(bruto)) return {};
  const registro = bruto as Record<string, unknown>;
  return {
    reunion: textoOpcional(registro["reunion"]),
    caso: textoOpcional(registro["caso"]),
    fecha: textoOpcional(registro["fecha"]),
    lugar: textoOpcional(registro["lugar"]),
  };
}

/**
 * Genera un borrador de producto del diálogo con IA.
 *
 * La IA propone; el humano revisa, edita y guarda con el alta canónica de
 * documentos (`POST /api/v1/documents`). Este endpoint nunca escribe en
 * `core.documentos` ni en ninguna tabla canónica.
 */
export async function POST(request: Request) {
  try {
    const session = requireSession(request);
    if (!puedeGenerarIa(session.rol)) {
      throw new ApiError(
        403,
        "Sin permiso para generar borradores con IA.",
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
    const tipoRaw =
      typeof registro["tipo"] === "string" ? registro["tipo"].trim() : "";
    if (!esTipoProductoIa(tipoRaw)) {
      throw new ApiError(
        422,
        "Tipo de producto no válido. Use acta, ayuda_memoria, relatoria o reporte_actividad.",
        "TIPO_INVALIDO",
      );
    }
    const tipo = tipoRaw;

    const texto =
      typeof registro["texto"] === "string" ? registro["texto"].trim() : "";
    if (!texto) {
      throw new ApiError(
        422,
        "Falta el texto o la transcripción para generar el borrador.",
        "DATOS_INCOMPLETOS",
      );
    }
    if (texto.length > MAX_TEXTO) {
      throw new ApiError(
        413,
        "El texto supera el máximo permitido para una generación.",
        "TEXTO_DEMASIADO_LARGO",
      );
    }

    const contexto = leerContexto(registro["contexto"]);
    const resultado = await generarBorradorProducto({ tipo, texto, contexto });
    if (!resultado) {
      throw new ApiError(
        503,
        "El proveedor de IA no está configurado o no respondió. No se generó ningún borrador.",
        "IA_NO_DISPONIBLE",
      );
    }

    return jsonOk(resultado);
  } catch (error) {
    return jsonError(error);
  }
}
