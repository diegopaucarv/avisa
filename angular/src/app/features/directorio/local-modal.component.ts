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
import {
  territoriosDeColumnas,
  type AmbitoGeografico,
} from '../../core/territorio/ambito';
import { AmbitoGeograficoComponent } from '../../shared/ui/ambito-geografico.component';
import { ModalPanelComponent } from '../../shared/ui/modal-panel.component';
import { aLocalDirectorio, type LocalDirectorio } from './local.mapeo';

/**
 * Alta y edición canónica de un local del directorio.
 *
 * Reutiliza `app-modal-panel` y hereda el contexto del caso, la reunión o la
 * organización cuando el contenedor lo conoce (la región precarga el campo
 * editable). El contrato de escritura es `POST /api/v1/locales` y
 * `PATCH /api/v1/locales/{id}`; hoy el backend sólo expone `GET`, así que el
 * formulario queda listo y declara el hueco con el error de la API.
 */
@Component({
  selector: 'app-local-modal',
  imports: [ModalPanelComponent, AmbitoGeograficoComponent],
  templateUrl: './local-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: contents;
    }
    .local-form {
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .local-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px 16px;
    }
    .local-grid label,
    .local-campo {
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 0;
      color: var(--ink-2, #33475b);
      font-size: 12.5px;
      font-weight: 600;
    }
    .local-ancho {
      grid-column: 1 / -1;
    }
    .local-grid input:not([type='checkbox']),
    .local-grid select,
    .local-grid textarea {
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
    .local-grid textarea {
      resize: vertical;
    }
    .local-check {
      flex-direction: row !important;
      align-items: center;
      gap: 8px !important;
      font-weight: 500;
    }
    .local-pista {
      color: var(--muted, #5d6d7c);
      font-size: 11.5px;
      font-weight: 400;
      line-height: 1.4;
    }
    .local-error {
      margin: 0;
      padding: 8px 10px;
      border-radius: 8px;
      background: var(--red-pale);
      color: #a3402f;
      font-size: 12.5px;
    }
    @media (max-width: 640px) {
      .local-grid {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class LocalModalComponent {
  /** Local a editar; `null` para alta. */
  readonly local = input<LocalDirectorio | null>(null);
  /** Contexto heredado de la pantalla de origen. */
  readonly regionCaso = input('');
  readonly caso = input<string | null>(null);
  readonly reunion = input<string | null>(null);
  readonly organizacion = input<string | null>(null);
  /** Nombre con el que se abre el alta desde el buscador «buscar o crear». */
  readonly nombreInicial = input('');

  readonly cerrar = output<void>();
  readonly guardado = output<LocalDirectorio>();

  private readonly http = inject(HttpClient);
  private readonly destruccion = inject(DestroyRef);

  readonly codigo = signal('');
  readonly nombre = signal('');
  readonly direccion = signal('');
  readonly distrito = signal('');
  readonly provincia = signal('');
  readonly region = signal('');
  readonly distritoId = signal<number | null>(null);
  readonly ubicacionRef = signal('');
  readonly aforo = signal('');
  readonly ingresos = signal('');
  readonly tieneProyector = signal(false);
  readonly tieneEquiposComputo = signal(false);
  readonly tieneAudioMicro = signal(false);
  readonly responsable = signal('');
  readonly contactoCelular = signal('');
  readonly contactoEmail = signal('');
  readonly recomendacion = signal('');
  readonly disponible = signal(true);

  readonly enviando = signal(false);
  readonly error = signal<string | null>(null);

  readonly territoriosIniciales = computed(() =>
    territoriosDeColumnas({
      region: this.region(),
      provincia: this.provincia(),
      distrito: this.distrito(),
      distritoId: this.distritoId() ?? this.local()?.distritoId ?? null,
    }),
  );

  readonly esEdicion = computed(() => this.local() !== null);
  readonly tituloModal = computed(() =>
    this.esEdicion() ? 'Editar local' : 'Nuevo local',
  );
  readonly subtituloModal = computed(() =>
    this.esEdicion()
      ? 'Actualice los datos operativos y de contacto del local.'
      : 'Registre la sede donde se reúnen los espacios de diálogo.',
  );

  private ultimoId: string | null = null;

  constructor() {
    effect(() => {
      const inicial = this.nombreInicial().trim();
      if (!inicial) return;
      untracked(() => {
        if (!this.nombre()) this.nombre.set(inicial);
      });
    });

    effect(() => {
      const local = this.local();
      const id = local?.id ?? null;
      const region = this.regionCaso().trim();
      if (local && id === this.ultimoId) return;
      this.ultimoId = id;

      untracked(() => {
        if (local) {
          this.codigo.set(local.codigo);
          this.nombre.set(local.nombre);
          this.direccion.set(local.direccion ?? '');
          this.distrito.set(local.distrito ?? '');
          this.provincia.set(local.provincia ?? '');
          this.region.set(local.region ?? '');
          this.distritoId.set(local.distritoId ?? null);
          this.ubicacionRef.set(local.ubicacionRef ?? '');
          this.aforo.set(local.aforo === null ? '' : String(local.aforo));
          this.ingresos.set(local.ingresos ?? '');
          this.tieneProyector.set(local.tieneProyector === true);
          this.tieneEquiposComputo.set(local.tieneEquiposComputo === true);
          this.tieneAudioMicro.set(local.tieneAudioMicro === true);
          this.responsable.set(local.contactoNombre ?? local.responsable ?? '');
          this.contactoCelular.set(local.contactoCelular ?? local.telefono ?? '');
          this.contactoEmail.set(local.contactoEmail ?? local.correo ?? '');
          this.recomendacion.set(local.recomendacion ?? '');
          this.disponible.set(local.disponible);
          return;
        }

        if (region && !this.region()) this.region.set(region);
      });
    });
  }

  alCambiarAmbito(ambito: AmbitoGeografico): void {
    this.region.set(ambito.region);
    this.provincia.set(ambito.provincia);
    this.distrito.set(ambito.distrito);
    this.distritoId.set(ambito.distritoId);
  }

  guardar(evento: Event): void {
    evento.preventDefault();
    if (this.enviando()) return;

    const error = this.validar();
    if (error) {
      this.error.set(error);
      return;
    }

    const aforo = this.aforo().trim();
    const payload: Record<string, unknown> = {
      codigo: this.codigo().trim() || null,
      nombre: this.nombre().trim(),
      direccion: this.direccion().trim() || null,
      distrito: this.distrito().trim() || null,
      distritoId: this.distritoId() ?? null,
      provincia: this.provincia().trim() || null,
      region: this.region().trim() || null,
      ubicacionRef: this.ubicacionRef().trim() || null,
      aforo: aforo ? Number(aforo) : null,
      ingresos: this.ingresos().trim() || null,
      tieneProyector: this.tieneProyector(),
      tieneEquiposComputo: this.tieneEquiposComputo(),
      tieneAudioMicro: this.tieneAudioMicro(),
      contactoNombre: this.responsable().trim() || null,
      contactoCelular: this.contactoCelular().trim() || null,
      contactoEmail: this.contactoEmail().trim() || null,
      recomendacion: this.recomendacion().trim() || null,
      disponible: this.disponible(),
    };

    const actual = this.local();
    const peticion = actual
      ? this.http.patch<unknown>(urlApi(`/v1/locales/${encodeURIComponent(actual.id)}`), payload)
      : this.http.post<unknown>(urlApi('/v1/locales'), payload);

    this.enviando.set(true);
    this.error.set(null);
    peticion.pipe(takeUntilDestroyed(this.destruccion)).subscribe({
      next: (respuesta) => {
        this.enviando.set(false);
        this.guardado.emit(aLocalDirectorio(respuesta));
      },
      error: (fallo: unknown) => {
        this.enviando.set(false);
        this.error.set(aErrorApi(fallo, 'No se pudo guardar el local.').message);
      },
    });
  }

  private validar(): string | null {
    if (!this.nombre().trim()) return 'El nombre del local es obligatorio.';
    const aforo = this.aforo().trim();
    if (aforo && (!Number.isFinite(Number(aforo)) || Number(aforo) < 0)) {
      return 'El aforo debe ser un número mayor o igual a cero.';
    }
    return null;
  }
}
