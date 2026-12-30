import type { SessionPayload } from "@/lib/db/auth";
import { ApiError } from "@/lib/db/errors";
import { requireSession } from "@/lib/db/http";

/**
 * Utilidades compartidas por las rutas de auditoría (AUD-01).
 *
 * El prefijo `_` mantiene el archivo fuera del enrutado de Next: aquí no hay
 * `route.ts`, sólo funciones importadas por los handlers.
 */

/**
 * Espejo de `core.puede_auditar()`: la RLS de `audit.datos_personales_acceso`
 * y `audit.descargas` sólo devuelve filas a estos roles. Se comprueba antes de
 * abrir la transacción para responder 403 en vez de una lista vacía.
 */
export const ROLES_AUDITORIA = new Set([
  "administrador",
  "auditor",
  "alta_direccion",
]);

export function sesionAuditoria(request: Request): SessionPayload {
  const session = requireSession(request);
  if (!ROLES_AUDITORIA.has(session.rol)) {
    throw new ApiError(
      403,
      "La bitácora de auditoría exige un rol con permiso de auditoría.",
      "FORBIDDEN",
    );
  }
  return session;
}

/** Texto de filtro recortado; vacío se trata como ausente. */
export function textoFiltro(valor: string | null, maximo = 120): string | null {
  if (!valor) return null;
  const limpio = valor.trim();
  if (!limpio) return null;
  return limpio.slice(0, maximo);
}

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function uuidFiltro(
  valor: string | null,
  etiqueta: string,
): string | null {
  const limpio = textoFiltro(valor, 64);
  if (!limpio) return null;
  if (!UUID.test(limpio)) {
    throw new ApiError(
      422,
      `${etiqueta} no es un identificador válido.`,
      "FILTRO_INVALIDO",
    );
  }
  return limpio;
}

/** Fecha `AAAA-MM-DD` validada como día real del calendario. */
export function fechaDia(
  valor: string | null,
  etiqueta: string,
): string | null {
  const limpio = textoFiltro(valor, 10);
  if (!limpio) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(limpio)) {
    throw new ApiError(
      422,
      `${etiqueta} debe tener el formato AAAA-MM-DD.`,
      "FILTRO_INVALIDO",
    );
  }
  const [anio, mes, dia] = limpio.split("-").map(Number);
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  if (
    fecha.getUTCFullYear() !== anio ||
    fecha.getUTCMonth() !== mes - 1 ||
    fecha.getUTCDate() !== dia
  ) {
    throw new ApiError(
      422,
      `${etiqueta} no es una fecha válida.`,
      "FILTRO_INVALIDO",
    );
  }
  return limpio;
}

/** Acumula condiciones parametrizadas sin interpolar valores en el SQL. */
export class FiltroSql {
  private readonly condiciones: string[] = [];
  private readonly valores: unknown[] = [];

  agregar(plantilla: string, valor: unknown): void {
    this.valores.push(valor);
    this.condiciones.push(
      plantilla.replaceAll("$?", `$${this.valores.length}`),
    );
  }

  /** Condición con el mismo parámetro repetido en varias columnas. */
  agregarBusqueda(columnas: readonly string[], valor: string): void {
    this.valores.push(`%${valor}%`);
    const parametro = `$${this.valores.length}`;
    const partes = columnas.map(
      (columna) => `coalesce(${columna}::text, '') ilike ${parametro}`,
    );
    this.condiciones.push(`(${partes.join(" or ")})`);
  }

  get where(): string {
    return this.condiciones.length
      ? `where ${this.condiciones.join(" and ")}`
      : "";
  }

  get parametros(): readonly unknown[] {
    return this.valores;
  }
}
