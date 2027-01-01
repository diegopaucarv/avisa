import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  output,
  signal,
} from '@angular/core';

import type { Riesgo } from '../../dominio/modelos';
import { IconoComponent } from '../../shared/ui/icono.component';
import { EMOJI_SECCION } from '../../shared/ui/entidad-emojis';
import { ModalPanelComponent } from '../../shared/ui/modal-panel.component';
import { claveRiesgo } from './alerta.mapeo';
import { copiarAlPortapapeles } from './portapapeles';

/**
 * Ventana «Enviar alerta por mensajería instantánea».
 *
 * Muestra en sólo lectura el mensaje generado desde la alerta con la sintaxis
 * de WhatsApp (negritas `*` y emojis) y permite copiarlo al portapapeles.
 *
 * No conoce HTTP ni persiste nada: el texto llega ya armado por `mensaje` y
 * copiar es una operación local, sin permiso del backend. Ese texto puede
 * incluir ya la sección «📎 Caso vinculado»: la pantalla que abre la ventana es
 * quien pide el caso y arma la plantilla.
 */
@Component({
  selector: 'app-alerta-whatsapp',
  imports: [IconoComponent, ModalPanelComponent],
  templateUrl: './alerta-whatsapp.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: contents;
      --modal-panel-cuerpo-gap: 12px;
    }

    .modal-contexto {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 2px 8px;
      margin: 0;
      color: #5d6d7c;
      font-size: 11.5px;
      font-weight: 400;
    }

    .modal-contexto span:not(:first-child)::before {
      content: '·';
      margin-right: 8px;
      color: #b6c2cd;
    }

    /*
     * El riesgo conserva el color de la tabla, sin el peso de la negrita del
     * resto del contexto: mismo lenguaje que la celda de título. La ventana
     * tiene fondo blanco en ambos temas, así que usa los tonos claros fijos.
     */
    .alerta-riesgo {
      font-weight: 400;
    }

    .alerta-riesgo.risk-bajo {
      color: #1f5597;
    }

    .alerta-riesgo.risk-medio {
      color: #93621d;
    }

    .alerta-riesgo.risk-alto {
      color: #ad4d46;
    }

    .modal-cabecera-cuerpo {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 10px;
    }

    .modal-titulo {
      margin: 0;
      color: #1a2b3e;
      font-size: 12.5px;
      font-weight: 700;
      letter-spacing: 0.05em;
      text-transform: uppercase;
    }

    .contador {
      color: #8b97a1;
      font-size: 11.5px;
    }

    .mensaje {
      width: 100%;
      min-height: 320px;
      padding: 12px 14px;
      border: 1px solid #e0e6ec;
      border-radius: 10px;
      background: var(--paper);
      color: #1a2b3e;
      font:
        500 13px/22px ui-monospace,
        'SFMono-Regular',
        'Menlo',
        'Consolas',
        monospace;
      white-space: pre-wrap;
      resize: vertical;
    }

    .mensaje[readonly] {
      cursor: default;
    }

    .mensaje:focus {
      outline: 2px solid #c9d8ea;
      outline-offset: 1px;
      background: var(--paper);
    }
  `,
})
export class AlertaWhatsappComponent {
  readonly codigo = input('');
  readonly titulo = input('');
  readonly sitio = input('');
  readonly riesgo = input<Riesgo>('Bajo');
  /** Texto de la alerta ya generado con la sintaxis de WhatsApp. */
  readonly mensaje = input('');

  readonly cerrar = output<void>();
  /** Emitido tras copiar el mensaje, para registrar el consumo en la API. */
  readonly uso = output<void>();

  readonly texto = signal('');
  readonly emoji = EMOJI_SECCION;
  readonly copiado = signal(false);
  readonly errorCopia = signal<string | null>(null);

  readonly caracteres = computed(() => this.texto().length);
  readonly etiquetaRiesgo = computed(() =>
    this.riesgo() === 'Alto' ? 'alto' : this.riesgo() === 'Medio' ? 'moderado' : 'bajo',
  );

  /** Clase con el color del nivel, la misma que usa la celda de la tabla. */
  readonly claseRiesgo = computed(() => `alerta-riesgo risk-${claveRiesgo(this.riesgo())}`);

  constructor() {
    // Sólo se resiembra cuando el mensaje de entrada cambia de verdad: el
    // cuerpo es de sólo lectura y la confirmación de copia caduca con el texto.
    let firma: string | null = null;
    effect(() => {
      const entrante = this.mensaje();
      if (entrante === firma) return;
      firma = entrante;
      this.texto.set(entrante);
      this.copiado.set(false);
      this.errorCopia.set(null);
    });
  }

  async copiar(): Promise<void> {
    const ok = await copiarAlPortapapeles(this.texto());
    if (ok) {
      this.copiado.set(true);
      this.errorCopia.set(null);
      this.uso.emit();
      return;
    }
    this.copiado.set(false);
    this.errorCopia.set('No se pudo copiar. Seleccione el texto y use Ctrl + C.');
  }
}
