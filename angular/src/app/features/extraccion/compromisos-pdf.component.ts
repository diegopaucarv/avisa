import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';

import { aErrorApi } from '../../core/http/errores';
import { AvisosService } from '../../shared/ui/avisos.service';
import { IconoComponent } from '../../shared/ui/icono.component';
import { CamposFaltantesComponent } from '../seguimiento/campos-faltantes.component';
import { CamposNoParseadosComponent } from '../seguimiento/campos-no-parseados.component';
import {
  claseDe,
  etiquetaCampo,
  type ClaseCompromiso,
  type PropuestaCompromisoBulk,
  type RespuestaExtraccionPdf,
} from '../seguimiento/seguimiento.mapeo';
import { SeguimientoService } from '../seguimiento/seguimiento.service';

type ArchivoSeleccionado = {
  nombre: string;
  mime: string;
  base64: string;
  tamano: number;
};

type FiltroPropuesta = 'todas' | 'bloqueantes' | 'inferidas' | 'no_parseadas';

const CLASES: readonly { valor: ClaseCompromiso; etiqueta: string }[] = [
  { valor: 'compromiso', etiqueta: 'Compromiso PRODUCE' },
  { valor: 'accion_sensible', etiqueta: 'Acción sensible' },
  { valor: 'multisectorial', etiqueta: 'Compromiso multisectorial' },
];

const MAX_ARCHIVOS = 20;
const MAX_BYTES = 20 * 1024 * 1024;

function leerBase64(archivo: File): Promise<string> {
  return new Promise((resolver, rechazar) => {
    const lector = new FileReader();
    lector.onerror = () => rechazar(new Error('No se pudo leer el archivo.'));
    lector.onload = () => {
      const resultado = lector.result;
      if (typeof resultado !== 'string') {
        rechazar(new Error('No se pudo leer el archivo.'));
        return;
      }
      const coma = resultado.indexOf(',');
      resolver(coma >= 0 ? resultado.slice(coma + 1) : resultado);
    };
    lector.readAsDataURL(archivo);
  });
}

/**
 * Extracción masiva de compromisos desde PDFs/relatorías.
 *
 * Sube uno o varios PDFs (o pega texto), llama al endpoint
 * `POST /v1/commitments/ia/extraer-pdf` y muestra las propuestas en borrador
 * con el panel HITL (campos faltantes por nivel, inferidos y no parseados).
 * Nunca crea compromisos: el usuario revisa y completa en el alta.
 */
