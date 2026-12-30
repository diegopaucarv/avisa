import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import {
  CeldaTablaDirectiva,
  TablaComponent,
  type ColumnaTabla,
  type FilaTabla,
} from '../../shared/ui/tabla.component';
import { EtlEstadoComponent } from './etl-estado.component';
import {
  estadoDestino,
  formatearNumero,
  type ConteoIndexado,
  type EstadoDato,
} from './etl.mapeo';
import { filaDestino, type PuntoProcesar } from './etl.procesar';

const SIN_DATO: EstadoDato = { tono: 'nodata', etiqueta: 'sin dato', detalle: null };

/**
 * Bloque «3 · Destino»: tabla y campos donde caería el resultado, con el
 * conteo real de cada tabla y el estado calculado por `estadoDestino`.
 */
@Component({
  selector: 'app-etl-destino',
  imports: [TablaComponent, CeldaTablaDirectiva, EtlEstadoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="etl-bloque">
      <header class="etl-bloque-head">
        <h2 class="etl-bloque-titulo">3 · Destino</h2>
        <app-etl-estado [estado]="estado()" />
      </header>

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

        <app-tabla
          [columnas]="columnas"
          [filas]="tablas()"
          [cargando]="cargando()"
          vacio="Sin tablas declaradas para este destino."
          resumen="Tablas destino y filas reales en la base."
          claveFila="tabla"
          densidad="compacta"
        >
          <ng-template appCeldaTabla="tabla" let-fila>
            <code>{{ tablaDe(fila) }}</code>
          </ng-template>

          <ng-template appCeldaTabla="filas" let-fila>
            <span [class.etl-nodato]="!tieneFilas(fila)">{{ textoFilas(fila) }}</span>
          </ng-template>
        </app-tabla>
      } @else {
        <p class="etl-empty">Punto desconocido.</p>
      }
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

    .etl-destino-campos {
      margin: 0;
      color: var(--ink-2);
      font-size: 12.5px;
      line-height: 1.6;
      overflow-wrap: anywhere;
    }

    .etl-destino-campos code,
    :host ::ng-deep app-tabla .tabla tbody td code {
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

    .etl-nodato {
      color: var(--muted);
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
  `,
})
export class EtlDestinoComponent {
  readonly punto = input.required<PuntoProcesar>();
  readonly conteos = input<Map<string, ConteoIndexado>>(new Map());
  readonly cargando = input(false);

  readonly columnas: readonly ColumnaTabla[] = [
    { clave: 'tabla', titulo: 'Tabla', ancho: '70%' },
    { clave: 'filas', titulo: 'Filas', alineacion: 'derecha' },
  ];

  readonly fila = computed(() => filaDestino(this.punto()));

  readonly estado = computed<EstadoDato>(() => {
    const fila = this.fila();
    if (!fila || this.cargando()) return SIN_DATO;
    return estadoDestino(fila, this.conteos());
  });

  readonly tablas = computed<FilaTabla[]>(() => {
    const fila = this.fila();
    if (!fila) return [];
    return fila.claves.map((clave) => ({
      tabla: clave,
      filas: this.cargando() ? null : (this.conteos().get(clave)?.filas ?? null),
    }));
  });

  readonly formatearNumero = formatearNumero;

  tablaDe(fila: FilaTabla): string {
    const valor = fila['tabla'];
    return typeof valor === 'string' ? valor : '';
  }

  tieneFilas(fila: FilaTabla): boolean {
    return typeof fila['filas'] === 'number';
  }

  textoFilas(fila: FilaTabla): string {
    const valor = fila['filas'];
    if (typeof valor === 'number') return formatearNumero(valor);
    return this.cargando() ? '—' : 'no existe';
  }
}
