import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

/** Opción del selector de orden de un listado. */
export type OpcionOrdenListado = {
  valor: string;
  etiqueta: string;
};

/** Orden por defecto de los listados: última modificación primero. */
export const ORDEN_RECIENTE = 'recent';
/** Última modificación primero (fecha descendente). */
export const ORDEN_RECIENTE_ASC = 'recent_asc';
/** Orden alfabético ascendente: cada pantalla lo traduce a `columna:asc`. */
export const ORDEN_ALFABETICO = 'alfabetico';
/** Orden alfabético descendente: cada pantalla lo traduce a `columna:desc`. */
export const ORDEN_ALFABETICO_DESC = 'alfabetico_desc';

/** Opciones estándar de todos los listados principales. */
export const OPCIONES_ORDEN_LISTADO: readonly OpcionOrdenListado[] = [
  { valor: ORDEN_RECIENTE, etiqueta: 'Más recientes' },
  { valor: ORDEN_RECIENTE_ASC, etiqueta: 'Más antiguos' },
  { valor: ORDEN_ALFABETICO, etiqueta: 'Alfabético (A-Z)' },
  { valor: ORDEN_ALFABETICO_DESC, etiqueta: 'Alfabético (Z-A)' },
];

/**
 * Traduce la opción elegida al `sort` que entiende la API.
 *
 * `recent` viaja vacío: el servidor ordena por última modificación cuando no
 * recibe `sort`. `recent_asc` envía `reciente:asc` (cada repositorio expone la
 * columna de fecha como `reciente`). El alfabético usa `columna:asc|desc`.
 */
export function sortDeOrdenListado(valor: string, columnaAlfabetica: string): string {
  switch (valor) {
    case ORDEN_RECIENTE_ASC:
      return 'reciente:asc';
    case ORDEN_ALFABETICO:
      return `${columnaAlfabetica}:asc`;
    case ORDEN_ALFABETICO_DESC:
      return `${columnaAlfabetica}:desc`;
    default:
      return '';
  }
}

/** Inversa de `sortDeOrdenListado`: deduce la opción a partir del `sort`. */
export function ordenListadoDeSort(sort: string, columnaAlfabetica: string): string {
  if (sort === 'reciente:asc') return ORDEN_RECIENTE_ASC;
  if (sort === `${columnaAlfabetica}:asc`) return ORDEN_ALFABETICO;
  if (sort === `${columnaAlfabetica}:desc`) return ORDEN_ALFABETICO_DESC;
  return ORDEN_RECIENTE;
}

/**
 * Selector de orden reutilizable para los listados principales.
 *
 * Se coloca en la barra de herramientas, fuera de «Búsqueda avanzada»: el orden
 * no es un filtro. Emite el valor elegido; la pantalla lo traduce con
 * `sortDeOrdenListado`.
 */
@Component({
  selector: 'app-orden-listado',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <label class="select-filter">
      {{ etiqueta() }}
      <select [attr.aria-label]="etiqueta()" [value]="valor()" (change)="cambiar($event)">
        @for (opcion of opciones(); track opcion.valor) {
          <option [value]="opcion.valor" [selected]="opcion.valor === valor()">
            {{ opcion.etiqueta }}
          </option>
        }
      </select>
    </label>
  `,
})
export class OrdenListadoComponent {
  readonly etiqueta = input('Ordenar por');
  readonly valor = input(ORDEN_RECIENTE);
  readonly opciones = input<readonly OpcionOrdenListado[]>(OPCIONES_ORDEN_LISTADO);
  readonly cambio = output<string>();

  cambiar(evento: Event): void {
    const select = evento.target as HTMLSelectElement | null;
    if (select) this.cambio.emit(select.value);
  }
}
