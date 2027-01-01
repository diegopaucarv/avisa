import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
  signal,
} from '@angular/core';

import { ModalPanelComponent } from './modal-panel.component';

/** `anular` escribe el borrado lógico; `restaurar` lo revierte. */
export type ModoAnulacion = 'anular' | 'restaurar';

/** Resultado que el panel entrega al contenedor para que ejecute la petición. */
export type ResultadoAnulacion = {
  modo: ModoAnulacion;
  /** `null` al restaurar: el backend no exige motivo para restaurar. */
  motivo: string | null;
};

/**
 * Panel lateral de anulación y restauración de un registro.
 *
 * Mismo patrón que `EventoPanelComponent` y `AlertaPanelComponent`: diálogo
 * modal (`role="dialog"`, `aria-modal`), cierre con Escape o con el fondo, foco
 * encerrado con Tab y devuelto al disparador al cerrar.
 *
 * No conoce HTTP: valida el motivo y emite `hecho`; el contenedor decide la
 * petición (`POST …/anular`, `DELETE …` o `POST …/restaurar`) y le devuelve
 * `enviando` y `errorEnvio` para que el estado se vea aquí.
 */
@Component({
  selector: 'app-anular-panel',
  imports: [ModalPanelComponent],
  templateUrl: './anular-panel.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: contents;
    }

    .anular-formulario {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    .anular-formulario-acciones {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-top: 2px;
    }

    .anular-contador {
      display: block;
      text-align: right;
    }

    .anular-confirmacion {
      margin: 0;
      color: #465a6c;
      font-size: 13.5px;
      line-height: 1.6;
    }

    .anular-confirmacion strong {
      color: #1c2a38;
    }

    .anular-aviso,
    .anular-bloqueo {
      margin: 0;
      padding: 9px 11px;
      border-radius: 6px;
      font-size: 13px;
      line-height: 1.55;
    }

    .anular-aviso {
      border: 1px solid #e6e0cf;
      background: #fdfaf1;
      color: #7d6a35;
    }

    .anular-bloqueo {
      border: 1px solid #f0d9d5;
      background: var(--red-pale);
      color: #a3402f;
    }
  `,
})
export class AnularPanelComponent {
  readonly modo = input<ModoAnulacion>('anular');
  /** Sustantivo que se muestra: «caso», «alerta», «compromiso», «documento». */
  readonly entidad = input('registro');
  readonly codigo = input<string | null>(null);
  /** Muestra el aviso de cascada (un caso arrastra sus dependencias). */
  readonly cascada = input(false);
  readonly detalleCascada = input('sus registros dependientes');
  readonly motivoMinimo = input(10);
  readonly enviando = input(false);
  readonly errorEnvio = input<string | null>(null);
  readonly puedeConfirmar = input(true);
  /** Motivo por el que la operación no procede; `null` cuando no hay bloqueo. */
  readonly bloqueo = input<string | null>(null);

  readonly cerrar = output<void>();
  readonly hecho = output<ResultadoAnulacion>();

  readonly esAnular = computed(() => this.modo() === 'anular');
  readonly motivo = signal('');

  private readonly intentado = signal(false);

  readonly longitud = computed(() => this.motivo().trim().length);

  /** Error del campo; no se muestra hasta que se escribe o se intenta enviar. */
  readonly errorMotivo = computed(() => {
    if (!this.esAnular()) return null;
    const minimo = Math.max(1, this.motivoMinimo());
    const longitud = this.longitud();
    if (longitud >= minimo) return null;
    if (longitud === 0) {
      return this.intentado() ? 'El motivo de la anulación es obligatorio.' : null;
    }
    return `El motivo debe tener al menos ${minimo} caracteres (faltan ${minimo - longitud}).`;
  });

  /** `aria-describedby` del textarea: contador y, si hay fallo, su mensaje. */
  readonly descritoPor = computed(() =>
    this.errorMotivo() ? 'anular-motivo-contador anular-motivo-error' : 'anular-motivo-contador',
  );

  alEscribir(evento: Event): void {
    const objetivo = evento.target as HTMLTextAreaElement;
    this.motivo.set(objetivo.value);
  }

  alEnviarFormulario(evento: Event): void {
    evento.preventDefault();
    this.confirmar();
  }

  confirmar(): void {
    if (this.enviando() || !this.puedeConfirmar() || this.bloqueo()) return;

    if (this.esAnular()) {
      this.intentado.set(true);
      if (this.errorMotivo()) return;
      this.hecho.emit({ modo: 'anular', motivo: this.motivo().trim() });
      return;
    }

    // El backend restaura sin cuerpo ni motivo: basta la confirmación.
    this.hecho.emit({ modo: 'restaurar', motivo: null });
  }
}
