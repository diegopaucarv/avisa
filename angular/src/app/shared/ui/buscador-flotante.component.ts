import { HttpClient } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  HostListener,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';

import { urlApi } from '../../core/config/entorno';
import { aErrorApi } from '../../core/http/errores';
import { esRegistro, texto } from '../../dominio/mapeo';
import {
  GRUPOS,
  aEnlace,
  type Resultado,
  type ResultadoEnlazado,
  type TipoBusqueda,
} from '../../features/busqueda/busqueda.mapeo';
import { BuscadorGlobalService } from './buscador-global.service';
import { IconoComponent } from './icono.component';

/**
 * Barra de búsqueda con popup flotante de resultados (autocompletado).
 *
 * - Con `minimo` letras (3 por defecto) consulta `GET /api/v1/search` y muestra
 *   hasta `tamano` resultados (8 por defecto) en un panel flotante bajo el campo.
 * - Cada fila es clicable y navega a la ficha/listado del registro.
 * - Teclado: flechas para moverse, Enter para abrir, Escape para cerrar.
 * - Emite `buscar` con el texto (para que la página actualice su búsqueda) y
 *   `enviar` al pulsar Enter sin resultado activo.
 */
@Component({
  selector: 'app-buscador-flotante',
  imports: [IconoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="buscador-flotante"
      [class.buscador-flotante--grande]="grande()"
      (click)="$event.stopPropagation()"
    >
      <div class="search-field">
        <app-icono nombre="buscar" [tamano]="grande() ? 18 : 14" />
        <input
          #entrada
          type="search"
          autocomplete="off"
          [placeholder]="placeholderVisible()"
          [attr.aria-label]="etiqueta()"
          [attr.aria-expanded]="abierto()"
          aria-autocomplete="list"
          [value]="consulta()"
          (input)="alEscribir($event)"
          (keydown)="alTecla($event)"
          (focus)="alEnfocar()"
        />
        @if (filtroActivo(); as filtro) {
          <span class="buscador-filtro-badge">
            <span aria-hidden="true">{{ filtro.emoji }}</span>
            <span>{{ filtro.etiqueta }}</span>
            <button
              type="button"
              class="buscador-filtro-quitar"
              [attr.aria-label]="'Quitar filtro ' + filtro.etiqueta"
              (click)="quitarFiltro()"
            >
              <app-icono nombre="cerrar" [tamano]="11" />
            </button>
          </span>
        }
      </div>

      @if (abierto()) {
        <div class="buscador-flotante-panel" role="listbox" [attr.aria-label]="etiqueta()">
          @if (cargando()) {
            <p class="buscador-flotante-estado" role="status">Buscando…</p>
          } @else if (error(); as mensaje) {
            <p class="buscador-flotante-estado buscador-flotante-error" role="alert">{{ mensaje }}</p>
          } @else if (resultados().length === 0) {
            <p class="buscador-flotante-estado">Sin resultados para «{{ consulta() }}».</p>
          } @else {
            @for (item of resultados(); track item.clave; let i = $index) {
              <button
                type="button"
                class="buscador-flotante-fila"
                [class.activa]="i === activo()"
                role="option"
                [attr.aria-selected]="i === activo()"
                (click)="elegir(item)"
                (mouseenter)="activarFila(i)"
              >
                <span class="buscador-flotante-icono" aria-hidden="true">
                  <app-icono [nombre]="item.icono" [tamano]="14" />
                </span>
                <span class="buscador-flotante-texto">
                  <strong>{{ item.titulo }}</strong>
                  <small>
                    {{ item.etiquetaTipo }}@if (item.codigo) { · {{ item.codigo }} }
                  </small>
                </span>
              </button>
            }
          }
        </div>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
      position: relative;
      flex: 1;
      min-width: 0;
    }

    .buscador-flotante {
      position: relative;
      width: 100%;
    }

    .buscador-flotante .search-field {
      width: 100%;
      max-width: none;
    }

    .buscador-flotante--grande .search-field {
      height: 48px;
      padding: 0 14px;
      gap: 10px;
      border-radius: 10px;
    }

    .buscador-flotante--grande .search-field input {
      font-size: 14px;
    }

    .buscador-filtro-badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      flex: none;
      padding: 4px 6px 4px 9px;
      border-radius: 999px;
      background: var(--blue-pale);
      color: var(--blue-dark);
      font-size: 12px;
      font-weight: 700;
      white-space: nowrap;
    }

    .buscador-filtro-quitar {
      display: inline-grid;
      place-items: center;
      width: 18px;
      height: 18px;
      padding: 0;
      border: 0;
      border-radius: 50%;
      background: transparent;
      color: inherit;
      cursor: pointer;
    }

    .buscador-filtro-quitar:hover,
    .buscador-filtro-quitar:focus-visible {
      background: color-mix(in srgb, var(--blue) 16%, transparent);
    }

    .buscador-flotante-panel {
      position: absolute;
      top: calc(100% + 6px);
      left: 0;
      right: 0;
      z-index: 60;
      display: flex;
      flex-direction: column;
      gap: 2px;
      max-height: 360px;
      overflow-y: auto;
      padding: 6px;
      border: 1px solid var(--line);
      border-radius: 10px;
      background: var(--paper);
      box-shadow: 0 16px 40px color-mix(in srgb, var(--ink) 18%, transparent);
    }

    .buscador-flotante-estado {
      margin: 0;
      padding: 10px 12px;
      color: var(--muted);
      font-size: 13px;
    }

    .buscador-flotante-error {
      color: var(--red);
    }

    .buscador-flotante-fila {
      display: flex;
      align-items: center;
      gap: 10px;
      width: 100%;
      padding: 8px 10px;
      border: 0;
      border-radius: 8px;
      background: transparent;
      color: var(--ink);
      cursor: pointer;
      font: inherit;
      text-align: left;
    }

    .buscador-flotante-fila:hover,
    .buscador-flotante-fila.activa {
      background: var(--blue-pale);
    }

    .buscador-flotante-icono {
      display: inline-grid;
      place-items: center;
      width: 26px;
      height: 26px;
      flex: none;
      border-radius: 7px;
      background: var(--blue-pale);
      color: var(--blue);
    }

    .buscador-flotante-texto {
      display: inline-flex;
      flex-direction: column;
      min-width: 0;
      line-height: 1.2;
    }

    .buscador-flotante-texto strong {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-size: 13px;
    }

    .buscador-flotante-texto small {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      color: var(--muted);
      font-size: 11.5px;
    }
  `,
})
export class BuscadorFlotanteComponent {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly destruccion = inject(DestroyRef);
  private readonly buscador = inject(BuscadorGlobalService);

  readonly placeholder = input('Buscar…');
  readonly etiqueta = input('Búsqueda');
  readonly minimo = input(3);
  readonly tamano = input(8);
  /** Barra grande de las vistas de aterrizaje (inicio, entrada, etc.). */
  readonly grande = input(false);

  readonly buscar = output<string>();
  readonly enviar = output<string>();

  readonly consulta = signal('');
  readonly resultados = signal<readonly ResultadoEnlazado[]>([]);
  readonly cargando = signal(false);
  readonly error = signal<string | null>(null);
  readonly abierto = signal(false);
  readonly activo = signal(-1);

  readonly filtroActivo = this.buscador.filtro;
  readonly placeholderVisible = computed(() => {
    const filtro = this.buscador.filtro();
    if (filtro) return `Buscar ${filtro.etiqueta.toLowerCase()} o pulse Enter para crear…`;
    return this.placeholder();
  });

  private readonly entrada = viewChild<ElementRef<HTMLInputElement>>('entrada');
  private readonly tamanoEfectivo = computed(() =>
    this.buscador.filtro() ? Math.max(this.tamano(), 50) : this.tamano(),
  );

  private temporizador?: ReturnType<typeof setTimeout>;
  private turno = 0;
  /** `true` si el usuario movió la selección con las flechas. */
  private navegado = false;

  constructor() {
    this.destruccion.onDestroy(() => clearTimeout(this.temporizador));
    const desregistrar = this.buscador.registrar();
    this.destruccion.onDestroy(() => {
      desregistrar();
      this.buscador.limpiar();
    });

    // Cuando una acción externa pide el buscador, se sube a la vista y se enfoca.
    let ultimoFoco = this.buscador.foco();
    effect(() => {
      const foco = this.buscador.foco();
      if (foco === ultimoFoco) return;
      ultimoFoco = foco;
      setTimeout(() => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        this.entrada()?.nativeElement.focus();
      }, 0);
    });

    // Un cambio de filtro vuelve a consultar con el término vigente.
    effect(() => {
      this.buscador.filtro();
      this.navegado = false;
      const termino = untracked(() => this.consulta().trim());
      if (termino.length >= this.minimo()) {
        this.cargando.set(true);
        this.abierto.set(true);
        this.consultar(termino);
      } else {
        this.resultados.set([]);
        this.abierto.set(false);
      }
    });
  }

  @HostListener('document:click')
  cerrar(): void {
    this.abierto.set(false);
  }

  alEscribir(evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    this.consulta.set(valor);
    this.navegado = false;
    this.buscar.emit(valor);
    clearTimeout(this.temporizador);

    const termino = valor.trim();
    if (termino.length < this.minimo()) {
      this.turno += 1;
      this.resultados.set([]);
      this.abierto.set(false);
      this.cargando.set(false);
      this.error.set(null);
      return;
    }

    this.cargando.set(true);
    this.abierto.set(true);
    this.temporizador = setTimeout(() => this.consultar(termino), 250);
  }

  private consultar(termino: string): void {
    const filtro = this.buscador.filtro();
    const turno = ++this.turno;
    this.http
      .get<{ results?: unknown[]; items?: unknown[] }>(urlApi('/v1/search'), {
        params: { q: termino, tamano: String(this.tamanoEfectivo()) },
      })
      .pipe(takeUntilDestroyed(this.destruccion))
      .subscribe({
        next: (respuesta) => {
          if (turno !== this.turno) return;
          const bruto = respuesta.results ?? respuesta.items ?? [];
          const resultados = bruto
            .map((item) => this.aResultado(item, termino))
            .filter((item): item is ResultadoEnlazado => item !== null)
            .filter((item) => !filtro?.tipo || item.tipo === filtro.tipo);
          this.resultados.set(resultados);
          this.cargando.set(false);
          this.error.set(null);
          this.abierto.set(true);
          this.activo.set(resultados.length > 0 ? 0 : -1);
        },
        error: (fallo: unknown) => {
          if (turno !== this.turno) return;
          this.cargando.set(false);
          this.error.set(aErrorApi(fallo).message);
        },
      });
  }

  private aResultado(bruto: unknown, termino: string): ResultadoEnlazado | null {
    if (!esRegistro(bruto)) return null;
    const tipo = texto(bruto, ['type']) as TipoBusqueda | null;
    if (!tipo) return null;
    const definicion = GRUPOS.find((grupo) => grupo.tipo === tipo);
    if (!definicion) return null;

    const resultado: Resultado = {
      clave: `${tipo}:${texto(bruto, ['id']) ?? ''}`,
      id: texto(bruto, ['id']) ?? '',
      tipo,
      etiquetaTipo: definicion.etiqueta,
      titulo: texto(bruto, ['title']) ?? '',
      subtitulo: texto(bruto, ['subtitle']),
      codigo: texto(bruto, ['code']),
      region: texto(bruto, ['region']),
      provincia: texto(bruto, ['provincia']),
      distrito: texto(bruto, ['distrito']),
      ubigeo: texto(bruto, ['ubigeo']),
      icono: definicion.icono,
    };
    return aEnlace(definicion, resultado, termino);
  }

  elegir(item: ResultadoEnlazado): void {
    this.abierto.set(false);
    void this.router.navigate(item.ruta, { queryParams: item.parametros });
  }

  activarFila(indice: number): void {
    this.activo.set(indice);
    this.navegado = true;
  }

  alTecla(evento: KeyboardEvent): void {
    if (evento.key === 'Escape') {
      this.abierto.set(false);
      return;
    }
    if (!this.abierto() || this.resultados().length === 0) {
      if (evento.key === 'Enter') {
        evento.preventDefault();
        this.confirmarTexto();
      }
      return;
    }
    if (evento.key === 'ArrowDown') {
      evento.preventDefault();
      this.navegado = true;
      this.activo.update((i) => (i + 1) % this.resultados().length);
    } else if (evento.key === 'ArrowUp') {
      evento.preventDefault();
      this.navegado = true;
      this.activo.update((i) => (i <= 0 ? this.resultados().length - 1 : i - 1));
    } else if (evento.key === 'Enter') {
      evento.preventDefault();
      if (this.buscador.filtro()) {
        if (this.navegado) {
          const item = this.resultados()[this.activo()];
          if (item) {
            this.elegir(item);
            return;
          }
        }
        this.confirmarTexto();
        return;
      }
      const item = this.resultados()[this.activo()];
      if (item) this.elegir(item);
      else this.enviar.emit(this.consulta().trim());
    }
  }

  /**
   * Enter con filtro activo: abre la coincidencia exacta o crea la entidad con
   * el texto escrito. Sin filtro, delega en la página (`enviar`).
   */
  private confirmarTexto(): void {
    const texto = this.consulta().trim();
    const filtro = this.buscador.filtro();
    if (filtro) {
      const norm = texto.toLowerCase();
      const exacto = this.resultados().find(
        (item) =>
          (item.codigo ?? '').toLowerCase() === norm ||
          item.titulo.toLowerCase() === norm,
      );
      if (exacto) {
        this.elegir(exacto);
        return;
      }
      if (filtro.rutaCrear) {
        const queryParams = { ...(filtro.queryParams ?? {}) };
        if (texto) queryParams['titulo'] = texto;
        this.abierto.set(false);
        void this.router.navigate([filtro.rutaCrear], { queryParams });
        return;
      }
    }
    this.enviar.emit(texto);
  }

  quitarFiltro(): void {
    this.buscador.limpiar();
    this.entrada()?.nativeElement.focus();
  }

  alEnfocar(): void {
    if (this.consulta().trim().length >= this.minimo() && this.resultados().length > 0) {
      this.abierto.set(true);
    }
  }
}
