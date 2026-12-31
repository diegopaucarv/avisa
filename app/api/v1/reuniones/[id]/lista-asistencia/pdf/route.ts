import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, queryParams, requireSession } from "@/lib/db/http";
import { createDocument } from "@/lib/db/repos/documents";
import { getActorPii, resolverAutoridad } from "@/lib/db/repos/pii";
import { listarParticipantesReunion } from "@/lib/db/repos/resultados";
import { listarSesionesAsistenciaReunion } from "@/lib/db/repos/reuniones-ia";
import { withSession } from "@/lib/db/tenant";
import { generarPdf, type ColumnaPdf } from "@/lib/export/pdf";
import { escribirXlsx } from "@/lib/export/xlsx";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type FormatoLista = "pdf" | "xlsx";

type FilaLista = {
  numero: number;
  nombre: string;
  cargo: string;
  organizacion: string;
  dni: string;
  correo: string;
  telefono: string;
  asistencia: string;
  sesiones: Record<string, string>;
};

function leerFormato(valor: string | null): FormatoLista {
  const formato = (valor ?? "").trim().toLowerCase();
  if (!formato || formato === "pdf") return "pdf";
  if (formato === "xlsx" || formato === "excel") return "xlsx";
  throw new ApiError(
    422,
    `Formato «${formato}» no soportado. Use pdf o xlsx.`,
    "FORMATO_INVALIDO",
  );
}

function nombreArchivo(codigo: string | null, id: string, formato: FormatoLista): string {
  const base = (codigo || id || "reunion")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return `listas-asistencia-${base || "reunion"}.${formato}`;
}

function respuestaArchivo(
  bytes: Uint8Array,
  tipo: string,
  nombre: string,
  piiIncluida: boolean,
): Response {
  return new Response(bytes as BodyInit, {
    status: 200,
    headers: {
      "Content-Type": tipo,
      "Content-Disposition": `attachment; filename="${nombre}"`,
      "Cache-Control": "no-store, max-age=0",
      "X-Content-Type-Options": "nosniff",
      "X-Avisa-Pii": piiIncluida ? "incluida" : "omitida",
    },
  });
}

