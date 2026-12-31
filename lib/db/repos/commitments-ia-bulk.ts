import type { PoolClient } from "pg";

import { auditChange } from "../audit";
import { ApiError } from "../errors";
import {
  normalizarClase,
  puedeEscribirSeguimiento,
  type ClaseCompromiso,
} from "./commitments-reglas";
import {
  MAX_INSTRUCCION,
  asObject,
  cargarDocumentoFuenteLargo,
  convertirError,
  optionalText,
  puedeGenerarIa,
  textoDeBuffer,
  type IaWriteContext,
} from "./commitments-ia";
import { exigirFeatureFlag } from "./feature-flags";
import {
  extraerCompromisosIa,
  type DocumentoExtraido,
  type PropuestaCompromiso,
  type ResultadoExtraccionCompromisos,
} from "../../ia/extraccion-compromisos";

export const MAX_DOCUMENTOS_BULK = 21;
export const MAX_TEXTO_DOCUMENTO_BULK = 200_000;

export type ExtraccionBulkItem = {
  extraccionId: string;
  loteId: string;
  orden: number;
  estado: string;
  documentoId: string | null;
  documento: ResultadoExtraccionCompromisos["documento"];
  propuesta: PropuestaCompromiso;
  modelo: string | null;
  versionModelo: string | null;
  creadoEn: string;
};

export type ResultadoLoteExtraccion = {
  loteId: string;
  clase: ClaseCompromiso;
  modelo: string | null;
  versionModelo: string | null;
  proveedor: string | null;
  uso: Record<string, unknown> | null;
  generadoEn: string;
  extracciones: ExtraccionBulkItem[];
};

function isoOrNull(value: unknown): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function parsearDocumentos(body: Record<string, unknown>): {
  documentos: DocumentoExtraido[];
  metadatos: Record<string, unknown>[];
} {
  const crudos = body.documentos;
  if (!Array.isArray(crudos) || crudos.length === 0) {
    throw new ApiError(
      422,
      "Debe indicar al menos un documento o texto.",
      "INVALID_INPUT",
    );
  }
  if (crudos.length > MAX_DOCUMENTOS_BULK) {
    throw new ApiError(
      422,
      `Demasiados documentos para una extracción masiva (máximo ${MAX_DOCUMENTOS_BULK}).`,
      "INVALID_INPUT",
    );
  }
  const documentos: DocumentoExtraido[] = [];
  const metadatos: Record<string, unknown>[] = [];
  for (const crudo of crudos) {
    if (!crudo || typeof crudo !== "object" || Array.isArray(crudo)) {
      throw new ApiError(422, "Documento inválido.", "INVALID_INPUT");
    }
    const registro = crudo as Record<string, unknown>;
    const documentoId = optionalText(registro, "documentoId");
    if (documentoId) {
      documentos.push({
        titulo: optionalText(registro, "titulo") ?? "",
        texto: "",
        fecha: optionalText(registro, "fecha") ?? null,
        documentoId,
      });
      metadatos.push({ tipo: "documento", documentoId });
      continue;
    }
    const contenidoBase64 = optionalText(registro, "contenidoBase64");
    if (contenidoBase64) {
      if (contenidoBase64.length > 30_000_000) {
        throw new ApiError(
          413,
          "El archivo supera el tamaño máximo permitido para la extracción masiva.",
          "PAYLOAD_TOO_LARGE",
        );
      }
      const mime = optionalText(registro, "mime") ?? "application/pdf";
      let textoArchivo = "";
      try {
        textoArchivo = textoDeBuffer(
          Buffer.from(contenidoBase64, "base64"),
          mime,
        );
      } catch {
        textoArchivo = "";
      }
      if (!textoArchivo.trim()) {
        throw new ApiError(
          422,
          "No se pudo extraer texto del archivo. Verifique que sea un PDF con texto seleccionable o use un documento con OCR.",
          "SIN_TEXTO",
        );
      }
      const titulo = optionalText(registro, "titulo") ?? "Archivo";
      const fecha = optionalText(registro, "fecha") ?? null;
      documentos.push({
        titulo,
        texto: textoArchivo.slice(0, MAX_TEXTO_DOCUMENTO_BULK),
        fecha,
        documentoId: null,
      });
      metadatos.push({
        tipo: "archivo",
        titulo,
        fecha,
        mime,
        caracteres: Math.min(textoArchivo.length, MAX_TEXTO_DOCUMENTO_BULK),
      });
      continue;
    }
    const texto = optionalText(registro, "texto");
    if (!texto) {
      throw new ApiError(
        422,
        "Cada documento debe tener documentoId, texto o contenidoBase64.",
        "INVALID_INPUT",
      );
    }
    const titulo = optionalText(registro, "titulo") ?? "Texto";
    const fecha = optionalText(registro, "fecha") ?? null;
    documentos.push({
      titulo,
      texto: texto.slice(0, MAX_TEXTO_DOCUMENTO_BULK),
      fecha,
      documentoId: null,
    });
    metadatos.push({
      tipo: "texto",
      titulo,
      fecha,
      caracteres: Math.min(texto.length, MAX_TEXTO_DOCUMENTO_BULK),
    });
  }
  return { documentos, metadatos };
}

