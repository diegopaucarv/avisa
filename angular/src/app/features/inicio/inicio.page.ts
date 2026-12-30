import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';

import { CapacidadesService } from '../../core/permisos/capacidades.service';
import { agruparEnlaces, enlaceVisible, MODOS, TRANSVERSAL } from './navegacion';
import { TarjetaAccesoComponent } from './tarjeta-acceso.component';

/**
 * Launcher de inicio (patrón F3).
 *
 * Es la primera vista tras el login: cuatro botones grandes para los modos de
 * trabajo y, debajo, los accesos transversales. Cada botón abre la vista de
 * aterrizaje del modo con el mismo formato de cabecera + tarjetas.
 */
@Component({
  selector: 'app-inicio',
  imports: [TarjetaAccesoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="view-body inicio" aria-labelledby="titulo-inicio">
      <header class="inicio-hero">
        <span class="section-eyebrow">AVISA · Inicio</span>
        <h1 id="titulo-inicio">¿Qué quieres hacer?</h1>
        <p>
          Elige un modo de trabajo. Cada botón abre su vista de aterrizaje con las mismas tarjetas y
          accesos.
        </p>
      </header>

      <div class="inicio-modos">
        @for (modo of modos; track modo.id) {
          <app-tarjeta-acceso [acceso]="modo" [destacada]="true" />
        }
      </div>

      <section class="inicio-transversal" aria-labelledby="titulo-transversal">
        <h2 id="titulo-transversal">Transversal</h2>
        @for (grupo of transversal(); track grupo.etiqueta) {
          <div class="inicio-grupo">
            <h3>{{ grupo.etiqueta }}</h3>
            <div class="inicio-grid">
              @for (enlace of grupo.enlaces; track enlace.ruta) {
                <app-tarjeta-acceso [acceso]="enlace" />
              }
            </div>
          </div>
        }
      </section>
    </section>
  `,
  styles: `
    :host {
      display: block;
    }

    .view-body {
      display: flex;
      flex-direction: column;
      gap: 22px;
      width: 100%;
      max-width: 1420px;
      margin: 0 auto;
      padding: 27px 34px 50px;
      box-sizing: border-box;
    }

    .inicio-hero {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .inicio-hero h1 {
      margin: 0;
      font: 700 28px/1.15 var(--font-display);
      letter-spacing: -0.5px;
    }

    .inicio-hero p {
      margin: 0;
      max-width: 720px;
      color: var(--muted);
      font-size: 14px;
      line-height: 1.55;
    }

    .inicio-modos {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
      gap: 16px;
    }

    .inicio-transversal {
      display: flex;
      flex-direction: column;
      gap: 14px;
    }

    .inicio-transversal h2 {
      margin: 0;
      font: 700 18px/1.2 var(--font-display);
    }

    .inicio-grupo {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .inicio-grupo h3 {
      margin: 0;
      color: var(--muted);
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.8px;
    }

    .inicio-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 12px;
    }

    @media (max-width: 720px) {
      .view-body {
        padding: 18px 16px 40px;
      }
    }
  `,
})
export class InicioPage {
  private readonly capacidades = inject(CapacidadesService);

  readonly modos = MODOS;

  readonly transversal = computed(() =>
    agruparEnlaces(
      TRANSVERSAL.flatMap((grupo) => grupo.enlaces).filter((enlace) =>
        enlaceVisible(enlace, this.capacidades),
      ),
    ),
  );
}
