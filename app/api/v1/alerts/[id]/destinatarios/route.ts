import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, queryParams, requireSession } from "@/lib/db/http";
import {
  createAlertDestinatario,
  deleteAlertDestinatario,
  listAlertDestinatarios,
  updateAlertDestinatario,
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
  throw new ApiError(
    400,
    "Falta el identificador del destinatario.",
    "ID_REQUERIDO",
  );
}

/** Destinatarios nombrados de una alerta (`core.alerta_destinatario`). */
export async function GET(request: Request, context: Contexto) {
  try {
    const session = requireSession(request);
    const { id } = await context.params;
    const decoded = decodeURIComponent(id);

    const result = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) => listAlertDestinatarios(client, decoded),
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
      createAlertDestinatario(client, scope, decoded, body),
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
    const destinatarioId = idDeRegistro(body, request);
    const scope = { usuarioId: session.uid, rolCodigo: session.rol };

    const result = await withSession(scope, (client) =>
      updateAlertDestinatario(client, scope, decoded, destinatarioId, body),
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
    const destinatarioId = idDeRegistro(body, request);
    const scope = { usuarioId: session.uid, rolCodigo: session.rol };

    await withSession(scope, (client) =>
      deleteAlertDestinatario(client, scope, decoded, destinatarioId),
    );

    return jsonOk({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}