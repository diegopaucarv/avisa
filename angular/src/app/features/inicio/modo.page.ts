import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router } from '@angular/router';

import { CapacidadesService } from '../../core/permisos/capacidades.service';
import { BuscadorFlotanteComponent } from '../../shared/ui/buscador-flotante.component';
import { enlaceVisible, MODOS, seccionDeModo, type ModoId } from './navegacion';
import { TarjetaAccesoComponent } from './tarjeta-acceso.component';

/**
 * Vista de aterrizaje de un modo (Entrada, Repositorios, Análisis o Productos).
 *
 * Todos los modos usan el mismo componente y el mismo formato: cabecera con
 * título y descripción, y filas de tarjetas por subflujo. El modo se recibe
 * por `data.modo` de la ruta. La estructura de filas sale de
 * `SECCIONES_LAUNCHER`, la misma que usa el launcher de inicio.
 */
@Component({
  selector: 'app-modo',
  imports: [TarjetaAccesoComponent, BuscadorFlotanteComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="view-body modo" aria-labelledby="titulo-modo">
      <header class="modo-head">
        <div>
          <h1 id="titulo-modo">{{ modoNav().etiqueta }}</h1>
          <p class="modo-descripcion">{{ modoNav().descripcion }}</p>
        </div>
      </header>

      <div class="modo-busqueda">
        <app-buscador-flotante
          [grande]="true"
          placeholder="Buscar casos, alertas, compromisos, documentos, actores y demandas…"
          etiqueta="Búsqueda transversal"
          (enviar)="buscar($event)"
        />
      </div>

      @for (fila of filas(); track fila.etiqueta) {
        <section class="modo-grupo" [attr.aria-labelledby]="'grupo-' + $index">
          <h2 [id]="'grupo-' + $index">{{ fila.etiqueta }}</h2>
          <div class="modo-grid">
            @for (accion of fila.acciones; track accion.ruta + accion.etiqueta) {
              <app-tarjeta-acceso [acceso]="accion" [compacta]="true" />
            }
            @if (fila.analizar; as analizar) {
              <app-tarjeta-acceso [acceso]="analizar" [compacta]="true" />
            }
          </div>
          @if (fila.bulk.length > 0) {
            <div class="modo-grid modo-grid-bulk">
              @for (accion of fila.bulk; track accion.ruta + accion.etiqueta) {
                <app-tarjeta-acceso [acceso]="accion" [compacta]="true" />
              }
            </div>
          }
        </section>
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
    }

    .view-body {
      display: flex;
      flex-direction: column;
      gap: 20px;
      width: 100%;
      max-width: 1420px;
      margin: 0 auto;
      padding: 27px 34px 50px;
      box-sizing: border-box;
    }

    .modo-head {
      display: flex;
      align-items: flex-start;
      gap: 16px;
      flex-wrap: wrap;
    }

    .modo-head h1 {
      margin: 4px 0 6px;
      font: 700 26px/1.15 var(--font-display);
      letter-spacing: -0.4px;
    }

    .modo-descripcion {
      margin: 0;
      max-width: 720px;
      color: var(--muted);
      font-size: 14px;
      line-height: 1.55;
    }

    .modo-busqueda {
      width: 100%;
    }

    .modo-grupo {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .modo-grupo h2 {
      margin: 0;
      color: var(--muted);
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.8px;
      text-transform: uppercase;
    }

    .modo-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 12px;
    }

    .modo-grid-bulk {
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    }

    @media (max-width: 720px) {
      .view-body {
        padding: 18px 16px 40px;
      }
    }
  `,
})
export class ModoPage {
  private readonly capacidades = inject(CapacidadesService);
  private readonly router = inject(Router);

  readonly modo = input.required<ModoId>();

  readonly modoNav = computed(() => MODOS.find((modo) => modo.id === this.modo()) ?? MODOS[0]);

  readonly filas = computed(() => {
    const seccion = seccionDeModo(this.modo());
    if (!seccion) return [];
    return seccion.filas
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
      );
  });

  buscar(q: string): void {
    const termino = q.trim();
    void this.router.navigate(['/busqueda'], { queryParams: termino ? { q: termino } : {} });
  }
}
