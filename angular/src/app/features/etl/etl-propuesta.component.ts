import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { EtlBannerComponent } from './etl-banner.component';
import { formatearNumero, type ConteoIndexado } from './etl.mapeo';
import {
  filaDestino,
  type PuntoProcesar,
  type PropuestaEtl,
} from './etl.procesar';

/**
 * Bloque «2 · Propuesta».
 *
 * No hay motor conectado: la lista llega vacía y los botones de agregar o
 * aplicar quedan deshabilitados con un `title` que explica el endpoint que
 * falta. El destino declarado se muestra con sus conteos reales para que la
 * persona vea dónde caería lo aceptado.
 */
@Component({
  selector: 'app-etl-propuesta',
  imports: [EtlBannerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="etl-bloque">
      <header class="etl-bloque-head">
        <h2 class="etl-bloque-titulo">2 · Propuesta</h2>
        <span class="etl-tag">{{ titulo() }}</span>
      </header>

      <app-etl-banner
        tono="warn"
        titulo="Sin motor"
        texto="No hay endpoint de análisis conectado: no se generan propuestas."
      />

      @if (propuestas().length === 0) {
        <p class="etl-empty">
          El motor de extracción no está conectado. Cuando exista
          <code>POST /api/v1/etl/propuestas</code>, aquí se revisarían las propuestas antes de
          aplicarlas.
        </p>
      } @else {
        <ul class="etl-propuestas">
          @for (propuesta of propuestas(); track propuesta.id) {
            <li class="etl-propuesta">
              <div class="etl-propuesta-copy">
                <strong>{{ propuesta.campo }}</strong>
                <span>{{ propuesta.valor }}</span>
              </div>
              <div class="etl-acciones">
                <button
                  type="button"
                  class="button-secondary"
                  (click)="aceptar.emit(propuesta)"
                >
                  Aceptar
                </button>
                <button
                  type="button"
                  class="button-secondary"
                  (click)="editar.emit(propuesta)"
                >
                  Editar
                </button>
                <button
                  type="button"
                  class="button-secondary"
                  (click)="descartar.emit(propuesta)"
                >
                  Descartar
                </button>
              </div>
            </li>
          }
        </ul>
      }

      <div class="etl-destino-declarado">
        <h3 class="etl-subtitle">Destino declarado</h3>
        @if (fila(); as fila) {
          <p class="etl-destino-campos">
            @for (token of fila.destino; track $index) {
              @if (token.tipo === 'codigo') {
                <code>{{ token.valor }}</code>
              } @else {
                {{ token.valor }}
              }
            }
          </p>
          <ul class="etl-tablas-destino">
            @for (tabla of tablas(); track tabla.clave) {
              <li>
                <code>{{ tabla.clave }}</code>
                <span class="etl-nodato">{{ textoFilas(tabla.filas) }}</span>
              </li>
            }
          </ul>
        } @else {
          <p class="etl-empty">Punto desconocido.</p>
        }
      </div>

      <div class="etl-acciones">
        <button
          type="button"
          class="button-primary"
          disabled
          title="Falta el endpoint de análisis: no hay motor de extracción conectado."
        >
          Agregar propuesta a mano
        </button>
        <button
          type="button"
          class="button-secondary"
          disabled
          title="Falta el endpoint de aplicación: no hay POST /api/v1/etl/aplicar."
        >
          Aplicar aceptadas
        </button>
      </div>
    </section>
  `,
  styles: `
    :host {
      display: block;
    }

    .etl-bloque {
      display: flex;
      flex-direction: column;
      gap: 10px;
      padding: 16px 18px 18px;
      border: 1px solid var(--line);
      border-radius: 8px;
      background: var(--paper);
    }

    .etl-bloque-head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }

    .etl-bloque-titulo {
      margin: 0;
      color: var(--ink);
      font: 700 14.5px var(--font-display);
      letter-spacing: -0.15px;
    }

    .etl-tag {
      display: inline-flex;
      align-items: center;
      padding: 2px 8px;
      border: 1px solid var(--line);
      border-radius: 11px;
      background: var(--canvas);
      color: var(--ink-2);
      font-size: 11px;
      font-weight: 600;
      white-space: nowrap;
    }

    .etl-empty {
      margin: 0;
      padding: 18px 14px;
      border: 1px dashed var(--line);
      border-radius: 7px;
      background: var(--canvas);
      color: var(--muted);
      font-size: 12.5px;
      line-height: 1.6;
      text-align: center;
    }

    .etl-empty code,
    .etl-destino-campos code,
    .etl-tablas-destino code {
      padding: 1px 4px;
      border-radius: 4px;
      background: var(--canvas);
      color: var(--ink-2);
      font:
        500 11.5px ui-monospace,
        SFMono-Regular,
        Menlo,
        monospace;
      overflow-wrap: anywhere;
    }

    .etl-propuestas {
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .etl-propuesta {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      justify-content: space-between;
      gap: 8px;
      padding: 10px 12px;
      border: 1px solid var(--line);
      border-radius: 7px;
      background: var(--canvas);
    }

    .etl-propuesta-copy {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
      color: var(--ink-2);
      font-size: 12.5px;
      line-height: 1.5;
    }

    .etl-propuesta-copy strong {
      color: var(--ink);
    }

    .etl-destino-declarado {
      padding-top: 10px;
      border-top: 1px solid var(--line);
    }

    .etl-subtitle {
      margin: 0 0 8px;
      color: var(--ink);
      font: 700 12.5px var(--font-sans);
    }

    .etl-destino-campos {
      margin: 0 0 8px;
      color: var(--ink-2);
      font-size: 12.5px;
      line-height: 1.6;
      overflow-wrap: anywhere;
    }

    .etl-tablas-destino {
      display: flex;
      flex-direction: column;
      gap: 4px;
      margin: 0;
      padding: 0;
      list-style: none;
      font-size: 12px;
      line-height: 1.5;
    }

    .etl-tablas-destino li {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: 8px;
    }

    .etl-nodato {
      color: var(--muted);
    }

    .etl-acciones {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }

    .etl-acciones .button-primary:disabled,
    .etl-acciones .button-secondary:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }
  `,
})
export class EtlPropuestaComponent {
  readonly punto = input.required<PuntoProcesar>();
  readonly propuestas = input<readonly PropuestaEtl[]>([]);
  readonly conteos = input<Map<string, ConteoIndexado>>(new Map());
  readonly cargando = input(false);

  readonly aceptar = output<PropuestaEtl>();
  readonly editar = output<PropuestaEtl>();
  readonly descartar = output<PropuestaEtl>();
  readonly aplicar = output<void>();

  readonly fila = computed(() => filaDestino(this.punto()));

  readonly titulo = computed(() => {
    const total = this.propuestas().length;
    return total === 1 ? '1 propuesta' : `${total} propuestas`;
  });

  readonly tablas = computed(() => {
    const fila = this.fila();
    if (!fila) return [];
    return fila.claves.map((clave) => ({
      clave,
      filas: this.cargando() ? null : (this.conteos().get(clave)?.filas ?? null),
    }));
  });

  readonly formatearNumero = formatearNumero;

  textoFilas(filas: number | null): string {
    if (filas === null) return this.cargando() ? '—' : 'no existe';
    return `${formatearNumero(filas)} filas`;
  }
}
