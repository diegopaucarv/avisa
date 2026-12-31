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
import { normalizarColeccion, urlConParametros } from '../../core/http/coleccion';
import { aErrorApi } from '../../core/http/errores';
import { IconoComponent } from '../../shared/ui/icono.component';
import { ModalPanelComponent } from '../../shared/ui/modal-panel.component';
import { mejorMatch, type MatchNombre } from './match-nombre';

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

function aInstitucionEditable(bruto: unknown): InstitucionEditable | null {
  if (typeof bruto !== 'object' || bruto === null) return null;
  const r = bruto as Record<string, unknown>;
  const id = typeof r['id'] === 'string' ? r['id'] : '';
  const siglas = typeof r['siglas'] === 'string' ? r['siglas'] : '';
  const nombre = typeof r['nombre'] === 'string' ? r['nombre'] : '';
  if (!id || !siglas) return null;
  return {
    id,
    clave: typeof r['clave'] === 'string' ? r['clave'] : '',
    siglas,
    nombre,
    tipo: r['tipo'] === 'unidad' ? 'unidad' : 'entidad',
    padreId: typeof r['padreId'] === 'string' ? r['padreId'] : null,
    estado: typeof r['estado'] === 'string' ? r['estado'] : null,
  };
}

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
  imports: [IconoComponent, ModalPanelComponent],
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
    .institucion-match {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .institucion-match-cabecera {
      display: flex;
      align-items: center;
      gap: 8px;
      color: var(--muted, #5d6d7c);
      font-size: 12px;
    }
    .institucion-match-icono {
      display: inline-grid;
      place-items: center;
      width: 24px;
      height: 24px;
      flex: none;
      border-radius: 50%;
      font-size: 12px;
      font-weight: 700;
    }
    .institucion-match-icono--total {
      background: #e6f4ea;
      color: #1e7e34;
    }
    .institucion-match-icono--parcial {
      background: #fff4e5;
      color: #b26a00;
    }
    .institucion-match-icono--ninguno {
      background: #fdecea;
      color: #c0392b;
    }
    .institucion-match-icono--buscando {
      background: var(--blue-pale);
      color: var(--blue);
    }
    .institucion-match-texto {
      flex: 1;
      min-width: 0;
    }
    .institucion-resultados {
      display: flex;
      flex-direction: column;
      gap: 4px;
      max-height: 200px;
      overflow-y: auto;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .institucion-opcion {
      display: flex;
      flex-direction: column;
      gap: 2px;
      width: 100%;
      padding: 7px 9px;
      border: 1px solid #e8edf1;
      border-radius: 7px;
      background: var(--paper, #fff);
      text-align: left;
      font: inherit;
      cursor: pointer;
    }
    .institucion-opcion:hover {
      border-color: #1f5597;
    }
    .institucion-opcion-nombre {
      color: #17283a;
      font-size: 13px;
      font-weight: 600;
    }
    .institucion-opcion-meta {
      color: #8b97a1;
      font-size: 11.5px;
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

  /** Institución existente cargada desde el buscador (pasa la ficha a edición). */
  readonly institucionCargada = signal<InstitucionEditable | null>(null);
  readonly institucionActual = computed(
    () => this.institucion() ?? this.institucionCargada(),
  );
  readonly esEdicion = computed(() => this.institucionActual() !== null);
  readonly tituloModal = computed(() =>
    this.esEdicion() ? 'Editar institución' : 'Nueva institución',
  );
  readonly subtituloModal = computed(() =>
    this.esEdicion()
      ? 'Actualice los datos de la entidad o unidad orgánica.'
      : 'Registre una entidad pública o una de sus unidades orgánicas.',
  );

  /** Búsqueda de instituciones existentes (patrón de actores: debounce + similitud). */
  readonly matchInstitucion = signal<MatchNombre<InstitucionEditable> | null>(null);
  readonly sugerenciasInstitucion = signal<readonly InstitucionEditable[]>([]);
  readonly errorBusquedaInstitucion = signal<string | null>(null);
  readonly busquedaIgnorada = signal(false);
  private temporizadorInstitucion?: ReturnType<typeof setTimeout>;
  private turnoInstitucion = 0;

  private ultimoId: string | null = null;

  constructor() {
    this.destruccion.onDestroy(() => clearTimeout(this.temporizadorInstitucion));

    effect(() => {
      const inicial = this.nombreInicial().trim();
      if (!inicial) return;
      untracked(() => {
        if (!this.nombre()) {
          this.nombre.set(inicial);
          this.programarBusqueda(inicial);
        }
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
          this.institucionCargada.set(null);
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

  alEscribirNombre(evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    this.nombre.set(valor);
    this.busquedaIgnorada.set(false);
    this.programarBusqueda(valor);
  }

  alEscribirSiglas(evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    this.siglas.set(valor);
    this.busquedaIgnorada.set(false);
    this.programarBusqueda(this.nombre().trim() || valor);
  }

  private programarBusqueda(termino: string): void {
    if (this.esEdicion()) return;
    clearTimeout(this.temporizadorInstitucion);
    const q = termino.trim();
    if (q.length < 2) {
      this.limpiarBusquedaInstitucion();
      return;
    }
    this.limpiarBusquedaInstitucion();
    this.matchInstitucion.set({ estado: 'buscando', candidato: null, puntaje: 0 });
    this.temporizadorInstitucion = setTimeout(() => {
      this.temporizadorInstitucion = undefined;
      this.buscarInstitucion(q);
    }, 300);
  }

  private buscarInstitucion(termino: string): void {
    const turno = (this.turnoInstitucion += 1);
    const url = urlConParametros(urlApi('/v1/instituciones'), {
      q: termino,
      tamano: '10',
      pagina: '1',
    });
    this.http
      .get<unknown>(url)
      .pipe(takeUntilDestroyed(this.destruccion))
      .subscribe({
        next: (bruto) => {
          if (this.turnoInstitucion !== turno) return;
          const candidatos = normalizarColeccion<unknown>(bruto)
            .elementos.map(aInstitucionEditable)
            .filter((item): item is InstitucionEditable => item !== null);
          const porNombre = mejorMatch(termino, candidatos, (c) => c.nombre);
          const porSiglas = mejorMatch(termino, candidatos, (c) => c.siglas);
          this.matchInstitucion.set(
            porSiglas.puntaje > porNombre.puntaje ? porSiglas : porNombre,
          );
          this.sugerenciasInstitucion.set(candidatos);
          this.errorBusquedaInstitucion.set(null);
        },
        error: (fallo: unknown) => {
          if (this.turnoInstitucion !== turno) return;
          this.matchInstitucion.set({ estado: 'ninguno', candidato: null, puntaje: 0 });
          this.sugerenciasInstitucion.set([]);
          this.errorBusquedaInstitucion.set(
            aErrorApi(fallo, 'No se pudo buscar instituciones.').message,
          );
        },
      });
  }

  private limpiarBusquedaInstitucion(): void {
    clearTimeout(this.temporizadorInstitucion);
    this.temporizadorInstitucion = undefined;
    this.turnoInstitucion += 1;
    this.matchInstitucion.set(null);
    this.sugerenciasInstitucion.set([]);
    this.errorBusquedaInstitucion.set(null);
  }

  elegirInstitucion(institucion: InstitucionEditable): void {
    this.institucionCargada.set(institucion);
    this.clave.set(institucion.clave);
    this.siglas.set(institucion.siglas);
    this.nombre.set(institucion.nombre);
    this.tipo.set(institucion.tipo);
    this.padreId.set(institucion.padreId ?? '');
    this.estado.set(institucion.estado ?? 'Activo');
    this.busquedaIgnorada.set(true);
    this.limpiarBusquedaInstitucion();
  }

  ignorarSugerencias(): void {
    this.busquedaIgnorada.set(true);
    this.limpiarBusquedaInstitucion();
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

    const actual = this.institucionActual();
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
