import { HttpClient } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { urlApi } from '../../core/config/entorno';
import { urlConParametros } from '../../core/http/coleccion';
import { esRegistro, lista, numero, texto } from '../../dominio/mapeo';
import type {
  NivelTerritorioAlerta,
  TerritorioAlerta,
} from '../../features/alertas/alerta.mapeo';
import { IconoComponent } from './icono.component';

type ResultadosTerritorio = {
  regiones: TerritorioAlerta[];
  provincias: TerritorioAlerta[];
  distritos: TerritorioAlerta[];
};

const RESULTADOS_VACIOS: ResultadosTerritorio = {
  regiones: [],
  provincias: [],
  distritos: [],
};

const MINIMO_CARACTERES = 2;
const ESPERA_TECLEO_MS = 250;

function aTerritorio(bruto: unknown, nivel: NivelTerritorioAlerta): TerritorioAlerta | null {
  if (!esRegistro(bruto)) return null;
  const id = numero(bruto, ['id']);
  const nombre = texto(bruto, ['nombre']);
  if (id === null || !nombre) return null;
  const territorio: TerritorioAlerta = { nivel, id, nombre };
  const region = texto(bruto, ['region']);
  if (region) territorio.region = region;
  const regionId = numero(bruto, ['regionId', 'region_id']);
  if (regionId !== null) territorio.regionId = regionId;
  const provincia = texto(bruto, ['provincia']);
  if (provincia) territorio.provincia = provincia;
  const provinciaId = numero(bruto, ['provinciaId', 'provincia_id']);
  if (provinciaId !== null) territorio.provinciaId = provinciaId;
  const ubigeo = texto(bruto, ['ubigeo']);
  if (ubigeo) territorio.ubigeo = ubigeo;
  return territorio;
}

function aResultados(bruto: unknown): ResultadosTerritorio {
  if (!esRegistro(bruto)) return RESULTADOS_VACIOS;
  const mapear = (clave: string, nivel: NivelTerritorioAlerta): TerritorioAlerta[] =>
    lista(bruto, [clave])
      .map((item) => aTerritorio(item, nivel))
      .filter((item): item is TerritorioAlerta => item !== null);
  return {
    regiones: mapear('regiones', 'region'),
    provincias: mapear('provincias', 'provincia'),
    distritos: mapear('distritos', 'distrito'),
  };
}

/**
 * Selector compacto de varios territorios para una alerta.
 *
 * Un solo campo con chips: se pueden agregar varias regiones, provincias o
 * distritos buscando por nombre. Sin chips el alcance es nacional. El
 * componente es autónomo en HTTP y emite el arreglo completo en cada cambio.
 */
