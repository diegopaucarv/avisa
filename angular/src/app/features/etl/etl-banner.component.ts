import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { IconoComponent } from '../../shared/ui/icono.component';

export type TonoBanner = 'info' | 'warn' | 'bad' | 'ok';

/**
 * Banner de estado de la consola ETL.
 *
 * Replica el `.etl-banner` de la consola (borde de color, fondo pálido y
 * marcador) con las variables del tema. Acepta `titulo`/`texto` o contenido
 * proyectado para notas con enlaces o código.
 */
@Component({
  selector: 'app-etl-banner',
  imports: [IconoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div [class]="'etl-banner tono-' + tono()" role="status">
      <span class="mk" aria-hidden="true">
        <app-icono [nombre]="icono()" [tamano]="16" />
      </span>
      <div class="etl-banner-copy">
        @if (titulo()) {
          <b>{{ titulo() }}</b>
        }
        @if (texto()) {
          <span>{{ texto() }}</span>
        }
        <ng-content />
      </div>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .etl-banner {
      display: flex;
      gap: 10px;
      padding: 11px 14px;
      border: 1px solid var(--amber);
      border-left-width: 4px;
      border-radius: 7px;
      background: var(--amber-pale);
      color: var(--ink-2);
      font-size: 12.5px;
      line-height: 1.55;
    }

    .etl-banner .mk {
      display: inline-flex;
      flex: none;
      margin-top: 1px;
      color: var(--amber);
    }

    .etl-banner-copy {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
    }

    .etl-banner b {
      color: var(--ink);
    }

    .etl-banner.tono-bad {
      border-color: var(--red);
      background: var(--red-pale);
    }

    .etl-banner.tono-bad .mk {
      color: var(--red);
    }

    .etl-banner.tono-ok {
      border-color: var(--green);
      background: var(--green-pale);
    }

    .etl-banner.tono-ok .mk {
      color: var(--green);
    }

    .etl-banner.tono-info {
      border-color: var(--blue);
      background: var(--blue-pale);
    }

    .etl-banner.tono-info .mk {
      color: var(--blue);
    }
  `,
})
export class EtlBannerComponent {
  readonly tono = input<TonoBanner>('warn');
  readonly titulo = input('');
  readonly texto = input('');

  readonly icono = computed(() => {
    switch (this.tono()) {
      case 'bad':
        return 'alerta';
      case 'ok':
        return 'check';
      default:
        return 'info';
    }
  });
}
