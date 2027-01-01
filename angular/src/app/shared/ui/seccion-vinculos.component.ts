import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import {
  VinculoEntidadComponent,
  ordenVinculo,
  type TipoEntidadVinculo,
  type VinculoEntidad,
} from './vinculo-entidad.component';

/** Un renglón de la sección de vínculos: tipo de entidad y su vínculo actual. */
export type ItemVinculoSeccion = {
  tipo: TipoEntidadVinculo;
  vinculo?: VinculoEntidad | null;
  editable?: boolean;
};

/**
 * Sección acumulable de vínculos de un modal.
 *
 * Sólo se muestra si hay al menos un vínculo o si el usuario puede añadir
 * (ahorra espacio cuando no hay datos vinculados). Agrupa los botones «+» de
 * cada tipo de entidad y los chips de los vínculos existentes.
 */
@Component({
  selector: 'app-seccion-vinculos',
  imports: [VinculoEntidadComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (mostrar()) {
      <section class="seccion-vinculos" [attr.aria-label]="titulo()">
        <header class="seccion-vinculos-cabecera">
          <h4>{{ titulo() }}</h4>
          <p class="seccion-vinculos-ayuda">Entidades relacionadas con este registro.</p>
        </header>
        <div class="seccion-vinculos-lista">
          @for (item of vinculosOrdenados(); track item.tipo) {
            <app-vinculo-entidad
              [tipo]="item.tipo"
              [vinculo]="item.vinculo ?? null"
              [editable]="item.editable ?? editable()"
              (vincular)="vincular.emit(item.tipo)"
              (quitar)="quitar.emit(item)"
              (abrir)="abrir.emit(item)"
            />
          }
        </div>
      </section>
    }
  `,
  styles: `
    :host {
      display: block;
    }

    .seccion-vinculos {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 10px 12px;
      border: 1px solid var(--line);
      border-radius: 10px;
      background: var(--paper);
    }

    .seccion-vinculos-cabecera h4 {
      margin: 0;
      color: var(--muted);
      font-size: 11.5px;
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }

    .seccion-vinculos-ayuda {
      margin: 2px 0 0;
      color: var(--muted);
      font-size: 11.5px;
      line-height: 1.4;
    }

    .seccion-vinculos-lista {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
    }
  `,
})
export class SeccionVinculosComponent {
  readonly titulo = input('Vínculos');
  readonly vinculos = input<readonly ItemVinculoSeccion[]>([]);
  readonly editable = input(true);

  readonly vincular = output<TipoEntidadVinculo>();
  readonly quitar = output<ItemVinculoSeccion>();
  readonly abrir = output<ItemVinculoSeccion>();

  readonly vinculosOrdenados = computed(() =>
    [...this.vinculos()].sort((a, b) => ordenVinculo(a.tipo) - ordenVinculo(b.tipo)),
  );

  readonly mostrar = computed(
    () => this.editable() || this.vinculos().some((item) => Boolean(item.vinculo)),
  );
}
