import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { etiquetaCampo, type CampoNoParseado } from './seguimiento.mapeo';

/**
 * Panel HITL de información presente en el documento pero no parseada.
 *
 * Muestra los `campos_no_parseados` (cita, campo sugerido y motivo) y las
 * advertencias del documento. El usuario puede usar la cita como nota o
 * mapearla al campo sugerido. Ver
 * `docs/09_patrones/PATRONES_HITL_CAMPOS_FALTANTES.md`.
 */
@Component({
  selector: 'app-campos-no-parseados',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (campos().length > 0 || advertencias().length > 0) {
      <section class="cnp" aria-label="Información del documento no parseada">
        <details [attr.open]="campos().length > 0 ? '' : null">
          <summary>
            Información del documento no parseada ({{ campos().length }})
            @if (advertencias().length > 0) {
              <span class="cnp-adv">· {{ advertencias().length }} advertencia(s)</span>
            }
          </summary>

          @if (advertencias().length > 0) {
            <ul class="cnp-advertencias">
              @for (aviso of advertencias(); track $index) {
                <li>{{ aviso }}</li>
              }
            </ul>
          }

          @if (campos().length > 0) {
            <ul class="cnp-lista">
              @for (item of campos(); track $index) {
                <li class="cnp-item">
                  <blockquote class="cnp-texto">{{ item.texto }}</blockquote>
                  <div class="cnp-meta">
                    @if (item.campo_sugerido) {
                      <span class="cnp-campo">Posible campo: {{ etiqueta(item.campo_sugerido) }}</span>
                    }
                    <span class="cnp-motivo">{{ item.motivo }}</span>
                  </div>
                  <div class="cnp-acciones">
                    <button
                      type="button"
                      class="cnp-btn"
                      (click)="usarComoNota.emit(item.texto)"
                    >
                      Usar como nota
                    </button>
                    @if (item.campo_sugerido) {
                      <button
                        type="button"
                        class="cnp-btn"
                        (click)="mapearCampo.emit({ campo: item.campo_sugerido, texto: item.texto })"
                      >
                        Mapear a {{ etiqueta(item.campo_sugerido) }}
                      </button>
                    }
                  </div>
                </li>
              }
            </ul>
          }
        </details>
      </section>
    }
  `,
  styles: `
    :host {
      display: block;
    }

    .cnp {
      border: 1px solid var(--line, #dce4ea);
      border-radius: 10px;
      background: var(--canvas, #f7f9fb);
      padding: 8px 12px;
    }

    .cnp summary {
      cursor: pointer;
      font-size: 12px;
      font-weight: 700;
      color: var(--ink-2, #33475b);
    }

    .cnp-adv {
      color: var(--muted, #5d6d7c);
      font-weight: 500;
    }

    .cnp-advertencias {
      margin: 8px 0 0;
      padding-left: 18px;
      color: var(--muted, #5d6d7c);
      font-size: 12px;
      line-height: 1.45;
    }

    .cnp-lista {
      margin: 8px 0 0;
      padding: 0;
      list-style: none;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .cnp-item {
      padding: 8px 10px;
      border: 1px solid var(--line, #dce4ea);
      border-radius: 8px;
      background: var(--paper, #fff);
    }

    .cnp-texto {
      margin: 0 0 4px;
      padding-left: 8px;
      border-left: 3px solid var(--blue, #1f5597);
      color: var(--ink, #17283a);
      font-size: 12px;
      line-height: 1.45;
    }

    .cnp-meta {
      display: flex;
      flex-wrap: wrap;
      gap: 4px 10px;
      font-size: 11.5px;
    }

    .cnp-campo {
      color: var(--blue, #1f5597);
      font-weight: 600;
    }

    .cnp-motivo {
      color: var(--muted, #5d6d7c);
    }

    .cnp-acciones {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-top: 6px;
    }

    .cnp-btn {
      padding: 3px 8px;
      border: 1px solid var(--line, #dce4ea);
      border-radius: 6px;
      background: var(--paper, #fff);
      color: var(--ink-2, #33475b);
      font-size: 11.5px;
      cursor: pointer;
    }

    .cnp-btn:hover {
      background: var(--canvas, #f7f9fb);
    }
  `,
})
export class CamposNoParseadosComponent {
  readonly campos = input<readonly CampoNoParseado[]>([]);
  readonly advertencias = input<readonly string[]>([]);

  readonly usarComoNota = output<string>();
  readonly mapearCampo = output<{ campo: string; texto: string }>();

  etiqueta(campo: string): string {
    return etiquetaCampo(campo);
  }
}
