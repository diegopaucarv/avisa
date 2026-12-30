import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, queryParams, requireSession } from "@/lib/db/http";
import {
  createAlertEspecie,
  deleteAlertEspecie,
  listAlertEspecies,
} from "@/lib/db/repos/alerts";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Contexto = { params: Promise<{ id: string }> };

async function leerCuerpo(
  request: Request,
  obligatorio = true,
): Promise<Record<string, unknown>> {
  if (!obligatorio && !request.headers.get("content-type")?.includes("json")) {
    return {};
  }
  let parsed: unknown;
  try {
    parsed = await request.json();
  } catch {
    if (!obligatorio) return {};
    throw new ApiError(400, "Solicitud inválida.", "INVALID_BODY");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    if (!obligatorio) return {};
    throw new ApiError(400, "Solicitud inválida.", "INVALID_BODY");
  }
  return parsed as Record<string, unknown>;
}

function especieIdDe(
  body: Record<string, unknown>,
  request: Request,
): unknown {
  if (Object.prototype.hasOwnProperty.call(body, "especieId")) {
    return body.especieId;
  }
  if (Object.prototype.hasOwnProperty.call(body, "especie_id")) {
    return body.especie_id;
  }
  const query =
    queryParams(request).get("especieId") ??
    queryParams(request).get("especie_id");
  if (query !== null) return query;
  throw new ApiError(400, "Falta el identificador de la especie.", "ID_REQUERIDO");
}

/** Especies vinculadas a la alerta y catálogo disponible (`core.alerta_especies`). */
export async function GET(request: Request, context: Contexto) {
  try {
    const session = requireSession(request);
    const { id } = await context.params;
    const decoded = decodeURIComponent(id);

    const result = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) => listAlertEspecies(client, decoded),
    );

    return jsonOk(result);
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request, context: Contexto) {
  try {
    const session = requireSession(request);
    const { id } = await context.params;
    const decoded = decodeURIComponent(id);
    const body = await leerCuerpo(request);
    const scope = { usuarioId: session.uid, rolCodigo: session.rol };

    const result = await withSession(scope, (client) =>
      createAlertEspecie(client, scope, decoded, body),
    );

    return jsonOk(result, 201);
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(request: Request, context: Contexto) {
  try {
    const session = requireSession(request);
    const { id } = await context.params;
    const decoded = decodeURIComponent(id);
    const body = await leerCuerpo(request, false);
    const especieId = especieIdDe(body, request);
    const scope = { usuarioId: session.uid, rolCodigo: session.rol };

    await withSession(scope, (client) =>
      deleteAlertEspecie(client, scope, decoded, especieId),
    );

    return jsonOk({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}