import type { PoolClient } from "pg";

import { auditChange } from "../audit";
import { ApiError } from "../errors";
import {
  asObject,
  convertirError,
  optionalText,
  puedeGenerarIa,
  type IaWriteContext,
} from "./commitments-ia";
import {
  extraerAlertaIa,
  type ResultadoExtraccionAlerta,
} from "../../ia/extraccion-alerta";

export const MAX_TEXTO_ALERTA = 60_000;

export type ResultadoExtraccionAlertaRepo = ResultadoExtraccionAlerta & {
  extraccionId: string | null;
  persistida: boolean;
  persistenciaAviso: string | null;
};

/**
 * Genera una propuesta de alerta temprana a partir del reporte pegado.
 *
 * Nunca escribe `core.alertas_tempranas`: sólo devuelve la propuesta para que
 * el humano la revise y guarde el formulario.
 *
 * Auditoría: no existe todavía una migración para una tabla de extracciones de
 * alertas. Si en el futuro se crea `core.alerta_ia_extracciones` (con la misma
 * forma que `core.compromiso_ia_extracciones`), esta función inserta la fila en
 * estado `borrador`; mientras la tabla no exista, devuelve la propuesta sin
 * persistir y lo declara en `persistida` / `persistenciaAviso`.
 */
export async function crearExtraccionAlertaIa(
  client: PoolClient,
  ctx: IaWriteContext,
  body: unknown,
): Promise<ResultadoExtraccionAlertaRepo> {
  try {
    if (!puedeGenerarIa(ctx.rolCodigo)) {
      throw new ApiError(
        403,
        "Sin permiso para generar extracciones de IA.",
        "SIN_PERMISO",
      );
    }

    const input = asObject(body);
    const texto = optionalText(input, "texto");
    if (!texto) {
      throw new ApiError(
        422,
        "Debe indicar el texto del reporte de alerta.",
        "INVALID_INPUT",
      );
    }
    if (texto.length > MAX_TEXTO_ALERTA) {
      throw new ApiError(
        422,
        "El reporte supera el máximo permitido.",
        "INVALID_INPUT",
      );
    }

    const alertaId = optionalText(input, "alertaId") ?? null;
    if (alertaId && alertaId.length > 100) {
      throw new ApiError(
        422,
        "El identificador de alerta no es válido.",
        "INVALID_INPUT",
      );
    }

    const resultado = await extraerAlertaIa({ texto, alertaId });
    if (!resultado) {
      throw new ApiError(
        503,
        "El servicio de IA no está disponible o no devolvió una propuesta válida.",
        "IA_NO_DISPONIBLE",
      );
    }

    const auditoria = await persistirAuditoria(
      client,
      ctx,
      resultado,
      { texto, alertaId },
    );

    return {
      ...resultado,
      extraccionId: auditoria.extraccionId,
      persistida: auditoria.persistida,
      persistenciaAviso: auditoria.aviso,
    };
  } catch (error) {
    convertirError(error);
  }
}

async function persistirAuditoria(
  client: PoolClient,
  ctx: IaWriteContext,
  resultado: ResultadoExtraccionAlerta,
  entrada: { texto: string; alertaId: string | null },
): Promise<{
  extraccionId: string | null;
  persistida: boolean;
  aviso: string | null;
}> {
  const existe = await client.query(
    `select to_regclass('core.alerta_ia_extracciones') is not null as existe`,
  );
  if (!existe.rows[0]?.existe) {
    return {
      extraccionId: null,
      persistida: false,
      aviso:
        "No existe migración para core.alerta_ia_extracciones; la propuesta no se persistió.",
    };
  }

  try {
    const inserted = (
      await client.query(
        `insert into core.alerta_ia_extracciones
           (alerta_id, entrada, propuesta, fuentes, modelo, version_modelo,
            estado, creado_por, nivel_clasificacion)
         values ($1, $2::jsonb, $3::jsonb, $4::jsonb, $5, $6,
                 'borrador', $7::uuid, $8)
         returning id`,
        [
          entrada.alertaId,
          JSON.stringify({
            alertaId: entrada.alertaId,
            longitud: entrada.texto.length,
          }),
          JSON.stringify({
            propuesta: resultado.propuesta,
            faltantes: resultado.faltantes,
            camposInferidos: resultado.camposInferidos,
            camposNoParseados: resultado.camposNoParseados,
            advertencias: resultado.advertencias,
            confianza: resultado.confianza,
            origen: resultado.origen,
            modelo: resultado.modelo,
            versionModelo: resultado.versionModelo,
            generadoEn: resultado.generadoEn,
          }),
          JSON.stringify(resultado.fuentes),
          resultado.modelo,
          resultado.versionModelo,
          ctx.usuarioId || null,
          2,
        ],
      )
    ).rows[0] as Record<string, unknown> | undefined;

    const id = typeof inserted?.id === "string" ? inserted.id : null;
    if (id) {
      await auditChange(client, {
        tabla: "core.alerta_ia_extracciones",
        registroId: id,
        accion: "INSERT",
        usuarioId: ctx.usuarioId,
        rolCodigo: ctx.rolCodigo,
        despues: inserted,
      });
    }
    return { extraccionId: id, persistida: Boolean(id), aviso: null };
  } catch {
    return {
      extraccionId: null,
      persistida: false,
      aviso:
        "No se pudo registrar la auditoría de la extracción de alerta.",
    };
  }
}
