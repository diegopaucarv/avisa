import { Injectable, signal } from '@angular/core';

import type { TipoBusqueda } from '../../features/busqueda/busqueda.mapeo';

/**
 * Filtro activo de la barra de búsqueda global.
 *
 * `tipo` acota los resultados de `GET /api/v1/search` al tipo de entidad; si es
 * `null` la búsqueda sigue siendo transversal. `rutaCrear` y `queryParams` son
 * el destino de creación cuando el usuario pulsa Enter sin una coincidencia
 * exacta (el flujo «buscar o crear»).
 */
export type FiltroBuscador = {
  tipo: TipoBusqueda | null;
  etiqueta: string;
  emoji: string;
  rutaCrear?: string;
  queryParams?: Record<string, string | number | boolean>;
};

/**
 * Estado compartido de la barra de búsqueda global.
 *
 * Permite que cualquier acción («Nuevo» del shell, tarjetas «Buscar o crear»)
 * lleve al buscador de la vista actual sin navegar: fija el filtro y pide el
 * foco. Si la vista no tiene buscador montado, `activar` devuelve `false` y el
 * llamador conserva su navegación de siempre.
 */
@Injectable({ providedIn: 'root' })
export class BuscadorGlobalService {
  private readonly _filtro = signal<FiltroBuscador | null>(null);
  readonly filtro = this._filtro.asReadonly();

  private readonly _foco = signal(0);
  readonly foco = this._foco.asReadonly();

  private montados = 0;

  /** Registra un buscador montado; devuelve la función para desregistrarlo. */
  registrar(): () => void {
    this.montados += 1;
    return () => {
      this.montados = Math.max(0, this.montados - 1);
    };
  }

  /** `true` si la vista actual tiene una barra de búsqueda global montada. */
  hayBuscador(): boolean {
    return this.montados > 0;
  }

  /**
   * Activa el buscador con un filtro y pide el foco. Devuelve `false` si no hay
   * buscador en la vista actual.
   */
  activar(filtro: FiltroBuscador): boolean {
    if (this.montados === 0) return false;
    this._filtro.set(filtro);
    this._foco.update((n) => n + 1);
    return true;
  }

  /** Quita el filtro activo y vuelve a la búsqueda transversal. */
  limpiar(): void {
    this._filtro.set(null);
  }
}
