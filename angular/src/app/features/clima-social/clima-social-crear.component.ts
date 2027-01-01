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
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';

import { urlApi } from '../../core/config/entorno';
import { paramsDePagina, urlConParametros } from '../../core/http/coleccion';
import { aErrorApi } from '../../core/http/errores';
import {
  territoriosDeColumnas,
  type AmbitoGeografico,
} from '../../core/territorio/ambito';
import { AmbitoGeograficoComponent } from '../../shared/ui/ambito-geografico.component';
import {
  BuscadorEntidadComponent,
  type OpcionEntidadVinculo,
} from '../../shared/ui/buscador-entidad.component';
import { rutaCrearEntidad } from '../../shared/ui/entidad-emojis';
import { ModalPanelComponent } from '../../shared/ui/modal-panel.component';
import {
  SeccionVinculosComponent,
  type ItemVinculoSeccion,
} from '../../shared/ui/seccion-vinculos.component';
import type {
  TipoEntidadVinculo,
  VinculoEntidad,
} from '../../shared/ui/vinculo-entidad.component';
import { copiarAlPortapapeles } from '../alertas/portapapeles';
import {
  ACEPTADOS_DOCUMENTO,
  MAX_DOCUMENTO_BYTES,
} from '../documentos/documento-archivo.service';
import { aOpcionesCaso, aOpcionesCompromiso } from '../documentos/documento.mapeo';
import { PLANTILLA_CLIMA_SOCIAL } from './clima-social-plantilla';
import {
  ClimaSocialCrearService,
  NIVELES_RIESGO_CLIMA,
  TIPOS_REPORTE_CLIMA,
  type NivelRiesgoClima,
  type TipoReporteClima,
} from './clima-social-crear.service';
import type { DocumentoClima } from './clima-social.mapeo';

/** Mismo patrón que aplica `POST /api/v1/mensajes/correo`. */
const PATRON_CORREO = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[A-Za-z]{2,}$/;
const MAX_ASUNTO = 150;
const MAX_CUERPO = 8000;

function hoyIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function etiquetaTipo(valor: TipoReporteClima): string {
  return valor === 'clima_social_focalizado'
    ? 'Clima social focalizado (Anexo 05)'
    : 'Clima social general (Anexo 04)';
}

/**
 * Modal de creación de un reporte de clima social.
 *
 * La redacción iterativa en campo ocurre fuera del sistema (WhatsApp); este
 * formulario formaliza el reporte final: crea el documento
 * `clima_social_general`/`clima_social_focalizado`, sube opcionalmente el
 * archivo final (`POST /v1/documents/{id}/archivo`) y, si se marca, envía el
 * aviso por correo institucional (`POST /v1/mensajes/correo`). Si el correo o el
 * archivo fallan, el documento ya quedó creado y se muestra el error.
 */
