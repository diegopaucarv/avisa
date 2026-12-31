import { HttpClient, HttpParams } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { urlApi } from '../../core/config/entorno';
import { aErrorApi } from '../../core/http/errores';
import { IconoComponent } from './icono.component';

/** Subconjunto de `core.fuente_autorizada` que muestra el buscador. */
export type FuenteBuscadorOpcion = {
  readonly id: string;
  readonly origen: string;
  readonly tipo: string;
  readonly estado: string;
  readonly formatos?: readonly string[];
};

export type EstadoMatchFuente = 'inactivo' | 'buscando' | 'total' | 'parcial' | 'ninguno' | 'error';

/** Normalización sin tildes, minúsculas, sin signos y orden-invariante. */
export function normalizarNombreFuente(valor: string): string {
  return valor
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .sort()
    .join(' ');
}

function bigramas(texto: string): Map<string, number> {
  const conteo = new Map<string, number>();
  if (texto.length < 2) {
    if (texto) conteo.set(texto, 1);
    return conteo;
  }
  for (let i = 0; i < texto.length - 1; i += 1) {
    const par = texto.slice(i, i + 2);
    conteo.set(par, (conteo.get(par) ?? 0) + 1);
  }
  return conteo;
}

/** Similitud Dice sobre bigramas de caracteres en `[0, 1]`. */
export function similitudNombreFuente(a: string, b: string): number {
  const na = normalizarNombreFuente(a);
  const nb = normalizarNombreFuente(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  const ba = bigramas(na);
  const bb = bigramas(nb);
  let comunes = 0;
  let totalA = 0;
  let totalB = 0;
  for (const valor of ba.values()) totalA += valor;
  for (const valor of bb.values()) totalB += valor;
  for (const [par, cantidad] of ba) {
    const otra = bb.get(par) ?? 0;
    comunes += Math.min(cantidad, otra);
  }
  if (totalA + totalB === 0) return 0;
  return (2 * comunes) / (totalA + totalB);
}

export type MatchFuente = {
  readonly estado: 'total' | 'parcial' | 'ninguno';
  readonly puntaje: number;
  readonly candidato: FuenteBuscadorOpcion | null;
};

/**
 * Buscador reutilizable de fuentes autorizadas (`core.fuente_autorizada`).
 *
 * Sigue el patrón de búsqueda y coincidencia de `PATRONES_ACTORES_MATCH.md`:
 * consulta `GET /api/v1/etl/fuentes?q=&tipo=` con debounce de 300 ms, puntúa con
 * bigramas + Dice (umbrales 0.9 y 0.65) y muestra `total` / `parcial` /
 * `ninguno` / `buscando`. El usuario elige la fuente; el componente no crea ni
 * modifica fuentes. Ver `docs/09_patrones/PATRONES_FUENTES.md`.
 */
@Component({
  selector: 'app-fuente-buscador',
  imports: [IconoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="fuente-buscador">
      <label class="fuente-campo">
        <span class="fuente-etiqueta">{{ etiqueta() }}</span>
        <span class="fuente-input-wrap">
          <app-icono nombre="buscar" [tamano]="14" />
          <input
            type="search"
            class="form-input"
            role="combobox"
            aria-autocomplete="list"
            aria-controls="fuente-buscador-lista"
            [attr.aria-expanded]="sugerencias().length > 0"
            [attr.aria-label]="etiqueta()"
            [attr.placeholder]="placeholder()"
            [value]="busqueda()"
            (input)="alEscribir($event)"
            (keydown.escape)="limpiar()"
          />
          @if (busqueda()) {
            <button
              type="button"
              class="fuente-limpiar"
              aria-label="Limpiar búsqueda de fuente"
              (click)="limpiar()"
            >
              ×
            </button>
          }
        </span>
      </label>

      @if (seleccionada(); as fuente) {
        <div class="fuente-seleccionada">
          <span class="fuente-chip">
            <strong>{{ fuente.origen }}</strong>
            <small>{{ fuente.tipo }} · {{ fuente.estado }}</small>
            <button
              type="button"
              class="fuente-quitar"
              aria-label="Quitar la fuente seleccionada"
              (click)="quitar()"
            >
              ×
            </button>
          </span>
        </div>
      }

      <div class="fuente-estado" role="status" aria-live="polite">
        @switch (estado()) {
          @case ('buscando') {
            <span class="fuente-match fuente-match--buscando">Buscando fuentes…</span>
          }
          @case ('total') {
            <span class="fuente-match fuente-match--total" [attr.title]="tituloEstado()">
              ✓ Coincidencia con {{ mejor()?.origen }}
            </span>
          }
          @case ('parcial') {
            <span class="fuente-match fuente-match--parcial" [attr.title]="tituloEstado()">
              ⚠ Posible coincidencia: {{ mejor()?.origen }}
            </span>
          }
          @case ('ninguno') {
            <span class="fuente-match fuente-match--ninguno" [attr.title]="tituloEstado()">
              ✕ No se halló una fuente parecida
            </span>
          }
          @case ('error') {
            <span class="fuente-match fuente-match--ninguno" role="alert">
              {{ error() }}
            </span>
          }
        }
      </div>

      @if (sugerencias().length > 0) {
        <ul id="fuente-buscador-lista" class="fuente-lista" role="listbox">
          @for (opcion of sugerencias(); track opcion.id) {
            <li role="option" [attr.aria-selected]="seleccionada()?.id === opcion.id">
              <button type="button" class="fuente-opcion" (click)="elegir(opcion)">
                <span class="fuente-opcion-nombre">{{ opcion.origen }}</span>
                <span class="fuente-opcion-meta">
                  {{ opcion.tipo }} · {{ opcion.estado }}
                  @if (opcion.formatos?.length) {
                    · {{ opcion.formatos?.join(', ') }}
                  }
                </span>
              </button>
            </li>
          }
        </ul>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .fuente-buscador {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .fuente-campo {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .fuente-etiqueta {
      color: var(--ink-2);
      font-size: 12px;
      font-weight: 600;
    }

    .fuente-input-wrap {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 0 8px;
      border: 1px solid var(--line);
      border-radius: 8px;
      background: var(--paper);
      color: var(--muted);
    }

    .fuente-input-wrap input {
      flex: 1;
      border: 0;
      outline: none;
      background: transparent;
      color: var(--ink);
      font: inherit;
      padding: 7px 0;
    }

    .fuente-limpiar,
    .fuente-quitar {
      border: 0;
      background: none;
      color: var(--muted);
      cursor: pointer;
      font-size: 16px;
      line-height: 1;
      padding: 0 2px;
    }

    .fuente-seleccionada {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }

    .fuente-chip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 4px 9px;
      border: 1px solid var(--line);
      border-radius: 999px;
      background: var(--blue-pale);
      color: var(--ink);
      font-size: 12px;
    }

    .fuente-chip small {
      color: var(--muted);
      font-size: 11px;
    }

    .fuente-estado:empty {
      display: none;
    }

    .fuente-match {
      font-size: 12px;
    }

    .fuente-match--total {
      color: var(--green);
    }

    .fuente-match--parcial {
      color: var(--amber);
    }

    .fuente-match--buscando {
      color: var(--muted);
    }

    .fuente-match--ninguno {
      color: var(--red);
    }

    .fuente-lista {
      display: flex;
      flex-direction: column;
      gap: 4px;
      margin: 0;
      padding: 4px;
      list-style: none;
      border: 1px solid var(--line);
      border-radius: 8px;
      background: var(--paper);
      max-height: 220px;
      overflow: auto;
    }

    .fuente-opcion {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 2px;
      width: 100%;
      padding: 6px 8px;
      border: 0;
      border-radius: 6px;
      background: none;
      color: var(--ink);
      cursor: pointer;
      text-align: left;
      font: inherit;
    }

    .fuente-opcion:hover,
    .fuente-opcion:focus-visible {
      background: var(--canvas);
    }

    .fuente-opcion-nombre {
      font-size: 13px;
      font-weight: 600;
    }

    .fuente-opcion-meta {
      color: var(--muted);
      font-size: 11.5px;
    }
  `,
})
export class FuenteBuscadorComponent implements OnDestroy {
  private readonly http = inject(HttpClient);

  readonly etiqueta = input('Fuente autorizada');
  readonly placeholder = input('Buscar fuente por origen…');
  /** Filtra por tipo (`rss`, `whatsapp`, `correo`, `repositorio`, `manual`). */
  readonly tipo = input('');
  readonly seleccionada = input<FuenteBuscadorOpcion | null>(null);
  readonly minimo = input(2);

  readonly fuenteElegida = output<FuenteBuscadorOpcion>();
  readonly fuenteQuitada = output<void>();

  readonly busqueda = signal('');
  readonly estado = signal<EstadoMatchFuente>('inactivo');
  readonly sugerencias = signal<readonly FuenteBuscadorOpcion[]>([]);
  readonly mejor = signal<FuenteBuscadorOpcion | null>(null);
  readonly error = signal<string | null>(null);

  readonly tituloEstado = computed(() => {
    const mejor = this.mejor();
    return mejor ? `Mejor candidato: ${mejor.origen} (${mejor.tipo})` : '';
  });

  private temporizador?: ReturnType<typeof setTimeout>;
  private turno = 0;

  alEscribir(evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    this.limpiarTimer();
    this.busqueda.set(valor);
    if (valor.trim().length < this.minimo()) {
      this.turno += 1;
      this.estado.set('inactivo');
      this.sugerencias.set([]);
      this.mejor.set(null);
      return;
    }
    this.estado.set('buscando');
    const turno = ++this.turno;
    this.temporizador = setTimeout(() => void this.buscar(valor, turno), 300);
  }

  private async buscar(termino: string, turno: number): Promise<void> {
    this.error.set(null);
    try {
      let params = new HttpParams().set('q', termino.trim());
      if (this.tipo()) params = params.set('tipo', this.tipo());
      const respuesta = await firstValueFrom(
        this.http.get<{ items?: readonly FuenteBuscadorOpcion[] }>(
          urlApi('/v1/etl/fuentes'),
          { params },
        ),
      );
      if (turno !== this.turno) return;
      const items = (respuesta?.items ?? []).slice(0, 8);
      const puntuados = items
        .map((item) => ({
          item,
          puntaje: similitudNombreFuente(
            termino,
            `${item.origen} ${item.tipo}`,
          ),
        }))
        .sort((a, b) => b.puntaje - a.puntaje);
      const mejor = puntuados[0] ?? null;
      this.sugerencias.set(puntuados.map((p) => p.item));
      if (!mejor || mejor.puntaje < 0.65) {
        this.mejor.set(null);
        this.estado.set('ninguno');
      } else {
        this.mejor.set(mejor.item);
        this.estado.set(mejor.puntaje >= 0.9 ? 'total' : 'parcial');
      }
    } catch (error) {
      if (turno !== this.turno) return;
      const api = aErrorApi(error, 'No se pudieron buscar las fuentes autorizadas.');
      this.error.set(api.message);
      this.estado.set('error');
      this.sugerencias.set([]);
      this.mejor.set(null);
    }
  }

  elegir(opcion: FuenteBuscadorOpcion): void {
    this.limpiarTimer();
    this.turno += 1;
    this.busqueda.set(opcion.origen);
    this.sugerencias.set([]);
    this.mejor.set(opcion);
    this.estado.set('total');
    this.fuenteElegida.emit(opcion);
  }

  quitar(): void {
    this.busqueda.set('');
    this.sugerencias.set([]);
    this.mejor.set(null);
    this.estado.set('inactivo');
    this.fuenteQuitada.emit();
  }

  limpiar(): void {
    this.limpiarTimer();
    this.turno += 1;
    this.busqueda.set('');
    this.sugerencias.set([]);
    this.mejor.set(null);
    this.estado.set('inactivo');
    this.error.set(null);
  }

  private limpiarTimer(): void {
    if (this.temporizador !== undefined) {
      clearTimeout(this.temporizador);
      this.temporizador = undefined;
    }
  }

  ngOnDestroy(): void {
    this.limpiarTimer();
  }
}
