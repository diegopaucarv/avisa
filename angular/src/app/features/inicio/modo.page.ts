import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { CapacidadesService } from '../../core/permisos/capacidades.service';
import { agruparEnlaces, enlaceVisible, MODOS, type ModoId } from './navegacion';
import { TarjetaAccesoComponent } from './tarjeta-acceso.component';

/**
 * Vista de aterrizaje de un modo (Entrada, Repositorios, Análisis o Productos).
 *
 * Todos los modos usan el mismo componente y el mismo formato: cabecera con
 * título y descripción, y tarjetas grandes agrupadas por subflujo. El modo se
 * recibe por `data.modo` de la ruta.
 */
@Component({
  selector: 'app-modo',
  imports: [RouterLink, TarjetaAccesoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="view-body modo" aria-labelledby="titulo-modo">
      <header class="modo-head">
        <div>
          <span class="section-eyebrow">Modo</span>
          <h1 id="titulo-modo">{{ modoNav().etiqueta }}</h1>
          <p class="modo-descripcion">{{ modoNav().descripcion }}</p>
        </div>
        <a class="button-secondary" routerLink="/">Volver al inicio</a>
      </header>

      @for (grupo of grupos(); track grupo.etiqueta) {
        <section class="modo-grupo" [attr.aria-labelledby]="'grupo-' + $index">
          <h2 [id]="'grupo-' + $index">{{ grupo.etiqueta }}</h2>
          <div class="modo-grid">
            @for (enlace of grupo.enlaces; track enlace.ruta) {
              <app-tarjeta-acceso [acceso]="enlace" />
            }
          </div>
        </section>
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
    }

    .view-body {
      display: flex;
      flex-direction: column;
      gap: 20px;
      width: 100%;
      max-width: 1420px;
      margin: 0 auto;
      padding: 27px 34px 50px;
      box-sizing: border-box;
    }

    .modo-head {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 16px;
      flex-wrap: wrap;
    }

    .modo-head h1 {
      margin: 4px 0 6px;
      font: 700 26px/1.15 var(--font-display);
      letter-spacing: -0.4px;
    }

    .modo-descripcion {
      margin: 0;
      max-width: 720px;
      color: var(--muted);
      font-size: 14px;
      line-height: 1.55;
    }

    .modo-grupo {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .modo-grupo h2 {
      margin: 0;
      color: var(--muted);
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.8px;
      text-transform: uppercase;
    }

    .modo-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 14px;
    }

    @media (max-width: 720px) {
      .view-body {
        padding: 18px 16px 40px;
      }
    }
  `,
})
export class ModoPage {
  private readonly capacidades = inject(CapacidadesService);

  readonly modo = input.required<ModoId>();

  readonly modoNav = computed(() => MODOS.find((modo) => modo.id === this.modo()) ?? MODOS[0]);

  readonly grupos = computed(() => {
    const visibles = this.modoNav().enlaces.filter((enlace) =>
      enlaceVisible(enlace, this.capacidades),
    );
    return agruparEnlaces(visibles);
  });
}