@Component({
  selector: 'app-clima-social-crear',
  imports: [
    AmbitoGeograficoComponent,
    ModalPanelComponent,
    SeccionVinculosComponent,
    BuscadorEntidadComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-modal-panel
      #panel
      class="clima-crear-modal"
      variante="centrado"
      [codigo]="'Clima social · ' + (esEdicion() ? 'Edición' : 'Reporte final')"
      [titulo]="esEdicion() ? 'Editar reporte de clima social' : 'Nuevo reporte de clima social'"
      [subtitulo]="esEdicion()
        ? 'Actualice los metadatos y el contenido del reporte. Puede reemplazar el archivo final o reenviar el aviso por correo.'
        : 'Formalice el reporte redactado en campo. Se registra como documento y puede subir el archivo final.'"
      etiquetaCerrar="Cerrar"
      [bloqueado]="enviando()"
      (cerrar)="cerrado.emit()"
    >
          @if (error(); as mensaje) {
            <p class="form-error" role="alert">{{ mensaje }}</p>
          }
          @if (aviso(); as mensaje) {
            <p class="form-hint" role="status">{{ mensaje }}</p>
          }

          <section class="clima-crear-vinculos" aria-label="Vínculos del reporte de clima social">
            <app-seccion-vinculos
              titulo="Vínculos"
              [vinculos]="vinculos()"
              [editable]="!documentoCreado()"
              (vincular)="alVincular($event)"
              (quitar)="alQuitarVinculo($event)"
              (abrir)="alAbrirVinculo($event)"
            />

            @if (buscadorVinculo(); as tipoBuscador) {
              <div class="clima-crear-buscador">
                <app-buscador-entidad
                  [tipo]="tipoBuscador"
                  [etiqueta]="tipoBuscador === 'caso' ? 'Buscar caso' : 'Buscar compromiso'"
                  [placeholder]="
                    tipoBuscador === 'caso'
                      ? 'Buscar caso por código o título…'
                      : 'Buscar compromiso por código o acción…'
                  "
                  [resultados]="resultadosVinculo()"
                  [cargando]="buscandoVinculo()"
                  [error]="errorVinculo()"
                  (buscar)="alBuscarVinculo($event)"
                  (elegir)="elegirVinculo($event)"
                  (cerrar)="cerrarBuscadorVinculo()"
                  (crear)="crearEntidad($event)"
                />
              </div>
            }

            @if (casoVinculado() || compromisoVinculado()) {
              <div class="cadena-pertenencia">
                <span class="cadena-etiqueta">Cadena de pertenencia</span>
                <ol>
                  <li>
                    <span>Clima</span>
                    <strong>{{ titulo() || (esEdicion() ? 'Reporte' : 'Nuevo reporte') }}</strong>
                  </li>
                  @if (casoVinculado(); as caso) {
                    <li>
                      <span>Caso</span>
                      <strong>{{ caso.codigo || caso.id }}</strong>
                      @if (caso.titulo) {
                        <em>{{ caso.titulo }}</em>
                      }
                    </li>
                  }
                  @if (compromisoVinculado(); as compromiso) {
                    <li>
                      <span>Compromiso</span>
                      <strong>{{ compromiso.codigo || compromiso.titulo || compromiso.id }}</strong>
                      @if (compromiso.codigo && compromiso.titulo) {
                        <em>{{ compromiso.titulo }}</em>
                      }
                    </li>
                  }
                </ol>
              </div>
            }
          </section>

          <form class="form-grid" (submit)="alEnviar($event)">
            <div class="form-field">
              <label class="form-label" for="clima-crear-tipo">Tipo de reporte</label>
              <select
                id="clima-crear-tipo"
                class="form-select"
                [value]="tipo()"
                [disabled]="documentoCreado() !== null"
                (change)="cambiarTipo($event)"
              >
                @for (opcion of tipos; track opcion.valor) {
                  <option [value]="opcion.valor">{{ opcion.etiqueta }} · {{ opcion.anexo }}</option>
                }
              </select>
            </div>

            <div class="form-field">
              <label
                class="form-label"
                [class.campo-obligatorio]="esEdicion()"
                for="clima-crear-fecha"
              >
                Fecha
              </label>
              <input
                id="clima-crear-fecha"
                class="form-input"
                type="date"
                [value]="fecha()"
                [disabled]="documentoCreado() !== null"
                (input)="fecha.set(valorDe($event))"
              />
              <span class="form-hint">Determina el mes del reporte en la vista.</span>
            </div>

            <div class="form-field clima-crear-ancho">
              <label class="form-label campo-obligatorio" for="clima-crear-titulo-input">
                Título
              </label>
              <input
                id="clima-crear-titulo-input"
                class="form-input"
                type="text"
                required
                placeholder="Reporte de clima social de diciembre 2026"
                [value]="titulo()"
                [disabled]="documentoCreado() !== null"
                (input)="titulo.set(valorDe($event))"
              />
            </div>

            <div class="form-field">
              <app-ambito-geografico
                etiqueta="Región / ámbito"
                marcador="Buscar región, provincia o distrito…"
                [inicial]="territoriosIniciales()"
                [mostrarAvisoRegion]="false"
                (cambiado)="alCambiarAmbito($event)"
              />
            </div>

            <div class="form-field">
              <label class="form-label" for="clima-crear-ambito">Ámbito o foco territorial</label>
              <input
                id="clima-crear-ambito"
                class="form-input"
                type="text"
                placeholder="Opcional: provincia, cuenca, distrito…"
                [value]="ambito()"
                [disabled]="documentoCreado() !== null"
                (input)="ambito.set(valorDe($event))"
              />
            </div>

            <div class="form-field">
              <label class="form-label" for="clima-crear-riesgo">Nivel de riesgo</label>
              <select
                id="clima-crear-riesgo"
                class="form-select"
                [value]="nivelRiesgo()"
                [disabled]="documentoCreado() !== null"
                (change)="cambiarNivelRiesgo($event)"
              >
                <option value="">No especificado</option>
                @for (nivel of nivelesRiesgo; track nivel.valor) {
                  <option [value]="nivel.valor">{{ nivel.etiqueta }}</option>
                }
              </select>
            </div>

            <div class="form-field clima-crear-ancho">
              <label class="form-label" for="clima-crear-resumen">Resumen ejecutivo</label>
              <textarea
                id="clima-crear-resumen"
                class="form-textarea"
                rows="3"
                placeholder="Párrafo de 3 a 5 líneas con la situación del mes y la alerta clave"
                [value]="resumen()"
                [disabled]="documentoCreado() !== null"
                (input)="resumen.set(valorDe($event))"
              ></textarea>
            </div>

            <div class="form-field clima-crear-ancho">
              <div class="clima-crear-fila">
                <label class="form-label" for="clima-crear-contenido">
                  Contenido y observaciones
                </label>
                <div class="clima-crear-plantilla-acciones">
                  <button type="button" class="link-button" (click)="insertarPlantilla()">
                    Insertar plantilla
                  </button>
                  <button type="button" class="link-button" (click)="copiarPlantilla()">
                    Copiar plantilla
                  </button>
                </div>
              </div>
              <textarea
                id="clima-crear-contenido"
                class="form-textarea"
                rows="6"
                placeholder="Pegue aquí el reporte o sus observaciones (opcional). Acepta la plantilla de secciones."
                [value]="contenido()"
                [disabled]="documentoCreado() !== null"
                (input)="contenido.set(valorDe($event))"
              ></textarea>
              <details class="clima-crear-plantilla">
                <summary>Ver plantilla de reporte</summary>
                <pre>{{ plantilla }}</pre>
              </details>
            </div>

            <div class="form-field clima-crear-ancho">
              <label class="form-label" for="clima-crear-archivo">Archivo final (PDF u otro)</label>
              <input
                id="clima-crear-archivo"
                class="form-input"
                type="file"
                [accept]="aceptados"
                [disabled]="documentoCreado() !== null"
                (change)="alSeleccionarArchivo($event)"
              />
              @if (archivo(); as seleccionado) {
                <p class="form-hint">
                  Archivo seleccionado: {{ seleccionado.name }} ({{ tamanoArchivo(seleccionado.size) }})
                  @if (documentoCreado() === null) {
                    <button type="button" class="link-button" (click)="quitarArchivo()">
                      Quitar
                    </button>
                  }
                </p>
              } @else {
                <span class="form-hint">
                  Opcional. Máximo 20 MB. Si lo omite, el reporte queda sólo con los metadatos.
                </span>
              }
            </div>

            <div class="form-field clima-crear-ancho clima-crear-correo">
              <label class="clima-crear-check">
                <input
                  type="checkbox"
                  [checked]="enviarCorreo()"
                  [disabled]="documentoCreado() !== null"
                  (change)="cambiarEnvioCorreo($event)"
                />
                Enviar por correo institucional (opcional)
              </label>
              <span class="form-hint">
                Envío formal: Dirección → Secretaría General → Ministro. La API envía a un destinatario
                por envío y no adjunta archivos: referencie el reporte en el cuerpo.
              </span>

              @if (enviarCorreo()) {
                <div class="form-field">
                  <label class="form-label" for="clima-crear-destinatario">Destinatario</label>
                  <input
                    id="clima-crear-destinatario"
                    class="form-input"
                    type="email"
                    placeholder="secretaria.general@… o ministro@…"
                    [value]="destinatario()"
                    [disabled]="documentoCreado() !== null"
                    (input)="destinatario.set(valorDe($event))"
                  />
                </div>
                <div class="form-field">
                  <label class="form-label" for="clima-crear-asunto">Asunto</label>
                  <input
                    id="clima-crear-asunto"
                    class="form-input"
                    type="text"
                    [value]="asunto()"
                    [disabled]="documentoCreado() !== null"
                    (input)="asunto.set(valorDe($event))"
                  />
                </div>
                <div class="form-field">
                  <label class="form-label" for="clima-crear-cuerpo">Cuerpo</label>
                  <textarea
                    id="clima-crear-cuerpo"
                    class="form-textarea"
                    rows="5"
                    [value]="cuerpoCorreo()"
                    [disabled]="documentoCreado() !== null"
                    (input)="cuerpoCorreo.set(valorDe($event))"
                  ></textarea>
                </div>
              }
            </div>
          </form>
          <button
            modal-pie
            type="button"
            class="button-secondary"
            [disabled]="enviando()"
            (click)="panel.cerrarConSalida()"
          >
            {{ documentoCreado() ? 'Cerrar' : 'Cancelar' }}
          </button>
          <button
            modal-pie
            type="button"
            class="button-primary"
            [disabled]="enviando() || documentoCreado() !== null"
            (click)="crear()"
          >
            {{
              enviando()
                ? 'Guardando…'
                : documentoCreado()
                  ? esEdicion()
                    ? 'Reporte guardado'
                    : 'Reporte creado'
                  : esEdicion()
                    ? 'Guardar cambios'
                    : 'Crear reporte'
            }}
          </button>
    </app-modal-panel>
  `,
  styles: `
    :host {
      display: contents;
    }
    .clima-crear-vinculos {
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin-bottom: 12px;
    }
    .clima-crear-buscador {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 10px 12px;
      border: 1px solid var(--line);
      border-radius: 10px;
      background: var(--paper);
    }
    .cadena-pertenencia {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px 10px;
      padding: 8px 12px;
      border: 1px dashed var(--line);
      border-radius: 10px;
      background: var(--canvas);
      font-size: 12px;
    }
    .cadena-etiqueta {
      color: var(--muted);
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }
    .cadena-pertenencia ol {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .cadena-pertenencia li {
      display: inline-flex;
      align-items: baseline;
      gap: 5px;
      padding: 3px 8px;
      border: 1px solid var(--line);
      border-radius: 999px;
      background: var(--paper);
    }
    .cadena-pertenencia li span {
      color: var(--muted);
      font-size: 10.5px;
      font-weight: 700;
      text-transform: uppercase;
    }
    .cadena-pertenencia li strong {
      color: var(--ink);
      font-size: 12px;
    }
    .cadena-pertenencia li em {
      color: var(--muted);
      font-size: 11px;
      font-style: normal;
      max-width: 220px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .clima-crear-ancho {
      grid-column: 1 / -1;
    }
    .clima-crear-fila {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      justify-content: space-between;
      gap: 8px;
    }
    .clima-crear-plantilla-acciones {
      display: flex;
      gap: 10px;
    }
    .clima-crear-plantilla {
      margin-top: 6px;
      font-size: 12px;
    }
    .clima-crear-plantilla pre {
      margin: 6px 0 0;
      padding: 8px;
      overflow: auto;
      white-space: pre-wrap;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 8px;
      background: var(--paper, #fff);
      color: var(--ink-2, #33475b);
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 11.5px;
      line-height: 1.45;
    }
    .clima-crear-correo {
      gap: 8px;
      padding-top: 8px;
      border-top: 1px solid var(--line, #dbe3ea);
    }
    .clima-crear-check {
      display: flex;
      align-items: center;
      gap: 8px;
      color: var(--ink, #17283a);
      font-size: 13px;
      font-weight: 600;
    }
  `,
})
export class ClimaSocialCrearComponent {
  private readonly servicio = inject(ClimaSocialCrearService);
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly destruccion = inject(DestroyRef);

  readonly regiones = input<readonly string[]>([]);
  /** Documento a editar; `null` = alta de un reporte nuevo. */
  readonly documento = input<DocumentoClima | null>(null);
  /** `contenido_json` del documento en edición (región, ámbito, riesgo, c13/c14…). */
  readonly contenidoInicial = input<Record<string, unknown> | null>(null);
  /** Emitido en cuanto el documento queda creado o actualizado. */
  readonly creada = output<DocumentoClima>();
  readonly cerrado = output<void>();

  readonly tipos = TIPOS_REPORTE_CLIMA;
  readonly nivelesRiesgo = NIVELES_RIESGO_CLIMA;
  readonly plantilla = PLANTILLA_CLIMA_SOCIAL;
  readonly aceptados = ACEPTADOS_DOCUMENTO;

  readonly tipo = signal<TipoReporteClima>('clima_social_general');
  readonly titulo = signal('');
  readonly fecha = signal(hoyIso());
  readonly region = signal('');
  readonly ambito = signal('');
  readonly nivelRiesgo = signal<'' | NivelRiesgoClima>('');
  readonly resumen = signal('');
  readonly contenido = signal('');
  readonly archivo = signal<File | null>(null);

  readonly enviarCorreo = signal(false);
  readonly destinatario = signal('');
  readonly asunto = signal('');
  readonly cuerpoCorreo = signal('');

  readonly enviando = signal(false);
  readonly documentoCreado = signal<DocumentoClima | null>(null);
  readonly error = signal<string | null>(null);
  readonly aviso = signal<string | null>(null);

  /** Vínculos del reporte: caso y compromiso (chips + buscador). */
  readonly casoVinculado = signal<VinculoEntidad | null>(null);
  readonly compromisoVinculado = signal<VinculoEntidad | null>(null);
  readonly vinculos = computed<readonly ItemVinculoSeccion[]>(() => [
    { tipo: 'caso', vinculo: this.casoVinculado() },
    { tipo: 'compromiso', vinculo: this.compromisoVinculado() },
  ]);

  readonly buscadorVinculo = signal<TipoEntidadVinculo | null>(null);
  readonly resultadosVinculo = signal<readonly OpcionEntidadVinculo[]>([]);
  readonly buscandoVinculo = signal(false);
  readonly errorVinculo = signal<string | null>(null);
  private timerVinculo: ReturnType<typeof setTimeout> | null = null;
  private turnoVinculo = 0;

  readonly tipoEtiqueta = computed(() => etiquetaTipo(this.tipo()));
  readonly esEdicion = computed(() => this.documento() !== null);
  readonly territoriosIniciales = computed(() =>
    territoriosDeColumnas({ region: this.region() }),
  );

  constructor() {
    this.destruccion.onDestroy(() => {
      if (this.timerVinculo) clearTimeout(this.timerVinculo);
    });

    effect(() => {
      const documento = this.documento();
      if (!documento) return;
      const contenido = this.contenidoInicial() ?? {};

      this.tipo.set(
        documento.tipo === 'clima_social_focalizado'
          ? 'clima_social_focalizado'
          : 'clima_social_general',
      );
      this.titulo.set(documento.titulo ?? '');
      this.fecha.set(documento.fecha ?? '');
      const resumenContenido = typeof contenido['c13'] === 'string' ? contenido['c13'] : '';
      this.resumen.set(documento.resumen ?? resumenContenido);
      this.region.set(typeof contenido['region'] === 'string' ? contenido['region'] : '');
      this.ambito.set(typeof contenido['ambito'] === 'string' ? contenido['ambito'] : '');
      const nivel = contenido['nivelRiesgo'];
      this.nivelRiesgo.set(
        nivel === 'bajo' || nivel === 'medio' || nivel === 'alto' ? nivel : '',
      );
      this.contenido.set(typeof contenido['c14'] === 'string' ? contenido['c14'] : '');
      this.casoVinculado.set(
        documento.casoCode
          ? {
              tipo: 'caso',
              id: documento.casoCode,
              codigo: documento.casoCode,
              titulo: documento.casoTitulo,
            }
          : null,
      );
      this.compromisoVinculado.set(
        documento.compromisoId
          ? { tipo: 'compromiso', id: documento.compromisoId, codigo: null, titulo: null }
          : null,
      );
    });

    // Prellenado del alta desde una propuesta ETL.
    effect(() => {
      const documento = this.documento();
      const contenido = this.contenidoInicial();
      if (documento || !contenido) return;
      if (typeof contenido['titulo'] === 'string') this.titulo.set(contenido['titulo']);
      if (typeof contenido['fecha'] === 'string') this.fecha.set(contenido['fecha']);
      if (typeof contenido['resumen'] === 'string') this.resumen.set(contenido['resumen']);
      if (typeof contenido['region'] === 'string') this.region.set(contenido['region']);
      if (typeof contenido['ambito'] === 'string') this.ambito.set(contenido['ambito']);
      const nivel = contenido['nivelRiesgo'];
      if (nivel === 'bajo' || nivel === 'medio' || nivel === 'alto') {
        this.nivelRiesgo.set(nivel);
      }
    });
  }

  valorDe(evento: Event): string {
    return (evento.target as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement).value;
  }

  alCambiarAmbito(ambito: AmbitoGeografico): void {
    this.region.set(ambito.region || ambito.distrito || ambito.provincia);
  }

  cambiarTipo(evento: Event): void {
    const valor = this.valorDe(evento);
    this.tipo.set(valor === 'clima_social_focalizado' ? 'clima_social_focalizado' : 'clima_social_general');
  }

  cambiarNivelRiesgo(evento: Event): void {
    const valor = this.valorDe(evento);
    this.nivelRiesgo.set(
      valor === 'bajo' || valor === 'medio' || valor === 'alto' ? valor : '',
    );
  }

  cambiarEnvioCorreo(evento: Event): void {
    const activo = (evento.target as HTMLInputElement).checked;
    this.enviarCorreo.set(activo);
    if (activo) this.prepararCorreoPorDefecto();
  }

  alSeleccionarArchivo(evento: Event): void {
    const input = evento.target as HTMLInputElement;
    const seleccionado = input.files?.[0] ?? null;
    if (!seleccionado) {
      this.archivo.set(null);
      return;
    }
    if (seleccionado.size > MAX_DOCUMENTO_BYTES) {
      this.archivo.set(null);
      input.value = '';
      this.error.set('El archivo supera el máximo de 20 MB.');
      return;
    }
    this.error.set(null);
    this.archivo.set(seleccionado);
  }

  quitarArchivo(): void {
    this.archivo.set(null);
  }

  insertarPlantilla(): void {
    if (this.documentoCreado()) return;
    this.contenido.set(PLANTILLA_CLIMA_SOCIAL);
  }

  async copiarPlantilla(): Promise<void> {
    const copiado = await copiarAlPortapapeles(PLANTILLA_CLIMA_SOCIAL);
    this.aviso.set(
      copiado
        ? 'Plantilla copiada al portapapeles.'
        : 'No se pudo copiar la plantilla; selecciónela manualmente.',
    );
  }

  alEnviar(evento: Event): void {
    evento.preventDefault();
    void this.crear();
  }

  /**
   * Alta del reporte: documento → archivo → correo.
   *
   * El documento se emite en cuanto existe (`creada`) para que la vista lo
   * refresque aunque luego falle el archivo o el correo; en ese caso el modal
   * permanece abierto con el error y no se repite el alta.
   */
  async crear(): Promise<void> {
    if (this.enviando() || this.documentoCreado()) return;

    const titulo = this.titulo().trim();
    if (!titulo) {
      this.error.set('Indique el título del reporte de clima social.');
      return;
    }

    if (this.esEdicion() && !this.fecha().trim()) {
      this.error.set('Indique la fecha del reporte de clima social.');
      return;
    }

    if (this.esEdicion() && !this.documento()?.id) {
      this.error.set('El reporte no tiene identificador para editar.');
      return;
    }

    const archivo = this.archivo();
    if (archivo && archivo.size > MAX_DOCUMENTO_BYTES) {
      this.error.set('El archivo supera el máximo de 20 MB.');
      return;
    }

    if (this.enviarCorreo() && !this.validarCorreo()) return;

    this.enviando.set(true);
    this.error.set(null);
    this.aviso.set(null);

    try {
      const entrada = {
        tipo: this.tipo(),
        titulo,
        fecha: this.fecha().trim() || null,
        region: this.region().trim() || null,
        ambito: this.ambito().trim() || null,
        nivelRiesgo: this.nivelRiesgo() || null,
        resumen: this.resumen().trim() || null,
        contenido: this.contenido().trim() || null,
        casoCode: this.casoVinculado()?.codigo ?? this.casoVinculado()?.id ?? null,
        compromisoId: this.compromisoVinculado()?.id ?? null,
      };

      const documento = this.esEdicion()
        ? await this.servicio.actualizarReporte(
            this.documento()?.id ?? '',
            entrada,
            this.contenidoInicial() ?? {},
          )
        : await this.servicio.crearReporte(entrada);

      this.documentoCreado.set(documento);
      this.creada.emit(documento);

      const errores: string[] = [];

      if (archivo) {
        try {
          await this.servicio.subirArchivo(documento.id, archivo);
        } catch (fallo) {
          errores.push(
            `El reporte quedó ${this.esEdicion() ? 'guardado' : 'creado'}, pero no se pudo subir el archivo: ${
              aErrorApi(fallo, 'No se pudo subir el archivo.').message
            }`,
          );
        }
      }

      if (this.enviarCorreo()) {
        try {
          await this.servicio.enviarCorreo({
            destinatario: this.destinatario(),
            asunto: this.asunto(),
            cuerpo: this.cuerpoCorreo(),
          });
        } catch (fallo) {
          errores.push(
            `El reporte quedó ${this.esEdicion() ? 'guardado' : 'creado'}, pero no se pudo enviar el correo: ${
              aErrorApi(fallo, 'No se pudo enviar el correo institucional.').message
            }`,
          );
        }
      }

      if (errores.length > 0) {
        const referencia = documento.codigo ? ` (${documento.codigo})` : '';
        this.aviso.set(
          `${this.esEdicion() ? 'Reporte actualizado' : 'Reporte creado'}${referencia}.`,
        );
        this.error.set(errores.join(' '));
      } else {
        this.cerrado.emit();
      }
    } catch (fallo) {
      this.error.set(
        aErrorApi(
          fallo,
          this.esEdicion()
            ? 'No se pudo actualizar el reporte de clima social.'
            : 'No se pudo crear el reporte de clima social.',
        ).message,
      );
    } finally {
      this.enviando.set(false);
    }
  }

  /* ------------------------------ Vínculos ------------------------------ */

  alVincular(tipo: TipoEntidadVinculo): void {
    if (tipo !== 'caso' && tipo !== 'compromiso') return;
    this.buscadorVinculo.set(tipo);
    this.resultadosVinculo.set([]);
    this.errorVinculo.set(null);
    this.buscarVinculoTexto('');
  }

  alBuscarVinculo(termino: string): void {
    if (this.timerVinculo) clearTimeout(this.timerVinculo);
    this.timerVinculo = setTimeout(() => {
      this.timerVinculo = null;
      this.buscarVinculoTexto(termino);
    }, 300);
  }

  private buscarVinculoTexto(termino: string): void {
    const tipo = this.buscadorVinculo();
    if (!tipo) return;
    const turno = ++this.turnoVinculo;
    this.buscandoVinculo.set(true);
    this.errorVinculo.set(null);
    const ruta = tipo === 'caso' ? '/v1/cases' : '/v1/commitments';
    const url = urlConParametros(urlApi(ruta), {
      ...paramsDePagina({ pagina: 1, tamano: 8 }),
      q: termino.trim() || undefined,
    });
    this.http
      .get<unknown>(url)
      .pipe(takeUntilDestroyed(this.destruccion))
      .subscribe({
        next: (bruto) => {
          if (turno !== this.turnoVinculo) return;
          this.buscandoVinculo.set(false);
          this.resultadosVinculo.set(
            tipo === 'caso' ? aOpcionesCaso(bruto) : aOpcionesCompromiso(bruto),
          );
        },
        error: (fallo: unknown) => {
          if (turno !== this.turnoVinculo) return;
          this.buscandoVinculo.set(false);
          this.resultadosVinculo.set([]);
          this.errorVinculo.set(
            aErrorApi(
              fallo,
              tipo === 'caso'
                ? 'No se pudieron buscar casos.'
                : 'No se pudieron buscar compromisos.',
            ).message,
          );
        },
      });
  }

  elegirVinculo(opcion: OpcionEntidadVinculo): void {
    const tipo = this.buscadorVinculo();
    if (!tipo) return;
    if (tipo === 'caso') {
      const codigo = opcion.codigo ?? opcion.id;
      this.casoVinculado.set({
        tipo: 'caso',
        id: opcion.id,
        codigo,
        titulo: opcion.titulo ?? null,
      });
    } else if (tipo === 'compromiso') {
      this.compromisoVinculado.set({
        tipo: 'compromiso',
        id: opcion.id,
        codigo: opcion.codigo ?? null,
        titulo: opcion.titulo ?? null,
      });
    }
    this.cerrarBuscadorVinculo();
  }

  alQuitarVinculo(item: ItemVinculoSeccion): void {
    if (item.tipo === 'caso') this.casoVinculado.set(null);
    else if (item.tipo === 'compromiso') this.compromisoVinculado.set(null);
  }

  alAbrirVinculo(item: ItemVinculoSeccion): void {
    if (item.tipo === 'caso') {
      const codigo = item.vinculo?.codigo ?? item.vinculo?.id;
      if (codigo) void this.router.navigate(['/casos', codigo]);
    } else if (item.tipo === 'compromiso') {
      const id = item.vinculo?.id;
      if (id) {
        void this.router.navigate(['/entrada/compromisos'], { queryParams: { abrir: id } });
      }
    }
  }

  cerrarBuscadorVinculo(): void {
    if (this.timerVinculo) {
      clearTimeout(this.timerVinculo);
      this.timerVinculo = null;
    }
    this.buscadorVinculo.set(null);
    this.resultadosVinculo.set([]);
    this.errorVinculo.set(null);
  }

  crearEntidad(tipo: TipoEntidadVinculo): void {
    this.cerrarBuscadorVinculo();
    void this.router.navigateByUrl(rutaCrearEntidad(tipo));
  }

  tamanoArchivo(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    const kb = bytes / 1024;
    if (kb < 1024) return `${kb.toFixed(1)} KB`;
    return `${(kb / 1024).toFixed(1)} MB`;
  }

  private prepararCorreoPorDefecto(): void {
    if (!this.asunto().trim()) {
      const titulo = this.titulo().trim();
      const asunto = titulo
        ? `Reporte de clima social — ${titulo}`
        : `Reporte de clima social — ${this.tipoEtiqueta()}`;
      this.asunto.set(asunto.slice(0, MAX_ASUNTO));
    }
    if (!this.cuerpoCorreo().trim()) {
      const titulo = this.titulo().trim();
      const detalles = [
        `Tipo: ${this.tipoEtiqueta()}`,
        this.fecha().trim() ? `Fecha: ${this.fecha().trim()}` : '',
        this.region().trim() ? `Región / ámbito: ${this.region().trim()}` : '',
        this.ambito().trim() ? `Foco territorial: ${this.ambito().trim()}` : '',
        this.nivelRiesgo() ? `Nivel de riesgo: ${this.nivelRiesgo()}` : '',
      ].filter(Boolean);

      this.cuerpoCorreo.set(
        [
          'Señores,',
          '',
          `En el marco del flujo Dirección → Secretaría General → Ministro, se remite${
            titulo ? ` el reporte «${titulo}»` : ' el reporte de clima social'
          } para su conocimiento.`,
          '',
          ...detalles,
          '',
          'El reporte quedó registrado en AVISA; el archivo final se adjunta en la plataforma.',
          '',
          'Atentamente,',
          'Dirección OAIPCS',
        ].join('\n'),
      );
    }
  }

  private validarCorreo(): boolean {
    const destinatario = this.destinatario().trim();
    if (!destinatario) {
      this.error.set('Indique el correo del destinatario.');
      return false;
    }
    if (destinatario.length > 254 || !PATRON_CORREO.test(destinatario)) {
      this.error.set('El correo del destinatario no es válido.');
      return false;
    }

    const asunto = this.asunto().trim();
    if (!asunto) {
      this.error.set('Indique el asunto del correo.');
      return false;
    }
    if (asunto.length > MAX_ASUNTO || /[\r\n]/.test(asunto)) {
      this.error.set(
        `El asunto no puede superar ${MAX_ASUNTO} caracteres ni incluir saltos de línea.`,
      );
      return false;
    }

    const cuerpo = this.cuerpoCorreo().trim();
    if (!cuerpo) {
      this.error.set('Indique el cuerpo del correo.');
      return false;
    }
    if (cuerpo.length > MAX_CUERPO) {
      this.error.set(`El cuerpo no puede superar ${MAX_CUERPO} caracteres.`);
      return false;
    }
    return true;
  }
}
