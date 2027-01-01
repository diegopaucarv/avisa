import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { IconoComponent } from './icono.component';
import { emojiEntidad } from './entidad-emojis';

/** Tipos de entidad que se pueden vincular desde cualquier modal. */
export type TipoEntidadVinculo =
  | 'actor'
  | 'organizacion'
  | 'institucion'
  | 'caso'
  | 'alerta'
  | 'compromiso'
  | 'local'
  | 'reunion'
  | 'mesa'
  | 'demanda'
  | 'documento'
  | 'evento'
  | 'producto'
  | 'sugerencia'
  | 'autoridad';

/**
 * Jerarquía de prioridad de los vínculos en todos los modales:
 * Caso → Actor → Compromiso → Alerta → Organización/Institución → Local →
 * Reunión/Mesa → Demanda → Documento.
 */
export const ORDEN_VINCULO: readonly TipoEntidadVinculo[] = [
  'caso',
  'actor',
  'compromiso',
  'alerta',
  'organizacion',
  'institucion',
  'local',
  'reunion',
  'mesa',
  'demanda',
  'documento',
  'evento',
  'producto',
  'sugerencia',
  'autoridad',
];

export function ordenVinculo(tipo: TipoEntidadVinculo): number {
  const indice = ORDEN_VINCULO.indexOf(tipo);
  return indice === -1 ? ORDEN_VINCULO.length : indice;
}

/** Datos mínimos de una entidad vinculada. */
export type VinculoEntidad = {
  tipo: TipoEntidadVinculo;
  id?: string | null;
  codigo?: string | null;
  titulo?: string | null;
  etiqueta?: string | null;
};

/** Icono, etiqueta y descripción canónicos por tipo de entidad. */
export const ENTIDAD_VINCULO: Record<
  TipoEntidadVinculo,
  { icono: string; etiqueta: string; descripcion: string }
> = {
  actor: { icono: 'actores', etiqueta: 'Actor', descripcion: 'Persona o actor del Directorio' },
  organizacion: {
    icono: 'organizaciones',
    etiqueta: 'Organización',
    descripcion: 'Organización del Directorio',
  },
  institucion: {
    icono: 'instituciones',
    etiqueta: 'Institución',
    descripcion: 'Institución pública o privada',
  },
  caso: { icono: 'casos', etiqueta: 'Caso', descripcion: 'Expediente del caso' },
  alerta: {
    icono: 'alertas',
    etiqueta: 'Alerta temprana',
    descripcion: 'Alerta temprana relacionada',
  },
  compromiso: {
    icono: 'compromisos',
    etiqueta: 'Compromiso',
    descripcion: 'Compromiso o acuerdo',
  },
  local: { icono: 'mapa', etiqueta: 'Local', descripcion: 'Local o sede' },
  reunion: { icono: 'reloj', etiqueta: 'Reunión', descripcion: 'Reunión de diálogo' },
  mesa: {
    icono: 'organizaciones',
    etiqueta: 'Mesa de diálogo',
    descripcion: 'Mesa o espacio de diálogo',
  },
  demanda: { icono: 'bandeja', etiqueta: 'Demanda', descripcion: 'Demanda del caso' },
  documento: { icono: 'documentos', etiqueta: 'Documento', descripcion: 'Documento o fuente' },
  evento: { icono: 'reloj', etiqueta: 'Evento', descripcion: 'Evento o hecho' },
  producto: {
    icono: 'check',
    etiqueta: 'Producto del diálogo',
    descripcion: 'Producto del diálogo',
  },
  sugerencia: { icono: 'analisis', etiqueta: 'Sugerencia', descripcion: 'Sugerencia' },
  autoridad: {
    icono: 'instituciones',
    etiqueta: 'Autoridad',
    descripcion: 'Autoridad o agente',
  },
};

/**
 * Vínculo de una entidad: muestra el icono de la entidad y, si no hay vínculo,
 * un botón «+» en círculo para relacionar una entidad nueva del tipo respectivo.
 * Si hay vínculo, muestra un chip con el código/título y un botón para quitarlo.
 */
