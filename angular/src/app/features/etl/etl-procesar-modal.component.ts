import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { urlApi } from '../../core/config/entorno';
import { consulta } from '../../core/http/consulta';
import { ModalPanelComponent } from '../../shared/ui/modal-panel.component';
import { EtlBannerComponent } from './etl-banner.component';
import { EtlDestinoComponent } from './etl-destino.component';
import { EtlProcesarFormComponent } from './etl-procesar-form.component';
import { EtlPropuestaComponent } from './etl-propuesta.component';
import { aResumen, conteosPorClave } from './etl.mapeo';
import { metaPunto, type ContextoProcesar, type PuntoProcesar } from './etl.procesar';

/**
 * Modal canónico de procesamiento (`app-etl-procesar-modal`).
 *
 * Se abre desde las vistas de entidad con el punto y el contexto heredado
 * (caso, reunión, documento o actor). Reutiliza el formulario, la propuesta y
 * el destino de la vista por punto; el motor no está conectado y el modal lo
 * declara en lugar de simular un análisis.
 */
@Component({
  selector: 'app-etl-procesar-modal',
  imports: [
    ModalPanelComponent,
    EtlBannerComponent,
    EtlProcesarFormComponent,
    EtlPropuestaComponent,
    EtlDestinoComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (abierto()) {
      <app-modal-panel
        variante="drawer"
        tamano="normal"
        [titulo]="meta().titulo"
        [subtitulo]="meta().subtitulo"
        [codigo]="punto()"
        (cerrar)="cerrar.emit()"
      >
        <app-etl-banner
          tono="warn"
          titulo="No hay motor conectado"
          texto="El motor de extracción no está conectado: no hay endpoint que genere propuestas. El formulario y el destino se muestran para preparar la integración; no se simula ningún análisis."
        />

        <app-etl-procesar-form [punto]="punto()" [contexto]="contexto()" />
        <app-etl-propuesta
          [punto]="punto()"
          [conteos]="conteos()"
          [cargando]="cargando()"
        />
        <app-etl-destino [punto]="punto()" [conteos]="conteos()" [cargando]="cargando()" />

        <button modal-pie type="button" class="button-secondary" (click)="cerrar.emit()">
          Cerrar
        </button>
      </app-modal-panel>
    }
  `,
  styles: `
    :host {
      display: contents;
    }
  `,
})
export class EtlProcesarModalComponent {
  readonly punto = input.required<PuntoProcesar>();
  readonly contexto = input<ContextoProcesar>({});
  readonly abierto = input(false);

  readonly cerrar = output<void>();

  private readonly resumenConsulta = consulta({
    fuente: () => (this.abierto() ? urlApi('/v1/etl/resumen') : null),
    esquema: (bruto) => aResumen(bruto),
  });

  readonly meta = computed(() => metaPunto(this.punto()));
  readonly conteos = computed(() => conteosPorClave(this.resumenConsulta.valor()));
  readonly cargando = computed(() => {
    const estado = this.resumenConsulta.estado();
    return estado === 'cargando' || estado === 'inactivo';
  });
}
