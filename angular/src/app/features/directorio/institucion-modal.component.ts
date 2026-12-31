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

/** Campos editables de una institución pública o unidad orgánica. */
export type InstitucionEditable = {
  id: string;
  clave: string;
  siglas: string;
  nombre: string;
  tipo: 'entidad' | 'unidad';
  padreId: string | null;
  estado: string | null;
};

/**
 * Alta y edición canónica de una institución pública.
 *
 * Reutiliza `app-modal-panel` y hereda el contexto del caso, la reunión o la
 * organización cuando el contenedor lo conoce. El contrato de escritura es
 * `POST /api/v1/instituciones` y `PATCH /api/v1/instituciones/{id}`; hoy el
 * backend sólo expone `GET`, así que el formulario queda listo y declara el
 * hueco con el error de la API. La alternativa de unificar con Organización
 * (`app-actor-panel-alta` con tipo «Actor público») sigue disponible para el
 * alta de actores; esta ficha edita la tabla `core.institucion`.
 */
@Component({
  selector: 'app-institucion-modal',
  imports: [ModalPanelComponent],
  templateUrl: './institucion-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: contents;
    }
    .institucion-form {
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .institucion-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px 16px;
    }
    .institucion-grid label {
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 0;
      color: var(--ink-2, #33475b);
      font-size: 12.5px;
      font-weight: 600;
    }
    .institucion-ancho {
      grid-column: 1 / -1;
    }
    .institucion-grid input,
    .institucion-grid select {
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
    .institucion-pista {
      color: var(--muted, #5d6d7c);
      font-size: 11.5px;
      font-weight: 400;
      line-height: 1.4;
    }
    .institucion-error {
      margin: 0;
      padding: 8px 10px;
      border-radius: 8px;
      background: var(--red-pale);
      color: #a3402f;
      font-size: 12.5px;
    }
    @media (max-width: 640px) {
      .institucion-grid {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class InstitucionModalComponent {
  /** Institución a editar; `null` para alta. */
  readonly institucion = input<InstitucionEditable | null>(null);
  /** Contexto heredado de la pantalla de origen. */
  readonly regionCaso = input('');
  readonly caso = input<string | null>(null);
  readonly reunion = input<string | null>(null);
  readonly organizacion = input<string | null>(null);
  /** Nombre con el que se abre el alta desde el buscador «buscar o crear». */
  readonly nombreInicial = input('');

  readonly cerrar = output<void>();
  readonly guardado = output<InstitucionEditable>();

  private readonly http = inject(HttpClient);
  private readonly destruccion = inject(DestroyRef);

  readonly clave = signal('');
  readonly siglas = signal('');
  readonly nombre = signal('');
  readonly tipo = signal<'entidad' | 'unidad'>('entidad');
  readonly padreId = signal('');
  readonly estado = signal('Activo');

  readonly enviando = signal(false);
  readonly error = signal<string | null>(null);

  readonly esEdicion = computed(() => this.institucion() !== null);
  readonly tituloModal = computed(() =>
    this.esEdicion() ? 'Editar institución' : 'Nueva institución',
  );
  readonly subtituloModal = computed(() =>
    this.esEdicion()
      ? 'Actualice los datos de la entidad o unidad orgánica.'
      : 'Registre una entidad pública o una de sus unidades orgánicas.',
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
      const institucion = this.institucion();
      const id = institucion?.id ?? null;
      const organizacion = this.organizacion()?.trim() ?? '';
      if (institucion && id === this.ultimoId) return;
      this.ultimoId = id;

      untracked(() => {
        if (institucion) {
          this.clave.set(institucion.clave);
          this.siglas.set(institucion.siglas);
          this.nombre.set(institucion.nombre);
          this.tipo.set(institucion.tipo);
          this.padreId.set(institucion.padreId ?? '');
          this.estado.set(institucion.estado ?? 'Activo');
          return;
        }

        // El contexto de organización puede servir como nombre sugerido.
        if (organizacion && !this.nombre()) this.nombre.set(organizacion);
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
      clave: this.clave().trim() || null,
      siglas: this.siglas().trim(),
      nombre: this.nombre().trim(),
      tipo: this.tipo(),
      padreId: this.padreId().trim() || null,
      estado: this.estado() || null,
    };

    const actual = this.institucion();
    const peticion = actual
      ? this.http.patch<unknown>(
          urlApi(`/v1/instituciones/${encodeURIComponent(actual.id)}`),
          payload,
        )
      : this.http.post<unknown>(urlApi('/v1/instituciones'), payload);

    this.enviando.set(true);
    this.error.set(null);
    peticion.pipe(takeUntilDestroyed(this.destruccion)).subscribe({
      next: () => {
        this.enviando.set(false);
        this.guardado.emit({
          id: actual?.id ?? '',
          clave: this.clave().trim(),
          siglas: this.siglas().trim(),
          nombre: this.nombre().trim(),
          tipo: this.tipo(),
          padreId: this.padreId().trim() || null,
          estado: this.estado() || null,
        });
      },
      error: (fallo: unknown) => {
        this.enviando.set(false);
        this.error.set(aErrorApi(fallo, 'No se pudo guardar la institución.').message);
      },
    });
  }

  private validar(): string | null {
    if (!this.siglas().trim()) return 'Las siglas de la institución son obligatorias.';
    if (!this.nombre().trim()) return 'El nombre de la institución es obligatorio.';
    return null;
  }
}
