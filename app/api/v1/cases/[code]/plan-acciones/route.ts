import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, queryParams, requireSession } from "@/lib/db/http";
import {
  createCasePlanAccion,
  deleteCasePlanAccion,
  listCasePlanAcciones,
  updateCasePlanAccion,
} from "@/lib/db/repos/cases";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Contexto = { params: Promise<{ code: string }> };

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

function idDeRegistro(
  body: Record<string, unknown>,
  request: Request,
): string {
  const valor = body.id;
  if (typeof valor === "string" && valor.trim()) return valor.trim();
  const query = queryParams(request).get("id")?.trim();
  if (query) return query;
  throw new ApiError(
    400,
    "Falta el identificador de la acción del plan.",
    "ID_REQUERIDO",
  );
}

/** Plan de acciones del caso (`core.planes_accion` + `core.plan_acciones`). */
export async function GET(request: Request, context: Contexto) {
  try {
    const session = requireSession(request);
    const { code } = await context.params;
    const decoded = decodeURIComponent(code);

    const result = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) => listCasePlanAcciones(client, decoded),
    );

    return jsonOk(result);
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request, context: Contexto) {
  try {
    const session = requireSession(request);
    const { code } = await context.params;
    const decoded = decodeURIComponent(code);
    const body = await leerCuerpo(request);
    const scope = { usuarioId: session.uid, rolCodigo: session.rol };

    const result = await withSession(scope, (client) =>
      createCasePlanAccion(client, scope, decoded, body),
    );

    return jsonOk(result, 201);
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request, context: Contexto) {
  try {
    const session = requireSession(request);
    const { code } = await context.params;
    const decoded = decodeURIComponent(code);
    const body = await leerCuerpo(request);
    const accionId = idDeRegistro(body, request);
    const scope = { usuarioId: session.uid, rolCodigo: session.rol };

    const result = await withSession(scope, (client) =>
      updateCasePlanAccion(client, scope, decoded, accionId, body),
    );

    return jsonOk(result);
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(request: Request, context: Contexto) {
  try {
    const session = requireSession(request);
    const { code } = await context.params;
    const decoded = decodeURIComponent(code);
    const body = await leerCuerpo(request, false);
    const accionId = idDeRegistro(body, request);
    const scope = { usuarioId: session.uid, rolCodigo: session.rol };

    await withSession(scope, (client) =>
      deleteCasePlanAccion(client, scope, decoded, accionId),
    );

    return jsonOk({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}