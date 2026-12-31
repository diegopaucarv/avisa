import type { PoolClient } from "pg";

import { ApiError } from "../errors";
import { cargarDocumentoFuenteLargo } from "./commitments-ia";
import {
  SECCIONES_CASO,
  TIPOS_DOCUMENTO_CASO,
  extraerCasoIa,
  type SeccionCaso,
  type TipoDocumentoCaso,
} from "../../ia/extraccion-caso";

export type { SeccionCaso, TipoDocumentoCaso };

export type CasesIaWriteContext = {
  usuarioId: string;
  rolCodigo: string;
};

const MAX_TEXTO = 200_000;

const SECCIONES_VALIDAS = new Set<string>(
  SECCIONES_CASO.map((item) => item.clave),
);
const TIPOS_DOCUMENTO_VALIDOS = new Set<string>(
  TIPOS_DOCUMENTO_CASO.map((item) => item.clave),
);

function asObject(body: unknown): Record<string, unknown> {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new ApiError(400, "Solicitud inválida.", "INVALID_BODY");
  }
  return body as Record<string, unknown>;
}

function textoOpcional(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const limpio = value.trim();
  return limpio ? limpio : null;
}

function listaStrings(value: unknown): string[] {
  if (typeof value === "string") {
    const limpio = value.trim();
    return limpio ? [limpio] : [];
  }
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => (typeof item === "string" ? item.trim() : ""))
    .filter((item) => item.length > 0);
}

/**
 * Procesa un documento (por id o texto pegado) y devuelve una propuesta de
 * información del caso: cronología, riesgo/resumen, documento, actores,
 * demandas y compromisos, con faltantes HITL, inferidos y no parseados.
 *
 * Nunca escribe tablas canónicas: la SPA revisa la propuesta y decide qué
 * secciones aplicar al borrador del caso o a la ficha.
 */
export async function crearExtraccionCasoIa(
  client: PoolClient,
  ctx: CasesIaWriteContext,
  body: unknown,
) {
  void ctx;
  const input = asObject(body);

  const textoDirecto = textoOpcional(input.texto);
  const documentoRef = textoOpcional(input.documentoId);
  if (!textoDirecto && !documentoRef) {
    throw new ApiError(
      422,
      "Debe entregar un documentoId o un texto para procesar.",
      "INVALID_INPUT",
    );
  }

  const tiposSolicitados = listaStrings(input.tiposDocumento).filter((tipo) =>
    TIPOS_DOCUMENTO_VALIDOS.has(tipo),
  );
  const seccionesSolicitadas = listaStrings(input.secciones).filter((seccion) =>
    SECCIONES_VALIDAS.has(seccion),
  ) as SeccionCaso[];

  let texto = textoDirecto ?? "";
  let titulo: string | null = null;
  let fecha: string | null = null;
  let documentoId: string | null = documentoRef;

  if (documentoRef) {
    const fuente = await cargarDocumentoFuenteLargo(client, documentoRef, MAX_TEXTO);
    documentoId = fuente.documentoId ?? documentoRef;
    titulo = fuente.titulo;
    fecha = fuente.fecha;
    texto = [texto, fuente.texto].filter(Boolean).join("\n\n").slice(0, MAX_TEXTO);
  }

  if (!texto.trim()) {
    throw new ApiError(
      422,
      "El documento no tiene texto extraíble. Cargue OCR o pegue el texto del documento.",
      "SIN_TEXTO",
    );
  }

  const resultado = await extraerCasoIa(
    {
      texto,
      titulo,
      fecha,
      documentoId,
      tipoDocumento: (tiposSolicitados[0] as TipoDocumentoCaso | undefined) ?? null,
      secciones: seccionesSolicitadas.length > 0 ? seccionesSolicitadas : null,
    },
    {},
  );

  if (!resultado) {
    throw new ApiError(
      503,
      "El proveedor de IA no está disponible o no devolvió un JSON válido. No se inventaron propuestas.",
      "IA_NO_DISPONIBLE",
    );
  }

  return resultado;
}
