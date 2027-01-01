import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  output,
  signal,
} from '@angular/core';

import {
  derivarAmbito,
  resumenTerritorios,
  type AmbitoGeografico,
  type TerritorioSeleccion,
} from '../../core/territorio/ambito';
import { TerritorioMultipleComponent } from './territorio-multiple.component';

/**
 * Ámbito geográfico reutilizable.
 *
 * Envuelve `app-territorio-multiple` (búsqueda y chips de regiones, provincias
 * y distritos) y deriva el contrato común: `alcance`, `region`, `provincia`,
 * `distrito` y `distritoId`. Sin territorios = Nacional.
 *
 * Es el patrón de la alerta temprana extraído para que los demás modales
 * (casos, compromisos/espacios, actores, locales, mesas, clima social,
 * sugerencias y autoridades) compartan la misma interacción y derivación.
 */
@Component({
  selector: 'app-ambito-geografico',
  imports: [TerritorioMultipleComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="ambito-geografico">
      <app-territorio-multiple
        [etiqueta]="etiqueta()"
        [marcador]="marcador()"
        [inicial]="inicial()"
        [compacto]="compacto()"
        (cambiado)="alCambiar($event)"
      />

      @if (mostrarResumen()) {
        <p class="ambito-resumen" role="status">
          <span class="ambito-resumen-etiqueta">Ámbito:</span>
          {{ resumen() }}
        </p>
      }

      @if (avisoRegion(); as aviso) {
        <p class="form-hint" role="status">{{ aviso }}</p>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .ambito-geografico {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .ambito-resumen {
      margin: 0;
      color: var(--ink-2);
      font-size: 12px;
      line-height: 1.45;
    }

    .ambito-resumen-etiqueta {
      color: var(--muted);
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      font-size: 10.5px;
    }
  `,
})
export class AmbitoGeograficoComponent {
  readonly etiqueta = input('Ámbito geográfico');
  readonly marcador = input('Buscar región, provincia o distrito…');
  readonly inicial = input<readonly TerritorioSeleccion[]>([]);
  readonly compacto = input(false);
  readonly mostrarResumen = input(true);
  /** Región del caso en curso; si difiere del ámbito se muestra un aviso. */
  readonly regionCaso = input('');
  /** Sujeto del aviso: «de la alerta», «del caso», «del actor»… */
  readonly sujetoAviso = input('del ámbito');
  readonly mostrarAvisoRegion = input(true);

  readonly cambiado = output<AmbitoGeografico>();

  readonly territorios = signal<TerritorioSeleccion[]>([]);
  readonly ambito = computed(() => derivarAmbito(this.territorios()));
  readonly resumen = computed(() => resumenTerritorios(this.territorios()));

  readonly avisoRegion = computed(() => {
    if (!this.mostrarAvisoRegion()) return null;
    const regionCaso = this.regionCaso().trim();
    const actual = this.ambito().region.trim();
    if (!regionCaso || !actual || actual === regionCaso) return null;
    return `La región ${this.sujetoAviso()} (${actual}) difiere de la del caso (${regionCaso}).`;
  });

  constructor() {
    let firma = '';
    effect(() => {
      const inicial = this.inicial();
      const nueva = JSON.stringify(inicial);
      if (nueva === firma) return;
      firma = nueva;
      this.territorios.set([...inicial]);
    });
  }

  alCambiar(territorios: readonly TerritorioSeleccion[]): void {
    this.territorios.set([...territorios]);
    this.cambiado.emit(derivarAmbito(territorios));
  }
}
