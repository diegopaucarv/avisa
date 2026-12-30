import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';

import { CapacidadesService } from '../../core/permisos/capacidades.service';
import { agruparEnlaces, enlaceVisible, SECCIONES_LAUNCHER, TRANSVERSAL } from './navegacion';
import { TarjetaAccesoComponent } from './tarjeta-acceso.component';

/**
 * Launcher de inicio (patrón F3).
 *
 * Es la primera vista tras el login y muestra todo lo que se puede hacer por
 * etapa: Entrada, Repositorios, Análisis y Productos. Cada etapa se organiza
 * en filas de acciones; las filas de Repositorios terminan con su botón de
 * análisis y las de Seguimiento de acuerdos llevan debajo la extracción
 * masiva. Al final quedan los accesos transversales.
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
          Elige una etapa y abre la acción que necesitas. Cada botón lleva a la vista o al modal
          correspondiente.
        </p>
      </header>

      @for (seccion of secciones(); track seccion.id) {
        <section class="inicio-seccion" [attr.aria-labelledby]="'seccion-' + seccion.id">
          <header class="inicio-seccion-head">
            <h2 [id]="'seccion-' + seccion.id">{{ seccion.etiqueta }}</h2>
            @if (seccion.descripcion) {
              <p>{{ seccion.descripcion }}</p>
            }
          </header>

          @for (fila of seccion.filas; track fila.etiqueta) {
            <div class="inicio-fila">
              <h3>{{ fila.etiqueta }}</h3>
              <div class="inicio-fila-grid">
                @for (accion of fila.acciones; track accion.ruta + accion.etiqueta) {
                  <app-tarjeta-acceso [acceso]="accion" [compacta]="true" />
                }
                @if (fila.analizar; as analizar) {
                  <app-tarjeta-acceso [acceso]="analizar" [compacta]="true" />
                }
              </div>
              @if (fila.bulk.length > 0) {
                <div
                  class="inicio-fila-bulk"
                  role="group"
                  [attr.aria-label]="'Extracción masiva de ' + fila.etiqueta"
                >
                  @for (accion of fila.bulk; track accion.ruta + accion.etiqueta) {
                    <app-tarjeta-acceso [acceso]="accion" [compacta]="true" />
                  }
                </div>
              }
            </div>
          }
        </section>
      }

      <section class="inicio-transversal" aria-labelledby="titulo-transversal">
        <h2 id="titulo-transversal">Transversal</h2>
        @for (grupo of transversal(); track grupo.etiqueta) {
          <div class="inicio-grupo">
            <h3>{{ grupo.etiqueta }}</h3>
            <div class="inicio-grid">
              @for (enlace of grupo.enlaces; track enlace.ruta) {
                <app-tarjeta-acceso [acceso]="enlace" [compacta]="true" />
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

    .inicio-seccion {
      display: flex;
      flex-direction: column;
      gap: 14px;
    }

    .inicio-seccion-head {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .inicio-seccion-head h2 {
      margin: 0;
      font: 700 20px/1.2 var(--font-display);
    }

    .inicio-seccion-head p {
      margin: 0;
      max-width: 720px;
      color: var(--muted);
      font-size: 13px;
      line-height: 1.5;
    }

    .inicio-fila {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .inicio-fila h3 {
      margin: 0;
      color: var(--muted);
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.8px;
      text-transform: uppercase;
    }

    .inicio-fila-grid,
    .inicio-fila-bulk {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 12px;
    }

    .inicio-fila-bulk {
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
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
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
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

  readonly secciones = computed(() =>
    SECCIONES_LAUNCHER.map((seccion) => ({
      ...seccion,
      filas: seccion.filas
        .map((fila) => ({
          ...fila,
          acciones: fila.acciones.filter((accion) => enlaceVisible(accion, this.capacidades)),
          bulk: (fila.bulk ?? []).filter((accion) => enlaceVisible(accion, this.capacidades)),
          analizar:
            fila.analizar && enlaceVisible(fila.analizar, this.capacidades)
              ? fila.analizar
              : undefined,
        }))
        .filter(
          (fila) => fila.acciones.length > 0 || fila.bulk.length > 0 || fila.analizar !== undefined,
        ),
    })).filter((seccion) => seccion.filas.length > 0),
  );

  readonly transversal = computed(() =>
    agruparEnlaces(
      TRANSVERSAL.flatMap((grupo) => grupo.enlaces).filter((enlace) =>
        enlaceVisible(enlace, this.capacidades),
      ),
    ),
  );
}
