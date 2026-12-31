import { HttpClient } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { urlApi } from '../../core/config/entorno';
import { aErrorApi } from '../../core/http/errores';
import { CapacidadesService } from '../../core/permisos/capacidades.service';
import { IconoComponent } from '../../shared/ui/icono.component';
import {
  aDetalleDocumento,
  type AltaDocumento,
  type Documento,
} from '../documentos/documento.mapeo';

type TipoProducto = 'acta' | 'ayuda_memoria' | 'relatoria' | 'reporte_actividad';
type Confianza = 'alta' | 'media' | 'baja';

type OpcionTipo = {
  valor: TipoProducto;
  etiqueta: string;
  uso: string;
  descripcion: string;
};

const TIPOS: readonly OpcionTipo[] = [
  {
    valor: 'acta',
    etiqueta: 'Acta',
    uso: 'Reuniones de diálogo',
    descripcion: 'Deja constancia de asistentes, acuerdos y compromisos.',
  },
  {
    valor: 'ayuda_memoria',
    etiqueta: 'Ayuda memoria',
    uso: 'Resumen ejecutivo',
    descripcion: 'Síntesis breve de la reunión para circular y archivar.',
  },
  {
    valor: 'relatoria',
    etiqueta: 'Relatoría',
    uso: 'Registro de intervenciones',
    descripcion: 'Relato detallado de lo tratado y las posiciones expuestas.',
  },
  {
    valor: 'reporte_actividad',
    etiqueta: 'Reporte de actividad',
    uso: 'Seguimiento rápido',
    descripcion: 'Reporte breve posterior a una reunión o gestión.',
  },
];

type Asistente = {
  nombre: string;
  cargo: string | null;
  institucion: string | null;
};

type Compromiso = {
  accion: string;
  responsable: string | null;
  plazo: string | null;
  cita: string | null;
};

type Borrador = {
  tipo: TipoProducto;
  titulo: string | null;
  fecha: string | null;
  lugar: string | null;
  resumen: string | null;
  asistentes: Asistente[];
  agenda: string[];
  desarrollo: string | null;
  acuerdos: string[];
  compromisos: Compromiso[];
  conclusiones: string[];
  recomendaciones: string[];
  observaciones: string | null;
  camposInferidos: string[];
  advertencias: string[];
  confianza: Confianza;
};

type Metadata = {
  modelo: string;
  versionModelo: string | null;
  proveedor: string | null;
  generadoEn: string;
  origen: string;
  tipo: TipoProducto;
};

type RespuestaGeneracion = {
  tipo: TipoProducto;
  borrador: Borrador;
  metadata: Metadata;
};

