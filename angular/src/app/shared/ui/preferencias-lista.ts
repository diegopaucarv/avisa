import { computed, inject, type Signal } from '@angular/core';

import { PreferenciasService } from '../../core/http/preferencias.service';

/**
 * Preferencias por usuario de una lista: orden y modo de presentación.
 *
 * Se guardan en `core.usuario_preferencia` con las claves `orden<Entidad>` y
 * `vista<Entidad>` (p. ej. `ordenCasos`, `vistaCasos`). El guardado es
 * optimista e idempotente: `PATCH /api/v1/preferences` hace `upsert` por
 * `(usuario_id, clave)`.
 */
export type PreferenciasLista = {
  /** `sort` guardado (`''` = última modificación; `titulo:asc` = alfabético). */
  readonly orden: Signal<string | null>;
  /** Modo de presentación guardado (`tarjetas`, `tabla`, `arbol`, …). */
  readonly vista: Signal<string | null>;
  guardarOrden: (valor: string) => void;
  guardarVista: (valor: string) => void;
};

/** Crea las señales de preferencias de una lista. Llamar en contexto de inyección. */
export function usarPreferenciasLista(entidad: string): PreferenciasLista {
  const preferencias = inject(PreferenciasService);
  return {
    orden: computed(() => preferencias.ordenLista(entidad)),
    vista: computed(() => preferencias.vistaLista(entidad)),
    guardarOrden: (valor) => void preferencias.fijarOrdenLista(entidad, valor),
    guardarVista: (valor) => void preferencias.fijarVistaLista(entidad, valor),
  };
}

/**
 * Resuelve el valor efectivo de una lista: URL explícita > preferencia > defecto.
 *
 * La URL manda cuando trae un valor no vacío; así un enlace compartido
 * reproduce la vista. Si la URL no lo trae, se aplica lo guardado en la cuenta.
 */
export function resolverLista(
  url: string | null | undefined,
  preferencia: string | null | undefined,
  defecto: string,
): string {
  if (url !== null && url !== undefined && url !== '') return url;
  if (preferencia !== null && preferencia !== undefined && preferencia !== '') return preferencia;
  return defecto;
}

/** Igual que `resolverLista`, pero sólo acepta valores de `permitidas`. */
export function resolverVista<T extends string>(
  url: string | null | undefined,
  preferencia: string | null | undefined,
  permitidas: readonly T[],
  defecto: T,
): T {
  const candidato = resolverLista(url, preferencia, defecto);
  return (permitidas as readonly string[]).includes(candidato) ? (candidato as T) : defecto;
}