@Component({
  selector: 'app-compromisos-pdf',
  imports: [IconoComponent, CamposFaltantesComponent, CamposNoParseadosComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="cpdf" aria-labelledby="titulo-compromisos-pdf">
      <header class="cpdf-cabecera">
        <div>
          <h2 id="titulo-compromisos-pdf">
            <app-icono nombre="documentos" [tamano]="16" />
            Extracción de compromisos desde PDFs
          </h2>
          <p class="cpdf-ayuda">
            Suba relatorías, ayudas memoria o actas. La IA propone compromisos y
            usted completa lo faltante antes de guardar. Las propuestas quedan en
            borrador y nunca escriben el registro canónico.
          </p>
        </div>
        <span class="cpdf-badge">Propuestas · borrador</span>
      </header>

      @if (modo() === 'revisar') {
        <div class="cpdf-config">
          <p class="cpdf-ayuda">
            Se muestran todas las propuestas en borrador (compromisos, acciones
            sensibles y compromisos multisectoriales).
          </p>
          <div class="cpdf-acciones">
            <button
              type="button"
              class="button-secondary"
              [disabled]="cargandoHistorial()"
              (click)="cargarHistorial()"
            >
              {{ cargandoHistorial() ? 'Cargando…' : 'Recargar propuestas' }}
            </button>
          </div>
          @if (error(); as mensaje) {
            <p class="form-error" role="alert">{{ mensaje }}</p>
          }
          @if (aviso(); as mensaje) {
            <p class="form-hint" role="status">{{ mensaje }}</p>
          }
        </div>
      } @else {
      <div class="cpdf-config">
        <div class="cpdf-campo">
          <label class="form-label" for="cpdf-clase">Clase destino</label>
          <select
            id="cpdf-clase"
            class="form-input"
            [value]="clase()"
            (change)="alCambiarClase($event)"
          >
            @for (opcion of clases; track opcion.valor) {
              <option [value]="opcion.valor">{{ opcion.etiqueta }}</option>
            }
          </select>
        </div>

        <div class="cpdf-campo cpdf-campo-ancho">
          <label class="form-label" for="cpdf-instruccion">Instrucción (opcional)</label>
          <textarea
            id="cpdf-instruccion"
            class="form-textarea"
            rows="2"
            placeholder="Ej. Extrae todos los compromisos de la tabla IV y de la narrativa; ignora recomendaciones."
            [value]="instruccion()"
            (input)="alEscribirInstruccion($event)"
          ></textarea>
        </div>

        <div class="cpdf-campo cpdf-campo-ancho">
          <label class="form-label" for="cpdf-archivos">Archivos PDF</label>
          <label class="cpdf-soltar">
            <app-icono nombre="documentos" [tamano]="18" />
            <span>Soltar PDFs aquí o hacer clic para elegir</span>
            <small>Hasta {{ maxArchivos }} archivos · {{ maxMb }} MB cada uno</small>
            <input
              id="cpdf-archivos"
              type="file"
              multiple
              accept=".pdf,.txt"
              class="cpdf-file"
              (change)="alElegirArchivos($event)"
            />
          </label>
          @if (archivos().length > 0) {
            <ul class="cpdf-archivos">
              @for (archivo of archivos(); track archivo.nombre + $index) {
                <li>
                  <span class="cpdf-archivo-nombre">{{ archivo.nombre }}</span>
                  <span class="cpdf-archivo-meta">{{ formatearTamano(archivo.tamano) }}</span>
                  <button type="button" class="cpdf-quitar" (click)="quitarArchivo($index)">
                    Quitar
                  </button>
                </li>
              }
            </ul>
          }
        </div>

        <details class="cpdf-pegar">
          <summary>O pegar texto de una relatoría</summary>
          <div class="cpdf-pegar-grid">
            <div class="cpdf-campo">
              <label class="form-label" for="cpdf-texto-titulo">Título</label>
              <input
                id="cpdf-texto-titulo"
                class="form-input"
                type="text"
                placeholder="Ej. Relatoría de reunión 06-08-2026"
                [value]="tituloTexto()"
                (input)="alEscribirTituloTexto($event)"
              />
            </div>
            <div class="cpdf-campo">
              <label class="form-label" for="cpdf-texto-fecha">Fecha</label>
              <input
                id="cpdf-texto-fecha"
                class="form-input"
                type="date"
                [value]="fechaTexto()"
                (input)="alEscribirFechaTexto($event)"
              />
            </div>
            <div class="cpdf-campo cpdf-campo-ancho">
              <label class="form-label" for="cpdf-texto">Texto</label>
              <textarea
                id="cpdf-texto"
                class="form-textarea"
                rows="4"
                placeholder="Pegue aquí la relatoría…"
                [value]="textoPegado()"
                (input)="alEscribirTexto($event)"
              ></textarea>
            </div>
          </div>
        </details>

        <div class="cpdf-acciones">
          <button
            type="button"
            class="button-primary"
            [disabled]="extrayendo() || !puedeGenerar() || !hayDocumentos()"
            (click)="extraer()"
          >
            <app-icono nombre="analisis" [tamano]="14" />
            {{ extrayendo() ? 'Extrayendo…' : 'Extraer propuestas' }}
          </button>
          <button
            type="button"
            class="button-secondary"
            [disabled]="cargandoHistorial()"
            (click)="cargarHistorial()"
          >
            {{ cargandoHistorial() ? 'Cargando…' : 'Cargar propuestas guardadas' }}
          </button>
          @if (!puedeGenerar()) {
            <span class="cpdf-ayuda">Su rol no puede generar propuestas IA.</span>
          }
        </div>

        @if (error(); as mensaje) {
          <p class="form-error" role="alert">{{ mensaje }}</p>
        }
        @if (aviso(); as mensaje) {
          <p class="form-hint" role="status">{{ mensaje }}</p>
        }
      </div>
      }

      @if (propuestas().length > 0) {
        <div class="cpdf-resultados">
          <header class="cpdf-resultados-cabecera">
            <div>
              <strong>{{ propuestas().length }} propuesta(s)</strong>
              <span class="cpdf-resumen">
                {{ conBloqueantes() }} con bloqueantes · {{ listas() }} listas para revisar
              </span>
              @if (resultado(); as actual) {
                <span class="cpdf-modelo">
                  Modelo: {{ actual.modelo || '—' }}
                  @if (actual.proveedor) {
                    · Proveedor: {{ actual.proveedor }}
                  }
                  @if (cachedTokens(); as cached) {
                    · Caché: {{ cached }} tokens
                  }
                </span>
              }
            </div>
            <div class="cpdf-filtros" role="group" aria-label="Filtrar propuestas">
              <button
                type="button"
                [class.cpdf-filtro-activo]="filtro() === 'todas'"
                (click)="filtro.set('todas')"
              >
                Todas
              </button>
              <button
                type="button"
                [class.cpdf-filtro-activo]="filtro() === 'bloqueantes'"
                (click)="filtro.set('bloqueantes')"
              >
                Con bloqueantes
              </button>
              <button
                type="button"
                [class.cpdf-filtro-activo]="filtro() === 'inferidas'"
                (click)="filtro.set('inferidas')"
              >
                Con inferidos
              </button>
              <button
                type="button"
                [class.cpdf-filtro-activo]="filtro() === 'no_parseadas'"
                (click)="filtro.set('no_parseadas')"
              >
                Con no parseados
              </button>
            </div>
          </header>

          @if (propuestasFiltradas().length === 0) {
            <p class="cpdf-vacio">No hay propuestas con el filtro seleccionado.</p>
          }

          @for (item of propuestasFiltradas(); track item.extraccionId) {
            <article class="cpdf-propuesta">
              <header class="cpdf-propuesta-cabecera">
                <div>
                  <strong>Propuesta #{{ item.orden }}</strong>
                  <span class="cpdf-chip">{{ item.confianza }}</span>
                  <span class="cpdf-chip cpdf-chip-origen">{{ item.origen }}</span>
                  <span class="cpdf-chip">{{ item.estado }}</span>
                </div>
                <span class="cpdf-doc">{{ item.documento.titulo || 'Documento' }}</span>
              </header>

              <p class="cpdf-accion">{{ valor(item, 'accion_compromiso') || 'Sin acción propuesta' }}</p>
              @if (valor(item, 'titulo')) {
                <p class="cpdf-titulo">{{ valor(item, 'titulo') }}</p>
              }
              @if (valor(item, 'cita')) {
                <blockquote class="cpdf-cita">{{ valor(item, 'cita') }}</blockquote>
              }

              <dl class="cpdf-datos">
                <dt>Clase</dt>
                <dd>{{ valor(item, 'clase') }}</dd>
                <dt>Tipo</dt>
                <dd>{{ valor(item, 'tipo_compromiso') || '—' }}</dd>
                <dt>Inicio</dt>
                <dd>{{ valor(item, 'fecha_inicio') || '—' }}</dd>
                <dt>Responsable sugerido</dt>
                <dd>{{ valor(item, 'unidad_responsable_texto') || '—' }}</dd>
                <dt>Cadencia</dt>
                <dd>{{ cadenciaTexto(item) }}</dd>
                <dt>Vencimiento</dt>
                <dd>{{ valor(item, 'fecha_vencimiento') || '—' }}</dd>
              </dl>

              <app-campos-faltantes
                [faltantes]="item.faltantes"
                [camposInferidos]="item.camposInferidos"
              />
              <app-campos-no-parseados
                [campos]="item.camposNoParseados"
                [advertencias]="item.advertencias"
                (usarComoNota)="copiarTexto($event, 'Cita copiada para usar como nota')"
                (mapearCampo)="copiarMapeo($event)"
              />

              <div class="cpdf-propuesta-acciones">
                <button
                  type="button"
                  class="button-primary"
                  [disabled]="!puedeAplicar() || item.estado !== 'borrador'"
                  (click)="revisar(item)"
                >
                  Revisar y completar
                </button>
                <button
                  type="button"
                  class="button-secondary"
                  [disabled]="descartando() === item.extraccionId"
                  (click)="descartar(item)"
                >
                  {{ descartando() === item.extraccionId ? 'Descartando…' : 'Descartar' }}
                </button>
              </div>
            </article>
          }
        </div>
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
    }

    .cpdf {
      display: flex;
      flex-direction: column;
      gap: 14px;
      padding: 16px;
      border: 1px solid var(--line, #dce4ea);
      border-radius: 12px;
      background: var(--paper, #fff);
    }

    .cpdf-cabecera {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      justify-content: space-between;
      gap: 8px 12px;
    }

    .cpdf-cabecera h2 {
      display: flex;
      align-items: center;
      gap: 8px;
      margin: 0 0 4px;
      font-size: 15px;
      font-weight: 700;
      color: var(--ink, #17283a);
    }

    .cpdf-ayuda {
      margin: 0;
      color: var(--muted, #5d6d7c);
      font-size: 12.5px;
      line-height: 1.5;
    }

    .cpdf-badge {
      display: inline-flex;
      align-items: center;
      padding: 2px 8px;
      border-radius: 999px;
      background: var(--blue-pale);
      color: #1f5597;
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.02em;
    }

    .cpdf-config {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .cpdf-campo {
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 0;
    }

    .cpdf-campo-ancho {
      grid-column: 1 / -1;
    }

    .cpdf-soltar {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 4px;
      padding: 18px;
      border: 1px dashed var(--line, #dce4ea);
      border-radius: 10px;
      background: var(--canvas, #f7f9fb);
      color: var(--ink-2, #33475b);
      font-size: 12.5px;
      text-align: center;
      cursor: pointer;
    }

    .cpdf-soltar small {
      color: var(--muted, #5d6d7c);
      font-size: 11px;
    }

    .cpdf-file {
      display: none;
    }

    .cpdf-archivos {
      margin: 6px 0 0;
      padding: 0;
      list-style: none;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .cpdf-archivos li {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px 10px;
      padding: 5px 8px;
      border: 1px solid var(--line, #dce4ea);
      border-radius: 8px;
      font-size: 12px;
    }

    .cpdf-archivo-nombre {
      font-weight: 600;
      color: var(--ink, #17283a);
      overflow-wrap: anywhere;
    }

    .cpdf-archivo-meta {
      color: var(--muted, #5d6d7c);
    }

    .cpdf-quitar {
      margin-left: auto;
      border: 0;
      background: none;
      color: var(--red, #c0392b);
      font-size: 11.5px;
      cursor: pointer;
    }

    .cpdf-pegar summary {
      cursor: pointer;
      font-size: 12.5px;
      font-weight: 600;
      color: var(--ink-2, #33475b);
    }

    .cpdf-pegar-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 10px;
      margin-top: 8px;
    }

    .cpdf-acciones {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }

    .cpdf-resultados {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .cpdf-resultados-cabecera {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px 12px;
    }

    .cpdf-resumen {
      display: block;
      color: var(--muted, #5d6d7c);
      font-size: 12px;
    }

    .cpdf-filtros {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
    }

    .cpdf-filtros button {
      padding: 4px 9px;
      border: 1px solid var(--line, #dce4ea);
      border-radius: 999px;
      background: var(--paper, #fff);
      color: var(--ink-2, #33475b);
      font-size: 11.5px;
      cursor: pointer;
    }

    .cpdf-filtros button.cpdf-filtro-activo {
      background: var(--blue-pale);
      border-color: var(--blue, #1f5597);
      color: #1f5597;
      font-weight: 700;
    }

    .cpdf-propuesta {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 12px;
      border: 1px solid var(--line, #dce4ea);
      border-radius: 10px;
      background: var(--paper, #fff);
    }

    .cpdf-propuesta-cabecera {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 6px 10px;
      font-size: 12.5px;
    }

    .cpdf-chip {
      display: inline-flex;
      align-items: center;
      margin-left: 4px;
      padding: 1px 6px;
      border-radius: 999px;
      background: var(--canvas, #f7f9fb);
      color: var(--muted, #5d6d7c);
      font-size: 10.5px;
      font-weight: 600;
    }

    .cpdf-chip-origen {
      background: var(--blue-pale);
      color: #1f5597;
    }

    .cpdf-doc {
      color: var(--muted, #5d6d7c);
      font-size: 11.5px;
    }

    .cpdf-accion {
      margin: 0;
      color: var(--ink, #17283a);
      font-size: 13px;
      font-weight: 600;
      line-height: 1.45;
    }

    .cpdf-titulo {
      margin: 0;
      color: var(--ink-2, #33475b);
      font-size: 12px;
    }

    .cpdf-cita {
      margin: 0;
      padding-left: 8px;
      border-left: 3px solid var(--blue, #1f5597);
      color: var(--muted, #5d6d7c);
      font-size: 11.5px;
      font-style: italic;
      line-height: 1.45;
    }

    .cpdf-modelo {
      display: block;
      margin-top: 2px;
      color: var(--muted, #5d6d7c);
      font-size: 11px;
    }

    .cpdf-datos {
      display: grid;
      grid-template-columns: auto 1fr;
      gap: 3px 10px;
      margin: 0;
      font-size: 12px;
    }

    .cpdf-datos dt {
      color: var(--muted, #5d6d7c);
      font-weight: 600;
    }

    .cpdf-datos dd {
      margin: 0;
      color: var(--ink-2, #33475b);
      overflow-wrap: anywhere;
    }

    .cpdf-propuesta-acciones {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }

    .cpdf-vacio {
      margin: 0;
      color: var(--muted, #5d6d7c);
      font-size: 12.5px;
    }

    @media (max-width: 720px) {
      .cpdf-pegar-grid {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class CompromisosPdfComponent implements OnInit {
  private readonly servicio = inject(SeguimientoService);
  private readonly router = inject(Router);
  private readonly avisos = inject(AvisosService);

  readonly claseInicial = input<ClaseCompromiso | string>('compromiso');
  readonly puedeGenerar = input(true);
  readonly puedeAplicar = input(true);
  /** `extraer`: configurar y lanzar la extracción. `revisar`: cola de propuestas guardadas. */
  readonly modo = input<'extraer' | 'revisar'>('extraer');

  readonly clases = CLASES;
  readonly maxArchivos = MAX_ARCHIVOS;
  readonly maxMb = Math.round(MAX_BYTES / (1024 * 1024));

  readonly clase = signal<ClaseCompromiso>('compromiso');
  readonly instruccion = signal('');
  readonly archivos = signal<readonly ArchivoSeleccionado[]>([]);
  readonly tituloTexto = signal('');
  readonly fechaTexto = signal('');
  readonly textoPegado = signal('');

  readonly extrayendo = signal(false);
  readonly cargandoHistorial = signal(false);
  readonly descartando = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly aviso = signal<string | null>(null);

  readonly resultado = signal<RespuestaExtraccionPdf | null>(null);
  readonly propuestas = signal<readonly PropuestaCompromisoBulk[]>([]);
  readonly filtro = signal<FiltroPropuesta>('todas');

  constructor() {
    effect(() => {
      this.clase.set(claseDe(this.claseInicial()));
    });
  }

  ngOnInit(): void {
    if (this.modo() === 'revisar') {
      void this.cargarHistorial();
    }
  }

  readonly hayDocumentos = computed(
    () => this.archivos().length > 0 || this.textoPegado().trim().length > 0,
  );

  readonly propuestasFiltradas = computed(() => {
    const actual = this.propuestas();
    switch (this.filtro()) {
      case 'bloqueantes':
        return actual.filter((item) =>
          item.faltantes.some((f) => f.nivel === 'bloqueante'),
        );
      case 'inferidas':
        return actual.filter((item) => item.camposInferidos.length > 0);
      case 'no_parseadas':
        return actual.filter((item) => item.camposNoParseados.length > 0);
      default:
        return actual;
    }
  });

  readonly conBloqueantes = computed(
    () =>
      this.propuestas().filter((item) =>
        item.faltantes.some((f) => f.nivel === 'bloqueante'),
      ).length,
  );
  readonly listas = computed(
    () =>
      this.propuestas().filter(
        (item) => !item.faltantes.some((f) => f.nivel === 'bloqueante'),
      ).length,
  );

  readonly cachedTokens = computed(() => {
    const uso = this.resultado()?.uso;
    const cached = uso?.['cachedTokens'] ?? uso?.['cached_tokens'];
    return typeof cached === 'number' && cached > 0 ? cached : null;
  });

  alCambiarClase(evento: Event): void {
    const valor = (evento.target as HTMLSelectElement).value;
    this.clase.set(claseDe(valor));
  }

  alEscribirInstruccion(evento: Event): void {
    this.instruccion.set((evento.target as HTMLTextAreaElement).value);
  }

  alEscribirTituloTexto(evento: Event): void {
    this.tituloTexto.set((evento.target as HTMLInputElement).value);
  }

  alEscribirFechaTexto(evento: Event): void {
    this.fechaTexto.set((evento.target as HTMLInputElement).value);
  }

  alEscribirTexto(evento: Event): void {
    this.textoPegado.set((evento.target as HTMLTextAreaElement).value);
  }

  async alElegirArchivos(evento: Event): Promise<void> {
    const input = evento.target as HTMLInputElement;
    const seleccionados = Array.from(input.files ?? []);
    input.value = '';
    if (seleccionados.length === 0) return;
    this.error.set(null);
    const actuales = [...this.archivos()];
    for (const archivo of seleccionados) {
      if (actuales.length >= MAX_ARCHIVOS) {
        this.error.set(`Máximo ${MAX_ARCHIVOS} archivos por extracción.`);
        break;
      }
      if (archivo.size > MAX_BYTES) {
        this.error.set(`«${archivo.name}» supera los ${this.maxMb} MB.`);
        continue;
      }
      try {
        const base64 = await leerBase64(archivo);
        actuales.push({
          nombre: archivo.name,
          mime: archivo.type || 'application/pdf',
          base64,
          tamano: archivo.size,
        });
      } catch {
        this.error.set(`No se pudo leer «${archivo.name}».`);
      }
    }
    this.archivos.set(actuales);
  }

  quitarArchivo(indice: number): void {
    this.archivos.update((actual) => actual.filter((_, pos) => pos !== indice));
  }

  formatearTamano(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  async extraer(): Promise<void> {
    if (this.extrayendo() || !this.hayDocumentos()) return;
    this.extrayendo.set(true);
    this.error.set(null);
    this.aviso.set(null);
    try {
      const documentos: {
        titulo?: string;
        texto?: string;
        fecha?: string;
        contenidoBase64?: string;
        mime?: string;
      }[] = this.archivos().map((archivo) => ({
        titulo: archivo.nombre,
        contenidoBase64: archivo.base64,
        mime: archivo.mime,
      }));
      if (this.textoPegado().trim()) {
        documentos.push({
          titulo: this.tituloTexto().trim() || 'Texto pegado',
          texto: this.textoPegado().trim(),
          fecha: this.fechaTexto().trim() || undefined,
        });
      }
      const respuesta = await this.servicio.extraerCompromisosPdf({
        clase: this.clase(),
        instruccion: this.instruccion().trim() || undefined,
        documentos,
      });
      this.resultado.set(respuesta);
      this.propuestas.set(respuesta.extracciones);
      this.filtro.set('todas');
      this.aviso.set(
        `Se generaron ${respuesta.extracciones.length} propuesta(s) con ${respuesta.modelo || 'el modelo'}. Revise los bloqueantes y complete en el alta.`,
      );
    } catch (fallo) {
      const api = aErrorApi(fallo, 'No se pudo generar la extracción masiva.');
      this.error.set(api.message);
      this.avisos.error('No se pudo extraer', api.message, api.codigo);
    } finally {
      this.extrayendo.set(false);
    }
  }

  async cargarHistorial(): Promise<void> {
    if (this.cargandoHistorial()) return;
    this.cargandoHistorial.set(true);
    this.error.set(null);
    try {
      const items = await this.servicio.listarExtraccionesPdf({
        clase: this.modo() === 'revisar' ? undefined : this.clase(),
        estado: 'borrador',
        limite: 500,
      });
      this.resultado.set(null);
      this.propuestas.set(items);
      this.filtro.set('todas');
      this.aviso.set(
        items.length > 0
          ? `Se cargaron ${items.length} propuesta(s) guardada(s).`
          : 'No hay propuestas guardadas.',
      );
    } catch (fallo) {
      const api = aErrorApi(fallo, 'No se pudieron cargar las propuestas.');
      this.error.set(api.message);
    } finally {
      this.cargandoHistorial.set(false);
    }
  }

  async descartar(item: PropuestaCompromisoBulk): Promise<void> {
    if (this.descartando()) return;
    this.descartando.set(item.extraccionId);
    this.error.set(null);
    try {
      await this.servicio.actualizarEstadoExtraccionPdf(item.extraccionId, 'rechazada');
      this.propuestas.update((actual) =>
        actual.filter((propuesta) => propuesta.extraccionId !== item.extraccionId),
      );
      this.aviso.set('Propuesta descartada. La auditoría se conserva.');
    } catch (fallo) {
      const api = aErrorApi(fallo, 'No se pudo descartar la propuesta.');
      this.error.set(api.message);
    } finally {
      this.descartando.set(null);
    }
  }

  revisar(item: PropuestaCompromisoBulk): void {
    const extraccion = item.extraccionId;
    const clasePropuesta = claseDe(String(item.compromiso['clase'] ?? ''));
    if (clasePropuesta === 'compromiso') {
      void this.router.navigate(['/entrada/compromisos/nuevo'], {
        queryParams: { extraccion },
      });
      return;
    }
    if (clasePropuesta === 'accion_sensible') {
      void this.router.navigate(['/entrada/acciones-sensibles'], {
        queryParams: { registrar: 'accion-sensible', extraccion },
      });
      return;
    }
    void this.router.navigate(['/entrada/compromisos-multisectoriales'], {
      queryParams: { registrar: 'compromiso-multisectorial', extraccion },
    });
  }

  valor(item: PropuestaCompromisoBulk, campo: string): string {
    const valor = item.compromiso[campo];
    if (valor === null || valor === undefined) return '';
    if (typeof valor === 'string') return valor;
    if (typeof valor === 'number' || typeof valor === 'boolean') return String(valor);
    try {
      return JSON.stringify(valor);
    } catch {
      return '';
    }
  }

  cadenciaTexto(item: PropuestaCompromisoBulk): string {
    const meses = this.valor(item, 'cadencia_meses');
    const dias = this.valor(item, 'cadencia_dias');
    if (meses) return `Cada ${meses} mes(es)`;
    if (dias) return `Cada ${dias} día(s)`;
    return '—';
  }

  etiqueta(campo: string): string {
    return etiquetaCampo(campo);
  }

  async copiarTexto(texto: string, mensaje: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(texto);
      this.aviso.set(mensaje);
    } catch {
      this.aviso.set('No se pudo copiar al portapapeles.');
    }
  }

  copiarMapeo(evento: { campo: string; texto: string }): void {
    void this.copiarTexto(
      evento.texto,
      `Cita copiada. Péguela en «${etiquetaCampo(evento.campo)}» al revisar.`,
    );
  }
}
