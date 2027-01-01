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
import {
  aActorDirectorio,
  TIPO_ACTOR_PUBLICO,
  type ActorDirectorio,
} from './directorio.mapeo';

const NIVELES_GOBIERNO = ['', 'Nacional', 'Regional', 'Local'] as const;

/**
 * Alta canónica de una autoridad o agente del sector.
 *
 * Una autoridad es una persona de `core.actores` con tipo «Actor público»; por
 * eso el alta reutiliza `POST /api/v1/actors` (contrato existente) en lugar de
 * inventar un endpoint. La institución no es un campo del modelo: se deriva del
 * dominio del correo de contacto, como declara la propia vista de autoridades.
 *
 * Reutiliza `app-modal-panel` y hereda el contexto del caso, la reunión o la
 * organización cuando el contenedor lo conoce.
 */
@Component({
  selector: 'app-autoridad-modal',
  imports: [ModalPanelComponent, AmbitoGeograficoComponent],
  templateUrl: './autoridad-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: contents;
    }
    .autoridad-form {
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .autoridad-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px 16px;
    }
    .autoridad-grid label {
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 0;
      color: var(--ink-2, #33475b);
      font-size: 12.5px;
      font-weight: 600;
    }
    .autoridad-ancho {
      grid-column: 1 / -1;
    }
    .autoridad-grid input,
    .autoridad-grid select {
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
    .autoridad-pista {
      color: var(--muted, #5d6d7c);
      font-size: 11.5px;
      font-weight: 400;
      line-height: 1.4;
    }
    .autoridad-error {
      margin: 0;
      padding: 8px 10px;
      border-radius: 8px;
      background: var(--red-pale);
      color: #a3402f;
      font-size: 12.5px;
    }
    @media (max-width: 640px) {
      .autoridad-grid {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class AutoridadModalComponent {
  /** Autoridad a editar; `null` para alta. */
  readonly autoridad = input<ActorDirectorio | null>(null);
  /** Contexto heredado de la pantalla de origen. */
  readonly regionCaso = input('');
  readonly caso = input<string | null>(null);
  readonly reunion = input<string | null>(null);
  readonly organizacion = input<string | null>(null);
  /** Nombre con el que se abre el alta desde el buscador «buscar o crear». */
  readonly nombreInicial = input('');

  readonly cerrar = output<void>();
  readonly guardado = output<ActorDirectorio>();

  private readonly http = inject(HttpClient);
  private readonly destruccion = inject(DestroyRef);

  readonly nivelesGobierno = NIVELES_GOBIERNO;

  readonly nombre = signal('');
  readonly cargo = signal('');
  readonly email = signal('');
  readonly telefono = signal('');
  readonly region = signal('');
  readonly nivelGobierno = signal('');
  readonly activo = signal(true);

  readonly enviando = signal(false);
  readonly error = signal<string | null>(null);

  readonly territoriosIniciales = computed(() =>
    territoriosDeColumnas({ region: this.region() }),
  );

  readonly esEdicion = computed(() => this.autoridad() !== null);
  readonly tituloModal = computed(() =>
    this.esEdicion() ? 'Editar autoridad' : 'Nueva autoridad',
  );
  readonly subtituloModal = computed(() =>
    this.esEdicion()
      ? 'Actualice los datos de la autoridad o agente.'
      : 'Registre una persona como «Actor público» del sector.',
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
      const autoridad = this.autoridad();
      const id = autoridad?.id ?? null;
      const region = this.regionCaso().trim();
      if (autoridad && id === this.ultimoId) return;
      this.ultimoId = id;

      untracked(() => {
        if (autoridad) {
          this.nombre.set(autoridad.nombre);
          this.cargo.set(autoridad.cargo ?? '');
          this.email.set(autoridad.email ?? '');
          this.telefono.set(autoridad.telefono ?? '');
          this.region.set(autoridad.region ?? '');
          this.nivelGobierno.set(autoridad.nivelGobierno ?? '');
          this.activo.set(autoridad.activo);
          return;
        }

        if (region && region.toLowerCase() !== 'nacional' && !this.region()) {
          this.region.set(region);
        }
      });
    });
  }

  alCambiarAmbito(ambito: AmbitoGeografico): void {
    this.region.set(ambito.region || ambito.distrito || ambito.provincia);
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
      nombre: this.nombre().trim(),
      cargo: this.cargo().trim() || null,
      email: this.email().trim() || null,
      telefono: this.telefono().trim() || null,
      region: this.region().trim() || null,
      nivelGobierno: this.nivelGobierno() || null,
      activo: this.activo(),
    };

    const actual = this.autoridad();
    const peticion = actual
      ? this.http.patch<unknown>(urlApi(`/v1/actors/${encodeURIComponent(actual.id)}`), payload)
      : this.http.post<unknown>(urlApi('/v1/actors'), {
          ...payload,
          naturaleza: 'persona',
          tipo: TIPO_ACTOR_PUBLICO,
          porCompletar: false,
        });

    this.enviando.set(true);
    this.error.set(null);
    peticion.pipe(takeUntilDestroyed(this.destruccion)).subscribe({
      next: (respuesta) => {
        this.enviando.set(false);
        this.guardado.emit(aActorDirectorio(respuesta));
      },
      error: (fallo: unknown) => {
        this.enviando.set(false);
        this.error.set(aErrorApi(fallo, 'No se pudo guardar la autoridad.').message);
      },
    });
  }

  private validar(): string | null {
    if (!this.nombre().trim()) return 'El nombre de la autoridad es obligatorio.';
    const email = this.email().trim();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return 'El correo no tiene un formato válido.';
    }
    return null;
  }
}
