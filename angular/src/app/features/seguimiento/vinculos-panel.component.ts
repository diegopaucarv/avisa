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

import { urlApi } from '../../core/config/entorno';
import {
  normalizarColeccion,
  paramsDePagina,
  urlConParametros,
} from '../../core/http/coleccion';
import { consulta } from '../../core/http/consulta';
import { aErrorApi } from '../../core/http/errores';
import { esRegistro, texto } from '../../dominio/mapeo';
import { formatearFecha } from '../../shared/formato-fecha';
import { ModalPanelComponent } from '../../shared/ui/modal-panel.component';
import {
  VINCULOS_TIPO,
  claseDe,
  claseEstadoSeguimiento,
  etiquetaClase,
  etiquetaEstadoSeguimiento,
  etiquetaVinculo,
  vinculoTipoDe,
  type ClaseCompromiso,
  type Vinculo,
  type VinculoTipo,
} from './seguimiento.mapeo';
import { SeguimientoService } from './seguimiento.service';

type DestinoOpcion = {
  id: string;
  codigo: string | null;
  titulo: string | null;
  clase: ClaseCompromiso;
};

function aDestinos(bruto: unknown): DestinoOpcion[] {
  return normalizarColeccion<unknown>(bruto)
    .elementos.map((item) => {
      const registro = esRegistro(item) ? item : {};
      return {
        id: texto(registro, ['id']) ?? '',
        codigo: texto(registro, ['codigo']),
        titulo: texto(registro, ['accion', 'titulo']),
        clase: claseDe(texto(registro, ['clase'])),
      };
    })
    .filter((opcion) => Boolean(opcion.id));
}

/**
 * Panel de vínculos suaves (`deriva_de` / `vinculado_a`).
 *
 * Lista los vínculos salientes y entrantes, permite crear uno nuevo buscando
 * el destino por código o título (compromisos, acciones sensibles o
 * multisectoriales) y anularlo. No bloquea el borrado del compromiso ni crea
 * relación 1:1 con casos.
 */
