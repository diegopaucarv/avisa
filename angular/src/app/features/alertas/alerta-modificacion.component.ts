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

/**
 * Ventana dedicada «Solicitar modificación de la alerta».
 *
 * La abre la Dirección OAIPCS desde el menú de la fila. No conoce HTTP: emite
 * el motivo escrito y la pantalla que la contiene hace el PATCH.
 */
@Component({
  selector: 'app-alerta-modificacion',
  imports: [ModalPanelComponent],
  templateUrl: './alerta-modificacion.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: contents;
      --modal-panel-cuerpo-gap: 12px;
    }

    .modal-titulo {
      margin: 0;
      color: #1a2b3e;
      font-size: 12.5px;
      font-weight: 700;
      letter-spacing: 0.05em;
      text-transform: uppercase;
    }

    .modal-texto {
      margin: 0;
      color: #526577;
      font-size: 13px;
      line-height: 1.55;
    }

    .modal-actores {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: 10px;
      margin: 0;
    }

    .modal-actores div {
      padding: 8px 10px;
      border: 1px solid #e8edf1;
      border-radius: 8px;
      background: var(--paper);
    }

    .modal-actores dt {
      color: #8b97a1;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.05em;
      text-transform: uppercase;
    }

    .modal-actores dd {
      margin: 3px 0 0;
      color: #1a2b3e;
      font-size: 13px;
      font-weight: 600;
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
  `,
})
export class AlertaModificacionComponent {
  readonly codigo = input('');
  readonly titulo = input('');
  readonly sitio = input('');
  readonly solicitante = input('Dirección OAIPCS');
  readonly destinatario = input('Sectorista asignado');
  readonly enviando = input(false);
  readonly errorEnvio = input<string | null>(null);

  readonly cerrar = output<void>();
  readonly enviar = output<string>();

  readonly maximo = MAXIMO_MOTIVO;

  readonly motivo = signal('');
  readonly restantes = computed(() => MAXIMO_MOTIVO - this.motivo().length);
  readonly valido = computed(() => this.motivo().trim().length > 0);

  campo(evento: Event): void {
    const area = evento.target as HTMLTextAreaElement;
    this.motivo.set(area.value.slice(0, MAXIMO_MOTIVO));
  }

  confirmar(): void {
    if (!this.valido() || this.enviando()) return;
    this.enviar.emit(this.motivo().trim());
  }
}