@Component({
  selector: 'app-territorio-multiple',
  imports: [IconoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="territorio-multiple">
      @if (!compacto()) {
        <span class="form-label">{{ etiqueta() }}</span>
      }

      <div class="territorio-multiple-campo" (click)="enfocar()">
        @if (seleccion().length === 0) {
          <span class="territorio-chip territorio-chip--nacional">
            <span aria-hidden="true">🌐</span>
            Nacional
          </span>
        } @else {
          @for (territorio of seleccion(); track territorio.nivel + ':' + territorio.id) {
            <span class="territorio-chip">
              <span class="territorio-chip-nivel">{{ etiquetaNivel(territorio.nivel) }}</span>
              <span>{{ territorio.nombre }}</span>
              <button
                type="button"
                class="territorio-chip-quitar"
                [attr.aria-label]="'Quitar ' + territorio.nombre"
                (click)="quitar(territorio, $event)"
              >
                <app-icono nombre="cerrar" [tamano]="11" />
              </button>
            </span>
          }
        }

        <input
          #entrada
          class="territorio-multiple-entrada"
          type="text"
          role="combobox"
          autocomplete="off"
          aria-autocomplete="list"
          [attr.aria-label]="etiqueta()"
          [attr.aria-expanded]="abierto()"
          [placeholder]="seleccion().length === 0 ? marcador() : 'Agregar otro…'"
          [value]="consulta()"
          (input)="alTeclear($event)"
          (keydown)="alTecla($event)"
          (focus)="alEnfocar()"
        />
      </div>

      @if (abierto()) {
        <div class="territorio-multiple-lista" role="listbox">
          @if (buscando()) {
            <p class="territorio-multiple-estado" role="status">Buscando territorios…</p>
          } @else if (totalResultados() === 0) {
            <p class="territorio-multiple-estado">Sin coincidencias para «{{ consulta() }}».</p>
          } @else {
            @if (resultados().regiones.length) {
              <p class="territorio-multiple-grupo">Regiones</p>
              @for (territorio of resultados().regiones; track territorio.id) {
                <button
                  type="button"
                  class="territorio-multiple-opcion"
                  (click)="agregar(territorio)"
                >
                  <span class="territorio-multiple-nombre">{{ territorio.nombre }}</span>
                  <span class="territorio-multiple-ruta">Región</span>
                </button>
              }
            }
            @if (resultados().provincias.length) {
              <p class="territorio-multiple-grupo">Provincias</p>
              @for (territorio of resultados().provincias; track territorio.id) {
                <button
                  type="button"
                  class="territorio-multiple-opcion"
                  (click)="agregar(territorio)"
                >
                  <span class="territorio-multiple-nombre">{{ territorio.nombre }}</span>
                  <span class="territorio-multiple-ruta">{{ territorio.region }}</span>
                </button>
              }
            }
            @if (resultados().distritos.length) {
              <p class="territorio-multiple-grupo">Distritos</p>
              @for (territorio of resultados().distritos; track territorio.id) {
                <button
                  type="button"
                  class="territorio-multiple-opcion"
                  (click)="agregar(territorio)"
                >
                  <span class="territorio-multiple-nombre">{{ territorio.nombre }}</span>
                  <span class="territorio-multiple-ruta">
                    {{ territorio.provincia }} · {{ territorio.region }}
                  </span>
                </button>
              }
            }
          }
        </div>
      }

      <p class="form-hint">
        Sin territorios = alcance nacional. Puede agregar varias regiones, provincias o distritos.
      </p>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .territorio-multiple {
      display: flex;
      flex-direction: column;
      gap: 6px;
      position: relative;
    }

    .territorio-multiple-campo {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
      min-height: 42px;
      padding: 5px 8px;
      border: 1px solid var(--line);
      border-radius: 8px;
      background: var(--paper);
      cursor: text;
    }

    .territorio-multiple-campo:focus-within {
      border-color: var(--blue);
      box-shadow: 0 0 0 3px color-mix(in srgb, var(--blue) 18%, transparent);
    }

    .territorio-chip {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      max-width: 100%;
      padding: 3px 6px 3px 8px;
      border-radius: 999px;
      background: var(--blue-pale);
      color: var(--blue-dark);
      font-size: 12px;
      font-weight: 600;
      white-space: nowrap;
    }

    .territorio-chip--nacional {
      background: #eef3f7;
      color: #5f7690;
    }

    .territorio-chip-nivel {
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      opacity: 0.75;
    }

    .territorio-chip-quitar {
      display: inline-grid;
      place-items: center;
      width: 17px;
      height: 17px;
      padding: 0;
      border: 0;
      border-radius: 50%;
      background: transparent;
      color: inherit;
      cursor: pointer;
    }

    .territorio-chip-quitar:hover {
      background: color-mix(in srgb, var(--blue) 16%, transparent);
    }

    .territorio-multiple-entrada {
      flex: 1;
      min-width: 150px;
      border: 0;
      outline: 0;
      background: transparent;
      color: var(--ink);
      font: inherit;
      font-size: 13px;
      padding: 4px 2px;
    }

    .territorio-multiple-lista {
      position: absolute;
      top: calc(100% + 4px);
      left: 0;
      right: 0;
      z-index: 40;
      max-height: 280px;
      overflow-y: auto;
      padding: 6px;
      border: 1px solid var(--line);
      border-radius: 10px;
      background: var(--paper);
      box-shadow: 0 14px 34px color-mix(in srgb, var(--ink) 18%, transparent);
    }

    .territorio-multiple-grupo {
      margin: 6px 6px 3px;
      color: var(--muted);
      font-size: 10.5px;
      font-weight: 700;
      letter-spacing: 0.06em;
      text-transform: uppercase;
    }

    .territorio-multiple-opcion {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 10px;
      width: 100%;
      padding: 7px 8px;
      border: 0;
      border-radius: 7px;
      background: transparent;
      color: var(--ink);
      cursor: pointer;
      font: inherit;
      text-align: left;
    }

    .territorio-multiple-opcion:hover,
    .territorio-multiple-opcion:focus-visible {
      background: var(--blue-pale);
    }

    .territorio-multiple-nombre {
      font-size: 13px;
      font-weight: 600;
    }

    .territorio-multiple-ruta {
      color: var(--muted);
      font-size: 11.5px;
      white-space: nowrap;
    }

    .territorio-multiple-estado {
      margin: 0;
      padding: 8px 10px;
      color: var(--muted);
      font-size: 12.5px;
    }
  `,
})
export class TerritorioMultipleComponent {
  private readonly http = inject(HttpClient);
  private readonly destruccion = inject(DestroyRef);

  readonly etiqueta = input('Territorio');
  readonly marcador = input('Buscar región, provincia o distrito…');
  readonly inicial = input<readonly TerritorioAlerta[]>([]);
  readonly compacto = input(false);

  readonly cambiado = output<TerritorioAlerta[]>();

  readonly seleccion = signal<TerritorioAlerta[]>([]);
  readonly consulta = signal('');
  readonly resultados = signal<ResultadosTerritorio>(RESULTADOS_VACIOS);
  readonly buscando = signal(false);
  readonly abierto = signal(false);

  readonly totalResultados = computed(() => {
    const r = this.resultados();
    return r.regiones.length + r.provincias.length + r.distritos.length;
  });

  private readonly entrada = viewChild<ElementRef<HTMLInputElement>>('entrada');
  private temporizador?: ReturnType<typeof setTimeout>;
  private turno = 0;

  constructor() {
    this.destruccion.onDestroy(() => clearTimeout(this.temporizador));

    let firmaInicial = '';
    effect(() => {
      const inicial = this.inicial();
      const firma = JSON.stringify(inicial);
      if (firma === firmaInicial) return;
      firmaInicial = firma;
      this.seleccion.set([...inicial]);
    });
  }

  etiquetaNivel(nivel: NivelTerritorioAlerta): string {
    switch (nivel) {
      case 'region':
        return 'Región';
      case 'provincia':
        return 'Provincia';
      case 'distrito':
        return 'Distrito';
    }
  }

  enfocar(): void {
    this.entrada()?.nativeElement.focus();
  }

  alEnfocar(): void {
    if (this.consulta().trim().length >= MINIMO_CARACTERES && this.totalResultados() > 0) {
      this.abierto.set(true);
    }
  }

  alTeclear(evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    this.consulta.set(valor);
    clearTimeout(this.temporizador);

    const termino = valor.trim();
    if (termino.length < MINIMO_CARACTERES) {
      this.turno += 1;
      this.resultados.set(RESULTADOS_VACIOS);
      this.buscando.set(false);
      this.abierto.set(false);
      return;
    }

    this.buscando.set(true);
    this.abierto.set(true);
    this.temporizador = setTimeout(() => this.consultar(termino), ESPERA_TECLEO_MS);
  }

  private consultar(termino: string): void {
    const turno = ++this.turno;
    const url = urlConParametros(urlApi('/v1/territorio'), { q: termino, limite: '10' });
    this.http
      .get<unknown>(url)
      .pipe(takeUntilDestroyed(this.destruccion))
      .subscribe({
        next: (bruto) => {
          if (turno !== this.turno) return;
          this.resultados.set(aResultados(bruto));
          this.buscando.set(false);
          this.abierto.set(true);
        },
        error: () => {
          if (turno !== this.turno) return;
          this.resultados.set(RESULTADOS_VACIOS);
          this.buscando.set(false);
        },
      });
  }

  alTecla(evento: KeyboardEvent): void {
    if (evento.key === 'Escape') {
      this.abierto.set(false);
      return;
    }
    if (evento.key === 'Backspace' && !this.consulta() && this.seleccion().length > 0) {
      const ultimo = this.seleccion()[this.seleccion().length - 1];
      this.quitar(ultimo, evento);
      return;
    }
    if (evento.key === 'Enter') {
      evento.preventDefault();
      const primero = this.primerResultado();
      if (primero) this.agregar(primero);
    }
  }

  private primerResultado(): TerritorioAlerta | null {
    const r = this.resultados();
    return r.regiones[0] ?? r.provincias[0] ?? r.distritos[0] ?? null;
  }

  agregar(territorio: TerritorioAlerta): void {
    if (this.seleccion().some((t) => t.nivel === territorio.nivel && t.id === territorio.id)) {
      this.consulta.set('');
      this.abierto.set(false);
      return;
    }
    this.seleccion.update((actual) => [...actual, territorio]);
    this.consulta.set('');
    this.resultados.set(RESULTADOS_VACIOS);
    this.abierto.set(false);
    this.cambiado.emit(this.seleccion());
    this.entrada()?.nativeElement.focus();
  }

  quitar(territorio: TerritorioAlerta, evento: Event): void {
    evento.stopPropagation();
    this.seleccion.update((actual) =>
      actual.filter((t) => !(t.nivel === territorio.nivel && t.id === territorio.id)),
    );
    this.cambiado.emit(this.seleccion());
  }
}
