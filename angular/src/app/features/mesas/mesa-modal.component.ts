import { HttpClient } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { urlApi } from '../../core/config/entorno';
import { aErrorApi } from '../../core/http/errores';
import { ModalPanelComponent } from '../../shared/ui/modal-panel.component';
import {
  ESTADOS_VIGENCIA,
  NATURALEZAS,
  aMesa,
  type Mesa,
  type MesaFicha,
  type NaturalezaMesa,
  type EstadoVigencia,
} from './mesa.mapeo';

/**
 * Alta y edición canónica de una mesa de diálogo.
 *
 * Reutiliza `app-modal-panel` (velo, cabecera, foco, Escape y salida animada).
 * Acepta el contexto del caso, la reunión o la organización para precargar los
 * campos editables sin perder el hilo de la pantalla de origen.
 *
 * Contrato API: `POST /api/v1/mesas` y `PATCH /api/v1/mesas/{codigo}`. Hoy el
 * backend sólo expone `GET` para mesas; el formulario queda listo y declara el
 * hueco con el error que devuelva la API (ver `docs/08_requisitos_avanzado/09_refactor_spec.md`).
 */
@Component({
  selector: 'app-mesa-modal',
  imports: [ModalPanelComponent],
  templateUrl: './mesa-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: contents;
    }
    .mesa-form {
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .mesa-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px 16px;
    }
    .mesa-grid label,
    .mesa-campo {
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 0;
      color: var(--ink-2, #33475b);
      font-size: 12.5px;
      font-weight: 600;
    }
    .mesa-ancho {
      grid-column: 1 / -1;
    }
    .mesa-grid input:not([type='checkbox']),
    .mesa-grid select,
    .mesa-grid textarea {
      width: 100%;
      box-sizing: border-box;
      padding: 8px 10px;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 8px;
      background: var(--paper, #fff);
      color: var(--ink, #17283a);
      font: inherit;
      font-weight: 400;
    }
    .mesa-grid textarea {
      resize: vertical;
    }
    .mesa-check {
      flex-direction: row !important;
      align-items: center;
      gap: 8px !important;
      font-weight: 500;
    }
    .mesa-pista {
      color: var(--muted, #5d6d7c);
      font-size: 11.5px;
      font-weight: 400;
      line-height: 1.4;
    }
    .mesa-error {
      margin: 0;
      padding: 8px 10px;
      border-radius: 8px;
      background: #fdeceb;
      color: #a3402f;
      font-size: 12.5px;
    }
    @media (max-width: 640px) {
      .mesa-grid {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class MesaModalComponent {
  /** Mesa a editar; `null` para alta. */
  readonly mesa = input<MesaFicha | null>(null);
  /** Contexto heredado de la pantalla de origen. */
  readonly regionCaso = input('');
  readonly caso = input<string | null>(null);
  readonly reunion = input<string | null>(null);
  readonly organizacion = input<string | null>(null);

  readonly cerrar = output<void>();
  readonly guardado = output<Mesa>();

  private readonly http = inject(HttpClient);
  private readonly destruccion = inject(DestroyRef);

  readonly naturalezas = NATURALEZAS;
  readonly vigencias = ESTADOS_VIGENCIA;

  readonly codigo = signal('');
  readonly titulo = signal('');
  readonly tipoInstrumento = signal('');
  readonly naturaleza = signal<NaturalezaMesa>('No definida');
  readonly estadoVigencia = signal<EstadoVigencia>('Sin fecha');
  readonly ambito = signal('');
  readonly esNacional = signal(false);
  readonly fechaInstalacion = signal('');
  readonly fechaFinVigencia = signal('');
  readonly objetivo = signal('');
  readonly baseLegal = signal('');
  readonly fechaNorma = signal('');
  readonly rolProduce = signal('');
  readonly linkEvidencia = signal('');
  readonly docDesignacion = signal('');
  readonly priorizado = signal(false);
  readonly casoCodigo = signal('');

  readonly enviando = signal(false);
  readonly error = signal<string | null>(null);

  readonly esEdicion = computed(() => this.mesa() !== null);
  readonly tituloModal = computed(() =>
    this.esEdicion() ? 'Editar mesa de diálogo' : 'Nueva mesa de diálogo',
  );
  readonly subtituloModal = computed(() =>
    this.esEdicion()
      ? 'Actualice la ficha del espacio de diálogo sin salir de la vista.'
      : 'Registre el espacio de diálogo y su marco de vigencia.',
  );

  private ultimoId: string | null = null;

  constructor() {
    effect(() => {
      const mesa = this.mesa();
      const id = mesa?.id ?? null;
      const region = this.regionCaso().trim();
      const caso = this.caso()?.trim() ?? '';
      if (mesa && id === this.ultimoId) return;
      this.ultimoId = id;

      untracked(() => {
        if (mesa) {
          this.codigo.set(mesa.codigo);
          this.titulo.set(mesa.titulo);
          this.tipoInstrumento.set(mesa.tipoInstrumento ?? '');
          this.naturaleza.set(mesa.naturaleza);
          this.estadoVigencia.set(mesa.estadoVigencia);
          this.ambito.set(mesa.ambitoDetalle ?? mesa.ambito ?? '');
          this.esNacional.set(mesa.esNacional);
          this.fechaInstalacion.set(mesa.fechaInstalacion ?? '');
          this.fechaFinVigencia.set(mesa.fechaFinVigencia ?? '');
          this.objetivo.set(mesa.objetivo ?? '');
          this.baseLegal.set(mesa.baseLegal ?? '');
          this.fechaNorma.set(mesa.fechaNorma ?? '');
          this.rolProduce.set(mesa.rolProduce ?? '');
          this.linkEvidencia.set(mesa.linkEvidencia ?? '');
          this.docDesignacion.set(mesa.docDesignacion ?? '');
          this.priorizado.set(mesa.priorizado);
          this.casoCodigo.set(mesa.casoCodigo ?? '');
          return;
        }

        // Alta: hereda el contexto disponible sin inventar valores ni pisar
        // lo que el usuario ya haya escrito.
        if (region && !this.ambito()) this.ambito.set(region);
        if (caso && !this.casoCodigo()) this.casoCodigo.set(caso);
      });
    });
  }

  guardar(evento: Event): void {
    evento.preventDefault();
    if (this.enviando()) return;

    const error = this.validar();
    if (error) {
      this.error.set(error);
      return;
    }

    const payload: Record<string, unknown> = {
      codigo: this.codigo().trim(),
      titulo: this.titulo().trim(),
      tipoInstrumento: this.tipoInstrumento().trim() || null,
      naturaleza: this.naturaleza(),
      estadoVigencia: this.estadoVigencia(),
      ambito: this.ambito().trim() || null,
      esNacional: this.esNacional(),
      fechaInstalacion: this.fechaInstalacion() || null,
      fechaFinVigencia: this.fechaFinVigencia() || null,
      objetivo: this.objetivo().trim() || null,
      baseLegal: this.baseLegal().trim() || null,
      fechaNorma: this.fechaNorma() || null,
      rolProduce: this.rolProduce().trim() || null,
      linkEvidencia: this.linkEvidencia().trim() || null,
      docDesignacion: this.docDesignacion().trim() || null,
      priorizado: this.priorizado(),
      casoCodigo: this.casoCodigo().trim() || null,
    };

    const actual = this.mesa();
    const peticion = actual
      ? this.http.patch<unknown>(urlApi(`/v1/mesas/${encodeURIComponent(actual.codigo)}`), payload)
      : this.http.post<unknown>(urlApi('/v1/mesas'), payload);

    this.enviando.set(true);
    this.error.set(null);
    peticion.pipe(takeUntilDestroyed(this.destruccion)).subscribe({
      next: (respuesta) => {
        this.enviando.set(false);
        this.guardado.emit(aMesa(respuesta));
      },
      error: (fallo: unknown) => {
        this.enviando.set(false);
        this.error.set(aErrorApi(fallo, 'No se pudo guardar la mesa.').message);
      },
    });
  }

  private validar(): string | null {
    if (!this.codigo().trim()) return 'El código de la mesa es obligatorio.';
    if (!this.titulo().trim()) return 'El título de la mesa es obligatorio.';
    if (
      this.fechaInstalacion() &&
      this.fechaFinVigencia() &&
      this.fechaFinVigencia() < this.fechaInstalacion()
    ) {
      return 'El fin de vigencia no puede ser anterior a la instalación.';
    }
    return null;
  }
}