@Component({
  selector: 'app-vinculo-entidad',
  imports: [IconoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (vinculo(); as v) {
      <span class="vinculo-chip">
        <button
          type="button"
          class="vinculo-abrir"
          (click)="abrir.emit(v)"
          [attr.aria-label]="'Abrir ' + etiqueta()"
        >
          <span class="vinculo-icono" aria-hidden="true">{{ emoji() }}</span>
          <span class="vinculo-texto">
            <small class="vinculo-tipo">{{ etiqueta() }}</small>
            <strong>{{ texto() }}</strong>
            @if (subtexto()) {
              <small>{{ subtexto() }}</small>
            }
          </span>
        </button>
        @if (editable()) {
          <button
            type="button"
            class="vinculo-quitar"
            (click)="quitar.emit(v)"
            [attr.aria-label]="'Quitar ' + etiqueta()"
          >
            <app-icono nombre="cerrar" [tamano]="12" />
          </button>
        }
      </span>
    } @else if (editable()) {
      <button
        type="button"
        class="vinculo-agregar"
        (click)="vincular.emit()"
        [attr.aria-label]="'Vincular ' + etiqueta() + ' — ' + descripcion()"
        [attr.title]="'Vincular ' + etiqueta() + ' — ' + descripcion()"
      >
        <span class="vinculo-mas">
          <app-icono nombre="mas" [tamano]="11" />
        </span>
        <span class="vinculo-icono" aria-hidden="true">{{ emoji() }}</span>
        <span class="vinculo-etiqueta">{{ etiqueta() }}</span>
      </button>
    }
  `,
  styles: `
    :host {
      display: inline-flex;
    }

    .vinculo-chip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      max-width: 100%;
      padding: 4px 6px 4px 8px;
      border: 1px solid var(--line);
      border-radius: 999px;
      background: var(--paper);
      color: var(--ink);
    }

    .vinculo-abrir {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
      padding: 0;
      border: 0;
      background: transparent;
      color: inherit;
      cursor: pointer;
      font: inherit;
      text-align: left;
    }

    .vinculo-icono {
      display: inline-grid;
      place-items: center;
      width: 22px;
      height: 22px;
      flex: none;
      border-radius: 6px;
      background: var(--blue-pale);
      font-size: 14px;
      line-height: 1;
    }

    .vinculo-texto {
      display: inline-flex;
      flex-direction: column;
      min-width: 0;
      line-height: 1.15;
    }

    .vinculo-texto strong {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-size: 12.5px;
      font-weight: 700;
    }

    .vinculo-texto small {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      color: var(--muted);
      font-size: 11px;
    }

    .vinculo-texto .vinculo-tipo {
      color: var(--muted);
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }

    .vinculo-etiqueta {
      color: var(--ink-2);
      font-size: 12px;
      font-weight: 600;
      white-space: nowrap;
    }

    .vinculo-quitar {
      display: inline-grid;
      place-items: center;
      width: 20px;
      height: 20px;
      flex: none;
      padding: 0;
      border: 0;
      border-radius: 50%;
      background: transparent;
      color: var(--muted);
      cursor: pointer;
    }

    .vinculo-quitar:hover,
    .vinculo-quitar:focus-visible {
      background: var(--red-pale);
      color: var(--red);
    }

    .vinculo-agregar {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 3px 4px;
      border: 1px dashed var(--line);
      border-radius: 999px;
      background: transparent;
      color: var(--ink);
      cursor: pointer;
    }

    .vinculo-agregar:hover,
    .vinculo-agregar:focus-visible {
      border-color: var(--blue);
      background: var(--blue-pale);
    }

    .vinculo-mas {
      display: inline-grid;
      place-items: center;
      width: 18px;
      height: 18px;
      flex: none;
      border-radius: 50%;
      background: var(--blue);
      color: var(--paper);
    }
  `,
})
export class VinculoEntidadComponent {
  readonly tipo = input.required<TipoEntidadVinculo>();
  readonly vinculo = input<VinculoEntidad | null>(null);
  readonly editable = input(true);

  readonly vincular = output<void>();
  readonly quitar = output<VinculoEntidad>();
  readonly abrir = output<VinculoEntidad>();

  readonly meta = computed(() => ENTIDAD_VINCULO[this.tipo()]);
  readonly emoji = computed(() => emojiEntidad(this.tipo()));
  readonly etiqueta = computed(() => this.meta().etiqueta);
  readonly descripcion = computed(() => this.meta().descripcion);
  readonly texto = computed(() => {
    const v = this.vinculo();
    return v?.codigo || v?.titulo || v?.etiqueta || this.etiqueta();
  });
  readonly subtexto = computed(() => {
    const v = this.vinculo();
    return v?.codigo && v?.titulo ? v.titulo : '';
  });
}
