import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { IconoComponent } from '../../shared/ui/icono.component';
import {
  CeldaTablaDirectiva,
  TablaComponent,
  type ColumnaTabla,
  type FilaTabla,
} from '../../shared/ui/tabla.component';
import { EtlEstadoComponent } from './etl-estado.component';
import {
  DESTINOS,
  estadoDestino,
  rutaProcesar,
  type ConteoIndexado,
  type EstadoDato,
  type TokenDestino,
} from './etl.mapeo';

const SIN_DATO: EstadoDato = { tono: 'nodata', etiqueta: 'sin dato', detalle: null };

/**
 * Inventario «3 · Dónde aplica en AVISA».
 *
 * Reutiliza `DESTINOS` y `estadoDestino` de `etl.mapeo.ts`: la tabla no tiene
 * datos propios, sólo pinta los conteos reales que recibe. Cada fila enlaza a
 * la vista de procesamiento del punto.
 */
@Component({
  selector: 'app-etl-inventario',
  imports: [RouterLink, IconoComponent, TablaComponent, CeldaTablaDirectiva, EtlEstadoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-tabla
      [columnas]="columnas"
      [filas]="filas()"
      [cargando]="cargando()"
      vacio="Sin puntos de aplicación."
      resumen="Puntos donde entra un texto largo y el destino que produce cada uno."
      claveFila="clave"
      densidad="compacta"
    >
      <ng-template appCeldaTabla="destino" let-fila>
        <span class="etl-destino-celda">
          @for (token of destinoDe(fila); track $index) {
            @if (token.tipo === 'codigo') {
              <code>{{ token.valor }}</code>
            } @else {
              {{ token.valor }}
            }
          }
        </span>
      </ng-template>

      <ng-template appCeldaTabla="estado" let-fila>
        <app-etl-estado [estado]="estadoDe(fila)" />
      </ng-template>

      <ng-template appCeldaTabla="accion" let-fila>
        <a class="button-secondary etl-inventario-accion" [routerLink]="rutaDe(fila)">
          Procesar
          <app-icono nombre="chevron-derecha" [tamano]="13" />
        </a>
      </ng-template>
    </app-tabla>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }

    :host ::ng-deep app-tabla .tabla tbody td {
      white-space: normal;
      vertical-align: top;
      line-height: 1.5;
    }

    .etl-destino-celda code {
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

    .etl-inventario-accion {
      min-height: 28px;
      padding: 0 9px;
      font-size: 11.5px;
      text-decoration: none;
    }
  `,
})
export class EtlInventarioComponent {
  readonly conteos = input<Map<string, ConteoIndexado>>(new Map());
  readonly cargando = input(false);

  readonly columnas: readonly ColumnaTabla[] = [
    { clave: 'entrada', titulo: 'Entrada que el usuario tiene', ancho: '26%' },
    { clave: 'produce', titulo: 'Qué produce', ancho: '20%' },
    { clave: 'destino', titulo: 'Tabla y campos destino' },
    { clave: 'estado', titulo: 'Estado del dato' },
    { clave: 'accion', titulo: 'Acción', ancho: '110px' },
  ];

  readonly filas = computed<FilaTabla[]>(() =>
    DESTINOS.map((fila) => ({
      clave: fila.clave,
      entrada: fila.entrada,
      produce: fila.produce,
      destino: fila.destino,
      estado: this.cargando() ? SIN_DATO : estadoDestino(fila, this.conteos()),
    })),
  );

  destinoDe(fila: FilaTabla): readonly TokenDestino[] {
    const valor = fila['destino'];
    return Array.isArray(valor) ? (valor as readonly TokenDestino[]) : [];
  }

  estadoDe(fila: FilaTabla): EstadoDato {
    const valor = fila['estado'];
    return valor && typeof valor === 'object' ? (valor as EstadoDato) : SIN_DATO;
  }

  rutaDe(fila: FilaTabla): string {
    const valor = fila['clave'];
    return rutaProcesar(typeof valor === 'string' ? valor : '');
  }
}
