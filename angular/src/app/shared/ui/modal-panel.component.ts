import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';

import { IconoComponent } from './icono.component';
import { esDialogoSuperior, salirModal } from './modal-salida';

/** `drawer` se pega al borde derecho; `centrado` es un diálogo con velo. */
export type VarianteModal = 'drawer' | 'centrado';

/** Ancho del diálogo o drawer. `ancho` sirve para fichas con muchas secciones. */
export type TamanoModal = 'normal' | 'compacto' | 'ancho';

let siguienteId = 0;

/**
 * Primitiva compartida de modal/drawer.
 *
 * Unifica el velo, la cabecera (título, código, subtítulo y cerrar), el cuerpo,
 * el pie, el foco atrapado, `Escape`, la salida animada (`salirModal`) y la
 * guarda de pila (`esDialogoSuperior`). No conoce HTTP ni reglas de negocio:
 * recibe estado/contexto por `input` y emite la intención de cierre por
 * `output`; el contenedor decide qué hacer.
 *
 * Contenido proyectado:
 * - `[modal-icono]` / `[modal-insignia]`: adornos de la fila del título.
 * - `[modal-cabecera]`: contenido extra bajo el subtítulo.
 * - `[modal-acciones]`: botones extra antes del botón de cerrar.
 * - `[modal-subcabecera]`: franja entre la cabecera y el cuerpo.
 * - contenido por defecto: cuerpo desplazable.
 * - `[modal-pie]`: acciones del pie.
 */
