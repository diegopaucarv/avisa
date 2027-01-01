import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import { ModalPanelComponent } from '../../shared/ui/modal-panel.component';
import type { ResultadoEnlazado } from './busqueda.mapeo';

/**
 * Ficha de un resultado de la búsqueda global (cambio 30).
 *
 * Mismo patrón que `ArchivoPanelComponent` y `DocumentoPanelComponent`: drawer
 * lateral modal (`role="dialog"`, `aria-modal`), se cierra con Escape o con el
 * fondo y devuelve el foco al disparador; Tab y Shift+Tab ciclan dentro.
 *
 * Muestra el territorio que publica `GET /api/v1/search` —región, provincia,
 * distrito y ubigeo— cuando existe, y el destino del registro: la ficha propia
 * de la entidad —alerta, compromiso, documento y actor abren su panel lateral
 * con `?abrir=`; el caso, su ruta de detalle— o, para las demandas sin caso, su
 * listado ya filtrado. Los datos faltantes se pintan «—»; no se completan con
 * suposiciones.
 *
 * No consulta HTTP: recibe la fila ya normalizada y enriquecida por la página.
 */
@Component({
  selector: 'app-busqueda-ficha',
  imports: [RouterLink, ModalPanelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-modal-panel
      variante="drawer"
      [titulo]="fila().titulo"
      [subtitulo]="fila().subtitulo || ''"
      [codigo]="fila().codigo ?? 'Sin código'"
      etiquetaCerrar="Cerrar la ficha del resultado"
      (cerrar)="cerrar.emit()"
    >
      <ng-container ngProjectAs="[modal-cabecera]">
        <div class="panel-badges">
          <span class="status-badge panel-entidad">{{ fila().etiquetaTipo }}</span>
          <span class="status-badge" [class.panel-ficha]="fila().abreFicha">
            {{ fila().abreFicha ? 'Abre ficha propia' : 'Sólo en el listado' }}
          </span>
        </div>
      </ng-container>

      <section class="detail-section" aria-labelledby="busqueda-ficha-territorio">
        <h3 id="busqueda-ficha-territorio">Territorio</h3>
        @if (tieneTerritorio()) {
          <dl class="panel-datos">
            <div>
              <dt>Región</dt>
              <dd>{{ fila().region ?? '—' }}</dd>
            </div>
            <div>
              <dt>Provincia</dt>
              <dd>{{ fila().provincia ?? '—' }}</dd>
            </div>
            <div>
              <dt>Distrito</dt>
              <dd>{{ fila().distrito ?? '—' }}</dd>
            </div>
            <div>
              <dt>Ubigeo</dt>
              <dd class="panel-lote">{{ fila().ubigeo ?? '—' }}</dd>
            </div>
          </dl>
        } @else {
          <p class="panel-vacio">
            El registro no tiene territorio asociado en la búsqueda: no declara distrito propio
            ni pertenece a un caso con distrito principal.
          </p>
        }
      </section>

      <section class="detail-section" aria-labelledby="busqueda-ficha-registro">
        <h3 id="busqueda-ficha-registro">Registro</h3>
        <dl class="panel-datos">
          <div>
            <dt>Tipo</dt>
            <dd>{{ fila().etiquetaTipo }}</dd>
          </div>
          <div>
            <dt>Código</dt>
            <dd>{{ fila().codigo ?? '—' }}</dd>
          </div>
        </dl>
      </section>

      <div class="panel-acciones">
        <a
          class="button-primary"
          [routerLink]="fila().ruta"
          [queryParams]="fila().parametros"
          [attr.aria-label]="
            (fila().abreFicha ? 'Abrir la ficha de ' : 'Ver en el listado de ') +
            fila().etiquetaTipo.toLowerCase() +
            ': ' +
            fila().titulo
          "
        >
          {{ fila().abreFicha ? 'Abrir ficha' : 'Ver en el listado' }}
        </a>
      </div>
    </app-modal-panel>
  `,
  styles: `
    :host {
      display: contents;
    }

    .panel-badges {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
      margin-top: 8px;
    }

    .panel-entidad {
      background: var(--canvas);
      color: #657684;
    }

    .panel-ficha {
      background: #eaf3ea;
      color: #3f6b52;
    }

    .detail-section {
      padding: 14px 0;
      border-top: 1px solid #eef2f6;
    }

    .detail-section:first-of-type {
      padding-top: 0;
      border-top: 0;
    }

    .detail-section h3 {
      text-transform: uppercase;
    }

    .panel-datos {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
      gap: 10px 16px;
      margin: 10px 0 0;
    }

    .panel-datos > div {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
    }

    .panel-datos dt {
      color: #97a1aa;
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.5px;
      text-transform: uppercase;
    }

    .panel-datos dd {
      margin: 0;
      color: #465a6c;
      font-size: 13px;
      line-height: 1.45;
      overflow-wrap: anywhere;
    }

    .panel-lote {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 12px;
    }

    .panel-vacio {
      margin: 8px 0 0;
      color: #a0aab3;
      font-size: 13px;
      font-style: italic;
      line-height: 1.55;
    }

    .panel-acciones {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      padding-top: 12px;
      border-top: 1px solid #eef2f6;
    }

    .panel-acciones a {
      text-decoration: none;
      text-align: center;
    }
  `,
})
export class BusquedaFichaComponent {
  readonly fila = input.required<ResultadoEnlazado>();
  readonly cerrar = output<void>();

  readonly tieneTerritorio = computed(() => {
    const fila = this.fila();
    return Boolean(fila.region || fila.provincia || fila.distrito || fila.ubigeo);
  });
}