/**
 * Extrae propuestas de compromisos de uno o varios documentos y las persiste
 * como borradores en un lote. Nunca escribe `core.compromisos`.
 */
export async function crearLoteExtraccionCompromisosIa(
  client: PoolClient,
  ctx: IaWriteContext,
  body: unknown,
): Promise<ResultadoLoteExtraccion> {
  try {
    if (!puedeGenerarIa(ctx.rolCodigo)) {
      throw new ApiError(
        403,
        "Sin permiso para generar extracciones de IA.",
        "SIN_PERMISO",
      );
    }
    await exigirFeatureFlag(client, "ia_chat");

    const input = asObject(body);
    const claseRaw = optionalText(input, "clase") ?? "compromiso";
    const clase: ClaseCompromiso | null = normalizarClase(claseRaw);
    if (!clase) {
      throw new ApiError(422, "Clase inválida.", "INVALID_INPUT");
    }
    const instruccion = optionalText(input, "instruccion") ?? null;
    if (instruccion && instruccion.length > MAX_INSTRUCCION) {
      throw new ApiError(
        422,
        "La instrucción supera el máximo permitido.",
        "INVALID_INPUT",
      );
    }

    const { documentos, metadatos } = parsearDocumentos(input);

    // Resolver documentos de la base a texto completo.
    const resueltos: DocumentoExtraido[] = [];
    for (const documento of documentos) {
      if (documento.documentoId) {
        const fuente = await cargarDocumentoFuenteLargo(
          client,
          documento.documentoId,
          MAX_TEXTO_DOCUMENTO_BULK,
        );
        resueltos.push({
          titulo: documento.titulo || fuente.titulo,
          texto: fuente.texto,
          fecha: documento.fecha ?? fuente.fecha,
          documentoId: fuente.documentoId,
        });
      } else {
        resueltos.push(documento);
      }
    }

    const resultados = await extraerCompromisosIa({
      clase,
      instruccion,
      documentos: resueltos,
    });
    const totalPropuestas = resultados.reduce(
      (total, resultado) => total + resultado.propuestas.length,
      0,
    );
    if (resultados.length === 0 || totalPropuestas === 0) {
      throw new ApiError(
        502,
        "La IA no devolvió propuestas. Verifique la configuración del proveedor y que los documentos tengan texto legible.",
        "IA_SIN_RESULTADO",
      );
    }

    const primero = resultados[0];
    const usoAgregado = sumarUso(resultados);
    const lote = (
      await client.query(
        `insert into core.compromiso_ia_lotes
           (clase, instruccion, modelo, version_modelo, proveedor, estado,
            metadatos, uso, creado_por, nivel_clasificacion)
         values ($1, $2, $3, $4, $5, 'borrador', $6::jsonb, $7::jsonb,
                 $8::uuid, 2)
         returning *`,
        [
          clase,
          instruccion,
          primero.modelo,
          primero.versionModelo,
          primero.proveedor,
          JSON.stringify({ documentos: metadatos, resultados: resultados.length }),
          JSON.stringify(usoAgregado),
          ctx.usuarioId || null,
        ],
      )
    ).rows[0] as Record<string, any>;

    await auditChange(client, {
      tabla: "core.compromiso_ia_lotes",
      registroId: lote.id as string,
      accion: "INSERT",
      usuarioId: ctx.usuarioId,
      rolCodigo: ctx.rolCodigo,
      despues: lote,
    });

    const extracciones: ExtraccionBulkItem[] = [];
    let ordenGlobal = 0;
    for (const resultado of resultados) {
      for (const propuesta of resultado.propuestas) {
        ordenGlobal += 1;
        const docOrigen = resueltos.find(
          (d) =>
            (resultado.documento.documentoId &&
              d.documentoId === resultado.documento.documentoId) ||
            (!resultado.documento.documentoId &&
              d.titulo === resultado.documento.titulo),
        );
        const entrada = {
          clase,
          instruccion,
          documento: {
            documentoId: resultado.documento.documentoId,
            titulo: resultado.documento.titulo,
            fecha: resultado.documento.fecha_reunion,
            tipo_documento: resultado.documento.tipo_documento,
            lugar: resultado.documento.lugar,
            organizaciones_mencionadas:
              resultado.documento.organizaciones_mencionadas,
            autoridades_mencionadas: resultado.documento.autoridades_mencionadas,
            caracteres: docOrigen?.texto.length,
          },
        };
        const fuentes = propuesta.compromiso.cita
          ? [
              {
                texto: propuesta.compromiso.cita,
                fuente: resultado.documento.titulo ?? "Documento",
                documentoId: resultado.documento.documentoId,
                offset: null,
              },
            ]
          : [];
        const inserted = (
          await client.query(
            `insert into core.compromiso_ia_extracciones
               (clase, entrada, propuesta, fuentes, modelo, version_modelo,
                estado, creado_por, nivel_clasificacion, lote_id, documento_id,
                orden, faltantes, campos_no_parseados, advertencias,
                campos_inferidos, confianza, origen, compromiso_propuesto)
             values ($1, $2::jsonb, $3::jsonb, $4::jsonb, $5, $6,
                     'borrador', $7::uuid, 2, $8::uuid, $9::uuid,
                     $10, $11::jsonb, $12::jsonb, $13::jsonb,
                     $14::jsonb, $15, $16, $17::jsonb)
             returning *`,
            [
              clase,
              JSON.stringify(entrada),
              JSON.stringify(propuesta),
              JSON.stringify(fuentes),
              resultado.modelo,
              resultado.versionModelo,
              ctx.usuarioId || null,
              lote.id as string,
              resultado.documento.documentoId,
              ordenGlobal,
              JSON.stringify(propuesta.faltantes),
              JSON.stringify(propuesta.camposNoParseados),
              JSON.stringify(propuesta.advertencias),
              JSON.stringify(propuesta.camposInferidos),
              propuesta.confianza,
              propuesta.origen,
              JSON.stringify(propuesta.compromiso),
            ],
          )
        ).rows[0] as Record<string, any>;

        await auditChange(client, {
          tabla: "core.compromiso_ia_extracciones",
          registroId: inserted.id as string,
          accion: "INSERT",
          usuarioId: ctx.usuarioId,
          rolCodigo: ctx.rolCodigo,
          despues: inserted,
        });

        extracciones.push({
          extraccionId: inserted.id as string,
          loteId: lote.id as string,
          orden: ordenGlobal,
          estado: inserted.estado as string,
          documentoId: resultado.documento.documentoId,
          documento: resultado.documento,
          propuesta,
          modelo: resultado.modelo,
          versionModelo: resultado.versionModelo,
          creadoEn: isoOrNull(inserted.creado_en) ?? new Date().toISOString(),
        });
      }
    }

    return {
      loteId: lote.id as string,
      clase,
      modelo: primero.modelo,
      versionModelo: primero.versionModelo,
      proveedor: primero.proveedor,
      uso: usoAgregado,
      generadoEn: primero.generadoEn,
      extracciones,
    };
  } catch (error) {
    convertirError(error);
  }
}

