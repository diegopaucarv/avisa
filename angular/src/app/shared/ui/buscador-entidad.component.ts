import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';

import { IconoComponent } from './icono.component';
import { EMOJI_ENTIDAD, emojiEntidad } from './entidad-emojis';
import { ENTIDAD_VINCULO, type TipoEntidadVinculo } from './vinculo-entidad.component';

/** Opción mínima que devuelve el buscador de entidades. */
export type OpcionEntidadVinculo = {
  id: string;
  tipo?: TipoEntidadVinculo;
  codigo?: string | null;
  titulo?: string | null;
  etiqueta?: string | null;
};

/**
 * Buscador unificado de entidades (overlay grande, media pantalla).
 *
 * - Resultados clicables para editar/abrir.
 * - Botones «Crear …» con el emoji canónico de cada entidad; en búsqueda
 *   general (`tipos` con varios tipos) se apilan uno debajo del otro.
 * - Cierra con Escape, clic en el fondo o el botón de cerrar.
 */
@Component({
  selector: 'app-buscador-entidad',
  imports: [IconoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (abierto()) {
      <div class="buscador-overlay" (click)="alFondo($event)" (keydown)="alTecla($event)">
        <section
          class="buscador-panel"
          role="dialog"
          aria-modal="true"
          [attr.aria-label]="etiquetaVisible()"
          tabindex="-1"
        >
          <header class="buscador-cabecera">
            <div class="buscador-campo">
              <app-icono nombre="buscar" [tamano]="16" />
              <input
                #entrada
                type="search"
                autocomplete="off"
                [placeholder]="placeholder()"
                [attr.aria-label]="etiquetaVisible()"
                (input)="alEscribir($event)"
              />
            </div>
            <button
              type="button"
              class="buscador-cerrar"
              (click)="cerrar.emit()"
              aria-label="Cerrar buscador"
            >
              <app-icono nombre="cerrar" [tamano]="16" />
            </button>
          </header>

          <div class="buscador-cuerpo">
            @if (cargando()) {
              <p class="form-hint" role="status">Buscando…</p>
            }
            @if (error(); as mensaje) {
              <p class="form-error" role="alert">{{ mensaje }}</p>
            }
            @if (resultados().length > 0) {
              <ul class="buscador-resultados">
                @for (item of resultados(); track item.id) {
                  <li>
                    <button
                      type="button"
                      class="buscador-resultado"
                      (click)="elegir.emit(item)"
                    >
                      <span class="buscador-emoji" aria-hidden="true">{{ emojiDe(item) }}</span>
                      <span class="buscador-texto">
                        @if (item.codigo) {
                          <strong>{{ item.codigo }}</strong>
                        }
                        <span>{{ item.titulo || item.etiqueta || item.id }}</span>
                      </span>
                      <span class="buscador-editar">Editar</span>
                    </button>
                  </li>
                }
              </ul>
            } @else if (!cargando()) {
              <p class="form-hint">Sin resultados.</p>
            }
          </div>

          @if (tiposCrear().length > 0) {
            <footer class="buscador-crear">
              @for (t of tiposCrear(); track t) {
                <button
                  type="button"
                  class="buscador-crear-btn"
                  (click)="crear.emit(t)"
                >
                  <span class="buscador-emoji" aria-hidden="true">{{ emoji(t) }}</span>
                  <span>Crear {{ etiquetaDe(t) }}</span>
                </button>
              }
            </footer>
          }
        </section>
      </div>
    }
  `,
  styles: `
    :host {
      display: contents;
    }

    .buscador-overlay {
      position: fixed;
      inset: 0;
      z-index: 1200;
      display: grid;
      place-items: center;
      padding: 20px;
      background: color-mix(in srgb, var(--ink) 45%, transparent);
    }

    .buscador-panel {
      display: flex;
      flex-direction: column;
      width: min(50vw, 760px);
      max-height: 72vh;
      border: 1px solid var(--line);
      border-radius: 14px;
      background: var(--paper);
      color: var(--ink);
      box-shadow: 0 24px 60px color-mix(in srgb, var(--ink) 28%, transparent);
      overflow: hidden;
    }

    @media (max-width: 900px) {
      .buscador-panel {
        width: min(92vw, 760px);
      }
    }

    .buscador-cabecera {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 14px 16px;
      border-bottom: 1px solid var(--line);
    }

    .buscador-campo {
      display: flex;
      align-items: center;
      gap: 8px;
      flex: 1;
      min-width: 0;
      padding: 0 12px;
      border: 1px solid var(--line);
      border-radius: 10px;
      background: var(--paper);
      color: var(--muted);
    }

    .buscador-campo input {
      flex: 1;
      min-width: 0;
      padding: 10px 0;
      border: 0;
      background: transparent;
      color: var(--ink);
      font: inherit;
      outline: none;
    }

    .buscador-cerrar {
      display: inline-grid;
      place-items: center;
      width: 34px;
      height: 34px;
      flex: none;
      border: 1px solid var(--line);
      border-radius: 8px;
      background: var(--paper);
      color: var(--muted);
      cursor: pointer;
    }

    .buscador-cerrar:hover,
    .buscador-cerrar:focus-visible {
      border-color: var(--blue);
      color: var(--blue);
    }

    .buscador-cuerpo {
      flex: 1;
      min-height: 0;
      overflow-y: auto;
      padding: 10px 12px;
    }

    .buscador-resultados {
      display: flex;
      flex-direction: column;
      gap: 4px;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .buscador-resultado {
      display: flex;
      align-items: center;
      gap: 10px;
      width: 100%;
      padding: 9px 10px;
      border: 1px solid transparent;
      border-radius: 9px;
      background: transparent;
      color: var(--ink);
      cursor: pointer;
      font: inherit;
      text-align: left;
    }

    .buscador-resultado:hover,
    .buscador-resultado:focus-visible {
      border-color: var(--line);
      background: var(--blue-pale);
    }

    .buscador-emoji {
      display: inline-grid;
      place-items: center;
      width: 28px;
      height: 28px;
      flex: none;
      border-radius: 8px;
      background: var(--blue-pale);
      font-size: 15px;
      line-height: 1;
    }

    .buscador-texto {
      display: inline-flex;
      flex-direction: column;
      min-width: 0;
      flex: 1;
      line-height: 1.25;
    }

    .buscador-texto strong {
      font-size: 13px;
    }

    .buscador-texto span {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      color: var(--muted);
      font-size: 12.5px;
    }

    .buscador-editar {
      flex: none;
      color: var(--blue);
      font-size: 12px;
      font-weight: 700;
    }

    .buscador-crear {
      display: flex;
      flex-direction: column;
      gap: 6px;
      padding: 10px 12px 12px;
      border-top: 1px solid var(--line);
      background: var(--paper);
    }

    .buscador-crear-btn {
      display: flex;
      align-items: center;
      gap: 10px;
      width: 100%;
      padding: 9px 10px;
      border: 1px dashed var(--line);
      border-radius: 9px;
      background: transparent;
      color: var(--ink);
      cursor: pointer;
      font: inherit;
      font-weight: 700;
      text-align: left;
    }

    .buscador-crear-btn:hover,
    .buscador-crear-btn:focus-visible {
      border-color: var(--blue);
      background: var(--blue-pale);
    }
  `,
})
export class BuscadorEntidadComponent {
  readonly abierto = input(true);
  readonly tipo = input<TipoEntidadVinculo | null>(null);
  readonly tipos = input<readonly TipoEntidadVinculo[]>([]);
  readonly etiqueta = input('');
  readonly placeholder = input('Buscar…');
  readonly resultados = input<readonly OpcionEntidadVinculo[]>([]);
  readonly cargando = input(false);
  readonly error = input<string | null>(null);

  readonly buscar = output<string>();
  readonly elegir = output<OpcionEntidadVinculo>();
  readonly crear = output<TipoEntidadVinculo>();
  readonly cerrar = output<void>();

  readonly meta = computed(() => {
    const tipo = this.tipo();
    return tipo ? ENTIDAD_VINCULO[tipo] : null;
  });
  readonly etiquetaVisible = computed(
    () => this.etiqueta() || this.meta()?.etiqueta || 'Buscar',
  );
  readonly tiposCrear = computed<readonly TipoEntidadVinculo[]>(() => {
    if (this.tipos().length > 0) return this.tipos();
    const tipo = this.tipo();
    return tipo ? [tipo] : [];
  });

  emoji(tipo: TipoEntidadVinculo): string {
    return emojiEntidad(tipo);
  }

  emojiDe(item: OpcionEntidadVinculo): string {
    const tipo = item.tipo ?? this.tipo();
    return tipo ? EMOJI_ENTIDAD[tipo] : '•';
  }

  etiquetaDe(tipo: TipoEntidadVinculo): string {
    return ENTIDAD_VINCULO[tipo]?.etiqueta ?? tipo;
  }

  alEscribir(evento: Event): void {
    this.buscar.emit((evento.target as HTMLInputElement).value);
  }

  alFondo(evento: MouseEvent): void {
    if (evento.target === evento.currentTarget) this.cerrar.emit();
  }

  alTecla(evento: KeyboardEvent): void {
    if (evento.key === 'Escape') this.cerrar.emit();
  }
}