@Component({
  selector: 'app-modal-panel',
  imports: [IconoComponent],
  templateUrl: './modal-panel.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: contents;
    }

    .drawer-scrim,
    .modal-scrim {
      position: fixed;
      inset: 0;
      box-sizing: border-box;
    }

    .drawer-scrim {
      display: flex;
      justify-content: flex-end;
      overflow: clip;
    }

    .modal-scrim {
      display: flex;
      align-items: flex-start;
      justify-content: center;
      padding: 20px;
      overflow-x: clip;
      overflow-y: auto;
    }

    .drawer {
      width: min(600px, 100%);
      height: 100%;
      display: flex;
      flex-direction: column;
      background: var(--paper, #fff);
      border-left: 1px solid var(--line, #e2e8ee);
      box-shadow: -22px 0 48px rgba(17, 32, 45, 0.18);
      outline: none;
    }

    .modal {
      width: min(760px, 100%);
      max-height: calc(100vh - 40px);
      display: flex;
      flex-direction: column;
      margin: auto;
      overflow: hidden;
      background: var(--paper, #fff);
      border: 1px solid var(--line, #e6ebef);
      border-radius: 14px;
      box-shadow: 0 24px 60px rgba(17, 32, 45, 0.28);
      outline: none;
    }

    .modal--compacto {
      width: min(560px, 100%);
    }

    .modal--ancho {
      width: min(900px, 100%);
    }

    .drawer--ancho {
      width: min(760px, 100%);
    }

    .modal-panel-cabecera {
      display: flex;
      align-items: var(--modal-panel-cabecera-align, flex-start);
      justify-content: space-between;
      gap: 12px;
      flex: none;
      padding: var(--modal-panel-cabecera-padding, 18px 22px 12px);
      border-bottom: var(--modal-panel-cabecera-border, 1px solid var(--line, #eef2f6));
      background: var(--modal-panel-cabecera-bg, transparent);
    }

    .drawer-scrim .modal-panel-cabecera {
      padding: var(--modal-panel-cabecera-padding, 20px 22px 14px);
    }

    .modal-panel-cabecera-texto {
      min-width: 0;
    }

    .modal-panel-titulo-fila {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
    }

    .modal-panel-cabecera h2 {
      margin: 0;
      color: var(--ink, #1c2a38);
      font-family: var(--font-display);
      font-size: var(--modal-panel-titulo-size, 19px);
      font-weight: 700;
      line-height: 1.3;
    }

    .drawer-scrim .modal-panel-cabecera h2 {
      font-size: var(--modal-panel-titulo-size, 16px);
    }

    .modal-panel-sub {
      margin: 3px 0 0;
      color: var(--muted, #647487);
      font-size: 12.5px;
      line-height: 1.5;
    }

    .modal-panel-codigo {
      margin: 0 0 2px;
      color: #8a98a5;
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.7px;
      text-transform: uppercase;
    }

    .modal-panel-cabecera-acciones {
      display: flex;
      align-items: center;
      gap: 4px;
      flex: none;
    }

    .modal-panel-cuerpo {
      flex: 1 1 auto;
      min-height: 0;
      overflow-y: auto;
      scrollbar-gutter: stable;
      display: flex;
      flex-direction: column;
      gap: var(--modal-panel-cuerpo-gap, 0);
      padding: var(--modal-panel-cuerpo-padding, 16px 22px 4px);
      padding-right: calc(var(--modal-panel-cuerpo-padding-right, 22px) + 12px);
    }

    .drawer-scrim .modal-panel-cuerpo {
      gap: var(--modal-panel-cuerpo-gap, 13px);
      padding: var(--modal-panel-cuerpo-padding, 18px 22px 22px);
      padding-right: calc(var(--modal-panel-cuerpo-padding-right, 22px) + 12px);
    }

    .modal-panel-pie {
      display: flex;
      flex-direction: var(--modal-panel-pie-direction, row);
      align-items: var(--modal-panel-pie-align, center);
      justify-content: var(--modal-panel-pie-justify, flex-end);
      gap: 8px;
      flex: none;
      padding: var(--modal-panel-pie-padding, 14px 22px);
      border-top: 1px solid var(--line, #eef2f6);
      background: var(--modal-panel-pie-bg, #fbfcfd);
    }

    .drawer-scrim .modal-panel-pie {
      padding: var(--modal-panel-pie-padding, 13px 22px);
      background: var(--modal-panel-pie-bg, #fafbfc);
    }

    .modal-panel-cuerpo:empty,
    .modal-panel-pie:empty {
      display: none;
    }
  `,
})
export class ModalPanelComponent {
  readonly titulo = input.required<string>();
  readonly subtitulo = input('');
  /** Código o etiqueta corta sobre el título (p. ej. el código del caso). */
  readonly codigo = input<string | null>(null);
  readonly variante = input<VarianteModal>('drawer');
  readonly tamano = input<TamanoModal>('normal');
  readonly etiquetaCerrar = input('Cerrar');
  readonly cerrarAlFondo = input(true);
  /** Bloquea el cierre mientras una operación está en curso. */
  readonly bloqueado = input(false);
  readonly mostrarCerrar = input(true);
  readonly mostrarCuerpo = input(true);
  readonly mostrarPie = input(true);

  /** Intención de cierre; se emite después de la animación de salida. */
  readonly cerrar = output<void>();

  private readonly idUnico = `modal-panel-${++siguienteId}`;
  readonly tituloId = `${this.idUnico}-titulo`;

  readonly claseScrim = computed(() =>
    this.variante() === 'drawer' ? 'drawer-scrim' : 'modal-scrim',
  );

  readonly clasePanel = computed(() => {
    if (this.variante() === 'drawer') {
      return this.tamano() === 'ancho' ? 'drawer drawer--ancho' : 'drawer';
    }
    if (this.tamano() === 'compacto') return 'modal modal--compacto';
    if (this.tamano() === 'ancho') return 'modal modal--ancho';
    return 'modal';
  });

  private readonly panel = viewChild<ElementRef<HTMLElement>>('panel');
  private readonly destruccion = inject(DestroyRef);

  /** Elemento que tenía el foco al abrir, para devolvérselo al cerrar. */
  private readonly focoPrevio =
    typeof document === 'undefined' ? null : (document.activeElement as HTMLElement | null);

  constructor() {
    afterNextRender(() => this.panel()?.nativeElement.focus({ preventScroll: true }));

    // Escape cierra el diálogo superior de la pila; si hay otro modal encima,
    // la pulsación le corresponde a él.
    const alEscape = (evento: KeyboardEvent): void => {
      if (evento.key !== 'Escape') return;
      if (!esDialogoSuperior(this.panel()?.nativeElement)) return;
      evento.preventDefault();
      this.cerrarConSalida();
    };
    document.addEventListener('keydown', alEscape);

    this.destruccion.onDestroy(() => {
      document.removeEventListener('keydown', alEscape);
      this.focoPrevio?.focus?.();
    });
  }

  /** Cierra con la animación de salida y luego avisa al contenedor. */
  cerrarConSalida(): void {
    if (this.bloqueado()) return;
    salirModal(this.panel()?.nativeElement, () => this.cerrar.emit());
  }

  /** El clic fuera cierra; arrastrar dentro del contenido no. */
  alFondo(evento: MouseEvent): void {
    if (!this.cerrarAlFondo()) return;
    if (evento.target === evento.currentTarget) this.cerrarConSalida();
  }

  alTecla(evento: KeyboardEvent): void {
    if (evento.key === 'Tab') this.atraparFoco(evento);
  }

  /** El panel es modal: Tab y Shift+Tab ciclan dentro de él. */
  private atraparFoco(evento: KeyboardEvent): void {
    const panel = this.panel()?.nativeElement;
    if (!panel) return;

    const enfocables = Array.from(
      panel.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
      ),
    );
    const primero = enfocables[0];
    const ultimo = enfocables[enfocables.length - 1];
    if (!primero || !ultimo) return;

    const activo = document.activeElement;
    if (!evento.shiftKey && activo === ultimo) {
      evento.preventDefault();
      primero.focus();
      return;
    }
    if (evento.shiftKey && (activo === primero || activo === panel || !panel.contains(activo))) {
      evento.preventDefault();
      ultimo.focus();
    }
  }
}
