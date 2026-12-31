import { leerCuerpoJson } from "@/lib/db/body";
import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, requireSession } from "@/lib/db/http";
import {
  actualizarCorrida,
  crearCorrida,
  crearPropuestas,
  type EtlPropuesta,
} from "@/lib/db/repos/etl-corridas";
import {
  marcarUltimaEjecucion,
  obtenerFuente,
} from "@/lib/db/repos/etl-fuentes";
import { withSession } from "@/lib/db/tenant";
import {
  parsearNormativa,
  propuestaNormativa,
  reconciliarConteo,
} from "@/lib/extraccion/normativas";
import type { PoolClient } from "pg";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function exigirAdmin(roles: readonly string[]): void {
  if (!roles.includes("administrador")) {
    throw new ApiError(
      403,
      "Sólo administración puede ejecutar los parsers de fuentes.",
      "SIN_PERMISO",
    );
  }
}

function urlValida(valor: unknown): string {
  if (typeof valor !== "string" || !valor.trim()) {
    throw new ApiError(422, "La URL es obligatoria.", "CAMPO_INVALIDO");
  }
  let url: URL;
  try {
    url = new URL(valor.trim());
  } catch {
    throw new ApiError(422, "La URL no es válida.", "CAMPO_INVALIDO");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new ApiError(422, "La URL debe usar http o https.", "CAMPO_INVALIDO");
  }
  return url.toString();
}

async function adquirirContenido(
  url: string,
  htmlDelCuerpo: unknown,
): Promise<string> {
  if (typeof htmlDelCuerpo === "string" && htmlDelCuerpo.trim()) {
    return htmlDelCuerpo.slice(0, 600_000);
  }
  let respuesta: Response;
  try {
    respuesta = await fetch(url, {
      headers: { accept: "text/html,application/xhtml+xml,application/xml" },
      signal: AbortSignal.timeout(15_000),
    });
  } catch (error) {
    throw new ApiError(
      502,
      `No se pudo descargar la URL (${error instanceof Error ? error.message : "error de red"}).`,
      "FUENTE_INALCANZABLE",
    );
  }
  if (!respuesta.ok) {
    throw new ApiError(
      502,
      `La URL respondió con estado ${respuesta.status}.`,
      "FUENTE_INALCANZABLE",
    );
  }
  const texto = await respuesta.text();
  return texto.slice(0, 600_000);
}

async function cerrarCorrida(
  client: PoolClient,
  session: { usuarioId: string; rolCodigo: string },
  corridaId: string,
) {
  return actualizarCorrida(
    client,
    { usuarioId: session.usuarioId, rolCodigo: session.rolCodigo },
    corridaId,
    { estado: "completada", fin: new Date().toISOString(), error: null },
  );
}

/**
 * `POST /api/v1/etl/fuentes/ejecutar` con
 * `{ fuenteId?, origen?, url, parser?, html?, ventanaDias? }`.
 *
 * Ejecuta un parser determinista sobre la URL (o HTML provisto) y registra una
 * `core.etl_corrida` con `punto = 'normativas'` y propuestas en
 * `core.etl_propuesta` (`tablaDestino: core.documentos`), conservando el
 * control de calidad y la reconciliación del pipeline Python. No escribe en
 * `core.documentos`: la aplicación sigue siendo humana.
 */
