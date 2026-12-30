import { timingSafeEqual } from "node:crypto";

import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, queryParams } from "@/lib/db/http";
import { readSession } from "@/lib/db/auth";
import {
  importarExtraccionWhatsapp,
  leerConfigAutomatica,
  obtenerMensajesWhatsapp,
  prepararExtraccionWhatsapp,
} from "@/lib/db/repos/extraccion-automatica";
import { withSession } from "@/lib/db/tenant";
import { debeEjecutarAhora } from "@/lib/extraccion/automatica";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Usuario de sistema para auditoría cuando ejecuta el cron (sin sesión). */
const USUARIO_SISTEMA_ID = "00000000-0000-0000-0000-000000000001";

/**
 * `GET|POST /api/v1/extraccion/whatsapp/sincronizar`
 *
 * Sincroniza los mensajes de los grupos configurados en
 * `avisa.extraccion_automatica` y los importa en `avisa.extraccion_mensaje`
 * (deduplicados por `(ambito, origen_id)`). Deja la corrida en
 * `core.etl_corrida` con `punto = 'whatsapp'`.
 *
 * Autorización:
 *   · Vercel Cron envía `Authorization: Bearer $CRON_SECRET`.
 *   · También se acepta una sesión con rol `administrador`.
 *   · Si viene del cron (`x-vercel-cron`) y no toca ejecutar según
 *     `ultima_ejecucion + cada_horas`, se omite. `?forzar=1` salta la guarda.
 */
async function manejar(request: Request) {
  try {
    const session = readSession(request);
    const esAdmin =
      session?.rol === "administrador" ||
      Boolean(session?.roles.includes("administrador"));
    const autorizado = esCronAutorizado(request) || esAdmin;
    if (!autorizado) {
      if (!session) {
        throw new ApiError(
          401,
          "Sesión no válida o token de cron ausente.",
          "NO_SESSION",
        );
      }
      throw new ApiError(
        403,
        "Sólo administración o el cron pueden sincronizar WhatsApp.",
        "SIN_PERMISO",
      );
    }

    const params = queryParams(request);
    const esCron = request.headers.get("x-vercel-cron") !== null;
    const forzar = params.get("forzar") === "1";
    const ahora = new Date();
    const usuarioId = session?.uid ?? USUARIO_SISTEMA_ID;
    // Sólo administración o el cron llegan aquí; se fija el rol para que la RLS
    // de `avisa.extraccion_automatica` y `avisa.extraccion_mensaje` lo acepte.
    const rolCodigo = "administrador";

    // 1) Transacción corta: leer configuración y resolver el acceso a WAHA.
    const preparacion = await withSession(
      { usuarioId, rolCodigo },
      async (client) => {
        const config = await leerConfigAutomatica(client);
        if (esCron && !forzar) {
          const decision = debeEjecutarAhora(config, ahora, {
            esCron: true,
            forzar: false,
          });
          if (!decision.ejecutar) {
            return {
              omitido: true as const,
              motivo: decision.motivo,
              proximaEjecucion: decision.proximaEjecucion,
            };
          }
        }
        if (config.grupos.length === 0) {
          if (esCron) {
            return {
              omitido: true as const,
              motivo: "No hay grupos de WhatsApp configurados.",
            };
          }
          throw new ApiError(
            422,
            "No hay grupos de WhatsApp configurados para la extracción automática.",
            "SIN_GRUPOS",
          );
        }
        return prepararExtraccionWhatsapp(client, config, { ahora });
      },
    );

    if ("omitido" in preparacion) {
      return jsonOk(preparacion);
    }

    // 2) Descarga de WAHA FUERA de la transacción: el pooler de Neon corta
    // conexiones inactivas y la transacción no debe quedar abierta durante la
    // llamada HTTP (puede tardar > 10 s).
    const extraido = await obtenerMensajesWhatsapp(preparacion);

    // 3) Transacción corta: crear la corrida, importar y cerrar.
    const resultado = await withSession(
      { usuarioId, rolCodigo },
      (client) =>
        importarExtraccionWhatsapp(
          client,
          { usuarioId, rolCodigo },
          preparacion,
          extraido,
          {
            origen: esCron ? "cron" : "manual",
            operadorId: session ? session.uid : null,
          },
        ),
    );
    return jsonOk(resultado);
  } catch (error) {
    return jsonError(error);
  }
}

export async function GET(request: Request) {
  return manejar(request);
}

export async function POST(request: Request) {
  return manejar(request);
}

function esCronAutorizado(request: Request): boolean {
  const secreto = process.env.CRON_SECRET;
  if (!secreto) return false;
  const cabecera = request.headers.get("authorization") ?? "";
  if (!cabecera.startsWith("Bearer ")) return false;
  const recibido = Buffer.from(cabecera.slice("Bearer ".length));
  const esperado = Buffer.from(secreto);
  return (
    recibido.length === esperado.length && timingSafeEqual(recibido, esperado)
  );
}
