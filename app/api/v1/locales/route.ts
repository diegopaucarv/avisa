import { ApiError, jsonError } from "@/lib/db/errors";
import {
  conAliasDePagina,
  jsonOk,
  leerPagina,
  queryParams,
  requireSession,
} from "@/lib/db/http";
import {
  createLocal,
  listLocales,
  type LocalListQuery,
} from "@/lib/db/repos/locales";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const FILTERS = ["q", "activo", "distritoId", "sort"] as const;

export async function GET(request: Request) {
  try {
    const session = requireSession(request);
    const params = queryParams(request);
    const { page, pageSize } = leerPagina(params);

    const query: LocalListQuery = { page, pageSize };
    for (const key of FILTERS) {
      const value = params.get(key);
      if (value) query[key] = value;
    }

    const result = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) => listLocales(client, query),
    );

    return jsonOk(conAliasDePagina(result));
  } catch (error) {
    return jsonError(error);
  }
}

/**
 * Alta de un local del directorio.
 *
 * Si no llega `codigo`, se genera el siguiente `LOC-NNN`. `distrito` se resuelve
 * contra `core.distritos` (por id o nombre) y `disponible` se guarda en
 * `activo`; provincia y región se derivan del distrito al leer.
 */
export async function POST(request: Request) {
  try {
    const session = requireSession(request);

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new ApiError(400, "Solicitud inválida.", "INVALID_BODY");
    }

    const ctx = { usuarioId: session.uid, rolCodigo: session.rol };
    const local = await withSession(ctx, (client) =>
      createLocal(client, ctx, body),
    );

    return jsonOk(local, 201);
  } catch (error) {
    return jsonError(error);
  }
}
