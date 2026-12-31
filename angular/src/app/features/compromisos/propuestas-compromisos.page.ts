import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import { CapacidadesService } from '../../core/permisos/capacidades.service';
import { IconoComponent } from '../../shared/ui/icono.component';
import { CompromisosPdfComponent } from '../extraccion/compromisos-pdf.component';

/**
 * Cola de propuestas de compromisos extraídas de PDFs/relatorías.
 *
 * Reutiliza `app-compromisos-pdf` en modo `revisar`: no lanza extracciones,
 * carga las propuestas en borrador de todas las clases y permite revisarlas,
 * completarlas en el alta o descartarlas. Las propuestas nunca escriben el
 * registro canónico hasta que el usuario guarda el alta.
 */
@Component({
  selector: 'app-propuestas-compromisos',
  imports: [RouterLink, IconoComponent, CompromisosPdfComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="view-body" aria-labelledby="titulo-propuestas-compromisos">
      <header class="view-head">
        <div>
          <h1 id="titulo-propuestas-compromisos">Propuestas de compromisos</h1>
          <p class="view-subtitle">
            Propuestas extraídas de relatorías y PDFs pendientes de revisión.
            Complete lo faltante en el alta y guarde; las propuestas no escriben
            el registro canónico por sí solas.
          </p>
        </div>
        <div class="view-actions">
          <a class="button-secondary" routerLink="/entrada/compromisos">
            <app-icono nombre="compromisos" [tamano]="14" />
            Volver a compromisos
          </a>
          <a class="button-secondary" routerLink="/entrada/extraccion">
            <app-icono nombre="documentos" [tamano]="14" />
            Extraer desde PDFs
          </a>
        </div>
      </header>

      <app-compromisos-pdf
        modo="revisar"
        claseInicial="compromiso"
        [puedeGenerar]="puedeGenerar()"
        [puedeAplicar]="puedeAplicar()"
      />
    </section>
  `,
  styles: `
    :host {
      display: block;
    }
  `,
})
export class PropuestasCompromisosPage {
  private readonly capacidades = inject(CapacidadesService);
  readonly puedeGenerar = this.capacidades.puedeGenerarPropuestaIA;
  readonly puedeAplicar = this.capacidades.puedeAplicarPropuestaIA;
}