@Component({
  selector: 'app-vinculos-panel',
  imports: [ModalPanelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="vinculos" aria-label="Vínculos del compromiso">
      <header class="vinculos-cabecera">
        <div>
          <h4>Vínculos</h4>
          <p class="vinculos-ayuda">
            Relaciones suaves con compromisos, acciones sensibles o multisectoriales.
          </p>
        </div>
        <button type="button" class="button-secondary" (click)="cargar()">Recargar</button>
      </header>

      @if (error(); as mensaje) {
        <p class="form-error" role="alert">{{ mensaje }}</p>
      }
      @if (aviso(); as mensaje) {
        <p class="form-hint" role="status">{{ mensaje }}</p>
      }

      @if (cargando()) {
        <p class="form-hint" role="status">Cargando vínculos…</p>
      } @else if (vinculos().length === 0) {
        <p class="form-hint">Sin vínculos registrados.</p>
      } @else {
        <ul class="vinculos-lista">
          @for (vinculo of vinculos(); track vinculo.id) {
            <li class="vinculo-fila">
              <div class="vinculo-info">
                <span class="vinculo-tipo">{{ etiquetaVinculo(vinculo.tipo) }}</span>
                <span class="vinculo-direccion">
                  {{ vinculo.direccion === 'saliente' ? 'Saliente' : 'Entrante' }}
                </span>
                <strong>{{ vinculo.otro.codigo }}</strong>
                <span class="vinculo-titulo">{{ vinculo.otro.titulo || '—' }}</span>
                <span class="vinculo-meta">
                  {{ etiquetaClase(vinculo.otro.clase) }} ·
                  {{ etiquetaEstadoSeguimiento(vinculo.otro.estadoSeguimiento) }}
                </span>
                @if (vinculo.nota) {
                  <small>{{ vinculo.nota }}</small>
                }
                @if (vinculo.creadoEn) {
                  <small>{{ fecha(vinculo.creadoEn) }}</small>
                }
              </div>
              @if (editable()) {
                <button
                  type="button"
                  class="button-secondary"
                  [disabled]="guardando()"
                  (click)="quitar(vinculo)"
                >
                  Anular
                </button>
              }
            </li>
          }
        </ul>
      }

      @if (editable()) {
        <div class="vinculos-form">
          <button type="button" class="button-primary" (click)="abrirFormulario()">
            Nuevo vínculo
          </button>
        </div>
      }

      @if (formularioAbierto()) {
        <app-modal-panel
          variante="centrado"
          tamano="compacto"
          codigo="Vínculos"
          titulo="Nuevo vínculo"
          subtitulo="Relaciones suaves con compromisos, acciones sensibles o multisectoriales."
          etiquetaCerrar="Cerrar el formulario de vínculo"
          [bloqueado]="guardando()"
          (cerrar)="cerrarFormulario()"
        >
          <div class="form-grid">
            <div class="form-field vinculo-destino-campo">
              <label class="form-label campo-obligatorio" for="vinculo-destino">Destino</label>
              @if (destinoElegido(); as elegido) {
                <div class="vinculo-destino-elegido">
                  <span class="vinculo-destino-chip">
                    <strong>{{ elegido.codigo || elegido.titulo || 'Sin código' }}</strong>
                    @if (elegido.codigo && elegido.titulo) {
                      <span>{{ elegido.titulo }}</span>
                    }
                    <small>{{ etiquetaClase(elegido.clase) }}</small>
                  </span>
                  <button
                    type="button"
                    class="button-secondary"
                    [disabled]="guardando()"
                    (click)="quitarDestino()"
                  >
                    Quitar
                  </button>
                </div>
              } @else {
                <input
                  id="vinculo-destino"
                  class="form-input"
                  type="search"
                  role="combobox"
                  autocomplete="off"
                  aria-autocomplete="list"
                  aria-controls="vinculo-destino-resultados"
                  [attr.aria-expanded]="resultadosDestino().length > 0"
                  aria-label="Buscar destino por código o título"
                  placeholder="Buscar por código o título…"
                  [value]="busquedaDestino()"
                  (input)="buscarDestino(valorDe($event))"
                  (keydown)="alTeclaDestino($event)"
                />
                @if (cargandoDestino()) {
                  <p class="form-hint" role="status">Buscando…</p>
                }
                @if (errorDestino(); as mensaje) {
                  <p class="form-error" role="alert">{{ mensaje }}</p>
                }
                @if (resultadosDestino().length > 0) {
                  <ul
                    id="vinculo-destino-resultados"
                    class="vinculo-resultados"
                    role="listbox"
                    aria-label="Resultados de destino"
                  >
                    @for (opcion of resultadosDestino(); track opcion.id) {
                      <li role="option" [attr.aria-selected]="false">
                        <button
                          type="button"
                          class="vinculo-resultado"
                          (click)="elegirDestino(opcion)"
                        >
                          <span class="vinculo-resultado-texto">
                            <strong>{{ opcion.codigo || 'Sin código' }}</strong>
                            <span>{{ opcion.titulo || '—' }}</span>
                          </span>
                          <small>{{ etiquetaClase(opcion.clase) }}</small>
                        </button>
                      </li>
                    }
                  </ul>
                } @else if (busquedaDestino().trim() && !cargandoDestino()) {
                  <p class="form-hint">Sin resultados.</p>
                }
              }
            </div>
            <div class="form-field">
              <label class="form-label" for="vinculo-tipo">Tipo</label>
              <select
                id="vinculo-tipo"
                class="form-select"
                [value]="tipo()"
                (change)="tipo.set(tipoDe($event))"
              >
                @for (opcion of tipos; track opcion.valor) {
                  <option [value]="opcion.valor" [selected]="opcion.valor === tipo()">
                    {{ opcion.etiqueta }}
                  </option>
                }
              </select>
            </div>
            <div class="form-field">
              <label class="form-label" for="vinculo-nota">Nota (opcional)</label>
              <input
                id="vinculo-nota"
                class="form-input"
                type="text"
                [value]="nota()"
                (input)="nota.set(valorDe($event))"
              />
            </div>
          </div>

          <button
            modal-pie
            type="button"
            class="button-secondary"
            [disabled]="guardando()"
            (click)="cerrarFormulario()"
          >
            Cancelar
          </button>
          <button
            modal-pie
            type="button"
            class="button-primary"
            [disabled]="guardando() || !destinoElegido()"
            (click)="agregar()"
          >
            {{ guardando() ? 'Guardando…' : 'Crear vínculo' }}
          </button>
        </app-modal-panel>
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
    }
    .vinculos {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .vinculos-cabecera {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      justify-content: space-between;
      gap: 8px;
    }
    .vinculos-cabecera h4 {
      margin: 0;
      color: var(--ink, #17283a);
      font-size: 13px;
      font-weight: 700;
    }
    .vinculos-ayuda {
      margin: 2px 0 0;
      color: var(--muted, #5d6d7c);
      font-size: 12px;
      line-height: 1.45;
    }
    .vinculos-lista {
      margin: 0;
      padding: 0;
      list-style: none;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .vinculo-fila {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 8px;
      padding: 8px 10px;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 8px;
    }
    .vinculo-info {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: 6px;
      min-width: 0;
      font-size: 12px;
    }
    .vinculo-tipo {
      padding: 1px 6px;
      border-radius: 999px;
      background: var(--blue-pale, #e8f0fb);
      color: var(--blue, #2455a2);
      font-size: 10.5px;
      font-weight: 700;
    }
    .vinculo-direccion {
      color: var(--muted, #5d6d7c);
      font-size: 11px;
    }
    .vinculo-titulo {
      color: var(--ink-2, #33475b);
    }
    .vinculo-meta {
      color: var(--muted, #5d6d7c);
      font-size: 11px;
    }
    .vinculo-info small {
      flex-basis: 100%;
      color: var(--muted, #5d6d7c);
      font-size: 11px;
    }
    .vinculos-form {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      gap: 8px;
      padding: 10px;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 8px;
      background: var(--canvas, #f1f4f7);
    }
    .vinculos-form .form-field {
      flex: 1 1 160px;
    }
    .vinculo-destino-campo {
      grid-column: 1 / -1;
    }
    .vinculo-destino-elegido {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }
    .vinculo-destino-chip {
      display: inline-flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: 6px;
      padding: 6px 10px;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 999px;
      background: var(--blue-pale, #e8f0fb);
      color: var(--ink, #17283a);
      font-size: 12px;
    }
    .vinculo-destino-chip span {
      color: var(--ink-2, #33475b);
    }
    .vinculo-destino-chip small {
      color: var(--muted, #5d6d7c);
      font-size: 11px;
    }
    .vinculo-resultados {
      display: flex;
      flex-direction: column;
      gap: 4px;
      max-height: 220px;
      margin: 6px 0 0;
      padding: 0;
      overflow-y: auto;
      list-style: none;
    }
    .vinculo-resultado {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      width: 100%;
      padding: 8px 10px;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 8px;
      background: var(--paper, #fff);
      color: var(--ink, #17283a);
      cursor: pointer;
      font: inherit;
      text-align: left;
    }
    .vinculo-resultado:hover,
    .vinculo-resultado:focus-visible {
      border-color: var(--blue, #2455a2);
      background: var(--blue-pale, #e8f0fb);
    }
    .vinculo-resultado-texto {
      display: inline-flex;
      flex-direction: column;
      min-width: 0;
      line-height: 1.25;
    }
    .vinculo-resultado-texto strong {
      font-size: 12.5px;
    }
    .vinculo-resultado-texto span {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      color: var(--muted, #5d6d7c);
      font-size: 12px;
    }
    .vinculo-resultado small {
      flex: none;
      color: var(--muted, #5d6d7c);
      font-size: 11px;
    }
  `,
})
export class VinculosPanelComponent {
  private readonly servicio = inject(SeguimientoService);

  readonly compromisoId = input.required<string>();
  readonly editable = input(false);
  readonly cambio = output<void>();

  readonly tipos = VINCULOS_TIPO;

  readonly vinculos = signal<readonly Vinculo[]>([]);
  readonly cargando = signal(false);
  readonly guardando = signal(false);
  readonly error = signal<string | null>(null);
  readonly aviso = signal<string | null>(null);
  readonly formularioAbierto = signal(false);
  readonly busquedaDestino = signal('');
  readonly destinoElegido = signal<DestinoOpcion | null>(null);
  readonly tipo = signal<VinculoTipo>('deriva_de');
  readonly nota = signal('');

  private readonly destruccion = inject(DestroyRef);
  private temporizadorDestino?: ReturnType<typeof setTimeout>;
  private ultimoId = '';

  private readonly destinosRecurso = consulta<readonly DestinoOpcion[]>({
    fuente: () => {
      if (!this.formularioAbierto()) return null;
      const q = this.busquedaDestino().trim();
      if (!q) return null;
      return urlConParametros(urlApi('/v1/commitments'), {
        ...paramsDePagina({ pagina: 1, tamano: 6 }),
        q,
        clase: 'all',
      });
    },
    esquema: aDestinos,
  });

  readonly resultadosDestino = computed(() => {
    const actual = this.compromisoId();
    return (this.destinosRecurso.valor() ?? []).filter((opcion) => opcion.id !== actual);
  });
  readonly cargandoDestino = computed(() => this.destinosRecurso.estado() === 'cargando');
  readonly errorDestino = computed(() => this.destinosRecurso.error()?.message ?? null);

  constructor() {
    this.destruccion.onDestroy(() => clearTimeout(this.temporizadorDestino));
    effect(() => {
      const id = this.compromisoId();
      if (!id || id === this.ultimoId) return;
      this.ultimoId = id;
      untracked(() => void this.cargar());
    });
  }

  valorDe(evento: Event): string {
    return (evento.target as HTMLInputElement).value;
  }

  tipoDe(evento: Event): VinculoTipo {
    return vinculoTipoDe((evento.target as HTMLSelectElement).value);
  }

  fecha(valor: string | null): string {
    return formatearFecha(valor);
  }

  etiquetaVinculo = etiquetaVinculo;
  etiquetaClase = etiquetaClase;
  etiquetaEstadoSeguimiento = etiquetaEstadoSeguimiento;
  claseEstadoSeguimiento = claseEstadoSeguimiento;

  abrirFormulario(): void {
    this.error.set(null);
    this.aviso.set(null);
    this.busquedaDestino.set('');
    this.destinoElegido.set(null);
    clearTimeout(this.temporizadorDestino);
    this.formularioAbierto.set(true);
  }

  cerrarFormulario(): void {
    this.formularioAbierto.set(false);
    this.busquedaDestino.set('');
    this.destinoElegido.set(null);
    clearTimeout(this.temporizadorDestino);
  }

  buscarDestino(valor: string): void {
    clearTimeout(this.temporizadorDestino);
    this.temporizadorDestino = setTimeout(() => this.busquedaDestino.set(valor), 300);
  }

  elegirDestino(opcion: DestinoOpcion): void {
    if (!opcion.id) return;
    this.destinoElegido.set(opcion);
    this.busquedaDestino.set('');
    clearTimeout(this.temporizadorDestino);
  }

  quitarDestino(): void {
    this.destinoElegido.set(null);
    this.busquedaDestino.set('');
    clearTimeout(this.temporizadorDestino);
  }

  alTeclaDestino(evento: KeyboardEvent): void {
    if (evento.key === 'Escape' && this.busquedaDestino().trim()) {
      evento.stopPropagation();
      this.busquedaDestino.set('');
      clearTimeout(this.temporizadorDestino);
    }
  }

  async cargar(): Promise<void> {
    const id = this.compromisoId();
    if (!id) return;
    this.cargando.set(true);
    this.error.set(null);
    try {
      this.vinculos.set(await this.servicio.listarVinculos(id));
    } catch (fallo) {
      this.error.set(aErrorApi(fallo, 'No se pudieron cargar los vínculos.').message);
    } finally {
      this.cargando.set(false);
    }
  }

  async agregar(): Promise<void> {
    if (this.guardando()) return;
    const destino = this.destinoElegido();
    const destinoId = destino?.id || destino?.codigo || '';
    if (!destinoId) return;
    this.guardando.set(true);
    this.error.set(null);
    this.aviso.set(null);
    try {
      await this.servicio.crearVinculo(this.compromisoId(), {
        destinoId,
        tipo: this.tipo(),
        nota: this.nota().trim() || null,
      });
      this.destinoElegido.set(null);
      this.busquedaDestino.set('');
      clearTimeout(this.temporizadorDestino);
      this.nota.set('');
      this.aviso.set('Vínculo creado.');
      this.formularioAbierto.set(false);
      await this.cargar();
      this.cambio.emit();
    } catch (fallo) {
      this.error.set(aErrorApi(fallo, 'No se pudo crear el vínculo.').message);
    } finally {
      this.guardando.set(false);
    }
  }

  async quitar(vinculo: Vinculo): Promise<void> {
    if (this.guardando()) return;
    this.guardando.set(true);
    this.error.set(null);
    this.aviso.set(null);
    try {
      await this.servicio.eliminarVinculo(this.compromisoId(), vinculo.id);
      this.aviso.set('Vínculo anulado.');
      await this.cargar();
      this.cambio.emit();
    } catch (fallo) {
      this.error.set(aErrorApi(fallo, 'No se pudo anular el vínculo.').message);
    } finally {
      this.guardando.set(false);
    }
  }
}
