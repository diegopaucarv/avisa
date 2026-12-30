import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import type { EstadoDato } from './etl.mapeo';

/**
 * Distintivo de estado del dato (`existe`, `existe vacía`, `no existe`,
 * `parcial`, `sin dato`). Reutiliza los tonos de `estadoDestino` y las
 * variables de tema; no inventa un estado cuando todavía no hay conteos.
 */
@Component({
  selector: 'app-etl-estado',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span [class]="'etl-st ' + estado().tono">{{ estado().etiqueta }}</span>
    @if (mostrarDetalle() && estado().detalle) {
      <span class="etl-estado-detalle"> · {{ estado().detalle }}</span>
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 2px;
      min-width: 0;
    }

    .etl-st {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2px 8px;
      border-radius: 10px;
      font-size: 11px;
      font-weight: 700;
      white-space: nowrap;
    }

    .etl-st.ok {
      background: var(--green-pale);
      color: var(--green);
    }

    .etl-st.warn {
      background: var(--amber-pale);
      color: var(--amber);
    }

    .etl-st.bad {
      background: var(--red-pale);
      color: var(--red);
    }

    .etl-st.nodata {
      border: 1px solid var(--line);
      background: var(--canvas);
      color: var(--muted);
    }

    .etl-estado-detalle {
      color: var(--muted);
      font-size: 11.5px;
      line-height: 1.4;
    }
  `,
})
export class EtlEstadoComponent {
  readonly estado = input.required<EstadoDato>();
  readonly mostrarDetalle = input(true);
}