function sumarUso(
  resultados: ResultadoExtraccionCompromisos[],
): Record<string, unknown> | null {
  const usos = resultados
    .map((resultado) => resultado.uso)
    .filter((uso): uso is NonNullable<typeof uso> => uso !== null);
  if (usos.length === 0) return null;
  const suma = (campo: "promptTokens" | "cachedTokens" | "completionTokens" | "cost"): number =>
    usos.reduce(
      (total, uso) => total + (typeof uso[campo] === "number" ? (uso[campo] as number) : 0),
      0,
    );
  return {
    promptTokens: suma("promptTokens"),
    cachedTokens: suma("cachedTokens"),
    completionTokens: suma("completionTokens"),
    cost: suma("cost"),
  };
}

export type ExtraccionBulkQuery = {
  extraccionId?: string;
  loteId?: string;
  estado?: string;
  clase?: string;
  limite?: number;
};

export async function listarExtraccionesIaBulk(
  client: PoolClient,
  query: ExtraccionBulkQuery = {},
): Promise<ExtraccionBulkItem[]> {
  const condiciones: string[] = [];
  const params: unknown[] = [];
  if (query.extraccionId) {
    params.push(query.extraccionId);
    condiciones.push(`e.id = $${params.length}::uuid`);
  }
  if (query.loteId) {
    params.push(query.loteId);
    condiciones.push(`e.lote_id = $${params.length}::uuid`);
  }
  if (query.estado) {
    params.push(query.estado);
    condiciones.push(`e.estado = $${params.length}`);
  }
  if (query.clase) {
    params.push(query.clase);
    condiciones.push(`e.clase = $${params.length}`);
  }
  const limite = Math.min(Math.max(query.limite ?? 100, 1), 500);
  params.push(limite);
  const where = condiciones.length ? `where ${condiciones.join(" and ")}` : "";
  const result = await client.query(
    `select e.id, e.lote_id, e.orden, e.estado, e.documento_id,
            e.entrada, e.propuesta, e.modelo, e.version_modelo, e.creado_en
       from core.compromiso_ia_extracciones e
      ${where}
      order by e.creado_en desc, e.orden asc
      limit $${params.length}`,
    params,
  );
  return result.rows.map((row: Record<string, any>) => {
    const propuesta = (row.propuesta ?? {}) as PropuestaCompromiso;
    const entrada = (row.entrada ?? {}) as Record<string, any>;
    const docEntrada = (entrada.documento ?? {}) as Record<string, any>;
    return {
      extraccionId: row.id as string,
      loteId: (row.lote_id as string) ?? "",
      orden: Number(row.orden ?? 0),
      estado: row.estado as string,
      documentoId: (row.documento_id as string) ?? docEntrada.documentoId ?? null,
      documento: {
        documentoId:
          (row.documento_id as string) ?? docEntrada.documentoId ?? null,
        titulo: (docEntrada.titulo as string) ?? null,
        fecha_reunion: (docEntrada.fecha as string) ?? null,
        tipo_documento: (docEntrada.tipo_documento as string) ?? null,
        lugar: (docEntrada.lugar as string) ?? null,
        organizaciones_mencionadas: Array.isArray(
          docEntrada.organizaciones_mencionadas,
        )
          ? (docEntrada.organizaciones_mencionadas as string[])
          : [],
        autoridades_mencionadas: Array.isArray(docEntrada.autoridades_mencionadas)
          ? (docEntrada.autoridades_mencionadas as string[])
          : [],
      },
      propuesta,
      modelo: (row.modelo as string) ?? null,
      versionModelo: (row.version_modelo as string) ?? null,
      creadoEn: isoOrNull(row.creado_en) ?? new Date().toISOString(),
    };
  });
}

