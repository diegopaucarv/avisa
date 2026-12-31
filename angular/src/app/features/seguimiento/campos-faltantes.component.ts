import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { etiquetaCampo, type CampoFaltante } from './seguimiento.mapeo';

/**
 * Panel HITL de campos faltantes e inferidos.
 *
 * Muestra los campos que faltan agrupados por nivel de obligatoriedad
 * (`bloqueante`, `recomendado`, `opcional`) y los campos que el LLM dedujo
 * (`inferidos · revisar`). Ver `docs/09_patrones/PATRONES_HITL_CAMPOS_FALTANTES.md`.
 */
@Component({
  selector: 'app-campos-faltantes',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="cf" aria-label="Campos faltantes e inferidos">
      <header class="cf-cabecera">
        <strong>{{ titulo() }}</strong>
        <span class="cf-resumen" role="status">
          @if (bloqueantes().length > 0) {
            <span class="cf-pill cf-pill-bloqueante">{{ bloqueantes().length }} bloqueante(s)</span>
          }
          @if (recomendados().length > 0) {
            <span class="cf-pill cf-pill-recomendado">{{ recomendados().length }} recomendado(s)</span>
          }
          @if (opcionales().length > 0) {
            <span class="cf-pill cf-pill-opcional">{{ opcionales().length }} opcional(es)</span>
          }
          @if (inferidos().length > 0) {
            <span class="cf-pill cf-pill-inferido">{{ inferidos().length }} inferido(s)</span>
          }
          @if (total() === 0) {
            <span class="cf-pill cf-pill-ok">Sin faltantes</span>
          }
        </span>
      </header>

      @if (bloqueantes().length > 0) {
        <div class="cf-grupo cf-grupo-bloqueante">
          <h5>Obligatorios ({{ bloqueantes().length }})</h5>
          <ul>
            @for (item of bloqueantes(); track item.campo) {
              <li>
                <span class="cf-campo">{{ etiqueta(item.campo) }}</span>
                <span class="cf-motivo">{{ item.motivo }}</span>
                @if (item.sugerencia) {
                  <span class="cf-sugerencia">Sugerido: {{ item.sugerencia }}</span>
                }
              </li>
            }
          </ul>
        </div>
      }

      @if (recomendados().length > 0) {
        <details class="cf-grupo cf-grupo-recomendado">
          <summary>Recomendado completar ({{ recomendados().length }})</summary>
          <ul>
            @for (item of recomendados(); track item.campo) {
              <li>
                <span class="cf-campo">{{ etiqueta(item.campo) }}</span>
                <span class="cf-motivo">{{ item.motivo }}</span>
              </li>
            }
          </ul>
        </details>
      }

      @if (opcionales().length > 0) {
        <details class="cf-grupo cf-grupo-opcional">
          <summary>Opcionales ({{ opcionales().length }})</summary>
          <ul>
            @for (item of opcionales(); track item.campo) {
              <li>
                <span class="cf-campo">{{ etiqueta(item.campo) }}</span>
                <span class="cf-motivo">{{ item.motivo }}</span>
              </li>
            }
          </ul>
        </details>
      }

      @if (inferidos().length > 0) {
        <details class="cf-grupo cf-grupo-inferido" open>
          <summary>Inferidos · revisar ({{ inferidos().length }})</summary>
          <ul class="cf-inferidos">
            @for (campo of inferidos(); track campo) {
              <li>
                <span class="cf-badge-inferido">Inferido</span>
                <span class="cf-campo">{{ etiqueta(campo) }}</span>
              </li>
            }
          </ul>
        </details>
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
    }

    .cf {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 10px 12px;
      border: 1px solid var(--line, #dce4ea);
      border-radius: 10px;
      background: var(--paper, #fff);
    }

    .cf-cabecera {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 6px 10px;
      font-size: 12.5px;
    }

    .cf-resumen {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }

    .cf-pill {
      display: inline-flex;
      align-items: center;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 700;
    }

    .cf-pill-bloqueante {
      background: var(--red-pale);
      color: #a3402f;
    }

    .cf-pill-recomendado {
      background: var(--amber-pale);
      color: #8a5a00;
    }

    .cf-pill-opcional {
      background: var(--canvas, #f7f9fb);
      color: var(--muted, #5d6d7c);
    }

    .cf-pill-inferido {
      background: var(--blue-pale);
      color: #1f5597;
    }

    .cf-pill-ok {
      background: var(--green-pale);
      color: #1f6b3a;
    }

    .cf-grupo {
      border-left: 3px solid var(--line, #dce4ea);
      padding-left: 10px;
    }

    .cf-grupo-bloqueante {
      border-left-color: var(--red, #c0392b);
    }

    .cf-grupo-recomendado {
      border-left-color: var(--amber, #d68910);
    }

    .cf-grupo-inferido {
      border-left-color: var(--blue, #1f5597);
    }

    .cf-grupo h5,
    .cf-grupo summary {
      margin: 0 0 4px;
      font-size: 12px;
      font-weight: 700;
      color: var(--ink-2, #33475b);
      cursor: default;
    }

    .cf-grupo summary {
      cursor: pointer;
    }

    .cf-grupo ul {
      margin: 0;
      padding: 0;
      list-style: none;
      display: flex;
      flex-direction: column;
      gap: 3px;
    }

    .cf-grupo li {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: 4px 8px;
      font-size: 12px;
      line-height: 1.4;
    }

    .cf-campo {
      font-weight: 600;
      color: var(--ink, #17283a);
    }

    .cf-motivo {
      color: var(--muted, #5d6d7c);
    }

    .cf-sugerencia {
      color: var(--blue, #1f5597);
      font-style: italic;
    }

    .cf-inferidos li {
      align-items: center;
    }

    .cf-badge-inferido {
      display: inline-flex;
      align-items: center;
      padding: 1px 6px;
      border-radius: 999px;
      background: var(--blue-pale);
      color: #1f5597;
      font-size: 10px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.02em;
    }
  `,
})
export class CamposFaltantesComponent {
  readonly faltantes = input<readonly CampoFaltante[]>([]);
  readonly camposInferidos = input<readonly string[]>([]);
  readonly titulo = input('Para completar antes de guardar');

  readonly bloqueantes = computed(() =>
    this.faltantes().filter((item) => item.nivel === 'bloqueante'),
  );
  readonly recomendados = computed(() =>
    this.faltantes().filter((item) => item.nivel === 'recomendado'),
  );
  readonly opcionales = computed(() =>
    this.faltantes().filter((item) => item.nivel === 'opcional'),
  );
  readonly inferidos = computed(() => this.camposInferidos());
  readonly total = computed(
    () =>
      this.bloqueantes().length +
      this.recomendados().length +
      this.opcionales().length +
      this.inferidos().length,
  );

  etiqueta(campo: string): string {
    return etiquetaCampo(campo);
  }
}
