import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

import {
  UMBRAL_MATCH_PARCIAL,
  normalizarNombre,
  similitudNombre,
} from '../../core/actores/match-nombre';
import { IconoComponent } from './icono.component';

/** Actor mínimo que necesita el selector múltiple (compatible con `ActorOpcion`). */
export type ActorSeleccion = {
  id: string;
  nombre: string;
  institucion?: string | null;
  cargo?: string | null;
  tipo?: string | null;
};

/** Etiqueta canónica del solicitante: «Organización – Nombre» o «Nombre». */
export function etiquetaActorSolicitante(actor: ActorSeleccion): string {
  const organizacion = (actor.institucion ?? '').trim();
  return organizacion ? `${organizacion} – ${actor.nombre}` : actor.nombre;
}


/**
 * Selector múltiple de actores con búsqueda y coincidencia.
 *
 * Extrae el patrón de actores de Alertas para reutilizarlo en listas donde una
 * entidad puede tener **varios actores** (p. ej. demandas inmediatas). Muestra
 * chips de los seleccionados, busca por nombre/institución con la misma
 * normalización y similitud del Directorio y permite elegir «Todos».
 *
 * Cuando `permitirTodos` está activo y no llega una selección explícita, el
 * componente arranca con **todos** los actores disponibles seleccionados.
 */
