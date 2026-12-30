import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { CapacidadesService } from '../../core/permisos/capacidades.service';
import { PLANTILLA_ALERTA_TEMPRANA, parsearPlantillaAlerta } from '../alertas/alerta-plantilla';
import { ImportacionService } from '../importacion/importacion.service';
import { EtlBannerComponent } from './etl-banner.component';
import { DESTINOS } from './etl.mapeo';
import type { ContextoProcesar, PuntoProcesar } from './etl.procesar';

function esPdf(archivo: File): boolean {
  return archivo.type === 'application/pdf' || /\.pdf$/i.test(archivo.name);
}

function esPlanilla(archivo: File): boolean {
  return /\.(xlsx|xls|csv)$/i.test(archivo.name);
}

let siguienteId = 0;

/**
 * Bloque «1 · Entrada»: formulario específico del punto de procesamiento.
 *
 * El formulario no envía nada: el motor de extracción no está conectado. Los
 * campos son los que pide cada punto y el botón «Analizar» queda deshabilitado
 * con un `title` que declara el endpoint que falta. «Limpiar» sí funciona y
 * emite su intención.
 */
@Component({
  selector: 'app-etl-procesar-form',
  imports: [RouterLink, EtlBannerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="etl-bloque">
      <header class="etl-bloque-head">
        <h2 class="etl-bloque-titulo">1 · Entrada</h2>
        @if (etiquetaEntrada()) {
          <span class="etl-tag">{{ etiquetaEntrada() }}</span>
        }
      </header>

      @switch (punto()) {
        @case ('cronologia') {
          <div class="form-field">
            <label class="form-label" [for]="idBase + '-caso'">Caso</label>
            <input
              class="form-input"
              [id]="idBase + '-caso'"
              type="text"
              [value]="caso()"
              (input)="alCambiarCaso($event)"
              placeholder="Código o título del caso"
            />
            <span class="form-hint">Contexto del caso al que se asociarán los hechos.</span>
          </div>
          <div class="form-field">
            <label class="form-label campo-obligatorio" [for]="idBase + '-texto'">
              Narración cronológica
            </label>
            <textarea
              class="form-textarea"
              [id]="idBase + '-texto'"
              rows="8"
              [value]="texto()"
              (input)="alEscribir($event)"
              placeholder="Pegue la narración de los hechos, en párrafos."
            ></textarea>
            <span class="form-hint">
              Se espera texto de párrafos; el motor lo convertiría en filas de
              core.caso_cronologia.
            </span>
          </div>
        }

        @case ('riesgo') {
          <div class="form-field">
            <label class="form-label" [for]="idBase + '-caso'">Caso</label>
            <input
              class="form-input"
              [id]="idBase + '-caso'"
              type="text"
              [value]="caso()"
              (input)="alCambiarCaso($event)"
              placeholder="Código o título del caso"
            />
            <span class="form-hint">Contexto del caso cuyo riesgo y resumen se describen.</span>
          </div>
          <div class="form-field">
            <label class="form-label campo-obligatorio" [for]="idBase + '-texto'">
              Descripción del riesgo y resumen
            </label>
            <textarea
              class="form-textarea"
              [id]="idBase + '-texto'"
              rows="8"
              [value]="texto()"
              (input)="alEscribir($event)"
              placeholder="Describa el riesgo, los factores y el resumen ejecutivo del caso."
            ></textarea>
            <span class="form-hint">
              Destino: core.casos (descripcion_riesgo, resumen_ejecutivo) y core.caso_factores.
            </span>
          </div>
        }

        @case ('documento') {
          <div class="form-field">
            <label class="form-label" [for]="idBase + '-caso'">Caso</label>
            <input
              class="form-input"
              [id]="idBase + '-caso'"
              type="text"
              [value]="caso()"
              (input)="alCambiarCaso($event)"
              placeholder="Código o título del caso"
            />
            <span class="form-hint">Contexto del caso al que se vinculará el documento.</span>
          </div>
          <div class="form-field">
            <label class="form-label campo-obligatorio" [for]="idBase + '-archivo'">
              Informe u oficio en PDF
            </label>
            <input
              #archivoInput
              class="form-input"
              [id]="idBase + '-archivo'"
              type="file"
              accept=".pdf,application/pdf"
              (change)="alElegirArchivo($event)"
            />
            <span class="form-hint">
              Solo PDF. El archivo no se envía: el motor de extracción no está conectado.
            </span>
            @if (nombreArchivo()) {
              <span class="form-hint">Archivo seleccionado: {{ nombreArchivo() }}</span>
            }
          </div>
        }

        @case ('alerta') {
          <div class="form-field">
            <label class="form-label" [for]="idBase + '-caso'">Caso</label>
            <input
              class="form-input"
              [id]="idBase + '-caso'"
              type="text"
              [value]="caso()"
              (input)="alCambiarCaso($event)"
              placeholder="Código o título del caso"
            />
            <span class="form-hint">Contexto del caso al que se asociará la alerta.</span>
          </div>
          <div class="form-field">
            <label class="form-label campo-obligatorio" [for]="idBase + '-texto'">Reporte rápido</label>
            <textarea
              class="form-textarea"
              [id]="idBase + '-texto'"
              rows="10"
              [value]="texto()"
              (input)="alEscribir($event)"
              placeholder="Pegue el reporte de alerta temprana o escríbalo aquí."
            ></textarea>
            <div class="etl-acciones">
              <button type="button" class="button-secondary" (click)="pegarPlantilla()">
                Pegar plantilla
              </button>
            </div>
            @if (avisoPlantilla()) {
              <span class="form-hint" role="status">{{ avisoPlantilla() }}</span>
            }
            <span class="form-hint">
              Destino: core.alertas_tempranas (situacion_actual, riesgos_json,
              acciones_sugeridas_json).
            </span>
          </div>
        }

        @case ('acta') {
          <div class="form-field">
            <label class="form-label" [for]="idBase + '-reunion'">Reunión</label>
            <input
              class="form-input"
              [id]="idBase + '-reunion'"
              type="text"
              [value]="reunion()"
              (input)="alCambiarReunion($event)"
              placeholder="Código o título de la reunión"
            />
            <span class="form-hint">Contexto de la reunión que produjo el acta.</span>
          </div>
          <div class="form-field">
            <label class="form-label" [for]="idBase + '-caso'">Caso</label>
            <input
              class="form-input"
              [id]="idBase + '-caso'"
              type="text"
              [value]="caso()"
              (input)="alCambiarCaso($event)"
              placeholder="Código o título del caso"
            />
            <span class="form-hint">Caso relacionado, si lo hay.</span>
          </div>
          <div class="form-field">
            <label class="form-label campo-obligatorio" [for]="idBase + '-texto'">
              Acta / ayuda memoria / relatoría
            </label>
            <textarea
              class="form-textarea"
              [id]="idBase + '-texto'"
              rows="10"
              [value]="texto()"
              (input)="alEscribir($event)"
              placeholder="Pegue el acta, ayuda memoria o relatoría."
            ></textarea>
            <span class="form-hint">
              Destino: core.reuniones_dialogo, reunion_participantes y core.compromisos.
            </span>
          </div>
        }

        @case ('compromiso') {
          <div class="form-field">
            <label class="form-label" [for]="idBase + '-caso'">Caso</label>
            <input
              class="form-input"
              [id]="idBase + '-caso'"
              type="text"
              [value]="caso()"
              (input)="alCambiarCaso($event)"
              placeholder="Código o título del caso"
            />
            <span class="form-hint">Caso al que pertenece el compromiso.</span>
          </div>
          <div class="form-field">
            <label class="form-label" [for]="idBase + '-reunion'">Reunión</label>
            <input
              class="form-input"
              [id]="idBase + '-reunion'"
              type="text"
              [value]="reunion()"
              (input)="alCambiarReunion($event)"
              placeholder="Código o título de la reunión"
            />
            <span class="form-hint">Reunión donde se asumió el compromiso, si aplica.</span>
          </div>
          <div class="form-field">
            <label class="form-label campo-obligatorio" [for]="idBase + '-texto'">
              Compromiso en prosa
            </label>
            <textarea
              class="form-textarea"
              [id]="idBase + '-texto'"
              rows="8"
              [value]="texto()"
              (input)="alEscribir($event)"
              placeholder="Redacte el compromiso tal como se acordó."
            ></textarea>
            <span class="form-hint">
              Destino: core.compromisos (accion_compromiso, criterios_smart) y
              core.hitos_compromiso.
            </span>
          </div>
        }

        @case ('actor') {
          <div class="form-field">
            <label class="form-label campo-obligatorio" [for]="idBase + '-texto'">
              Lista de asistencia o padrón
            </label>
            <textarea
              class="form-textarea"
              [id]="idBase + '-texto'"
              rows="10"
              [value]="texto()"
              (input)="alEscribir($event)"
              placeholder="Una persona por línea: nombre, cargo, organización y contacto."
            ></textarea>
            <span class="form-hint">
              También puede cargar un CSV desde el panel de importación.
            </span>
          </div>
          <div class="etl-acciones">
            <button
              type="button"
              class="button-secondary"
              [disabled]="!puedeImportar()"
              [attr.title]="
                puedeImportar()
                  ? 'Abrir el panel de importación de lista de asistencia'
                  : 'Su rol no puede importar.'
              "
              (click)="abrirImportacion('asistencia')"
            >
              Abrir panel de importación
            </button>
          </div>
        }

        @case ('matriz') {
          <div class="form-field">
            <label class="form-label campo-obligatorio" [for]="idBase + '-archivo'">
              Matriz del equipo en Excel
            </label>
            <input
              #archivoInput
              class="form-input"
              [id]="idBase + '-archivo'"
              type="file"
              accept=".xlsx,.xls,.csv"
              (change)="alElegirArchivo($event)"
            />
            <span class="form-hint">
              Excel (.xlsx) o CSV. La matriz del equipo se consulta en la vista de matriz de
              conflictividad.
            </span>
            @if (nombreArchivo()) {
              <span class="form-hint">Archivo seleccionado: {{ nombreArchivo() }}</span>
            }
          </div>
          <div class="etl-acciones">
            <button
              type="button"
              class="button-secondary"
              [disabled]="!puedeImportar()"
              [attr.title]="
                puedeImportar()
                  ? 'Abrir el panel de importación de la matriz'
                  : 'Su rol no puede importar.'
              "
              (click)="abrirImportacion('matriz')"
            >
              Abrir panel de importación
            </button>
            <a class="button-secondary" routerLink="/repositorios/matriz-conflictividad">
              Ver matriz de conflictividad
            </a>
          </div>
        }

        @case ('fragmento') {
          <app-etl-banner
            tono="bad"
            titulo="Bloqueado"
            texto="core.documento_fragmento no existe en la base. El troceado con página y offset no se puede ejecutar."
          />
          <div class="form-field">
            <label class="form-label" [for]="idBase + '-documento'">Documento</label>
            <input
              class="form-input"
              [id]="idBase + '-documento'"
              type="text"
              [value]="documento()"
              (input)="alCambiarDocumento($event)"
              placeholder="Código o título del documento"
            />
            <span class="form-hint">Contexto del documento largo que se quiere trocear.</span>
          </div>
          <div class="form-field">
            <label class="form-label campo-obligatorio" [for]="idBase + '-archivo'">
              Documento largo
            </label>
            <input
              #archivoInput
              class="form-input"
              [id]="idBase + '-archivo'"
              type="file"
              accept=".pdf,.doc,.docx,.txt"
              (change)="alElegirArchivo($event)"
            />
            <span class="form-hint">
              El archivo no se envía: falta la tabla core.documento_fragmento y el endpoint de
              fragmentación.
            </span>
            @if (nombreArchivo()) {
              <span class="form-hint">Archivo seleccionado: {{ nombreArchivo() }}</span>
            }
          </div>
        }

        @case ('plantilla') {
          <app-etl-banner
            tono="warn"
            titulo="Catálogo en legacy"
            texto="legacy.dim_redaccion tiene 51 filas; todavía no se cargan en core."
          />
          <div class="form-field">
            <label class="form-label campo-obligatorio" [for]="idBase + '-texto'">
              Plantilla de redacción
            </label>
            <textarea
              class="form-textarea"
              [id]="idBase + '-texto'"
              rows="10"
              [value]="texto()"
              (input)="alEscribir($event)"
              placeholder="Pegue la plantilla de ayuda memoria o relatoría."
            ></textarea>
            <span class="form-hint">
              El catálogo de plantillas se gestiona en Administración.
            </span>
          </div>
        }
      }

      @if (error()) {
        <p class="form-error" role="alert">{{ error() }}</p>
      }

      <div class="etl-acciones">
        <button
          type="button"
          class="button-primary"
          disabled
          title="Falta el endpoint de análisis: no hay motor de extracción conectado."
          (click)="alAnalizar()"
        >
          Analizar
        </button>
        <button type="button" class="button-secondary" (click)="alLimpiar()">Limpiar</button>
      </div>
      <p class="form-hint">
        El botón «Analizar» se habilita cuando exista POST /api/v1/etl/propuestas.
      </p>
    </section>
  `,
  styles: `
    :host {
      display: block;
    }

    .etl-bloque {
      display: flex;
      flex-direction: column;
      gap: 12px;
      padding: 16px 18px 18px;
      border: 1px solid var(--line);
      border-radius: 8px;
      background: var(--paper);
    }

    .etl-bloque-head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }

    .etl-bloque-titulo {
      margin: 0;
      color: var(--ink);
      font: 700 14.5px var(--font-display);
      letter-spacing: -0.15px;
    }

    .etl-tag {
      display: inline-flex;
      align-items: center;
      padding: 2px 8px;
      border: 1px solid var(--line);
      border-radius: 11px;
      background: var(--canvas);
      color: var(--ink-2);
      font-size: 11px;
      font-weight: 600;
      white-space: nowrap;
    }

    .etl-acciones {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }

    .etl-acciones .button-primary:disabled,
    .etl-acciones .button-secondary:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }

    .etl-acciones a.button-secondary {
      text-decoration: none;
    }
  `,
})
export class EtlProcesarFormComponent {
  readonly punto = input.required<PuntoProcesar>();
  readonly contexto = input<ContextoProcesar>({});

  readonly analizar = output<void>();
  readonly limpiar = output<void>();

  private readonly capacidades = inject(CapacidadesService);
  private readonly importacion = inject(ImportacionService);

  /** Prefijo único para los `id`/`for` del formulario (página y modal a la vez). */
  readonly idBase = `etl-procesar-form-${++siguienteId}`;

  readonly texto = linkedSignal<PuntoProcesar, string>({
    source: () => this.punto(),
    computation: () => '',
  });
  readonly archivo = linkedSignal<PuntoProcesar, File | null>({
    source: () => this.punto(),
    computation: () => null,
  });
  readonly nombreArchivo = linkedSignal<PuntoProcesar, string | null>({
    source: () => this.punto(),
    computation: () => null,
  });
  readonly error = linkedSignal<PuntoProcesar, string | null>({
    source: () => this.punto(),
    computation: () => null,
  });
  readonly avisoPlantilla = linkedSignal<PuntoProcesar, string | null>({
    source: () => this.punto(),
    computation: () => null,
  });

  readonly caso = linkedSignal(() => this.contexto().caso ?? '');
  readonly reunion = linkedSignal(() => this.contexto().reunion ?? '');
  readonly documento = linkedSignal(() => this.contexto().documento ?? '');

  readonly etiquetaEntrada = computed(
    () => DESTINOS.find((fila) => fila.clave === this.punto())?.entrada ?? '',
  );

  readonly puedeImportar = computed(() => this.capacidades.puedeEditar());

  private readonly archivoInput = viewChild<ElementRef<HTMLInputElement>>('archivoInput');

  alEscribir(evento: Event): void {
    this.texto.set((evento.target as HTMLTextAreaElement).value);
    this.error.set(null);
    this.avisoPlantilla.set(null);
  }

  alCambiarCaso(evento: Event): void {
    this.caso.set((evento.target as HTMLInputElement).value);
  }

  alCambiarReunion(evento: Event): void {
    this.reunion.set((evento.target as HTMLInputElement).value);
  }

  alCambiarDocumento(evento: Event): void {
    this.documento.set((evento.target as HTMLInputElement).value);
  }

  alElegirArchivo(evento: Event): void {
    const entrada = evento.target as HTMLInputElement;
    const archivo = entrada.files?.[0] ?? null;
    this.error.set(null);

    if (archivo && this.punto() === 'documento' && !esPdf(archivo)) {
      this.error.set('Solo se admite un archivo PDF.');
      this.archivo.set(null);
      this.nombreArchivo.set(null);
      entrada.value = '';
      return;
    }

    if (archivo && this.punto() === 'matriz' && !esPlanilla(archivo)) {
      this.error.set('Se espera un archivo Excel (.xlsx) o CSV.');
      this.archivo.set(null);
      this.nombreArchivo.set(null);
      entrada.value = '';
      return;
    }

    this.archivo.set(archivo);
    this.nombreArchivo.set(archivo?.name ?? null);
  }

  pegarPlantilla(): void {
    const actual = this.texto().trim();
    if (!actual) {
      this.texto.set(PLANTILLA_ALERTA_TEMPRANA);
      this.avisoPlantilla.set(
        'Plantilla de alerta temprana insertada. Complete los campos; el análisis no está conectado.',
      );
      return;
    }

    const datos = parsearPlantillaAlerta(actual);
    if (!datos) {
      this.avisoPlantilla.set('No se reconoció la plantilla de alerta temprana en el texto.');
      return;
    }

    const partes: string[] = [];
    if (datos.titulo) partes.push(`título «${datos.titulo}»`);
    if (datos.situacionActual.length > 0) {
      partes.push(`${datos.situacionActual.length} línea(s) de situación`);
    }
    if (datos.hechos.length > 0) partes.push(`${datos.hechos.length} hecho(s)`);
    if (datos.actores.length > 0) partes.push(`${datos.actores.length} actor(es)`);
    if (datos.demandas.length > 0) partes.push(`${datos.demandas.length} demanda(s)`);
    if (datos.riesgos.length > 0) partes.push(`${datos.riesgos.length} riesgo(s)`);
    if (datos.acciones.length > 0) partes.push(`${datos.acciones.length} acción(es)`);
    this.avisoPlantilla.set(`Plantilla reconocida: ${partes.join(', ') || 'sin secciones'}.`);
  }

  abrirImportacion(tipo: 'asistencia' | 'matriz'): void {
    if (!this.puedeImportar()) return;
    this.importacion.abrir(tipo);
  }

  alAnalizar(): void {
    this.analizar.emit();
  }

  alLimpiar(): void {
    this.texto.set('');
    this.archivo.set(null);
    this.nombreArchivo.set(null);
    this.error.set(null);
    this.avisoPlantilla.set(null);
    const entrada = this.archivoInput()?.nativeElement;
    if (entrada) entrada.value = '';
    this.limpiar.emit();
  }
}
