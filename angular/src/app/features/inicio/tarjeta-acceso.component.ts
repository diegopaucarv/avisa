import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { BuscadorGlobalService } from '../../shared/ui/buscador-global.service';
import { IconoComponent } from '../../shared/ui/icono.component';
import { filtroDeAccion, type AccesoNav } from './navegacion';

/**
 * Tarjeta grande de acceso. Es el mismo componente para los modos del
 * launcher, las tarjetas de cada vista de aterrizaje y los accesos
 * transversales: así todos los botones principales se comportan igual.
 *
 * El estilo de tarjeta replica la portada de Directorios: fondo de papel,
 * borde suave, icono en azul pálido y botón inferior. `compacta` reduce la
 * altura para las filas del launcher y `tipo` ajusta el texto y el acento
 * según la intención (nuevo, ver, analizar, extracción masiva o ir).
 */
@Component({
  selector: 'app-tarjeta-acceso',
  imports: [RouterLink, IconoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a
      class="acceso-card"
      [class.destacada]="destacada()"
      [class.compacta]="compacta()"
      [class.tipo-analizar]="acceso().tipo === 'analizar'"
      [class.deshabilitada]="proximamente()"
      [routerLink]="esNuevo() || proximamente() ? null : acceso().ruta"
      [queryParams]="esNuevo() || proximamente() ? {} : (acceso().queryParams ?? {})"
      [attr.role]="esNuevo() || proximamente() ? 'button' : null"
      [attr.tabindex]="proximamente() ? -1 : esNuevo() ? 0 : null"
      [attr.aria-disabled]="proximamente() ? 'true' : null"
      [attr.title]="proximamente() ? 'Próximamente' : null"
      [attr.aria-label]="textoBoton() + ' ' + acceso().etiqueta"
      (click)="alHacerClic($event)"
      (keydown.enter)="alHacerClic($event)"
    >
      <span class="acceso-icono">
        <app-icono [nombre]="acceso().icono" [tamano]="destacada() ? 26 : 22" />
      </span>
      <span class="acceso-copy">
        <strong>{{ acceso().etiqueta }}</strong>
        @if (acceso().descripcion) {
          <span>{{ acceso().descripcion }}</span>
        }
      </span>
      <span class="acceso-boton">
        {{ textoBoton() }}
        <app-icono nombre="chevron-derecha" [tamano]="13" />
      </span>
    </a>
  `,
  styles: `
    :host {
      display: block;
    }

    .acceso-card {
      display: flex;
      flex-direction: column;
      gap: 10px;
      height: 100%;
      min-height: 168px;
      padding: 18px 16px;
      border: 1px solid var(--line);
      border-radius: 10px;
      background: var(--paper);
      color: inherit;
      text-decoration: none;
      transition:
        border-color 0.15s ease,
        box-shadow 0.15s ease,
        transform 0.15s ease;
    }

    .acceso-card:hover,
    .acceso-card:focus-visible {
      border-color: var(--blue);
      box-shadow: 0 8px 22px color-mix(in srgb, var(--ink) 10%, transparent);
      transform: translateY(-1px);
      outline: none;
    }

    .acceso-card.destacada {
      min-height: 200px;
      padding: 22px 20px;
    }

    .acceso-card.compacta {
      min-height: 132px;
      padding: 14px;
    }

    .acceso-card.tipo-analizar {
      border-style: dashed;
    }

    .acceso-card.deshabilitada {
      opacity: 0.55;
      cursor: not-allowed;
    }

    .acceso-card.deshabilitada:hover,
    .acceso-card.deshabilitada:focus-visible {
      border-color: var(--line);
      box-shadow: none;
      transform: none;
    }

    .acceso-card.deshabilitada .acceso-boton {
      color: var(--muted);
    }

    .acceso-card.tipo-analizar .acceso-icono {
      background: var(--blue);
      color: var(--paper);
    }

    .acceso-icono {
      width: 42px;
      height: 42px;
      display: grid;
      place-items: center;
      border-radius: 10px;
      background: var(--blue-pale);
      color: var(--blue);
    }

    .acceso-card.compacta .acceso-icono {
      width: 36px;
      height: 36px;
    }

    .acceso-card.destacada .acceso-icono {
      width: 52px;
      height: 52px;
      border-radius: 12px;
    }

    .acceso-copy {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .acceso-copy strong {
      color: var(--ink);
      font: 700 16px/1.25 var(--font-display);
    }

    .acceso-card.compacta .acceso-copy strong {
      font-size: 14.5px;
    }

    .acceso-card.destacada .acceso-copy strong {
      font-size: 19px;
    }

    .acceso-copy span {
      color: var(--muted);
      font-size: 13px;
      line-height: 1.5;
    }

    .acceso-card.compacta .acceso-copy span {
      font-size: 12px;
    }

    .acceso-boton {
      margin-top: auto;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      color: var(--blue-dark);
      font-size: 13px;
      font-weight: 700;
    }
  `,
})
export class TarjetaAccesoComponent {
  private readonly router = inject(Router);
  private readonly buscador = inject(BuscadorGlobalService);

  readonly acceso = input.required<AccesoNav>();
  readonly destacada = input(false);
  readonly compacta = input(false);

  readonly esNuevo = computed(
    () => this.acceso().tipo === 'nuevo' && !this.acceso().sinBuscador,
  );

  readonly proximamente = computed(() => this.acceso().proximamente === true);

  /**
   * «Buscar o crear» no cambia de vista: activa la barra de búsqueda global de
   * la vista actual con el filtro de la entidad. Si no hay buscador montado,
   * conserva la navegación de siempre.
   */
  alHacerClic(evento: Event): void {
    if (this.proximamente()) {
      evento.preventDefault();
      return;
    }
    if (!this.esNuevo()) return;
    evento.preventDefault();
    const filtro = filtroDeAccion(this.acceso());
    if (filtro && this.buscador.activar(filtro)) return;
    void this.router.navigate([this.acceso().ruta], {
      queryParams: this.acceso().queryParams ?? {},
    });
  }

  readonly textoBoton = computed(() => {
    if (this.proximamente()) return 'Próximamente';
    switch (this.acceso().tipo) {
      case 'nuevo':
        return 'Buscar o crear';
      case 'analizar':
        return 'Analizar';
      case 'bulk':
        return 'Cargar en lote';
      case 'procesar':
        return 'Procesar';
      case 'ir':
        return 'Ir';
      default:
        return 'Abrir';
    }
  });
}
