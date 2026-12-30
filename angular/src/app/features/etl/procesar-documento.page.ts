import { ChangeDetectionStrategy, Component, computed, effect, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';

import { urlApi } from '../../core/config/entorno';
import { consulta } from '../../core/http/consulta';
import { CapacidadesService } from '../../core/permisos/capacidades.service';
import { IconoComponent } from '../../shared/ui/icono.component';
import { EtlBannerComponent } from './etl-banner.component';
import { EtlDestinoComponent } from './etl-destino.component';
import { EtlEstadoComponent } from './etl-estado.component';
import { EtlProcesarFormComponent } from './etl-procesar-form.component';
import { EtlPropuestaComponent } from './etl-propuesta.component';
import {
  DESTINOS,
  aResumen,
  conteosPorClave,
  estadoDestino,
  type EstadoDato,
} from './etl.mapeo';
import { esPuntoProcesar, metaPunto, type PuntoProcesar } from './etl.procesar';

const SIN_DATO: EstadoDato = { tono: 'nodata', etiqueta: 'sin dato', detalle: null };

/**
 * Vista de procesamiento de un punto (`/entrada/procesar/:punto`).
 *
 * Valida el punto contra los diez del inventario; si no existe, redirige al
 * aterrizaje. Muestra el formulario de entrada, la propuesta (vacía, sin motor)
 * y el destino con los conteos reales de `/api/v1/etl/resumen`. Las notas «Lo
 * que falta» son específicas del punto y declaran el endpoint o la tabla
 * ausente.
 */
@Component({
  selector: 'app-procesar-documento-page',
  imports: [
    RouterLink,
    IconoComponent,
    EtlBannerComponent,
    EtlProcesarFormComponent,
    EtlPropuestaComponent,
    EtlDestinoComponent,
    EtlEstadoComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="view-body" aria-labelledby="titulo-procesar-punto">
      @if (punto(); as punto) {
        @if (meta(); as meta) {
          <header class="view-head">
            <div>
              <h1 id="titulo-procesar-punto">{{ meta.titulo }}</h1>
              <p class="view-subtitle">{{ meta.subtitulo }}</p>
              <p class="procesar-estado">
                Estado del destino:
                <app-etl-estado [estado]="estado()" />
              </p>
            </div>
            <div class="view-actions">
              <a class="button-secondary" routerLink="/entrada/procesar">
                <app-icono nombre="chevron-izquierda" [tamano]="14" />
                Volver a Procesar documentos
              </a>
              @if (esAdmin()) {
                <a class="button-secondary" routerLink="/administracion/etl">
                  <app-icono nombre="ajustes" [tamano]="14" />
                  Configuración ETL
                </a>
              }
            </div>
          </header>

          <app-etl-banner
            tono="warn"
            titulo="No hay motor conectado"
            texto="El motor de extracción no está conectado: no hay endpoint que genere propuestas. El formulario y el destino se muestran para preparar la integración; no se simula ningún análisis."
          />

          @if (estadoResumen() === 'error') {
            <p class="form-error" role="alert">{{ errorResumen()?.message }}</p>
          }

          <app-etl-procesar-form [punto]="punto" />
          <app-etl-propuesta [punto]="punto" [conteos]="conteos()" [cargando]="cargando()" />
          <app-etl-destino [punto]="punto" [conteos]="conteos()" [cargando]="cargando()" />

          <section class="surface procesar-falta" aria-labelledby="titulo-falta">
            <h2 id="titulo-falta">Lo que falta</h2>
            <ul class="procesar-notas">
              @for (nota of meta.notas; track $index) {
                <li>{{ nota }}</li>
              }
            </ul>
          </section>
        }
      } @else {
        <p class="form-hint" role="status">Redirigiendo a Procesar documentos…</p>
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
    }

    .procesar-estado {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
      margin: 8px 0 0;
      color: var(--muted);
      font-size: 12px;
    }

    .procesar-falta {
      padding: 16px 18px 18px;
    }

    .procesar-falta h2 {
      margin: 0;
      color: var(--ink);
      font: 700 14.5px var(--font-display);
      letter-spacing: -0.15px;
    }

    .procesar-notas {
      margin: 10px 0 0;
      padding-left: 18px;
      color: var(--ink-2);
      font-size: 12.5px;
      line-height: 1.6;
    }

    .procesar-notas li + li {
      margin-top: 6px;
    }

    .view-actions a.button-secondary {
      text-decoration: none;
    }
  `,
})
export class ProcesarDocumentoPage {
  private readonly ruta = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly capacidades = inject(CapacidadesService);

  readonly esAdmin = this.capacidades.esAdmin;

  private readonly puntoParam = toSignal(
    this.ruta.paramMap.pipe(map((params) => params.get('punto') ?? '')),
    { initialValue: '' },
  );

  readonly punto = computed<PuntoProcesar | null>(() => {
    const valor = this.puntoParam();
    return esPuntoProcesar(valor) ? valor : null;
  });

  readonly meta = computed(() => {
    const punto = this.punto();
    return punto ? metaPunto(punto) : null;
  });

  readonly fila = computed(() => {
    const punto = this.punto();
    return punto ? (DESTINOS.find((item) => item.clave === punto) ?? null) : null;
  });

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

  readonly estado = computed<EstadoDato>(() => {
    const fila = this.fila();
    if (!fila || this.cargando()) return SIN_DATO;
    return estadoDestino(fila, this.conteos());
  });

  constructor() {
    effect(() => {
      const valor = this.puntoParam();
      if (valor && !esPuntoProcesar(valor)) {
        void this.router.navigate(['/entrada/procesar'], { replaceUrl: true });
      }
    });
  }
}
