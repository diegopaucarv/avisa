/**
 * Claves válidas de `core.usuario_preferencia`.
 *
 * Módulo puro (sin imports) para poder probarse con
 * `node --experimental-strip-types --test`.
 */

export const CLAVES_FIJAS = [
  "tamanoPagina",
  "tema",
  "densidad",
  "zonaHoraria",
] as const;

export type ClaveFija = (typeof CLAVES_FIJAS)[number];

export const TEMAS = ["claro", "oscuro", "auto"] as const;
export const DENSIDADES = ["comoda", "compacta"] as const;
export const TAMANO_PAGINA_MIN = 1;
export const TAMANO_PAGINA_MAX = 100;

const CLAVE_COLUMNAS = /^columnas[A-Z][A-Za-z0-9]{0,60}$/;
const CLAVE_LISTA = /^(orden|vista)[A-Z][A-Za-z0-9]{0,60}$/;

/** `true` si la clave es fija o sigue `columnas<Entidad>`, `orden<Entidad>` o `vista<Entidad>`. */
export function esClavePreferencia(clave: string): boolean {
  return (
    (CLAVES_FIJAS as readonly string[]).includes(clave) ||
    CLAVE_COLUMNAS.test(clave) ||
    CLAVE_LISTA.test(clave)
  );
}

/** `true` si la clave es `orden<Entidad>` o `vista<Entidad>`. */
export function esClaveLista(clave: string): boolean {
  return CLAVE_LISTA.test(clave);
}
