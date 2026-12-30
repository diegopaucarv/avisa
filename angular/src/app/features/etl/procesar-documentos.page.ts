import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import { urlApi } from '../../core/config/entorno';
import { consulta } from '../../core/http/consulta';
import { CapacidadesService } from '../../core/permisos/capacidades.service';
import { IconoComponent } from '../../shared/ui/icono.component';
import { TarjetaAccesoComponent } from '../inicio/tarjeta-acceso.component';
import type { AccesoNav } from '../inicio/navegacion';
import { EtlEstadoComponent } from './etl-estado.component';
import { EtlInventarioComponent } from './etl-inventario.component';
import {
  DESTINOS,
  aResumen,
  conteosPorClave,
  estadoDestino,
  rutaProcesar,
  type EstadoDato,
  type FilaDestino,
  type TokenDestino,
} from './etl.mapeo';
import { metaDeClave } from './etl.procesar';

const SIN_DATO: EstadoDato = { tono: 'nodata', etiqueta: 'sin dato', detalle: null };

/**
 * Aterrizaje de «Procesar documentos» (`/entrada/procesar`).
 *
 * Es un launcher de acciones, no un listado paginado: una tarjeta por cada
 * punto de `DESTINOS` y, debajo, el inventario compartido «Dónde aplica en
 * AVISA». Los conteos salen de `/api/v1/etl/resumen`; mientras no llegan, el
 * estado se declara «sin dato» en vez de inventar un número.
 */
@Component({
  selector: 'app-procesar-documentos-page',
  imports: [
    RouterLink,
    IconoComponent,
    TarjetaAccesoComponent,
    EtlEstadoComponent,
    EtlInventarioComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="view-body" aria-labelledby="titulo-procesar">
      <header class="view-head">
        <div>
          <h1 id="titulo-procesar">Procesar documentos</h1>
          <p class="view-subtitle">
            Elija el tipo de documento o texto que quiere procesar. Cada tarjeta muestra el destino
            real y el estado de sus tablas; el motor de extracción todavía no está conectado.
          </p>
        </div>
        <div class="view-actions">
          @if (esAdmin()) {
            <a class="button-secondary" routerLink="/administracion/etl">
              <app-icono nombre="ajustes" [tamano]="14" />
              Configuración ETL
            </a>
          }
        </div>
      </header>

      @if (estadoResumen() === 'error') {
        <p class="form-error" role="alert">{{ errorResumen()?.message }}</p>
      }

      <div class="procesar-grid">
        @for (item of tarjetas(); track item.fila.clave) {
          <article class="procesar-card">
            <app-tarjeta-acceso [acceso]="item.acceso" />
            <div class="procesar-card-meta">
              <p class="procesar-destino">
                @for (token of item.fila.destino; track $index) {
                  @if (esCodigo(token)) {
                    <code>{{ token.valor }}</code>
                  } @else {
                    {{ token.valor }}
                  }
                }
              </p>
              <app-etl-estado [estado]="item.estado" />
            </div>
          </article>
        }
      </div>

      <section class="surface procesar-inventario" aria-labelledby="titulo-inventario">
        <div class="procesar-inventario-head">
          <div>
            <h2 id="titulo-inventario">Dónde aplica en AVISA</h2>
            <p>
              Los diez puntos donde hoy entra un texto largo y debería salir una o varias filas. La
              última columna se calcula con los conteos reales de la base.
            </p>
          </div>
        </div>
        <app-etl-inventario [conteos]="conteos()" [cargando]="cargando()" />
      </section>
    </section>
  `,
  styles: `
    :host {
      display: block;
    }

    .procesar-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
      gap: 14px;
    }

    .procesar-card {
      display: flex;
      flex-direction: column;
      gap: 8px;
      min-width: 0;
    }

    .procesar-card app-tarjeta-acceso {
      flex: 1;
    }

    .procesar-card-meta {
      display: flex;
      flex-direction: column;
      gap: 6px;
      padding: 0 4px;
    }

    .procesar-destino {
      margin: 0;
      color: var(--muted);
      font-size: 11.5px;
      line-height: 1.5;
      overflow-wrap: anywhere;
    }

    .procesar-destino code {
      padding: 1px 4px;
      border-radius: 4px;
      background: var(--canvas);
      color: var(--ink-2);
      font:
        500 11px ui-monospace,
        SFMono-Regular,
        Menlo,
        monospace;
      overflow-wrap: anywhere;
    }

    .procesar-inventario {
      display: flex;
      flex-direction: column;
      gap: 12px;
      padding: 16px 18px 18px;
    }

    .procesar-inventario-head h2 {
      margin: 0;
      color: var(--ink);
      font: 700 14.5px var(--font-display);
      letter-spacing: -0.15px;
    }

    .procesar-inventario-head p {
      max-width: 720px;
      margin: 5px 0 0;
      color: var(--muted);
      font-size: 12.5px;
      line-height: 1.55;
    }

    .view-actions a.button-secondary {
      text-decoration: none;
    }

    @media (max-width: 720px) {
      .procesar-grid {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class ProcesarDocumentosPage {
  private readonly capacidades = inject(CapacidadesService);

  readonly esAdmin = this.capacidades.esAdmin;

  private readonly resumenConsulta = consulta({
    fuente: () => urlApi('/v1/etl/resumen'),
    esquema: (bruto) => aResumen(bruto),
  });

  readonly estadoResumen = this.resumenConsulta.estado;
  readonly errorResumen = this.resumenConsulta.error;

  readonly conteos = computed(() => conteosPorClave(this.resumenConsulta.valor()));

  readonly cargando = computed(() => {
    const estado = this.estadoResumen();
    return estado === 'cargando' || estado === 'inactivo';
  });

  readonly tarjetas = computed(() =>
    DESTINOS.map((fila) => ({
      fila,
      acceso: this.accesoDe(fila),
      estado: this.estadoDe(fila),
    })),
  );

  private accesoDe(fila: FilaDestino): AccesoNav {
    const meta = metaDeClave(fila.clave);
    return {
      etiqueta: fila.entrada,
      ruta: rutaProcesar(fila.clave),
      icono: meta?.icono ?? 'documentos',
      descripcion: fila.produce,
      tipo: 'procesar',
    };
  }

  private estadoDe(fila: FilaDestino): EstadoDato {
    if (this.cargando()) return SIN_DATO;
    return estadoDestino(fila, this.conteos());
  }

  esCodigo(token: TokenDestino): boolean {
    return token.tipo === 'codigo';
  }
}