export async function actualizarEstadoExtraccionIa(
  client: PoolClient,
  ctx: IaWriteContext,
  extraccionId: string,
  estado: string,
): Promise<{ extraccionId: string; estado: string }> {
  if (!puedeGenerarIa(ctx.rolCodigo)) {
    throw new ApiError(
      403,
      "Sin permiso para modificar extracciones de IA.",
      "SIN_PERMISO",
    );
  }
  const permitidos = ["borrador", "aprobada", "rechazada", "aplicada"];
  if (!permitidos.includes(estado)) {
    throw new ApiError(422, "Estado inválido.", "INVALID_INPUT");
  }
  if (
    (estado === "aprobada" || estado === "aplicada") &&
    !puedeEscribirSeguimiento(ctx.rolCodigo)
  ) {
    throw new ApiError(
      403,
      "Sin permiso para aprobar o aplicar propuestas de IA.",
      "SIN_PERMISO",
    );
  }
  await exigirFeatureFlag(client, "ia_chat");
  const result = await client.query(
    `update core.compromiso_ia_extracciones
        set estado = $1,
            aprobado_por = case when $1 in ('aprobada','rechazada','aplicada')
                                then $2::uuid else null end,
            aprobado_en = case when $1 in ('aprobada','rechazada','aplicada')
                               then now() else null end
      where id = $3::uuid
      returning id, estado`,
    [estado, ctx.usuarioId || null, extraccionId],
  );
  const row = result.rows[0] as Record<string, any> | undefined;
  if (!row) {
    throw new ApiError(404, "La extracción no existe.", "NOT_FOUND");
  }
  await auditChange(client, {
    tabla: "core.compromiso_ia_extracciones",
    registroId: extraccionId,
    accion: "UPDATE",
    usuarioId: ctx.usuarioId,
    rolCodigo: ctx.rolCodigo,
    despues: row,
  });
  return { extraccionId: row.id as string, estado: row.estado as string };
}
