import { leerCuerpoJson } from "@/lib/db/body";
import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, requireSession } from "@/lib/db/http";
import { exigirPuedeEditar } from "@/lib/db/repos/extraccion";
import { crearFuente } from "@/lib/db/repos/etl-fuentes";
import { withSession } from "@/lib/db/tenant";
import {
  agruparPorCategoria,
  clasificarMensajes,
  esCategoriaFuenteWhatsapp,
  origenFuenteWhatsapp,
  type CategoriaFuenteWhatsapp,
  type MensajeClasificable,
} from "@/lib/extraccion/clasificacion";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function leerMensajes(valor: unknown): MensajeClasificable[] {
  if (!Array.isArray(valor)) {
    throw new ApiError(422, "La lista de mensajes es obligatoria.", "CAMPO_INVALIDO");
  }
  if (valor.length === 0 || valor.length > 500) {
    throw new ApiError(
      422,
      "El lote debe tener entre 1 y 500 mensajes.",
      "CAMPO_INVALIDO",
    );
  }
  return valor.map((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw new ApiError(422, "Cada mensaje debe ser un objeto JSON.", "CAMPO_INVALIDO");
    }
    const registro = item as Record<string, unknown>;
    const id = typeof registro.id === "string" ? registro.id.trim() : "";
    if (!id) {
      throw new ApiError(422, "Cada mensaje requiere un identificador.", "CAMPO_INVALIDO");
    }
    return {
      id: id.slice(0, 200),
      fecha: typeof registro.fecha === "string" ? registro.fecha : null,
      autor: typeof registro.autor === "string" ? registro.autor.slice(0, 200) : null,
      texto: typeof registro.texto === "string" ? registro.texto.slice(0, 20_000) : "",
    };
  });
}

/**
 * `POST /api/v1/extraccion/whatsapp/clasificar` con
 * `{ grupo?: { id, nombre }, mensajes: [{ id, fecha?, autor?, texto }], registrar? }`.
 *
 * Clasifica determinísticamente los mensajes del grupo en categorías de fuente
 * (noticias, enlaces, alertas, convocatorias, otro). Con `registrar: true`
 * (sólo administración) crea una fuente autorizada en `core.fuente_autorizada`
 * por cada categoría con mensajes, con origen
 * `WhatsApp · <grupo> · <categoría>`. No importa mensajes ni crea propuestas.
 */
export async function POST(request: Request) {
  try {
    const session = requireSession(request);
    exigirPuedeEditar(session.roles, "SIN_PERMISO_CLASIFICAR");
    const body = (await leerCuerpoJson(request)) as Record<string, unknown> | null;
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      throw new ApiError(422, "La solicitud debe ser un objeto JSON.", "CAMPO_INVALIDO");
    }
    const mensajes = leerMensajes(body.mensajes);
    const clasificaciones = clasificarMensajes(mensajes);
    const grupos = agruparPorCategoria(clasificaciones);

    const grupo =
      body.grupo && typeof body.grupo === "object" && !Array.isArray(body.grupo)
        ? (body.grupo as { id?: unknown; nombre?: unknown })
        : {};
    const grupoId = typeof grupo.id === "string" ? grupo.id.slice(0, 200) : null;
    const grupoNombre =
      typeof grupo.nombre === "string" && grupo.nombre.trim()
        ? grupo.nombre.trim()
        : "WhatsApp";

    let categoriasRegistrar: CategoriaFuenteWhatsapp[] = [];
    if (Array.isArray(body.registrarCategorias)) {
      categoriasRegistrar = body.registrarCategorias.filter(esCategoriaFuenteWhatsapp);
    } else if (body.registrar === true) {
      categoriasRegistrar = (Object.keys(grupos) as CategoriaFuenteWhatsapp[]).filter(
        (categoria) => grupos[categoria].length > 0,
      );
    }

    const fuentesRegistradas: Array<{ id: string; origen: string; categoria: string }> = [];
    const fuentesExistentes: string[] = [];
    if (categoriasRegistrar.length > 0) {
      if (!session.roles.includes("administrador")) {
        throw new ApiError(
          403,
          "Sólo administración puede registrar fuentes autorizadas.",
          "SIN_PERMISO",
        );
      }
      for (const categoria of categoriasRegistrar) {
        if (grupos[categoria].length === 0) continue;
        const origen = origenFuenteWhatsapp(grupoNombre, categoria);
        try {
          const fuente = await withSession(
            { usuarioId: session.uid, rolCodigo: session.rol },
            (client) =>
              crearFuente(
                client,
                { usuarioId: session.uid, rolCodigo: session.rol },
                {
                  origen,
                  tipo: "whatsapp",
                  formatos: ["texto"],
                  estado: "activa",
                },
              ),
          );
          fuentesRegistradas.push({
            id: fuente.id,
            origen: fuente.origen,
            categoria,
          });
        } catch (error) {
          if (error instanceof ApiError && error.code === "FUENTE_DUPLICADA") {
            fuentesExistentes.push(origen);
            continue;
          }
          throw error;
        }
      }
    }

    return jsonOk({
      grupo: { id: grupoId, nombre: grupoNombre },
      clasificaciones,
      grupos,
      fuentesRegistradas,
      fuentesExistentes,
    });
  } catch (error) {
    return jsonError(error);
  }
}
