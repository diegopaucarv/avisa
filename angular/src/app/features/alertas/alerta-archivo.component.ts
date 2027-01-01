import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
  signal,
} from '@angular/core';

import { ModalPanelComponent } from '../../shared/ui/modal-panel.component';

const MAXIMO_MOTIVO = 500;
const MINIMO_MOTIVO = 10;

/** `archivar` marca la alerta; `desarchivar` la devuelve a las colas de trabajo. */
export type ModoArchivo = 'archivar' | 'desarchivar';

/**
 * Ventana dedicada «Archivar alerta sin caso».
 *
 * Archivar no es anular: sólo saca la alerta de las colas de trabajo con un
 * motivo y el registro de quién lo hizo. No conoce HTTP: emite el motivo y la
 * pantalla que la contiene hace el POST/DELETE a `/v1/alerts/:id/archivar`.
 */
@Component({
  selector: 'app-alerta-archivo',
  imports: [ModalPanelComponent],
  templateUrl: './alerta-archivo.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: contents;
      --modal-panel-cuerpo-gap: 12px;
    }

    .modal-texto {
      margin: 0;
      color: #526577;
      font-size: 13px;
      line-height: 1.55;
    }

    .modal-aviso {
      margin: 0;
      padding: 9px 11px;
      border-left: 3px solid #c9d8ea;
      border-radius: 6px;
      background: #f5f8fc;
      color: #526577;
      font-size: 12.5px;
      line-height: 1.5;
    }

    .contador {
      color: #8b97a1;
      font-size: 11.5px;
      text-align: right;
    }

    .campo-error {
      margin: 0;
      color: #a3402f;
      font-size: 12px;
      line-height: 1.45;
    }
  `,
})
export class AlertaArchivoComponent {
  readonly modo = input<ModoArchivo>('archivar');
  readonly codigo = input('');
  readonly titulo = input('');
  readonly sitio = input('');
  readonly motivoActual = input<string | null>(null);
  readonly enviando = input(false);
  readonly errorEnvio = input<string | null>(null);

  readonly cerrar = output<void>();
  readonly confirmar = output<string | null>();

  readonly maximo = MAXIMO_MOTIVO;
  readonly minimo = MINIMO_MOTIVO;

  readonly esArchivar = computed(() => this.modo() === 'archivar');
  readonly motivo = signal('');
  private readonly intentado = signal(false);

  readonly longitud = computed(() => this.motivo().trim().length);

  readonly errorMotivo = computed(() => {
    if (!this.esArchivar()) return null;
    const longitud = this.longitud();
    if (longitud >= MINIMO_MOTIVO) return null;
    if (longitud === 0) {
      return this.intentado() ? 'El motivo del archivo es obligatorio.' : null;
    }
    return `El motivo debe tener al menos ${MINIMO_MOTIVO} caracteres (faltan ${
      MINIMO_MOTIVO - longitud
    }).`;
  });

  readonly valido = computed(() => !this.esArchivar() || this.longitud() >= MINIMO_MOTIVO);

  campo(evento: Event): void {
    const area = evento.target as HTMLTextAreaElement;
    this.motivo.set(area.value.slice(0, MAXIMO_MOTIVO));
  }

  alConfirmar(): void {
    if (this.enviando()) return;
    if (!this.esArchivar()) {
      this.confirmar.emit(null);
      return;
    }
    this.intentado.set(true);
    if (!this.valido()) return;
    this.confirmar.emit(this.motivo().trim());
  }
}
