import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { IconoComponent } from './icono.component';
import { ENTIDAD_VINCULO, type TipoEntidadVinculo } from './vinculo-entidad.component';

/** Opción mínima que devuelve el buscador de entidades. */
export type OpcionEntidadVinculo = {
  id: string;
  codigo?: string | null;
  titulo?: string | null;
  etiqueta?: string | null;
};

/**
 * Buscador unificado de entidades para vincular desde un modal.
 *
 * Reemplaza las barras de búsqueda ad-hoc de cada modal: mismo campo, mismos
 * resultados, mismo icono de entidad y mismo comportamiento de selección.
 */
@Component({
  selector: 'app-buscador-entidad',
  imports: [IconoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="buscador-entidad">
      <label class="form-label">{{ etiquetaVisible() }}</label>
      <div class="buscador-entidad-campo">
        <app-icono nombre="buscar" [tamano]="14" />
        <input
          type="search"
          autocomplete="off"
          [placeholder]="placeholder()"
          [attr.aria-label]="etiquetaVisible()"
          (input)="alEscribir($event)"
        />
      </div>
      @if (cargando()) {
        <p class="form-hint" role="status">Buscando…</p>
      }
      @if (error(); as mensaje) {
        <p class="form-error" role="alert">{{ mensaje }}</p>
      }
      @if (resultados().length > 0) {
        <ul class="buscador-entidad-resultados">
          @for (item of resultados(); track item.id) {
            <li>
              <button type="button" (click)="elegir.emit(item)">
                <span class="buscador-entidad-icono">
                  <app-icono [nombre]="icono()" [tamano]="14" />
                </span>
                <span class="buscador-entidad-texto">
                  @if (item.codigo) {
                    <strong>{{ item.codigo }}</strong>
                  }
                  <span>{{ item.titulo || item.etiqueta || item.id }}</span>
                </span>
              </button>
            </li>
          }
        </ul>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .buscador-entidad {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .buscador-entidad-campo {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 0 10px;
      border: 1px solid var(--line);
      border-radius: 8px;
      background: var(--paper);
      color: var(--muted);
    }

    .buscador-entidad-campo input {
      flex: 1;
      min-width: 0;
      padding: 8px 0;
      border: 0;
      background: transparent;
      color: var(--ink);
      font: inherit;
      outline: none;
    }

    .buscador-entidad-resultados {
      display: flex;
      flex-direction: column;
      gap: 2px;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .buscador-entidad-resultados button {
      display: flex;
      align-items: center;
      gap: 8px;
      width: 100%;
      padding: 6px 8px;
      border: 0;
      border-radius: 6px;
      background: transparent;
      color: var(--ink);
      cursor: pointer;
      font: inherit;
      text-align: left;
    }

    .buscador-entidad-resultados button:hover,
    .buscador-entidad-resultados button:focus-visible {
      background: var(--blue-pale);
    }

    .buscador-entidad-icono {
      display: inline-grid;
      place-items: center;
      width: 22px;
      height: 22px;
      flex: none;
      border-radius: 6px;
      background: var(--blue-pale);
      color: var(--blue);
    }

    .buscador-entidad-texto {
      display: inline-flex;
      flex-direction: column;
      min-width: 0;
      line-height: 1.2;
    }

    .buscador-entidad-texto strong {
      font-size: 12.5px;
    }

    .buscador-entidad-texto span {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      color: var(--muted);
      font-size: 12px;
    }
  `,
})
export class BuscadorEntidadComponent {
  readonly tipo = input.required<TipoEntidadVinculo>();
  readonly etiqueta = input('');
  readonly placeholder = input('Buscar…');
  readonly resultados = input<readonly OpcionEntidadVinculo[]>([]);
  readonly cargando = input(false);
  readonly error = input<string | null>(null);

  readonly buscar = output<string>();
  readonly elegir = output<OpcionEntidadVinculo>();

  readonly meta = computed(() => ENTIDAD_VINCULO[this.tipo()]);
  readonly icono = computed(() => this.meta().icono);
  readonly etiquetaVisible = computed(() => this.etiqueta() || this.meta().etiqueta);

  alEscribir(evento: Event): void {
    this.buscar.emit((evento.target as HTMLInputElement).value);
  }
}
