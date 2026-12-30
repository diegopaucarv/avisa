import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, queryParams, requireSession } from "@/lib/db/http";
import {
  createAlertRevision,
  deleteAlertRevision,
  listAlertRevisions,
  updateAlertRevision,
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

function idDeRegistro(
  body: Record<string, unknown>,
  request: Request,
): string {
  const valor = body.id;
  if (typeof valor === "string" && valor.trim()) return valor.trim();
  const query = queryParams(request).get("id")?.trim();
  if (query) return query;
  throw new ApiError(400, "Falta el identificador de la revisión.", "ID_REQUERIDO");
}

/** Historial de revisión de una alerta (`core.alerta_revision`). */
export async function GET(request: Request, context: Contexto) {
  try {
    const session = requireSession(request);
    const { id } = await context.params;
    const decoded = decodeURIComponent(id);

    const result = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) => listAlertRevisions(client, decoded),
    );

    return jsonOk(result);
  } catch (error) {
    return jsonError(error);
  }
}

/** Registra una acción de revisión atribuida a la sesión actual. */
export async function POST(request: Request, context: Contexto) {
  try {
    const session = requireSession(request);
    const { id } = await context.params;
    const decoded = decodeURIComponent(id);
    const body = await leerCuerpo(request);
    const scope = { usuarioId: session.uid, rolCodigo: session.rol };

    const result = await withSession(scope, (client) =>
      createAlertRevision(client, scope, decoded, body),
    );

    return jsonOk(result, 201);
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request, context: Contexto) {
  try {
    const session = requireSession(request);
    const { id } = await context.params;
    const decoded = decodeURIComponent(id);
    const body = await leerCuerpo(request);
    const revisionId = idDeRegistro(body, request);
    const scope = { usuarioId: session.uid, rolCodigo: session.rol };

    const result = await withSession(scope, (client) =>
      updateAlertRevision(client, scope, decoded, revisionId, body),
    );

    return jsonOk(result);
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
    const revisionId = idDeRegistro(body, request);
    const scope = { usuarioId: session.uid, rolCodigo: session.rol };

    await withSession(scope, (client) =>
      deleteAlertRevision(client, scope, decoded, revisionId),
    );

    return jsonOk({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}