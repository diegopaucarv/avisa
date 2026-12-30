import { signal, type WritableSignal } from '@angular/core';

/** Duración del resaltado; debe coincidir con la animación `.item-nuevo` de global.css. */
export const DURACION_RECIEN_CREADO_MS = 900;

export type SenalRecienCreado = {
  readonly recienCreado: WritableSignal<boolean>;
  /** Marca el primer elemento del listado para que entre con animación. */
  marcar: () => void;
  /** Apaga el resaltado (al destruir o al recargar sin creación). */
  limpiar: () => void;
};

/**
 * Señal de «elemento recién creado».
 *
 * La vista aplica `[class.item-nuevo]="recienCreado() && $first"` al primer
 * elemento de la lista. Como el listado se ordena por última modificación, el
 * elemento recién creado queda primero y entra con la animación suave.
 */
export function crearSenalRecienCreado(): SenalRecienCreado {
  const recienCreado = signal(false);
  let temporizador: ReturnType<typeof setTimeout> | null = null;

  const limpiar = () => {
    if (temporizador !== null) clearTimeout(temporizador);
    temporizador = null;
    recienCreado.set(false);
  };

  const marcar = () => {
    if (temporizador !== null) clearTimeout(temporizador);
    recienCreado.set(true);
    temporizador = setTimeout(() => {
      temporizador = null;
      recienCreado.set(false);
    }, DURACION_RECIEN_CREADO_MS);
  };

  return { recienCreado, marcar, limpiar };
}