export async function POST(request: Request) {
  try {
    const session = requireSession(request);
    exigirAdmin(session.roles);
    const body = (await leerCuerpoJson(request)) as Record<string, unknown> | null;
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      throw new ApiError(422, "La solicitud debe ser un objeto JSON.", "CAMPO_INVALIDO");
    }

    const fuenteId =
      typeof body.fuenteId === "string" && body.fuenteId.trim()
        ? body.fuenteId.trim()
        : null;
    const parser =
      body.parser && typeof body.parser === "object" && !Array.isArray(body.parser)
        ? (body.parser as { id?: unknown; estrategia?: unknown })
        : {};
    const parserId = typeof parser.id === "string" ? parser.id.slice(0, 80) : null;
    const estrategia =
      typeof parser.estrategia === "string" ? parser.estrategia.slice(0, 40) : "html";

    let url: string;
    if (typeof body.url === "string" && body.url.trim()) {
      url = urlValida(body.url);
    } else if (fuenteId) {
      const fuente = await withSession(
        { usuarioId: session.uid, rolCodigo: session.rol },
        (client) => obtenerFuente(client, fuenteId),
      );
      if (!fuente) {
        throw new ApiError(404, "La fuente no existe.", "FUENTE_NO_ENCONTRADA");
      }
      if (!/^https?:\/\//i.test(fuente.origen)) {
        throw new ApiError(
          422,
          "La fuente no tiene una URL ejecutable; indique la URL del parser.",
          "CAMPO_INVALIDO",
        );
      }
      url = urlValida(fuente.origen);
    } else {
      throw new ApiError(422, "La URL es obligatoria.", "CAMPO_INVALIDO");
    }

    // La descarga ocurre fuera de la transacción para no abrir conexión con el
    // pooler de Neon durante una llamada HTTP.
    const contenido = await adquirirContenido(url, body.html);

    const resultado = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      async (client) => {
        const fuente = fuenteId ? await obtenerFuente(client, fuenteId) : null;
        if (fuenteId && !fuente) {
          throw new ApiError(404, "La fuente no existe.", "FUENTE_NO_ENCONTRADA");
        }
        const corrida = await crearCorrida(
          client,
          { usuarioId: session.uid, rolCodigo: session.rol },
          {
            punto: "normativas",
            origen: fuente ? "script" : "manual",
            payloadJson: {
              url,
              fuenteId,
              parserId,
              estrategia,
              ventanaDias:
                typeof body.ventanaDias === "number" ? body.ventanaDias : null,
            },
          },
          { operadorId: session.uid },
        );

        const normativa = parsearNormativa(contenido, url, {
          id: parserId ?? undefined,
          estrategia,
        });

        let propuestas: EtlPropuesta[] = [];
        let mensaje: string;
        if (!normativa) {
          mensaje =
            "El contenido no se reconoció como normativa FEN/desastre; no se crearon propuestas.";
        } else {
          const { datosJson, confianza } = propuestaNormativa(normativa, {
            parserId: parserId ?? undefined,
            origenFuente: fuente?.origen ?? url,
            fuenteId,
            cuarentena: normativa.requiereRevision,
            reconciliacion: reconciliarConteo(
              normativa.conteoEsperadoTexto,
              normativa.distritos,
            ),
          });
          propuestas = await crearPropuestas(
            client,
            { usuarioId: session.uid, rolCodigo: session.rol },
            {
              corridaId: corrida.id,
              propuestas: [
                {
                  punto: "normativas",
                  tablaDestino: "core.documentos",
                  datosJson,
                  confianza,
                },
              ],
            },
          );
          mensaje = normativa.requiereRevision
            ? `Normativa ${normativa.numeroDs} extraída con revisión obligatoria: ${normativa.motivoRevision}`
            : `Normativa ${normativa.numeroDs} extraída con ${normativa.distritos.length} distrito(s).`;
        }

        const cerrada = await cerrarCorrida(
          client,
          { usuarioId: session.uid, rolCodigo: session.rol },
          corrida.id,
        );
        if (fuenteId) {
          await marcarUltimaEjecucion(
            client,
            { usuarioId: session.uid, rolCodigo: session.rol },
            fuenteId,
          );
        }
        return {
          corrida: cerrada,
          propuestas,
          resultado: {
            encontrada: normativa !== null,
            mensaje,
            requiereRevision: normativa?.requiereRevision ?? false,
            motivoRevision: normativa?.motivoRevision ?? null,
            distritos: normativa?.distritos.length ?? 0,
          },
        };
      },
    );
    return jsonOk(resultado);
  } catch (error) {
    return jsonError(error);
  }
}
