/**
 * Coincidencia de nombres para el patrón «buscar o crear» del Directorio.
 *
 * Replica la lógica de `alerta-panel.component.ts` (normalización sin tildes,
 * palabras ordenadas y Dice sobre bigramas) para que actores, organizaciones e
 * instituciones usen el mismo criterio de coincidencia y los mismos estados
 * (`buscando` / `total` / `parcial` / `ninguno`).
 */

export type EstadoMatchNombre = 'buscando' | 'total' | 'parcial' | 'ninguno';

export type MatchNombre<T> = {
  estado: EstadoMatchNombre;
  candidato: T | null;
  puntaje: number;
};

/** Umbrales del patrón de actores: ≥ 0.9 es coincidencia total; ≥ 0.65 parcial. */
export const UMBRAL_MATCH_TOTAL = 0.9;
export const UMBRAL_MATCH_PARCIAL = 0.65;

/** Texto normalizado: sin tildes, minúsculas, sin signos y con espacios colapsados. */
export function normalizarTexto(valor: string): string {
  return valor
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .join(' ');
}

/** Nombre normalizado y con las palabras ordenadas (orden-invariante). */
export function normalizarNombre(valor: string): string {
  return normalizarTexto(valor).split(' ').filter(Boolean).sort().join(' ');
}

export function bigramas(texto: string): Map<string, number> {
  const mapa = new Map<string, number>();
  for (let i = 0; i < texto.length - 1; i += 1) {
    const par = texto.slice(i, i + 2);
    mapa.set(par, (mapa.get(par) ?? 0) + 1);
  }
  return mapa;
}

/**
 * Similitud rápida entre dos nombres: Dice sobre bigramas de caracteres del
 * nombre normalizado y ordenado. Es la misma idea del dedup de OCR (n-gramas
 * de caracteres + coseno) sin depender de un servicio externo.
 */
export function similitudNombre(a: string, b: string): number {
  const na = normalizarNombre(a);
  const nb = normalizarNombre(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  const ba = bigramas(na);
  const bb = bigramas(nb);
  let interseccion = 0;
  let total = 0;
  for (const [par, cuenta] of ba) {
    total += cuenta;
    const otra = bb.get(par);
    if (otra) interseccion += Math.min(cuenta, otra);
  }
  for (const cuenta of bb.values()) total += cuenta;
  return total > 0 ? (2 * interseccion) / total : 0;
}

export function estadoDePuntaje(puntaje: number): EstadoMatchNombre {
  if (puntaje >= UMBRAL_MATCH_TOTAL) return 'total';
  if (puntaje >= UMBRAL_MATCH_PARCIAL) return 'parcial';
  return 'ninguno';
}

/** Mejor candidato por similitud de nombre y su estado. */
export function mejorMatch<T>(
  termino: string,
  candidatos: readonly T[],
  nombreDe: (candidato: T) => string,
): MatchNombre<T> {
  let mejor: T | null = null;
  let mejorPuntaje = 0;
  for (const candidato of candidatos) {
    const puntaje = similitudNombre(termino, nombreDe(candidato));
    if (puntaje > mejorPuntaje) {
      mejorPuntaje = puntaje;
      mejor = candidato;
    }
  }
  return {
    estado: estadoDePuntaje(mejorPuntaje),
    candidato: mejor,
    puntaje: mejorPuntaje,
  };
}
