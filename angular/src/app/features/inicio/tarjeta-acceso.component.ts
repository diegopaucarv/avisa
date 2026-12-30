import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { IconoComponent } from '../../shared/ui/icono.component';
import type { AccesoNav } from './navegacion';

/**
 * Tarjeta grande de acceso. Es el mismo componente para los modos del
 * launcher, las tarjetas de cada vista de aterrizaje y los accesos
 * transversales: así todos los botones principales se comportan igual.
 */
@Component({
  selector: 'app-tarjeta-acceso',
  imports: [RouterLink, IconoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a
      class="acceso-card"
      [class.destacada]="destacada()"
      [routerLink]="acceso().ruta"
      [attr.aria-label]="'Abrir ' + acceso().etiqueta"
    >
      <span class="acceso-icono">
        <app-icono [nombre]="acceso().icono" [tamano]="destacada() ? 26 : 22" />
      </span>
      <span class="acceso-copy">
        <strong>{{ acceso().etiqueta }}</strong>
        @if (acceso().descripcion) {
          <span>{{ acceso().descripcion }}</span>
        }
      </span>
      <span class="acceso-boton">
        Abrir
        <app-icono nombre="chevron-derecha" [tamano]="13" />
      </span>
    </a>
  `,
  styles: `
    :host {
      display: block;
    }

    .acceso-card {
      display: flex;
      flex-direction: column;
      gap: 10px;
      height: 100%;
      min-height: 168px;
      padding: 18px 16px;
      border: 1px solid var(--line);
      border-radius: 10px;
      background: #fff;
      color: inherit;
      text-decoration: none;
      transition:
        border-color 0.15s ease,
        box-shadow 0.15s ease,
        transform 0.15s ease;
    }

    .acceso-card:hover,
    .acceso-card:focus-visible {
      border-color: var(--blue);
      box-shadow: 0 8px 22px rgba(35, 56, 77, 0.1);
      transform: translateY(-1px);
      outline: none;
    }

    .acceso-card.destacada {
      min-height: 200px;
      padding: 22px 20px;
    }

    .acceso-icono {
      width: 42px;
      height: 42px;
      display: grid;
      place-items: center;
      border-radius: 10px;
      background: var(--blue-pale);
      color: var(--blue);
    }

    .acceso-card.destacada .acceso-icono {
      width: 52px;
      height: 52px;
      border-radius: 12px;
    }

    .acceso-copy {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .acceso-copy strong {
      color: #1c2a38;
      font: 700 16px/1.25 var(--font-display);
    }

    .acceso-card.destacada .acceso-copy strong {
      font-size: 19px;
    }

    .acceso-copy span {
      color: #7b8896;
      font-size: 13px;
      line-height: 1.5;
    }

    .acceso-boton {
      margin-top: auto;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      color: var(--blue-dark);
      font-size: 13px;
      font-weight: 700;
    }
  `,
})
export class TarjetaAccesoComponent {
  readonly acceso = input.required<AccesoNav>();
  readonly destacada = input(false);
}