/**
 * `GET /api/v1/reuniones/{id}/lista-asistencia/pdf?formato=pdf|xlsx`
 *
 * Descarga las listas de asistencia de la reunión con nombres, cargo,
 * organización y, si el rol tiene autorización PII, DNI / correo / teléfono.
 * La PII se descifra con el motivo auditado «Lista de asistencia» y nunca se
 * devuelve si el rol no alcanza el nivel requerido.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const session = requireSession(request);
    const { id } = await context.params;
    const reunionId = decodeURIComponent(id);
    const formato = leerFormato(queryParams(request).get("formato"));
    const roles = session.roles?.length ? session.roles : [session.rol];

    const datos = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      async (client) => {
        const participantes = await listarParticipantesReunion(client, reunionId);
        const sesiones = await listarSesionesAsistenciaReunion(client, reunionId);

        let puedePii = false;
        await client.query("savepoint sp_pii_autoridad");
        try {
          await resolverAutoridad(client, roles, ["pii"]);
          await client.query("release savepoint sp_pii_autoridad");
          puedePii = true;
        } catch {
          await client.query("rollback to savepoint sp_pii_autoridad");
          await client.query("release savepoint sp_pii_autoridad");
          puedePii = false;
        }

        const pii = new Map<
          string,
          { dni: string | null; email: string | null; telefono: string | null }
        >();
        if (puedePii) {
          for (const item of participantes.items) {
            try {
              const datosActor = await getActorPii(
                client,
                item.actorId,
                "Lista de asistencia",
                roles,
              );
              if (datosActor) {
                pii.set(item.actorId, {
                  dni: datosActor.dni,
                  email: datosActor.email,
                  telefono: datosActor.telefono,
                });
              }
            } catch {
              // Un actor sin ficha o con datos ilegibles no rompe la descarga.
            }
          }
        }

        return { participantes, sesiones, pii, puedePii };
      },
    );

    const etiquetasSesion: string[] = [];
    for (const lista of datos.sesiones.values()) {
      for (const sesion of lista) {
        if (!etiquetasSesion.includes(sesion.etiqueta)) {
          etiquetasSesion.push(sesion.etiqueta);
        }
      }
    }

    const filas: FilaLista[] = datos.participantes.items.map((item, indice) => {
      const pii = datos.pii.get(item.actorId);
      const sesionesActor = datos.sesiones.get(item.actorId) ?? [];
      const porSesion: Record<string, string> = {};
      for (const etiqueta of etiquetasSesion) {
        const encontrada = sesionesActor.find(
          (sesion) => sesion.etiqueta === etiqueta,
        );
        porSesion[etiqueta] = encontrada
          ? encontrada.asistio
            ? "Sí"
            : "No"
          : "—";
      }
      return {
        numero: indice + 1,
        nombre: item.nombre,
        cargo: item.cargo ?? "",
        organizacion: item.organizacion ?? "",
        dni: datos.puedePii ? (pii?.dni ?? "") : "",
        correo: datos.puedePii ? (pii?.email ?? "") : "",
        telefono: datos.puedePii ? (pii?.telefono ?? "") : "",
        asistencia: item.asistencia ? "Sí" : "No",
        sesiones: porSesion,
      };
    });

    const columnas: string[] = [
      "N.º",
      "Apellidos y nombres",
      "Cargo",
      "Organización",
      ...(datos.puedePii ? ["DNI", "Correo", "Teléfono"] : []),
      "Asistencia",
      ...etiquetasSesion.map((etiqueta) => `Sesión: ${etiqueta}`),
    ];

    const reunion = datos.participantes.reunion;
    const subtitulo = [
      reunion.codigo,
      reunion.fecha,
      reunion.lugar,
      datos.puedePii ? null : "PII omitida por permisos del rol",
    ]
      .filter(Boolean)
      .join(" · ");

    if (formato === "xlsx") {
      const filasHoja = filas.map((fila) => {
        const registro: Record<string, unknown> = {
          "N.º": fila.numero,
          "Apellidos y nombres": fila.nombre,
          Cargo: fila.cargo,
          Organización: fila.organizacion,
          Asistencia: fila.asistencia,
        };
        if (datos.puedePii) {
          registro["DNI"] = fila.dni;
          registro["Correo"] = fila.correo;
          registro["Teléfono"] = fila.telefono;
        }
        for (const etiqueta of etiquetasSesion) {
          registro[`Sesión: ${etiqueta}`] = fila.sesiones[etiqueta] ?? "—";
        }
        return registro;
      });
      const resumen = [
        { Campo: "Reunión", Valor: reunion.titulo ?? "" },
        { Campo: "Código", Valor: reunion.codigo ?? "" },
        { Campo: "Fecha", Valor: reunion.fecha ?? "" },
        { Campo: "Lugar", Valor: reunion.lugar ?? "" },
        {
          Campo: "PII",
          Valor: datos.puedePii
            ? "Incluida (DNI, correo y teléfono)"
            : "Omitida por permisos del rol",
        },
      ];
      const bytes = escribirXlsx([
        { nombre: "Resumen", columnas: ["Campo", "Valor"], filas: resumen },
        {
          nombre: "Listas de asistencia",
          columnas,
          filas: filasHoja,
        },
      ]);
      return respuestaArchivo(
        bytes,
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        nombreArchivo(reunion.codigo, reunion.id, formato),
        datos.puedePii,
      );
    }

    const anchoColumna = (titulo: string): number => {
      if (titulo === "N.º") return 0.5;
      if (titulo === "Apellidos y nombres") return 3;
      if (titulo === "Cargo" || titulo === "Organización") return 2;
      if (titulo === "DNI") return 1.2;
      if (titulo === "Correo") return 2;
      if (titulo === "Teléfono") return 1.5;
      return 1.2;
    };
    const columnasPdf: ColumnaPdf[] = columnas.map((titulo) => ({
      titulo,
      ancho: anchoColumna(titulo),
    }));
    const filasPdf = filas.map((fila) => [
      fila.numero,
      fila.nombre,
      fila.cargo,
      fila.organizacion,
      ...(datos.puedePii ? [fila.dni, fila.correo, fila.telefono] : []),
      fila.asistencia,
      ...etiquetasSesion.map((etiqueta) => fila.sesiones[etiqueta] ?? "—"),
    ]);
    const bytes = generarPdf({
      titulo: "LISTAS DE ASISTENCIA",
      subtitulo: [reunion.titulo, subtitulo].filter(Boolean).join(" · "),
      orientacion: "landscape",
      membrete: [
        "PERÚ",
        "Ministerio de la Producción",
        "Oficina de Articulación Intergubernamental y Prevención de Conflictos Sociales",
      ],
      pie: [
        "DOCUMENTO OFICIAL OAIPCS — SISTEMA AVISA PRODUCE",
        datos.puedePii
          ? "Incluye datos personales conforme a la Ley 29733"
          : "PII omitida por permisos del rol",
      ],
      tablas: [
        {
          titulo: "Asistentes",
          columnas: columnasPdf,
          filas: filasPdf,
        },
      ],
    });
    return respuestaArchivo(
      bytes,
      "application/pdf",
      nombreArchivo(reunion.codigo, reunion.id, formato),
      datos.puedePii,
    );
  } catch (error) {
    return jsonError(error);
  }
}

/**
 * `POST /api/v1/reuniones/{id}/lista-asistencia/pdf`
 *
 * Registra el PDF/imagen de la lista de asistencia en `core.documentos`:
 *  · `tipo` = `lista_asistencia` (catálogo, migración 120)
 *  · `reunion_id` = la reunión
 *  · `nivel_clasificacion` = 2 (Reservado), forzado por el repositorio
 *  · `origen_dato` = `WORKFLOW`
 *  · binario en `contenido` + `mime` + `tamano_bytes` + `hash_sha256`
 *
 * Cuerpo: `{ contenidoBase64, mime?, titulo?, fecha?, esValidadoHumano?,
 * confidence?, codigo? }`. El código `RED-<año>-NNN` se genera si no se envía.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const session = requireSession(request);
    const { id } = await context.params;
    const reunionId = decodeURIComponent(id);

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new ApiError(400, "Solicitud inválida.", "INVALID_BODY");
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      throw new ApiError(400, "Solicitud inválida.", "INVALID_BODY");
    }
    const registro = body as Record<string, unknown>;

    const contenidoBase64 =
      typeof registro["contenidoBase64"] === "string"
        ? registro["contenidoBase64"].trim()
        : "";
    if (!contenidoBase64) {
      throw new ApiError(
        422,
        "Falta el contenido del PDF o imagen de la lista.",
        "ARCHIVO_REQUERIDO",
      );
    }

    const tituloRaw =
      typeof registro["titulo"] === "string" ? registro["titulo"].trim() : "";
    const payload: Record<string, unknown> = {
      tipo: "lista_asistencia",
      titulo: tituloRaw || "Listas de asistencia",
      reunionId,
      nivelClasificacion: 2,
      origenDato: "WORKFLOW",
      esValidadoHumano: registro["esValidadoHumano"] === true,
      contenidoBase64,
    };
    if (typeof registro["mime"] === "string") payload["mime"] = registro["mime"];
    if (typeof registro["fecha"] === "string") payload["fecha"] = registro["fecha"];
    if (typeof registro["confidence"] === "number") {
      payload["confidence"] = registro["confidence"];
    }
    if (typeof registro["codigo"] === "string") payload["codigo"] = registro["codigo"];

    const ctx = { usuarioId: session.uid, rolCodigo: session.rol };
    const documento = await withSession(ctx, (client) =>
      createDocument(client, ctx, payload),
    );

    return jsonOk(documento, 201);
  } catch (error) {
    return jsonError(error);
  }
}
