import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';

import { CapacidadesService } from '../../core/permisos/capacidades.service';
import { IconoComponent } from '../../shared/ui/icono.component';
import { CompromisosPdfComponent } from '../extraccion/compromisos-pdf.component';
import { claseDe, type ClaseCompromiso } from '../seguimiento/seguimiento.mapeo';

type Pestana = 'extraer' | 'propuestas';

const ALIAS_TIPO: Record<string, ClaseCompromiso> = {
  compromisos: 'compromiso',
  'acciones-sensibles': 'accion_sensible',
  'compromisos-multisectoriales': 'multisectorial',
};

/**
 * Vista canónica «Compromisos desde PDFs».
 *
 * Reúne la extracción masiva (`app-compromisos-pdf` en modo `extraer`) y la
 * cola de propuestas en borrador (`modo="revisar"`, todas las clases) en dos
 * pestañas. Acepta `?clase=` (o el alias `?tipo=`) para preseleccionar la
 * clase destino de la extracción. Las propuestas nunca escriben el registro
 * canónico hasta que el usuario guarda el alta.
 */
@Component({
  selector: 'app-propuestas-compromisos',
  imports: [RouterLink, IconoComponent, CompromisosPdfComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="view-body" aria-labelledby="titulo-propuestas-compromisos">
      <header class="view-head">
        <div>
          <h1 id="titulo-propuestas-compromisos">Compromisos desde PDFs</h1>
          <p class="view-subtitle">
            Extraiga propuestas de relatorías y PDFs y revise aquí las propuestas
            pendientes de todas las clases. Complete lo faltante en el alta y
            guarde; las propuestas no escriben el registro canónico por sí solas.
          </p>
        </div>
        <div class="view-actions">
          <a class="button-secondary" routerLink="/entrada/compromisos">
            <app-icono nombre="compromisos" [tamano]="14" />
            Volver a compromisos
          </a>
        </div>
      </header>

      <div class="segmented" role="tablist" aria-label="Compromisos desde PDFs">
        <button
          type="button"
          role="tab"
          id="tab-extraer"
          [attr.aria-selected]="pestana() === 'extraer'"
          [attr.aria-pressed]="pestana() === 'extraer'"
          aria-controls="panel-extraer"
          (click)="pestana.set('extraer')"
        >
          Extraer
        </button>
        <button
          type="button"
          role="tab"
          id="tab-propuestas"
          [attr.aria-selected]="pestana() === 'propuestas'"
          [attr.aria-pressed]="pestana() === 'propuestas'"
          aria-controls="panel-propuestas"
          (click)="pestana.set('propuestas')"
        >
          Propuestas
        </button>
      </div>

      @if (pestana() === 'extraer') {
        <div id="panel-extraer" role="tabpanel" aria-labelledby="tab-extraer">
          <app-compromisos-pdf
            modo="extraer"
            [claseInicial]="claseInicial()"
            [puedeGenerar]="puedeGenerar()"
            [puedeAplicar]="puedeAplicar()"
          />
        </div>
      } @else {
        <div id="panel-propuestas" role="tabpanel" aria-labelledby="tab-propuestas">
          <app-compromisos-pdf
            modo="revisar"
            [claseInicial]="claseInicial()"
            [puedeGenerar]="puedeGenerar()"
            [puedeAplicar]="puedeAplicar()"
          />
        </div>
      }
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
  private readonly ruta = inject(ActivatedRoute);
  readonly puedeGenerar = this.capacidades.puedeGenerarPropuestaIA;
  readonly puedeAplicar = this.capacidades.puedeAplicarPropuestaIA;

  readonly pestana = signal<Pestana>('extraer');

  private readonly parametros = toSignal(
    this.ruta.queryParamMap.pipe(
      map((parametros) => ({
        clase: parametros.get('clase'),
        tipo: parametros.get('tipo'),
      })),
    ),
    { initialValue: { clase: null, tipo: null } },
  );

  readonly claseInicial = computed<ClaseCompromiso>(() => {
    const { clase, tipo } = this.parametros();
    if (clase) return claseDe(clase);
    if (tipo) return ALIAS_TIPO[tipo] ?? claseDe(tipo);
    return 'compromiso';
  });
}