@Component({
  selector: 'app-actor-multiple',
  imports: [IconoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="actor-multiple">
      @if (!compacto()) {
        <span class="form-label">{{ etiqueta() }}</span>
      }

      <div class="actor-multiple-campo" (click)="enfocar()">
        @if (seleccion().length === 0) {
          <span class="actor-multiple-vacio">Sin actores</span>
        } @else {
          @for (etiqueta of seleccion(); track etiqueta) {
            <span class="actor-multiple-chip">
              <span>{{ etiqueta }}</span>
              <button
                type="button"
                class="actor-multiple-chip-quitar"
                [attr.aria-label]="'Quitar ' + etiqueta"
                (click)="quitar(etiqueta, $event)"
              >
                <app-icono nombre="cerrar" [tamano]="11" />
              </button>
            </span>
          }
        }

        <input
          #entrada
          class="actor-multiple-entrada"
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
        <div class="actor-multiple-lista" role="listbox">
          @if (permitirTodos() && actores().length > 0) {
            <button
              type="button"
              class="actor-multiple-opcion actor-multiple-todos"
              (click)="seleccionarTodos()"
            >
              <span class="actor-multiple-nombre">Todos</span>
              <span class="actor-multiple-meta">{{ actores().length }} actores</span>
            </button>
          }

          @if (sugerencias().length === 0) {
            <p class="actor-multiple-estado" role="status">
              @if (actores().length === 0) {
                No hay actores disponibles.
              } @else {
                Sin coincidencias para «{{ consulta() }}».
              }
            </p>
          } @else {
            @for (actor of sugerencias(); track actor.id) {
              <button
                type="button"
                class="actor-multiple-opcion"
                (click)="agregar(actor)"
              >
                <span class="actor-multiple-nombre">{{ actor.nombre }}</span>
                @if (actor.institucion) {
                  <span class="actor-multiple-meta">{{ actor.institucion }}</span>
                }
              </button>
            }
          }

          @if (seleccion().length > 0) {
            <button
              type="button"
              class="actor-multiple-opcion actor-multiple-limpiar"
              (click)="limpiar()"
            >
              Limpiar selección
            </button>
          }
        </div>
      }

      <p class="form-hint">
        @if (permitirTodos()) {
          Por defecto se asignan todos los actores aceptados; puede quitar o agregar.
        } @else {
          Busque y agregue los actores que correspondan.
        }
      </p>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .actor-multiple {
      display: flex;
      flex-direction: column;
      gap: 6px;
      position: relative;
    }

    .actor-multiple-campo {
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

    .actor-multiple-campo:focus-within {
      border-color: var(--blue);
      box-shadow: 0 0 0 3px color-mix(in srgb, var(--blue) 18%, transparent);
    }

    .actor-multiple-vacio {
      color: var(--muted);
      font-size: 12.5px;
    }

    .actor-multiple-chip {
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

    .actor-multiple-chip-quitar {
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

    .actor-multiple-chip-quitar:hover {
      background: color-mix(in srgb, var(--blue) 16%, transparent);
    }

    .actor-multiple-entrada {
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

    .actor-multiple-lista {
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

    .actor-multiple-opcion {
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

    .actor-multiple-opcion:hover,
    .actor-multiple-opcion:focus-visible {
      background: var(--blue-pale);
    }

    .actor-multiple-todos {
      border-bottom: 1px solid var(--line);
      border-radius: 7px 7px 0 0;
      font-weight: 700;
    }

    .actor-multiple-limpiar {
      margin-top: 4px;
      border-top: 1px solid var(--line);
      border-radius: 0 0 7px 7px;
      color: var(--muted);
      font-size: 12px;
    }

    .actor-multiple-nombre {
      font-size: 13px;
      font-weight: 600;
    }

    .actor-multiple-meta {
      color: var(--muted);
      font-size: 11.5px;
      white-space: nowrap;
    }

    .actor-multiple-estado {
      margin: 0;
      padding: 8px 10px;
      color: var(--muted);
      font-size: 12.5px;
    }
  `,
})
export class ActorMultipleComponent {
  readonly actores = input<readonly ActorSeleccion[]>([]);
  readonly seleccionados = input<readonly string[]>([]);
  readonly etiqueta = input('Actores');
  readonly marcador = input('Buscar actor…');
  readonly permitirTodos = input(true);
  readonly compacto = input(false);
  readonly maxSugerencias = input(8);

  readonly cambiado = output<readonly string[]>();

  readonly seleccion = signal<readonly string[]>([]);
  readonly consulta = signal('');
  readonly abierto = signal(false);

  private readonly entrada = viewChild<ElementRef<HTMLInputElement>>('entrada');
  private tocado = false;
  private firmaSeleccionados = '';

  readonly sugerencias = computed(() => {
    const consulta = this.consulta().trim();
    const seleccion = new Set(this.seleccion());
    const termino = normalizarNombre(consulta);
    const disponibles = this.actores().filter(
      (actor) => !seleccion.has(etiquetaActorSolicitante(actor)),
    );
    if (!termino) return disponibles.slice(0, this.maxSugerencias());
    return disponibles
      .map((actor) => {
        const texto = normalizarNombre(`${actor.nombre} ${actor.institucion ?? ''}`);
        const puntaje = texto.includes(termino)
          ? 1
          : similitudNombre(termino, `${actor.nombre} ${actor.institucion ?? ''}`);
        return { actor, puntaje };
      })
      .filter((item) => item.puntaje >= UMBRAL_MATCH_PARCIAL)
      .sort((a, b) => b.puntaje - a.puntaje)
      .slice(0, this.maxSugerencias())
      .map((item) => item.actor);
  });

  constructor() {
    effect(() => {
      const seleccionados = this.seleccionados();
      const firma = JSON.stringify(seleccionados);
      if (firma !== this.firmaSeleccionados) {
        this.firmaSeleccionados = firma;
        this.seleccion.set([...seleccionados]);
        if (seleccionados.length > 0) this.tocado = true;
      }

      const actores = this.actores();
      if (
        !this.tocado &&
        this.permitirTodos() &&
        seleccionados.length === 0 &&
        actores.length > 0
      ) {
        const todos = actores.map(etiquetaActorSolicitante);
        this.seleccion.set(todos);
        this.tocado = true;
        this.cambiado.emit(todos);
      }
    });
  }


  enfocar(): void {
    this.entrada()?.nativeElement.focus();
  }

  alEnfocar(): void {
    this.abierto.set(true);
  }

  alTeclear(evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    this.consulta.set(valor);
    this.abierto.set(true);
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
      const primero = this.sugerencias()[0];
      if (primero) this.agregar(primero);
    }
  }

  agregar(actor: ActorSeleccion): void {
    const etiqueta = etiquetaActorSolicitante(actor);
    if (this.seleccion().includes(etiqueta)) {
      this.consulta.set('');
      this.abierto.set(false);
      return;
    }
    this.tocado = true;
    this.seleccion.update((actual) => [...actual, etiqueta]);
    this.consulta.set('');
    this.abierto.set(false);
    this.cambiado.emit(this.seleccion());
    this.entrada()?.nativeElement.focus();
  }

  quitar(etiqueta: string, evento: Event): void {
    evento.stopPropagation();
    this.tocado = true;
    this.seleccion.update((actual) => actual.filter((item) => item !== etiqueta));
    this.cambiado.emit(this.seleccion());
  }

  seleccionarTodos(): void {
    this.tocado = true;
    const todos = this.actores().map(etiquetaActorSolicitante);
    this.seleccion.set(todos);
    this.consulta.set('');
    this.abierto.set(false);
    this.cambiado.emit(todos);
  }

  limpiar(): void {
    this.tocado = true;
    this.seleccion.set([]);
    this.consulta.set('');
    this.abierto.set(false);
    this.cambiado.emit([]);
  }
}
