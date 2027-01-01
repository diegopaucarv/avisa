import { HttpClient } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { urlApi } from '../../core/config/entorno';
import { aErrorApi } from '../../core/http/errores';
import { IconoComponent } from '../../shared/ui/icono.component';
import { ModalPanelComponent } from '../../shared/ui/modal-panel.component';

type RespuestaFormulario = {
  id: string;
  token: string;
  titulo: string;
  filtros: Record<string, unknown>;
  creadoEn: string;
  expiraEn: string | null;
  activo: boolean;
};

type OpcionTab = { valor: string; etiqueta: string };

const TITULO_POR_DEFECTO = 'Formulario de avance de compromisos';
const DIAS_EXPIRACION = 30;

/** Fecha local en `YYYY-MM-DD`, sin cruzar de día por UTC. */
function isoDiaLocal(fecha: Date): string {
  const anio = fecha.getFullYear();
  const mes = String(fecha.getMonth() + 1).padStart(2, '0');
  const dia = String(fecha.getDate()).padStart(2, '0');
  return `${anio}-${mes}-${dia}`;
}

/** Fecha local de hoy más `dias` días, en `YYYY-MM-DD`. */
function fechaEnDias(dias: number): string {
  const fecha = new Date();
  fecha.setDate(fecha.getDate() + dias);
  return isoDiaLocal(fecha);
}