function esRegistro(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

function esTipoProducto(valor: unknown): valor is TipoProducto {
  return (
    typeof valor === 'string' &&
    TIPOS.some((opcion) => opcion.valor === valor)
  );
}

function textoONull(valor: unknown): string | null {
  return typeof valor === 'string' && valor.trim() ? valor.trim() : null;
}

function listaTexto(valor: unknown): string[] {
  if (!Array.isArray(valor)) return [];
  return valor
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

function aAsistentes(valor: unknown): Asistente[] {
  if (!Array.isArray(valor)) return [];
  const asistentes: Asistente[] = [];
  for (const item of valor) {
    if (!esRegistro(item)) continue;
    const nombre = textoONull(item['nombre']);
    if (!nombre) continue;
    asistentes.push({
      nombre,
      cargo: textoONull(item['cargo']),
      institucion: textoONull(item['institucion']),
    });
  }
  return asistentes;
}

function aCompromisos(valor: unknown): Compromiso[] {
  if (!Array.isArray(valor)) return [];
  const compromisos: Compromiso[] = [];
  for (const item of valor) {
    if (!esRegistro(item)) continue;
    const accion = textoONull(item['accion']);
    if (!accion) continue;
    compromisos.push({
      accion,
      responsable: textoONull(item['responsable']),
      plazo: textoONull(item['plazo']),
      cita: textoONull(item['cita']),
    });
  }
  return compromisos;
}

function aBorrador(bruto: Record<string, unknown>, tipo: TipoProducto): Borrador {
  const confianza = bruto['confianza'];
  return {
    tipo,
    titulo: textoONull(bruto['titulo']),
    fecha: textoONull(bruto['fecha']),
    lugar: textoONull(bruto['lugar']),
    resumen: textoONull(bruto['resumen']),
    asistentes: aAsistentes(bruto['asistentes']),
    agenda: listaTexto(bruto['agenda']),
    desarrollo: textoONull(bruto['desarrollo']),
    acuerdos: listaTexto(bruto['acuerdos']),
    compromisos: aCompromisos(bruto['compromisos']),
    conclusiones: listaTexto(bruto['conclusiones']),
    recomendaciones: listaTexto(bruto['recomendaciones']),
    observaciones: textoONull(bruto['observaciones']),
    camposInferidos: listaTexto(bruto['camposInferidos'] ?? bruto['campos_inferidos']),
    advertencias: listaTexto(bruto['advertencias']),
    confianza: confianza === 'alta' || confianza === 'baja' ? confianza : 'media',
  };
}

function aRespuestaGeneracion(bruto: unknown): RespuestaGeneracion | null {
  if (!esRegistro(bruto)) return null;
  const tipo = esTipoProducto(bruto['tipo']) ? bruto['tipo'] : null;
  const borradorBruto = esRegistro(bruto['borrador']) ? bruto['borrador'] : null;
  if (!tipo || !borradorBruto) return null;
  const metadataBruto = esRegistro(bruto['metadata']) ? bruto['metadata'] : {};
  return {
    tipo,
    borrador: aBorrador(borradorBruto, tipo),
    metadata: {
      modelo: textoONull(metadataBruto['modelo']) ?? '',
      versionModelo: textoONull(metadataBruto['versionModelo']),
      proveedor: textoONull(metadataBruto['proveedor']),
      generadoEn: textoONull(metadataBruto['generadoEn']) ?? '',
      origen: textoONull(metadataBruto['origen']) ?? 'llm',
      tipo,
    },
  };
}

function construirResumen(borrador: Borrador): string {
  const partes: string[] = [];
  if (borrador.resumen) partes.push(borrador.resumen);
  if (borrador.acuerdos.length > 0) {
    partes.push(`Acuerdos:\n- ${borrador.acuerdos.join('\n- ')}`);
  }
  if (borrador.compromisos.length > 0) {
    const lineas = borrador.compromisos.map((compromiso) => {
      const responsable = compromiso.responsable ? ` (${compromiso.responsable})` : '';
      const plazo = compromiso.plazo ? ` · ${compromiso.plazo}` : '';
      return `- ${compromiso.accion}${responsable}${plazo}`;
    });
    partes.push(`Compromisos:\n${lineas.join('\n')}`);
  }
  if (borrador.conclusiones.length > 0) {
    partes.push(`Conclusiones:\n- ${borrador.conclusiones.join('\n- ')}`);
  }
  const texto = partes.join('\n\n').trim();
  return texto.length > 2000 ? `${texto.slice(0, 1999).trimEnd()}…` : texto;
}

/**
 * Redacción con IA de productos del diálogo.
 *
 * Organiza las salidas por caso de uso (acta, ayuda memoria, relatoría y
 * reporte de actividad). La IA propone un borrador estructurado; la persona lo
 * revisa, lo edita, lo acepta y recién entonces lo guarda con el alta canónica
 * de documentos (`POST /api/v1/documents`). Nunca se simula la transcripción de
 * audio: si no hay transcripción disponible, se pide el texto.
 */
@Component({
  selector: 'app-redaccion',
  imports: [RouterLink, IconoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="view-body redaccion" aria-labelledby="titulo-redaccion">
      <header class="view-head">
        <div>
          <h1 id="titulo-redaccion">Redacción con IA</h1>
          <p class="redaccion-descripcion">
            Genere un borrador de acta, ayuda memoria, relatoría o reporte de actividad a partir
            de una transcripción. La IA propone; usted revisa, edita y guarda.
          </p>
        </div>
        <div class="view-actions">
          <a class="button-secondary" routerLink="/repositorios/resultados">
            Volver a Resultados
          </a>
        </div>
      </header>

      <section class="redaccion-bloque" aria-labelledby="redaccion-tipo-titulo">
        <h2 id="redaccion-tipo-titulo">1 · Tipo de producto</h2>
        <div class="redaccion-tipos" role="tablist" aria-label="Tipo de producto a redactar">
          @for (opcion of tipos; track opcion.valor) {
            <button
              type="button"
              role="tab"
              class="redaccion-tipo"
              [class.redaccion-tipo--activo]="tipo() === opcion.valor"
              [attr.aria-selected]="tipo() === opcion.valor"
              (click)="elegirTipo(opcion.valor)"
            >
              <span class="redaccion-tipo-uso">{{ opcion.uso }}</span>
              <strong>{{ opcion.etiqueta }}</strong>
              <small>{{ opcion.descripcion }}</small>
            </button>
          }
        </div>
      </section>

      <section class="redaccion-bloque" aria-labelledby="redaccion-fuente-titulo">
        <h2 id="redaccion-fuente-titulo">2 · Fuente</h2>
        <div class="redaccion-fuente">
          <div class="redaccion-archivo">
            <label class="redaccion-archivo-label">
              <app-icono nombre="documentos" [tamano]="16" />
              <span>
                <strong>Subir audio o transcripción</strong>
                <small>Audio (.mp3, .wav, .m4a…) o texto (.txt).</small>
              </span>
              <input
                type="file"
                accept="audio/*,.txt,.md,text/plain"
                aria-label="Archivo de audio o transcripción"
                (change)="elegirArchivo($event)"
              />
            </label>
            @if (archivoAudio(); as nombre) {
              <p class="redaccion-aviso" role="status">
                <strong>{{ nombre }}</strong> — {{ avisoAudio() }}
              </p>
            } @else if (archivoTexto(); as nombre) {
              <p class="form-hint">Texto cargado desde <strong>{{ nombre }}</strong>.</p>
            }
            @if (archivoAudio() || archivoTexto()) {
              <button type="button" class="button-secondary" (click)="limpiarArchivo()">
                Quitar archivo
              </button>
            }
          </div>

          <label class="form-field redaccion-texto">
            <span class="form-label">Transcripción o texto fuente</span>
            <textarea
              class="form-textarea"
              rows="10"
              placeholder="Pegue aquí la transcripción de la reunión o el texto del que quiere partir…"
              [value]="texto()"
              (input)="texto.set(valorDe($event))"
            ></textarea>
            <span class="form-hint">
              La transcripción automática de audio no está disponible en esta instalación. Si
              tiene un audio, suba o pegue su transcripción para generar el borrador.
            </span>
          </label>
        </div>
      </section>

      <section class="redaccion-bloque" aria-labelledby="redaccion-contexto-titulo">
        <h2 id="redaccion-contexto-titulo">3 · Contexto (opcional)</h2>
        <div class="redaccion-contexto">
          <label class="form-field">
            <span class="form-label">Reunión</span>
            <input
              class="form-input"
              type="text"
              placeholder="Ej. Mesa de diálogo OAIPCS-01"
              [value]="reunion()"
              (input)="reunion.set(valorDe($event))"
            />
          </label>
          <label class="form-field">
            <span class="form-label">Caso</span>
            <input
              class="form-input"
              type="text"
              placeholder="CS-2026-0001"
              [value]="caso()"
              (input)="caso.set(valorDe($event))"
            />
          </label>
          <label class="form-field">
            <span class="form-label">Fecha</span>
            <input
              class="form-input"
              type="date"
              [value]="fecha()"
              (input)="fecha.set(valorDe($event))"
            />
          </label>
          <label class="form-field">
            <span class="form-label">Lugar</span>
            <input
              class="form-input"
              type="text"
              placeholder="Ej. Lima"
              [value]="lugar()"
              (input)="lugar.set(valorDe($event))"
            />
          </label>
        </div>
      </section>

      <div class="redaccion-acciones">
        <button
          type="button"
          class="button-primary"
          [disabled]="!puedeGenerarBorrador()"
          (click)="generar()"
        >
          <app-icono nombre="documentos" [tamano]="14" />
          {{ generando() ? 'Generando borrador…' : 'Generar borrador' }}
        </button>
        @if (!puedeGenerar()) {
          <span class="form-hint">Su rol no puede generar borradores con IA.</span>
        } @else if (!texto().trim()) {
          <span class="form-hint">
            Pegue o cargue la transcripción para habilitar la generación.
          </span>
        }
      </div>

      @if (error(); as mensaje) {
        <p class="form-error" role="alert">{{ mensaje }}</p>
      }
      @if (aviso(); as mensaje) {
        <p class="form-hint" role="status">{{ mensaje }}</p>
      }

      @if (borrador(); as b) {
        <section
          class="redaccion-bloque redaccion-revision"
          aria-labelledby="redaccion-revision-titulo"
        >
          <header class="redaccion-revision-cabecera">
            <div>
              <h2 id="redaccion-revision-titulo">4 · Revisión del borrador</h2>
              <p class="form-hint">
                Edite lo que necesite. El borrador no se guarda hasta que lo acepte y pulse
                «Guardar como documento».
              </p>
            </div>
            @if (metadata(); as meta) {
              <span class="redaccion-meta">
                {{ meta.modelo || 'IA' }}
                @if (meta.proveedor) {
                  · {{ meta.proveedor }}
                }
                · confianza {{ b.confianza }}
              </span>
            }
          </header>

          @if (b.camposInferidos.length > 0) {
            <p class="redaccion-aviso">
              Campos inferidos por la IA (revise): {{ b.camposInferidos.join(', ') }}.
            </p>
          }
          @if (b.advertencias.length > 0) {
            <ul class="redaccion-advertencias">
              @for (advertencia of b.advertencias; track $index) {
                <li>{{ advertencia }}</li>
              }
            </ul>
          }

          <div class="redaccion-grid">
            <label class="form-field redaccion-ancho">
              <span class="form-label">Título</span>
              <input
                class="form-input"
                type="text"
                [value]="b.titulo ?? ''"
                (input)="actualizarCampo('titulo', valorDe($event))"
              />
            </label>
            <label class="form-field">
              <span class="form-label">Fecha</span>
              <input
                class="form-input"
                type="date"
                [value]="b.fecha ?? ''"
                (input)="actualizarCampo('fecha', valorDe($event))"
              />
            </label>
            <label class="form-field">
              <span class="form-label">Lugar</span>
              <input
                class="form-input"
                type="text"
                [value]="b.lugar ?? ''"
                (input)="actualizarCampo('lugar', valorDe($event))"
              />
            </label>
            <label class="form-field redaccion-ancho">
              <span class="form-label">Resumen</span>
              <textarea
                class="form-textarea"
                rows="3"
                [value]="b.resumen ?? ''"
                (input)="actualizarCampo('resumen', valorDe($event))"
              ></textarea>
            </label>
            <label class="form-field redaccion-ancho">
              <span class="form-label">Asistentes (uno por línea: nombre | cargo | institución)</span>
              <textarea
                class="form-textarea"
                rows="4"
                [value]="editAsistentes()"
                (input)="actualizarAsistentes(valorDe($event))"
              ></textarea>
            </label>
            <label class="form-field redaccion-ancho">
              <span class="form-label">Agenda (una línea por punto)</span>
              <textarea
                class="form-textarea"
                rows="3"
                [value]="editAgenda()"
                (input)="actualizarLista('agenda', valorDe($event))"
              ></textarea>
            </label>
            <label class="form-field redaccion-ancho">
              <span class="form-label">Desarrollo</span>
              <textarea
                class="form-textarea"
                rows="6"
                [value]="b.desarrollo ?? ''"
                (input)="actualizarCampo('desarrollo', valorDe($event))"
              ></textarea>
            </label>
            <label class="form-field redaccion-ancho">
              <span class="form-label">Acuerdos (una línea por acuerdo)</span>
              <textarea
                class="form-textarea"
                rows="3"
                [value]="editAcuerdos()"
                (input)="actualizarLista('acuerdos', valorDe($event))"
              ></textarea>
            </label>
            <label class="form-field redaccion-ancho">
              <span class="form-label">
                Compromisos (uno por línea: acción | responsable | plazo | cita)
              </span>
              <textarea
                class="form-textarea"
                rows="4"
                [value]="editCompromisos()"
                (input)="actualizarCompromisos(valorDe($event))"
              ></textarea>
            </label>
            <label class="form-field redaccion-ancho">
              <span class="form-label">Conclusiones (una línea por conclusión)</span>
              <textarea
                class="form-textarea"
                rows="3"
                [value]="editConclusiones()"
                (input)="actualizarLista('conclusiones', valorDe($event))"
              ></textarea>
            </label>
            <label class="form-field redaccion-ancho">
              <span class="form-label">Recomendaciones (una línea por recomendación)</span>
              <textarea
                class="form-textarea"
                rows="3"
                [value]="editRecomendaciones()"
                (input)="actualizarLista('recomendaciones', valorDe($event))"
              ></textarea>
            </label>
            <label class="form-field redaccion-ancho">
              <span class="form-label">Observaciones</span>
              <textarea
                class="form-textarea"
                rows="2"
                [value]="b.observaciones ?? ''"
                (input)="actualizarCampo('observaciones', valorDe($event))"
              ></textarea>
            </label>
          </div>

          <div class="redaccion-acciones">
            <button
              type="button"
              class="button-secondary"
              [disabled]="guardando()"
              (click)="descartar()"
            >
              Descartar borrador
            </button>
            <button
              type="button"
              class="button-secondary"
              [disabled]="aceptado() || guardando()"
              (click)="aceptar()"
            >
              {{ aceptado() ? 'Borrador aceptado' : 'Aceptar borrador' }}
            </button>
            <button
              type="button"
              class="button-primary"
              [disabled]="!puedeGuardar()"
              (click)="guardarComoDocumento()"
            >
              {{ guardando() ? 'Guardando…' : 'Guardar como documento' }}
            </button>
          </div>
          @if (!aceptado()) {
            <p class="form-hint">Acepte el borrador para habilitar el guardado como documento.</p>
          }
          @if (!puedeEditar()) {
            <p class="form-hint">Su rol no puede crear documentos.</p>
          }
          @if (documentoGuardado(); as documento) {
            <p class="form-hint" role="status">
              Guardado como <strong>{{ documento.codigo || documento.titulo }}</strong>.
              <a routerLink="/repositorios/resultados">Ver en Resultados</a>
            </p>
          }
        </section>
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
    }

    .redaccion {
      display: flex;
      flex-direction: column;
      gap: 16px;
    }

    .redaccion-descripcion {
      margin: 4px 0 0;
      max-width: 760px;
      color: var(--muted);
      font-size: 14px;
      line-height: 1.55;
    }

    .redaccion-bloque {
      display: flex;
      flex-direction: column;
      gap: 12px;
      padding: 16px;
      border: 1px solid var(--line);
      border-radius: 12px;
      background: var(--paper);
    }

    .redaccion-bloque h2 {
      margin: 0;
      color: var(--ink-2);
      font-size: 13px;
      font-weight: 700;
      letter-spacing: 0.05em;
      text-transform: uppercase;
    }

    .redaccion-tipos {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 10px;
    }

    .redaccion-tipo {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 4px;
      padding: 12px;
      border: 1px solid var(--line);
      border-radius: 10px;
      background: var(--canvas);
      color: var(--ink);
      text-align: left;
      cursor: pointer;
      font: inherit;
    }

    .redaccion-tipo:hover,
    .redaccion-tipo:focus-visible {
      border-color: var(--blue);
    }

    .redaccion-tipo--activo {
      border-color: var(--blue);
      background: var(--blue-pale);
      box-shadow: 0 0 0 1px var(--blue);
    }

    .redaccion-tipo-uso {
      color: var(--muted);
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.05em;
      text-transform: uppercase;
    }

    .redaccion-tipo strong {
      font-size: 14px;
    }

    .redaccion-tipo small {
      color: var(--muted);
      font-size: 12px;
      line-height: 1.4;
    }

    .redaccion-fuente {
      display: grid;
      grid-template-columns: minmax(0, 280px) minmax(0, 1fr);
      gap: 14px;
      align-items: start;
    }

    .redaccion-archivo {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .redaccion-archivo-label {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 14px;
      border: 1.5px dashed var(--line);
      border-radius: 10px;
      background: var(--canvas);
      color: var(--ink-2);
      cursor: pointer;
    }

    .redaccion-archivo-label:hover,
    .redaccion-archivo-label:focus-within {
      border-color: var(--blue);
    }

    .redaccion-archivo-label span {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
    }

    .redaccion-archivo-label strong {
      font-size: 13px;
    }

    .redaccion-archivo-label small {
      color: var(--muted);
      font-size: 11.5px;
    }

    .redaccion-archivo-label input {
      position: absolute;
      width: 1px;
      height: 1px;
      opacity: 0;
      overflow: hidden;
    }

    .redaccion-texto {
      min-width: 0;
    }

    .redaccion-contexto {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 12px;
    }

    .redaccion-acciones {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 10px;
    }

    .redaccion-revision-cabecera {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      justify-content: space-between;
      gap: 10px;
    }

    .redaccion-meta {
      color: var(--muted);
      font-size: 12px;
    }

    .redaccion-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px 16px;
    }

    .redaccion-ancho {
      grid-column: 1 / -1;
    }

    .redaccion-aviso {
      margin: 0;
      padding: 8px 10px;
      border: 1px solid #f0d9b5;
      border-radius: 8px;
      background: var(--amber-pale);
      color: var(--ink-2);
      font-size: 12.5px;
      line-height: 1.45;
    }

    .redaccion-advertencias {
      margin: 0;
      padding-left: 18px;
      color: var(--ink-2);
      font-size: 12.5px;
      line-height: 1.5;
    }

    @media (max-width: 860px) {
      .redaccion-fuente,
      .redaccion-contexto,
      .redaccion-grid {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class RedaccionPage {
  private readonly http = inject(HttpClient);
  private readonly capacidades = inject(CapacidadesService);
  private readonly destruccion = inject(DestroyRef);
  private readonly ruta = inject(ActivatedRoute, { optional: true });

  readonly tipos = TIPOS;
  readonly puedeGenerar = this.capacidades.puedeGenerarPropuestaIA;
  readonly puedeEditar = this.capacidades.puedeEditar;

  readonly tipo = signal<TipoProducto>('acta');
  readonly texto = signal('');
  readonly archivoAudio = signal<string | null>(null);
  readonly archivoTexto = signal<string | null>(null);
  readonly avisoAudio = signal<string | null>(null);
  readonly reunion = signal('');
  readonly caso = signal('');
  readonly fecha = signal('');
  readonly lugar = signal('');

  readonly generando = signal(false);
  readonly error = signal<string | null>(null);
  readonly aviso = signal<string | null>(null);
  readonly borrador = signal<Borrador | null>(null);
  readonly metadata = signal<Metadata | null>(null);
  readonly aceptado = signal(false);
  readonly guardando = signal(false);
  readonly documentoGuardado = signal<Documento | null>(null);

  readonly editAsistentes = signal('');
  readonly editAgenda = signal('');
  readonly editAcuerdos = signal('');
  readonly editCompromisos = signal('');
  readonly editConclusiones = signal('');
  readonly editRecomendaciones = signal('');

  readonly puedeGenerarBorrador = computed(
    () =>
      this.puedeGenerar() &&
      this.texto().trim().length > 0 &&
      !this.generando(),
  );

  readonly puedeGuardar = computed(
    () =>
      this.aceptado() &&
      !!this.borrador()?.titulo?.trim() &&
      !this.guardando() &&
      !this.documentoGuardado() &&
      this.puedeEditar(),
  );

  constructor() {
    const tipoInicial = this.ruta?.snapshot?.queryParamMap?.get('tipo');
    if (esTipoProducto(tipoInicial)) {
      this.tipo.set(tipoInicial);
    }
  }

  valorDe(evento: Event): string {
    return (evento.target as HTMLInputElement | HTMLTextAreaElement).value;
  }

  elegirTipo(valor: TipoProducto): void {
    if (this.tipo() === valor) return;
    this.tipo.set(valor);
    this.limpiarBorrador();
    this.error.set(null);
    this.aviso.set(null);
  }

  elegirArchivo(evento: Event): void {
    const entrada = evento.target as HTMLInputElement;
    const archivo = entrada.files?.[0];
    if (!archivo) return;

    const esAudio =
      archivo.type.startsWith('audio/') ||
      /\.(mp3|wav|m4a|ogg|webm|flac|aac)$/i.test(archivo.name);
    if (esAudio) {
      this.archivoAudio.set(archivo.name);
      this.archivoTexto.set(null);
      this.avisoAudio.set(
        'La transcripción automática de audio no está disponible en esta instalación. ' +
          'Suba o pegue la transcripción en el cuadro de texto para generar el borrador.',
      );
      return;
    }

    const esTexto =
      archivo.type.startsWith('text/') || /\.(txt|md|text)$/i.test(archivo.name);
    if (esTexto) {
      this.archivoAudio.set(null);
      this.archivoTexto.set(archivo.name);
      this.avisoAudio.set(null);
      if (typeof FileReader === 'undefined') return;
      const lector = new FileReader();
      lector.onload = () => {
        const contenido = typeof lector.result === 'string' ? lector.result : '';
        if (contenido.trim()) {
          this.texto.set(contenido);
          this.aviso.set(
            `Se cargó el texto de ${archivo.name}. Revíselo antes de generar.`,
          );
        }
      };
      lector.readAsText(archivo);
      return;
    }

    this.archivoAudio.set(null);
    this.archivoTexto.set(null);
    this.avisoAudio.set(
      'Formato no reconocido. Suba un audio o un texto (.txt) o pegue la transcripción.',
    );
  }

  limpiarArchivo(): void {
    this.archivoAudio.set(null);
    this.archivoTexto.set(null);
    this.avisoAudio.set(null);
  }

  generar(): void {
    if (this.generando()) return;
    const texto = this.texto().trim();
    if (!texto) {
      this.error.set('Pegue o cargue la transcripción antes de generar.');
      return;
    }
    if (!this.puedeGenerar()) {
      this.error.set('Su rol no puede generar borradores con IA.');
      return;
    }

    this.generando.set(true);
    this.error.set(null);
    this.aviso.set(null);
    this.documentoGuardado.set(null);

    const cuerpo = {
      tipo: this.tipo(),
      texto,
      contexto: {
        reunion: this.reunion().trim() || null,
        caso: this.caso().trim() || null,
        fecha: this.fecha().trim() || null,
        lugar: this.lugar().trim() || null,
      },
    };

    this.http
      .post<unknown>(urlApi('/v1/resultados/ia/generar'), cuerpo)
      .pipe(takeUntilDestroyed(this.destruccion))
      .subscribe({
        next: (respuesta) => {
          this.generando.set(false);
          const resultado = aRespuestaGeneracion(respuesta);
          if (!resultado) {
            this.error.set('La respuesta de la IA no tuvo el formato esperado.');
            return;
          }
          this.borrador.set(resultado.borrador);
          this.metadata.set(resultado.metadata);
          this.aceptado.set(false);
          this.cargarEdicion(resultado.borrador);
          this.aviso.set(
            'Borrador generado. Revise y edite los campos; nada se guarda hasta que lo acepte y guarde.',
          );
        },
        error: (fallo: unknown) => {
          this.generando.set(false);
          this.error.set(aErrorApi(fallo, 'No se pudo generar el borrador.').message);
        },
      });
  }

  actualizarCampo(
    campo: 'titulo' | 'fecha' | 'lugar' | 'resumen' | 'desarrollo' | 'observaciones',
    valor: string,
  ): void {
    this.borrador.update((actual) =>
      actual ? { ...actual, [campo]: valor } : actual,
    );
    this.aceptado.set(false);
    this.documentoGuardado.set(null);
  }

  actualizarLista(
    campo: 'agenda' | 'acuerdos' | 'conclusiones' | 'recomendaciones',
    valor: string,
  ): void {
    const lista = valor
      .split('\n')
      .map((linea) => linea.trim())
      .filter((linea) => linea.length > 0);
    this.borrador.update((actual) =>
      actual ? { ...actual, [campo]: lista } : actual,
    );
    this.aceptado.set(false);
    this.documentoGuardado.set(null);
    switch (campo) {
      case 'agenda':
        this.editAgenda.set(valor);
        break;
      case 'acuerdos':
        this.editAcuerdos.set(valor);
        break;
      case 'conclusiones':
        this.editConclusiones.set(valor);
        break;
      case 'recomendaciones':
        this.editRecomendaciones.set(valor);
        break;
    }
  }

  actualizarAsistentes(valor: string): void {
    const asistentes: Asistente[] = valor
      .split('\n')
      .map((linea) => linea.trim())
      .filter((linea) => linea.length > 0)
      .map((linea) => {
        const [nombre = '', cargo = '', institucion = ''] = linea
          .split('|')
          .map((parte) => parte.trim());
        return {
          nombre,
          cargo: cargo || null,
          institucion: institucion || null,
        };
      })
      .filter((item) => item.nombre.length > 0);
    this.borrador.update((actual) =>
      actual ? { ...actual, asistentes } : actual,
    );
    this.aceptado.set(false);
    this.documentoGuardado.set(null);
    this.editAsistentes.set(valor);
  }

  actualizarCompromisos(valor: string): void {
    const compromisos: Compromiso[] = valor
      .split('\n')
      .map((linea) => linea.trim())
      .filter((linea) => linea.length > 0)
      .map((linea) => {
        const [accion = '', responsable = '', plazo = '', cita = ''] = linea
          .split('|')
          .map((parte) => parte.trim());
        return {
          accion,
          responsable: responsable || null,
          plazo: plazo || null,
          cita: cita || null,
        };
      })
      .filter((item) => item.accion.length > 0);
    this.borrador.update((actual) =>
      actual ? { ...actual, compromisos } : actual,
    );
    this.aceptado.set(false);
    this.documentoGuardado.set(null);
    this.editCompromisos.set(valor);
  }

  aceptar(): void {
    const borrador = this.borrador();
    if (!borrador) return;
    if (!borrador.titulo?.trim()) {
      this.error.set('El borrador necesita un título antes de aceptarlo.');
      return;
    }
    this.error.set(null);
    this.aceptado.set(true);
    this.aviso.set('Borrador aceptado. Ya puede guardarlo como documento.');
  }

  descartar(): void {
    if (this.guardando()) return;
    this.limpiarBorrador();
    this.error.set(null);
    this.aviso.set(null);
  }

  guardarComoDocumento(): void {
    const borrador = this.borrador();
    if (!borrador || !this.aceptado() || this.guardando()) return;
    const titulo = borrador.titulo?.trim() ?? '';
    if (!titulo) {
      this.error.set('El borrador necesita un título.');
      return;
    }
    if (!this.puedeEditar()) {
      this.error.set('Su rol no puede crear documentos.');
      return;
    }

    this.guardando.set(true);
    this.error.set(null);
    this.aviso.set(null);

    const cuerpo: AltaDocumento = {
      titulo,
      tipo: this.tipo(),
    };
    if (borrador.fecha) cuerpo.fecha = borrador.fecha;
    const caso = this.caso().trim();
    if (caso) cuerpo.casoCode = caso;
    const resumen = construirResumen(borrador);
    if (resumen) cuerpo.resumen = resumen;

    this.http
      .post<unknown>(urlApi('/v1/documents'), cuerpo)
      .pipe(takeUntilDestroyed(this.destruccion))
      .subscribe({
        next: (respuesta) => {
          this.guardando.set(false);
          const documento = aDetalleDocumento(respuesta).documento;
          this.documentoGuardado.set(documento);
          this.aviso.set(
            `Documento guardado: ${documento.codigo || documento.titulo || 'producto'}.`,
          );
        },
        error: (fallo: unknown) => {
          this.guardando.set(false);
          this.error.set(
            aErrorApi(fallo, 'No se pudo guardar el documento.').message,
          );
        },
      });
  }

  private cargarEdicion(borrador: Borrador): void {
    this.editAsistentes.set(
      borrador.asistentes
        .map((asistente) =>
          [asistente.nombre, asistente.cargo ?? '', asistente.institucion ?? '']
            .join(' | ')
            .trim(),
        )
        .join('\n'),
    );
    this.editAgenda.set(borrador.agenda.join('\n'));
    this.editAcuerdos.set(borrador.acuerdos.join('\n'));
    this.editCompromisos.set(
      borrador.compromisos
        .map((compromiso) =>
          [
            compromiso.accion,
            compromiso.responsable ?? '',
            compromiso.plazo ?? '',
            compromiso.cita ?? '',
          ]
            .join(' | ')
            .trim(),
        )
        .join('\n'),
    );
    this.editConclusiones.set(borrador.conclusiones.join('\n'));
    this.editRecomendaciones.set(borrador.recomendaciones.join('\n'));
  }

  private limpiarBorrador(): void {
    this.borrador.set(null);
    this.metadata.set(null);
    this.aceptado.set(false);
    this.documentoGuardado.set(null);
    this.editAsistentes.set('');
    this.editAgenda.set('');
    this.editAcuerdos.set('');
    this.editCompromisos.set('');
    this.editConclusiones.set('');
    this.editRecomendaciones.set('');
  }
}
