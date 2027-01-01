import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { map } from 'rxjs';

import { CapacidadesService } from '../../core/permisos/capacidades.service';
import { IconoComponent } from '../../shared/ui/icono.component';
import { BuscadorFlotanteComponent } from '../../shared/ui/buscador-flotante.component';
import { agruparEnlaces, enlaceVisible, SECCIONES_LAUNCHER, TRANSVERSAL } from './navegacion';
import { TarjetaAccesoComponent } from './tarjeta-acceso.component';

/**
 * Launcher de inicio (patrón F3).
 *
 * Es la primera vista tras el login y muestra todo lo que se puede hacer por
 * etapa: Entrada, Repositorios, Análisis y Productos. Cada etapa es un
 * dropdown plegable; la búsqueda transversal vive aquí, debajo del título.
 */
@Component({
  selector: 'app-inicio',
  imports: [TarjetaAccesoComponent, IconoComponent, BuscadorFlotanteComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="view-body inicio" aria-labelledby="titulo-inicio">
      <header class="inicio-hero">
        <h1 id="titulo-inicio">¿Qué quieres hacer?</h1>
        <p>
          Elige una etapa y abre la acción que necesitas. Cada botón lleva a la vista o al modal
          correspondiente.
        </p>
      </header>

      <div class="inicio-busqueda">
        <app-buscador-flotante
          [grande]="true"
          placeholder="Buscar casos, alertas, compromisos, documentos, actores y demandas…"
          etiqueta="Búsqueda transversal"
          (enviar)="buscar($event)"
        />
      </div>

      @for (seccion of secciones(); track seccion.id) {
        <section
          class="inicio-seccion"
          [id]="'seccion-' + seccion.id"
          [class.abierta]="estaAbierta(seccion.id)"
        >
          <button
            type="button"
            class="inicio-seccion-toggle"
            [attr.aria-expanded]="estaAbierta(seccion.id)"
            [attr.aria-controls]="'seccion-' + seccion.id + '-cuerpo'"
            (click)="alternarSeccion(seccion.id)"
          >
            <span class="inicio-seccion-titulo">
              <h2>{{ seccion.etiqueta }}</h2>
              @if (seccion.descripcion) {
                <p>{{ seccion.descripcion }}</p>
              }
            </span>
            <app-icono
              [nombre]="estaAbierta(seccion.id) ? 'chevron-abajo' : 'chevron-derecha'"
              [tamano]="18"
            />
          </button>

          @if (estaAbierta(seccion.id)) {
            <div class="inicio-seccion-cuerpo" [id]="'seccion-' + seccion.id + '-cuerpo'">
              @for (fila of seccion.filas; track fila.etiqueta) {
                <div class="inicio-fila">
                  <h3>{{ fila.etiqueta }}</h3>
                  <div class="inicio-fila-grid">
                    @for (accion of fila.acciones; track accion.ruta + accion.etiqueta) {
                      <app-tarjeta-acceso [acceso]="accion" [compacta]="true" />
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
      gap: 34px;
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

    .inicio-busqueda {
      width: 100%;
      max-width: none;
    }

    .inicio-seccion {
      display: flex;
      flex-direction: column;
      border: 1px solid var(--line);
      border-radius: 12px;
      background: var(--paper);
      overflow: hidden;
    }

    .inicio-seccion-toggle {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      width: 100%;
      padding: 16px 18px;
      border: 0;
      background: transparent;
      color: var(--ink);
      cursor: pointer;
      text-align: left;
      font: inherit;
    }

    .inicio-seccion-toggle:hover,
    .inicio-seccion-toggle:focus-visible {
      background: var(--blue-pale);
    }

    .inicio-seccion-titulo {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .inicio-seccion-titulo h2 {
      margin: 0;
      font: 700 20px/1.2 var(--font-display);
    }

    .inicio-seccion-titulo p {
      margin: 0;
      max-width: 720px;
      color: var(--muted);
      font-size: 13px;
      line-height: 1.5;
    }

    .inicio-seccion-cuerpo {
      display: flex;
      flex-direction: column;
      gap: 14px;
      padding: 0 18px 18px;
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
      gap: 20px;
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

      .inicio-busqueda {
        flex-direction: column;
        align-items: stretch;
      }
    }
  `,
})
export class InicioPage {
  private readonly capacidades = inject(CapacidadesService);
  private readonly router = inject(Router);
  private readonly ruta = inject(ActivatedRoute);

  /** Sección pedida por URL (`/?seccion=productos`) desde otra vista. */
  private readonly seccionSolicitada = toSignal(
    this.ruta.queryParamMap.pipe(map((params) => params.get('seccion'))),
    { initialValue: null },
  );

  /** Última sección aplicada para no repetir la apertura con el mismo valor. */
  private seccionAplicada: string | null = null;

  readonly secciones = computed(() =>
    SECCIONES_LAUNCHER.map((seccion) => ({
      ...seccion,
      filas: seccion.filas
        .map((fila) => ({
          ...fila,
          acciones: fila.acciones.filter((accion) => enlaceVisible(accion, this.capacidades)),
          bulk: (fila.bulk ?? []).filter((accion) => enlaceVisible(accion, this.capacidades)),
          analizar: undefined,
        }))
        .filter((fila) => fila.acciones.length > 0 || fila.bulk.length > 0),
    })).filter((seccion) => seccion.filas.length > 0),
  );

  readonly transversal = computed(() =>
    agruparEnlaces(
      TRANSVERSAL.flatMap((grupo) => grupo.enlaces).filter((enlace) =>
        enlaceVisible(enlace, this.capacidades),
      ),
    ),
  );

  private readonly abiertas = signal<ReadonlySet<string>>(new Set<string>());

  constructor() {
    effect(() => {
      const solicitada = this.seccionSolicitada();
      if (!solicitada) {
        this.seccionAplicada = null;
        return;
      }
      if (solicitada === this.seccionAplicada) return;
      if (!SECCIONES_LAUNCHER.some((seccion) => seccion.id === solicitada)) return;
      this.seccionAplicada = solicitada;
      this.abiertas.update((actual) => {
        const siguiente = new Set(actual);
        siguiente.add(solicitada);
        siguiente.delete('entrada');
        return siguiente;
      });
      // El cuerpo de la sección se renderiza tras abrirla: se espera un turno
      // para que `scrollIntoView` encuentre el elemento.
      setTimeout(() => {
        document
          .getElementById('seccion-' + solicitada)
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 0);
      void this.router.navigate([], {
        relativeTo: this.ruta,
        queryParams: { seccion: null },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    });
  }

  estaAbierta(id: string): boolean {
    return this.abiertas().has(id);
  }

  alternarSeccion(id: string): void {
    this.abiertas.update((actual) => {
      const siguiente = new Set(actual);
      if (siguiente.has(id)) siguiente.delete(id);
      else siguiente.add(id);
      return siguiente;
    });
  }

  buscar(q: string): void {
    const termino = q.trim();
    void this.router.navigate(['/busqueda'], { queryParams: termino ? { q: termino } : {} });
  }
}