/** Copia al portapapeles con respaldo para navegadores sin `navigator.clipboard`. */
async function copiarTexto(texto: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(texto);
      return true;
    }
  } catch {
    // Cae al respaldo heredado.
  }

  try {
    const area = document.createElement('textarea');
    area.value = texto;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '-1000px';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

/**
 * Ventana modal para generar y compartir un enlace público de formulario de
 * avance de compromisos.
 *
 * Toma los filtros activos de la página y permite sobrescribir unidad, mesa y
 * pestaña antes de llamar a `POST /api/v1/commitments/formularios`. Tras el
 * éxito muestra el enlace público y permite copiarlo.
 */
@Component({
  selector: 'app-compartir-formulario',
  imports: [IconoComponent, ModalPanelComponent],
  templateUrl: './compartir-formulario.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: contents;
      --modal-panel-cuerpo-gap: 13px;
    }

    .compartir-formulario {
      display: flex;
      flex-direction: column;
      gap: 13px;
    }

    .form-field {
      display: flex;
      flex-direction: column;
      gap: 5px;
      min-width: 0;
    }

    .form-label {
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.07em;
      text-transform: uppercase;
      color: var(--muted, #5d6d7c);
    }

    .form-input,
    .form-select {
      width: 100%;
      padding: 8px 10px;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 6px;
      background: var(--paper, #fff);
      color: var(--ink, #17283a);
      font-size: 14px;
      font-family: inherit;
      line-height: 1.4;
      box-sizing: border-box;
    }

    .form-input:focus,
    .form-select:focus {
      outline: 2px solid #cfe0f4;
      outline-offset: 1px;
      border-color: var(--blue, #2455a2);
    }

    .form-hint {
      font-size: 13px;
      line-height: 1.4;
      color: var(--muted, #5d6d7c);
    }

    .form-error {
      margin: 0;
      font-size: 13.5px;
      color: var(--red, #ad4d46);
    }

    .compartir-acciones {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-top: 2px;
    }

    .compartir-exito {
      padding: 10px 12px;
      border: 1px solid #cfe6da;
      border-radius: 8px;
      background: var(--green-pale, #e9f5ef);
      color: var(--green, #34785b);
    }

    .compartir-exito-titulo {
      margin: 0;
      font-size: 13px;
      font-weight: 700;
    }

    .compartir-exito-texto {
      margin: 4px 0 0;
      font-size: 13px;
      line-height: 1.5;
      color: var(--ink, #17283a);
    }

    .compartir-enlace-fila {
      display: flex;
      align-items: stretch;
      gap: 8px;
    }

    .compartir-enlace {
      flex: 1 1 auto;
      min-width: 0;
      font-family: var(--font-mono, ui-monospace, monospace);
      font-size: 12.5px;
    }

    .compartir-expira {
      margin: 0;
      color: var(--muted, #5d6d7c);
      font-size: 13px;
      line-height: 1.5;
    }

    .compartir-expira strong {
      color: var(--ink, #17283a);
    }

    @media (max-width: 560px) {
      .compartir-enlace-fila {
        flex-direction: column;
      }

      .compartir-enlace-fila .button-primary {
        width: 100%;
      }

      .compartir-acciones {
        flex-direction: column-reverse;
      }

      .compartir-acciones button {
        width: 100%;
      }
    }
  `,
})
export class CompartirFormularioComponent {
  private readonly http = inject(HttpClient);
  private readonly destruccion = inject(DestroyRef);

  /** Filtros activos de la página que se copian al formulario. */
  readonly filtros = input<Record<string, string>>({});
  /** Compromisos seleccionados (ids) cuando el enlace se genera desde la tabla. */
  readonly compromisos = input<readonly string[]>([]);
  /** Unidades disponibles para el selector de Área responsable. */
  readonly unidades = input<readonly { valor: string; etiqueta: string }[]>([]);
  /** Mesas de diálogo disponibles para el selector de Origen. */
  readonly mesas = input<readonly { codigo: string; titulo: string }[]>([]);

  readonly cerrado = output<void>();

  readonly titulo = signal(TITULO_POR_DEFECTO);
  readonly unidad = signal('');
  readonly mesa = signal('');
  readonly tab = signal('');
  readonly expiraEn = signal(fechaEnDias(DIAS_EXPIRACION));

  readonly enviando = signal(false);
  readonly error = signal<string | null>(null);
  readonly resultado = signal<RespuestaFormulario | null>(null);
  readonly copiado = signal(false);
  readonly errorCopia = signal<string | null>(null);

  readonly opcionesTab: readonly OpcionTab[] = [
    { valor: '', etiqueta: 'Según filtros actuales' },
    { valor: 'vigentes', etiqueta: 'Vigentes' },
    { valor: 'cumplidos', etiqueta: 'Cumplidos' },
    { valor: 'desestimados', etiqueta: 'Desestimados' },
    { valor: 'todos', etiqueta: 'Todos' },
  ];

  readonly enlace = computed(() => {
    const token = this.resultado()?.token ?? '';
    if (!token) return '';
    const origen = typeof window === 'undefined' ? '' : window.location.origin;
    return `${origen}/formulario-compromisos/${token}`;
  });

  private readonly panel = viewChild(ModalPanelComponent);
  private temporizadorCopiado?: ReturnType<typeof setTimeout>;

  constructor() {
    this.destruccion.onDestroy(() => clearTimeout(this.temporizadorCopiado));
  }

  alEscribirTitulo(evento: Event): void {
    this.titulo.set((evento.target as HTMLInputElement).value);
  }

  alCambiarUnidad(evento: Event): void {
    this.unidad.set((evento.target as HTMLSelectElement).value);
  }

  alCambiarMesa(evento: Event): void {
    this.mesa.set((evento.target as HTMLSelectElement).value);
  }

  alCambiarTab(evento: Event): void {
    this.tab.set((evento.target as HTMLSelectElement).value);
  }

  alCambiarExpiracion(evento: Event): void {
    this.expiraEn.set((evento.target as HTMLInputElement).value);
  }

  /** Filtros efectivos: los activos más las sobrescrituras elegidas. */
  private construirFiltros(): Record<string, unknown> {
    const compromisos = this.compromisos();
    if (compromisos.length > 0) return { compromisos: [...compromisos] };

    const efectivos: Record<string, string> = {};
    for (const [clave, valor] of Object.entries(this.filtros())) {
      if (typeof valor === 'string' && valor.trim() !== '') efectivos[clave] = valor;
    }

    const unidad = this.unidad();
    if (unidad) efectivos['unidad'] = unidad;
    const mesa = this.mesa();
    if (mesa) efectivos['mesa'] = mesa;
    const tab = this.tab();
    if (tab) efectivos['tab'] = tab;

    return efectivos;
  }

  async enviar(evento?: Event): Promise<void> {
    evento?.preventDefault();
    if (this.enviando()) return;

    this.enviando.set(true);
    this.error.set(null);
    this.errorCopia.set(null);
    this.copiado.set(false);

    const cuerpo: {
      titulo?: string;
      filtros: Record<string, unknown>;
      expiraEn?: string;
    } = { filtros: this.construirFiltros() };

    const titulo = this.titulo().trim();
    if (titulo) cuerpo.titulo = titulo;
    const expiraEn = this.expiraEn().trim();
    if (expiraEn) cuerpo.expiraEn = expiraEn;

    try {
      const respuesta = await firstValueFrom(
        this.http.post<RespuestaFormulario>(urlApi('/v1/commitments/formularios'), cuerpo),
      );
      if (!respuesta || typeof respuesta.token !== 'string' || respuesta.token === '') {
        this.error.set('La respuesta no incluyó el enlace del formulario.');
        return;
      }
      this.resultado.set(respuesta);
    } catch (fallo) {
      const api = aErrorApi(fallo, 'No se pudo crear el formulario para compartir.');
      this.error.set(api.message);
    } finally {
      this.enviando.set(false);
    }
  }

  async copiarEnlace(): Promise<void> {
    const enlace = this.enlace();
    if (!enlace) return;

    const ok = await copiarTexto(enlace);
    if (!ok) {
      this.copiado.set(false);
      this.errorCopia.set('No se pudo copiar. Seleccione el enlace y use Ctrl + C.');
      return;
    }

    this.copiado.set(true);
    this.errorCopia.set(null);
    clearTimeout(this.temporizadorCopiado);
    this.temporizadorCopiado = setTimeout(() => this.copiado.set(false), 1800);
  }

  seleccionarEnlace(evento: Event): void {
    (evento.target as HTMLInputElement).select();
  }

  /** Fecha `YYYY-MM-DD` legible en español; si no se puede interpretar, la deja igual. */
  fechaTexto(iso: string): string {
    const partes = iso.slice(0, 10).split('-');
    const anio = Number(partes[0]);
    const mes = Number(partes[1]);
    const dia = Number(partes[2]);
    if (!anio || !mes || !dia) return iso;

    const fecha = new Date(anio, mes - 1, dia);
    if (Number.isNaN(fecha.getTime())) return iso;

    return new Intl.DateTimeFormat('es', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(fecha);
  }
}
