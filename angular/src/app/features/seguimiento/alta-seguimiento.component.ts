import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import { urlApi } from '../../core/config/entorno';
import {
  FEATURE_FLAGS_BACKEND,
  FEATURE_FLAGS_COMPROMISOS,
  FeatureFlagsService,
} from '../../core/feature-flags/feature-flags.service';
import {
  normalizarColeccion,
  urlConParametros,
} from '../../core/http/coleccion';
import { consulta } from '../../core/http/consulta';
import { aErrorApi } from '../../core/http/errores';
import { ModalPanelComponent } from '../../shared/ui/modal-panel.component';
import {
  aCatalogosCompromiso,
  type CatalogosCompromiso,
} from '../compromisos/compromiso.mapeo';
import { aMesa, type Mesa } from '../mesas/mesa.mapeo';
import { CampoCadenciaComponent } from './campos/campo-cadencia.component';
import { CampoClasificacionComponent } from './campos/campo-clasificacion.component';
import { CampoDescripcionesComponent } from './campos/campo-descripciones.component';
import { CampoEstadoSeguimientoComponent } from './campos/campo-estado-seguimiento.component';
import { CampoFuenteComponent } from './campos/campo-fuente.component';
import { CampoPercepcionComponent } from './campos/campo-percepcion.component';
import { CausaRaizComponent, type CausaRaizValor } from './causa-raiz.component';
import { IaAltaComponent, type CamposIaAlta } from './ia-alta.component';
import { ClimaSocialSelectorComponent } from './clima-social-selector.component';
import { ExpectativaConfianzaComponent } from './expectativa-confianza.component';
import { MadurezProbatoriaComponent } from './madurez-probatoria.component';
import {
  RequerimientoOaipcsComponent,
  type RequerimientoOaipcsValor,
} from './requerimiento-oaipcs.component';
import { RespaldoDirectivoComponent } from './respaldo-directivo.component';
import {
  ResultadoIntangibleComponent,
  type ResultadoIntangibleValor,
} from './resultado-intangible.component';
import {
  climaSocialDe,
  estadoSeguimientoDe,
  expectativaConfianzaDe,
  fuenteTipoDe,
  madurezProbatoriaDe,
  percepcionActoresDe,
  respaldoDirectivoDe,
  riesgoRecurrenciaDe,
  type ClimaSocial,
  type EstadoSeguimiento,
  type ExpectativaConfianza,
  type FuenteTipo,
  type MadurezProbatoria,
  type PercepcionActores,
  type RespaldoDirectivo,
  type RiesgoRecurrencia,
} from './seguimiento.mapeo';
import { SeguimientoService, type CuerpoAltaCompromiso } from './seguimiento.service';

/**
 * Alta rápida de acciones sensibles y compromisos multisectoriales.
 *
 * Reutiliza `POST /api/v1/commitments` (que soporta las tres clases) con los
 * campos propios de cada clase: unidad y cadencia en días para acciones
 * sensibles; mesa/espacio y cadencia en meses para multisectoriales.
 */
@Component({
  selector: 'app-alta-seguimiento',
  imports: [
    ModalPanelComponent,
    CampoCadenciaComponent,
    CampoClasificacionComponent,
    CampoDescripcionesComponent,
    CampoEstadoSeguimientoComponent,
    CampoFuenteComponent,
    CampoPercepcionComponent,
    CausaRaizComponent,
    IaAltaComponent,
    ClimaSocialSelectorComponent,
    ExpectativaConfianzaComponent,
    MadurezProbatoriaComponent,
    RequerimientoOaipcsComponent,
    RespaldoDirectivoComponent,
    ResultadoIntangibleComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-modal-panel
      codigo="Nuevo registro"
      [titulo]="clase() === 'accion_sensible' ? 'Nueva acción sensible' : 'Nuevo compromiso multisectorial'"
      etiquetaCerrar="Cerrar el formulario de alta"
      [bloqueado]="guardando()"
      (cerrar)="cerrar()"
    >
          @if (error(); as mensaje) {
            <p class="form-error" role="alert">{{ mensaje }}</p>
          }

          @if (extIaAlta()) {
            <details class="panel-plegable">
              <summary>Extraer con IA</summary>
              <app-ia-alta
                [clase]="clase()"
                [soloLectura]="false"
                [puedeGenerar]="true"
                [puedeAplicar]="true"
                (aplicado)="aplicarIaAlta($event)"
                (notaAgregada)="agregarNotaIa($event)"
                (campoMapeado)="mapearCampoIa($event)"
              />
            </details>
          }

          <section class="detail-section form-alta">
            <div class="panel-bloque">
              <h4>Datos del compromiso</h4>
              <div class="form-grid">
                <app-campo-descripciones
                  [accion]="accion()"
                  [titulo]="titulo()"
                  [descripcionInicial]="descripcionInicial()"
                  [descripcionActual]="descripcionActual()"
                  [soloLectura]="false"
                  [idPrefijo]="'alta-seg'"
                  [mostrarAutoDescripcion]="extDescripcionIa()"
                  [puedeGenerarIa]="true"
                  (accionCambio)="accion.set($event)"
                  (tituloCambio)="titulo.set($event)"
                  (descripcionInicialCambio)="descripcionInicial.set($event)"
                  (descripcionActualCambio)="descripcionActual.set($event)"
                  (descripcionGenerada)="descripcionInicial.set($event)"
                />
              </div>
            </div>

            <div class="panel-bloque">
              <h4>Clasificación y seguimiento</h4>
              <div class="form-grid">
                @if (clase() === 'multisectorial') {
                  <div class="form-field form-campo">
                    <label class="form-label" for="alta-seg-mesa">Mesa / espacio de diálogo</label>
                    <select
                      id="alta-seg-mesa"
                      class="form-select"
                      [value]="mesaId()"
                      (change)="mesaId.set(valorDe($event))"
                    >
                      <option value="" [selected]="!mesaId()">Seleccione una mesa</option>
                      @for (mesa of mesas(); track mesa.id) {
                        <option [value]="mesa.id" [selected]="mesa.id === mesaId()">
                          {{ mesa.codigo }} · {{ mesa.titulo }}
                        </option>
                      }
                    </select>
                  </div>
                }

                <app-campo-clasificacion
                  [tipo]="tipo()"
                  [unidad]="unidad()"
                  [unidades]="unidades()"
                  [soloLectura]="false"
                  [idPrefijo]="'alta-seg'"
                  [unidadObligatoria]="clase() === 'accion_sensible'"
                  [mostrarTipo]="false"
                  [mostrarUnidad]="true"
                  (unidadCambio)="unidad.set($event)"
                />

                <app-campo-estado-seguimiento
                  [valor]="estadoSeguimiento()"
                  [soloLectura]="false"
                  [idPrefijo]="'alta-seg'"
                  (valorCambio)="estadoSeguimiento.set($event)"
                />

                <app-campo-clasificacion
                  [tipo]="tipo()"
                  [unidad]="unidad()"
                  [soloLectura]="false"
                  [idPrefijo]="'alta-seg'"
                  [mostrarTipo]="true"
                  [mostrarUnidad]="false"
                  (tipoCambio)="tipo.set($event)"
                />

                @if (clase() === 'accion_sensible') {
                  <app-campo-cadencia
                    [campo]="'cadenciaDias'"
                    [valor]="cadenciaDias()"
                    [soloLectura]="false"
                    [idPrefijo]="'alta-seg'"
                    (valorCambio)="cadenciaDias.set($event)"
                  />
                  <app-madurez-probatoria
                    class="form-campo-ancho"
                    [valor]="madurezProbatoria()"
                    [id]="'alta-seg-madurez'"
                    (valorCambio)="madurezProbatoria.set($event)"
                  />
                } @else {
                  <app-campo-cadencia
                    [campo]="'cadenciaMeses'"
                    [valor]="cadenciaMeses()"
                    [soloLectura]="false"
                    [idPrefijo]="'alta-seg'"
                    (valorCambio)="cadenciaMeses.set($event)"
                  />
                }

                <app-clima-social-selector
                  class="form-campo-ancho"
                  [valor]="climaSocial()"
                  [nota]="climaSocialNota()"
                  [id]="'alta-seg-clima'"
                  (valorCambio)="climaSocial.set($event)"
                  (notaCambio)="climaSocialNota.set($event)"
                />
              </div>
            </div>

            @if (extFlujoInterno()) {
              <details class="panel-plegable">
                <summary>Extensiones internas OAIPCS</summary>
                <p class="form-hint">
                  Capa interna de seguimiento: respaldo directivo, requerimiento, causa raíz,
                  resultados intangibles, percepción y expectativa.
                </p>
                <div class="form-grid">
                  <app-respaldo-directivo
                    class="form-campo-ancho"
                    [valor]="respaldoDirectivo()"
                    [soloLectura]="false"
                    [id]="'alta-seg-respaldo'"
                    (valorCambio)="respaldoDirectivo.set($event)"
                  />

                  <app-requerimiento-oaipcs
                    class="form-campo-ancho"
                    [oficio]="requerimientoOficio()"
                    [fecha]="requerimientoFecha()"
                    [destinatario]="requerimientoDestinatario()"
                    [soloLectura]="false"
                    [id]="'alta-seg-requerimiento'"
                    (cambio)="alCambiarRequerimiento($event)"
                  />

                  <app-causa-raiz
                    class="form-campo-ancho"
                    [causaRaiz]="causaRaiz()"
                    [medidaPreventiva]="medidaPreventiva()"
                    [riesgoRecurrencia]="riesgoRecurrencia()"
                    [proximaRevisionRecurrencia]="proximaRevisionRecurrencia()"
                    [soloLectura]="false"
                    [id]="'alta-seg-causa'"
                    (cambio)="alCambiarCausaRaiz($event)"
                  />

                  <app-resultado-intangible
                    class="form-campo-ancho"
                    [resultadosIntangibles]="resultadosIntangibles()"
                    [evidenciaRecepcionSocial]="evidenciaRecepcionSocial()"
                    [soloLectura]="false"
                    [id]="'alta-seg-intangible'"
                    (cambio)="alCambiarIntangible($event)"
                  />

                  @if (extPercepcion()) {
                    <app-expectativa-confianza
                      class="form-campo-ancho"
                      [valor]="expectativaConfianza()"
                      [soloLectura]="false"
                      [id]="'alta-seg-expectativa'"
                      (valorCambio)="expectativaConfianza.set($event)"
                    />

                    <app-campo-percepcion
                      [percepcion]="percepcionActores()"
                      [legitimidad]="legitimidadTerritorial()"
                      [nota]="percepcionActoresNota()"
                      [soloLectura]="false"
                      [idPrefijo]="'alta-seg'"
                      (percepcionCambio)="percepcionActores.set($event)"
                      (legitimidadCambio)="legitimidadTerritorial.set($event)"
                      (notaCambio)="percepcionActoresNota.set($event)"
                    />
                  }
                </div>
              </details>
            }

            <div class="panel-bloque">
              <h4>Fuente</h4>
              <div class="form-grid">
                <app-campo-fuente
                  [fuenteTipo]="fuenteTipo()"
                  [fuenteActualizacion]="fuenteActualizacion()"
                  [documentoFuenteId]="documentoFuenteId()"
                  [soloLectura]="false"
                  [idPrefijo]="'alta-seg'"
                  [politica]="null"
                  [fuenteFaltante]="false"
                  [modo]="'interno'"
                  (fuenteTipoCambio)="fuenteTipo.set($event)"
                  (fuenteCambio)="fuenteActualizacion.set($event)"
                  (documentoCambio)="documentoFuenteId.set($event)"
                />
              </div>
            </div>
          </section>

      <button modal-pie type="button" class="button-secondary" (click)="cerrar()">
        Cancelar
      </button>
      <button
        modal-pie
        type="button"
        class="button-primary"
        [disabled]="guardando() || !accion().trim()"
        (click)="guardar()"
      >
        {{ guardando() ? 'Guardando…' : 'Registrar' }}
      </button>
    </app-modal-panel>
  `,
  styles: `
    :host {
      display: block;
    }
    .drawer-body {
      flex: 1;
      min-height: 0;
    }
    .form-campo {
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 0;
    }
  `,
})
export class AltaSeguimientoComponent {
  private readonly servicio = inject(SeguimientoService);
  private readonly flags = inject(FeatureFlagsService);

  readonly clase = input.required<'accion_sensible' | 'multisectorial'>();
  /** Propuesta de extracción masiva (PDF) para prellenar el alta. */
  readonly borradorIa = input<{
    extraccionId: string;
    compromiso: Record<string, unknown>;
  } | null>(null);
  /** Acción/título con el que se abre el alta desde el buscador «buscar o crear». */
  readonly accionInicial = input('');
  readonly cerrado = output<void>();
  readonly creado = output<void>();



  readonly extFlujoInterno = computed(() =>
    this.flags.activo(FEATURE_FLAGS_COMPROMISOS.flujoInterno),
  );
  readonly extPercepcion = computed(() =>
    this.flags.activo(FEATURE_FLAGS_BACKEND.percepcionActores),
  );
  readonly extDescripcionIa = computed(() =>
    this.flags.activo(FEATURE_FLAGS_BACKEND.descripcionInicialIa),
  );
  readonly extIaAlta = computed(() =>
    this.flags.activo(FEATURE_FLAGS_BACKEND.iaChat),
  );

  readonly accion = signal('');
  readonly titulo = signal('');
  readonly descripcionInicial = signal('');
  readonly descripcionActual = signal('');
  readonly mesaId = signal('');
  readonly unidad = signal('');
  readonly estadoSeguimiento = signal<EstadoSeguimiento>('sin_informacion');
  readonly tipo = signal<string>('Actividad');
  readonly cadenciaMeses = signal<number | null>(null);
  readonly cadenciaDias = signal<number | null>(null);
  readonly madurezProbatoria = signal<MadurezProbatoria | null>('verbal');
  readonly climaSocial = signal<ClimaSocial | null>(null);
  readonly climaSocialNota = signal('');
  readonly fuenteTipo = signal<FuenteTipo | ''>('');
  readonly fuenteActualizacion = signal('');
  readonly documentoFuenteId = signal('');
  readonly respaldoDirectivo = signal<RespaldoDirectivo>('ninguno');
  readonly requerimientoOficio = signal('');
  readonly requerimientoFecha = signal('');
  readonly requerimientoDestinatario = signal('');
  readonly causaRaiz = signal('');
  readonly medidaPreventiva = signal('');
  readonly riesgoRecurrencia = signal<RiesgoRecurrencia | null>(null);
  readonly proximaRevisionRecurrencia = signal('');
  readonly resultadosIntangibles = signal('');
  readonly evidenciaRecepcionSocial = signal('');
  readonly expectativaConfianza = signal<ExpectativaConfianza | null>(null);
  readonly percepcionActores = signal<PercepcionActores | null>(null);
  readonly percepcionActoresNota = signal('');
  readonly legitimidadTerritorial = signal('');
  readonly guardando = signal(false);
  readonly error = signal<string | null>(null);
  readonly iaExtraccionId = signal<string | null>(null);
  readonly iaCamposAprobados = signal<readonly string[]>([]);

  private readonly catalogoRecurso = consulta<CatalogosCompromiso>({
    fuente: () => urlApi('/v1/catalogs'),
    esquema: aCatalogosCompromiso,
  });

  readonly unidades = computed(() => this.catalogoRecurso.valor()?.unidades ?? []);

  private readonly mesasRecurso = consulta<Mesa[]>({
    fuente: () =>
      this.clase() === 'multisectorial'
        ? urlConParametros(urlApi('/v1/mesas'), { tamano: 100 })
        : null,
    esquema: (bruto) => normalizarColeccion<unknown>(bruto).elementos.map(aMesa),
  });

  readonly mesas = computed(() => this.mesasRecurso.valor() ?? []);

  private ultimoBorradorIa = '';
  private unidadIaPendiente = '';
  private mesaIaPendiente = '';

  constructor() {
    void this.flags.cargar();

    effect(() => {
      const inicial = this.accionInicial().trim();
      if (!inicial) return;
      if (!this.accion()) this.accion.set(inicial);
    });

    effect(() => {
      const borrador = this.borradorIa();
      if (!borrador) return;
      if (this.ultimoBorradorIa === borrador.extraccionId) return;
      this.ultimoBorradorIa = borrador.extraccionId;
      const c = borrador.compromiso;
      const texto = (clave: string): string => {
        const valor = c[clave];
        return typeof valor === 'string' ? valor.trim() : '';
      };
      const numero = (clave: string): number | null => {
        const valor = c[clave];
        if (typeof valor === 'number' && Number.isFinite(valor)) {
          return Math.trunc(valor);
        }
        if (typeof valor === 'string' && valor.trim() !== '') {
          const n = Number(valor.trim());
          return Number.isFinite(n) ? Math.trunc(n) : null;
        }
        return null;
      };
      if (texto('accion_compromiso')) this.accion.set(texto('accion_compromiso'));
      if (texto('titulo')) this.titulo.set(texto('titulo'));
      if (texto('descripcion_inicial')) {
        this.descripcionInicial.set(texto('descripcion_inicial'));
      }
      if (texto('tipo_compromiso')) this.tipo.set(texto('tipo_compromiso'));
      const meses = numero('cadencia_meses');
      if (meses !== null && meses > 0) this.cadenciaMeses.set(meses);
      const dias = numero('cadencia_dias');
      if (dias !== null && dias > 0) this.cadenciaDias.set(dias);
      if (texto('madurez_probatoria')) {
        const madurez = madurezProbatoriaDe(texto('madurez_probatoria'));
        if (madurez) this.madurezProbatoria.set(madurez);
      }
      if (texto('clima_social')) {
        const clima = climaSocialDe(texto('clima_social'));
        if (clima) this.climaSocial.set(clima);
      }
      if (texto('clima_social_nota')) this.climaSocialNota.set(texto('clima_social_nota'));
      if (texto('fuente_tipo')) {
        const fuente = fuenteTipoDe(texto('fuente_tipo'));
        if (fuente) this.fuenteTipo.set(fuente);
      }
      if (texto('fuente_actualizacion')) {
        this.fuenteActualizacion.set(texto('fuente_actualizacion'));
      }
      if (texto('estado_seguimiento')) {
        const estado = estadoSeguimientoDe(texto('estado_seguimiento'));
        if (estado) this.estadoSeguimiento.set(estado);
      }
      if (texto('respaldo_directivo')) {
        const respaldo = respaldoDirectivoDe(texto('respaldo_directivo'));
        if (respaldo) this.respaldoDirectivo.set(respaldo);
      }
      if (texto('riesgo_recurrencia')) {
        const riesgo = riesgoRecurrenciaDe(texto('riesgo_recurrencia'));
        if (riesgo) this.riesgoRecurrencia.set(riesgo);
      }
      if (texto('expectativa_confianza')) {
        const expectativa = expectativaConfianzaDe(texto('expectativa_confianza'));
        if (expectativa) this.expectativaConfianza.set(expectativa);
      }
      if (texto('causa_raiz')) this.causaRaiz.set(texto('causa_raiz'));
      if (texto('medida_preventiva')) this.medidaPreventiva.set(texto('medida_preventiva'));
      if (texto('resultados_intangibles')) {
        this.resultadosIntangibles.set(texto('resultados_intangibles'));
      }
      if (texto('evidencia_recepcion_social')) {
        this.evidenciaRecepcionSocial.set(texto('evidencia_recepcion_social'));
      }
      if (texto('requerimiento_oficio')) this.requerimientoOficio.set(texto('requerimiento_oficio'));
      if (texto('requerimiento_fecha')) this.requerimientoFecha.set(texto('requerimiento_fecha'));
      if (texto('requerimiento_destinatario')) {
        this.requerimientoDestinatario.set(texto('requerimiento_destinatario'));
      }
      if (texto('proxima_revision_recurrencia')) {
        this.proximaRevisionRecurrencia.set(texto('proxima_revision_recurrencia'));
      }
      if (texto('percepcion_actores_nota')) {
        this.percepcionActoresNota.set(texto('percepcion_actores_nota'));
      }
      if (texto('legitimidad_territorial')) {
        this.legitimidadTerritorial.set(texto('legitimidad_territorial'));
      }
      if (texto('unidad_responsable_texto')) {
        this.unidadIaPendiente = texto('unidad_responsable_texto');
        const buscado = texto('unidad_responsable_texto').toLowerCase();
        const unidad = this.unidades().find(
          (opcion) =>
            opcion.valor.toLowerCase() === buscado ||
            opcion.etiqueta.toLowerCase() === buscado ||
            opcion.etiqueta.toLowerCase().includes(buscado),
        );
        if (unidad) {
          this.unidad.set(unidad.valor);
          this.unidadIaPendiente = '';
        }
      }
      if (texto('mesa_texto')) {
        this.mesaIaPendiente = texto('mesa_texto');
        const buscado = texto('mesa_texto').toLowerCase();
        const mesa = this.mesas().find(
          (opcion) =>
            opcion.codigo.toLowerCase() === buscado ||
            opcion.titulo.toLowerCase() === buscado ||
            opcion.titulo.toLowerCase().includes(buscado) ||
            buscado.includes(opcion.codigo.toLowerCase()),
        );
        if (mesa) {
          this.mesaId.set(mesa.id);
          this.mesaIaPendiente = '';
        }
      }
      this.iaExtraccionId.set(borrador.extraccionId);
    });

    // Resuelve unidad/mesa pendientes cuando los catálogos terminan de cargar.
    effect(() => {
      const unidadPendiente = this.unidadIaPendiente;
      if (unidadPendiente) {
        const unidades = this.unidades();
        if (unidades.length > 0) {
          const buscado = unidadPendiente.toLowerCase();
          const unidad = unidades.find(
            (opcion) =>
              opcion.valor.toLowerCase() === buscado ||
              opcion.etiqueta.toLowerCase() === buscado ||
              opcion.etiqueta.toLowerCase().includes(buscado),
          );
          if (unidad) {
            this.unidadIaPendiente = '';
            if (!this.unidad()) this.unidad.set(unidad.valor);
          }
        }
      }
      const mesaPendiente = this.mesaIaPendiente;
      if (mesaPendiente) {
        const mesas = this.mesas();
        if (mesas.length > 0) {
          const buscado = mesaPendiente.toLowerCase();
          const mesa = mesas.find(
            (opcion) =>
              opcion.codigo.toLowerCase() === buscado ||
              opcion.titulo.toLowerCase() === buscado ||
              opcion.titulo.toLowerCase().includes(buscado) ||
              buscado.includes(opcion.codigo.toLowerCase()),
          );
          if (mesa) {
            this.mesaIaPendiente = '';
            if (!this.mesaId()) this.mesaId.set(mesa.id);
          }
        }
      }
    });
  }

  alCambiarRequerimiento(valor: RequerimientoOaipcsValor): void {
    this.requerimientoOficio.set(valor.requerimientoOficio);
    this.requerimientoFecha.set(valor.requerimientoFecha ?? '');
    this.requerimientoDestinatario.set(valor.requerimientoDestinatario);
  }

  alCambiarCausaRaiz(valor: CausaRaizValor): void {
    this.causaRaiz.set(valor.causaRaiz);
    this.medidaPreventiva.set(valor.medidaPreventiva);
    this.riesgoRecurrencia.set(valor.riesgoRecurrencia);
    this.proximaRevisionRecurrencia.set(valor.proximaRevisionRecurrencia ?? '');
  }

  alCambiarIntangible(valor: ResultadoIntangibleValor): void {
    this.resultadosIntangibles.set(valor.resultadosIntangibles);
    this.evidenciaRecepcionSocial.set(valor.evidenciaRecepcionSocial);
  }

  aplicarIaAlta(evento: CamposIaAlta): void {
    const valores = evento.valores;
    if (valores['accion']) this.accion.set(valores['accion']);
    if (valores['titulo']) this.titulo.set(valores['titulo']);
    if (valores['descripcionInicial']) {
      this.descripcionInicial.set(valores['descripcionInicial']);
    }
    if (valores['descripcionActual']) {
      this.descripcionActual.set(valores['descripcionActual']);
    }
    if (valores['estadoSeguimiento']) {
      const estado = estadoSeguimientoDe(valores['estadoSeguimiento']);
      if (estado) this.estadoSeguimiento.set(estado);
    }
    if (valores['fuenteTipo']) {
      const tipo = fuenteTipoDe(valores['fuenteTipo']);
      if (tipo) this.fuenteTipo.set(tipo);
    }
    if (valores['fuenteActualizacion']) {
      this.fuenteActualizacion.set(valores['fuenteActualizacion']);
    }
    if (valores['climaSocial']) {
      const clima = climaSocialDe(valores['climaSocial']);
      if (clima) this.climaSocial.set(clima);
    }
    if (valores['climaSocialNota']) {
      this.climaSocialNota.set(valores['climaSocialNota']);
    }
    if (valores['madurezProbatoria']) {
      const madurez = madurezProbatoriaDe(valores['madurezProbatoria']);
      if (madurez) this.madurezProbatoria.set(madurez);
    }
    if (valores['cadenciaMeses']) {
      const meses = Number(valores['cadenciaMeses']);
      if (Number.isFinite(meses)) this.cadenciaMeses.set(Math.trunc(meses));
    }
    if (valores['cadenciaDias']) {
      const dias = Number(valores['cadenciaDias']);
      if (Number.isFinite(dias)) this.cadenciaDias.set(Math.trunc(dias));
    }
    if (valores['unidad']) {
      const buscado = valores['unidad'].trim().toLowerCase();
      const unidad = this.unidades().find(
        (opcion) =>
          opcion.valor.toLowerCase() === buscado ||
          opcion.etiqueta.toLowerCase() === buscado ||
          opcion.etiqueta.toLowerCase().includes(buscado),
      );
      if (unidad) this.unidad.set(unidad.valor);
    }
    if (valores['mesa']) {
      const buscado = valores['mesa'].trim().toLowerCase();
      const mesa = this.mesas().find(
        (opcion) =>
          opcion.codigo.toLowerCase() === buscado ||
          opcion.titulo.toLowerCase() === buscado ||
          opcion.titulo.toLowerCase().includes(buscado) ||
          buscado.includes(opcion.codigo.toLowerCase()),
      );
      if (mesa) this.mesaId.set(mesa.id);
    }
    if (valores['tipo']) this.tipo.set(valores['tipo']);
    if (valores['respaldoDirectivo']) {
      const respaldo = respaldoDirectivoDe(valores['respaldoDirectivo']);
      if (respaldo) this.respaldoDirectivo.set(respaldo);
    }
    if (valores['requerimientoOficio']) {
      this.requerimientoOficio.set(valores['requerimientoOficio']);
    }
    if (valores['requerimientoFecha']) {
      this.requerimientoFecha.set(valores['requerimientoFecha']);
    }
    if (valores['requerimientoDestinatario']) {
      this.requerimientoDestinatario.set(valores['requerimientoDestinatario']);
    }
    if (valores['causaRaiz']) this.causaRaiz.set(valores['causaRaiz']);
    if (valores['medidaPreventiva']) {
      this.medidaPreventiva.set(valores['medidaPreventiva']);
    }
    if (valores['riesgoRecurrencia']) {
      const riesgo = riesgoRecurrenciaDe(valores['riesgoRecurrencia']);
      if (riesgo) this.riesgoRecurrencia.set(riesgo);
    }
    if (valores['proximaRevisionRecurrencia']) {
      this.proximaRevisionRecurrencia.set(valores['proximaRevisionRecurrencia']);
    }
    if (valores['resultadosIntangibles']) {
      this.resultadosIntangibles.set(valores['resultadosIntangibles']);
    }
    if (valores['evidenciaRecepcionSocial']) {
      this.evidenciaRecepcionSocial.set(valores['evidenciaRecepcionSocial']);
    }
    if (valores['expectativaConfianza']) {
      const expectativa = expectativaConfianzaDe(valores['expectativaConfianza']);
      if (expectativa) this.expectativaConfianza.set(expectativa);
    }
    if (valores['percepcionActores']) {
      const percepcion = percepcionActoresDe(valores['percepcionActores']);
      if (percepcion) this.percepcionActores.set(percepcion);
    }
    if (valores['legitimidadTerritorial']) {
      this.legitimidadTerritorial.set(valores['legitimidadTerritorial']);
    }
    if (valores['percepcionActoresNota']) {
      this.percepcionActoresNota.set(valores['percepcionActoresNota']);
    }
    this.iaExtraccionId.set(evento.extraccionId);
    this.iaCamposAprobados.set(evento.camposAprobados);
  }

  agregarNotaIa(texto: string): void {
    const nota = texto.trim();
    if (!nota) return;
    this.descripcionInicial.update((actual) =>
      [actual, nota].filter((parte) => parte.trim().length > 0).join('\n'),
    );
  }

  mapearCampoIa(evento: { campo: string; texto: string }): void {
    const texto = evento.texto.trim();
    if (!texto) return;
    switch (evento.campo) {
      case 'accion_compromiso':
        this.accion.set(texto);
        return;
      case 'titulo':
        this.titulo.set(texto);
        return;
      case 'descripcion_inicial':
        this.descripcionInicial.set(texto);
        return;
      case 'tipo_compromiso':
        this.tipo.set(texto);
        return;
      case 'cadencia_meses': {
        const meses = Number(texto);
        if (Number.isFinite(meses)) this.cadenciaMeses.set(Math.trunc(meses));
        else this.agregarNotaIa(texto);
        return;
      }
      case 'cadencia_dias': {
        const dias = Number(texto);
        if (Number.isFinite(dias)) this.cadenciaDias.set(Math.trunc(dias));
        else this.agregarNotaIa(texto);
        return;
      }
      case 'unidad_responsable_texto': {
        const buscado = texto.toLowerCase();
        const unidad = this.unidades().find(
          (opcion) =>
            opcion.valor.toLowerCase() === buscado ||
            opcion.etiqueta.toLowerCase() === buscado ||
            opcion.etiqueta.toLowerCase().includes(buscado),
        );
        if (unidad) this.unidad.set(unidad.valor);
        else this.agregarNotaIa(texto);
        return;
      }
      case 'mesa_texto': {
        const buscado = texto.toLowerCase();
        const mesa = this.mesas().find(
          (opcion) =>
            opcion.codigo.toLowerCase() === buscado ||
            opcion.titulo.toLowerCase() === buscado ||
            opcion.titulo.toLowerCase().includes(buscado) ||
            buscado.includes(opcion.codigo.toLowerCase()),
        );
        if (mesa) this.mesaId.set(mesa.id);
        else this.agregarNotaIa(texto);
        return;
      }
      case 'clima_social': {
        const clima = climaSocialDe(texto);
        if (clima) this.climaSocial.set(clima);
        else this.agregarNotaIa(texto);
        return;
      }
      case 'madurez_probatoria': {
        const madurez = madurezProbatoriaDe(texto);
        if (madurez) this.madurezProbatoria.set(madurez);
        else this.agregarNotaIa(texto);
        return;
      }
      case 'fuente_tipo': {
        const fuente = fuenteTipoDe(texto);
        if (fuente) this.fuenteTipo.set(fuente);
        else this.agregarNotaIa(texto);
        return;
      }
      case 'fuente_actualizacion':
        this.fuenteActualizacion.set(texto);
        return;
      case 'estado_seguimiento': {
        const estado = estadoSeguimientoDe(texto);
        if (estado) this.estadoSeguimiento.set(estado);
        else this.agregarNotaIa(texto);
        return;
      }
      case 'respaldo_directivo': {
        const respaldo = respaldoDirectivoDe(texto);
        if (respaldo) this.respaldoDirectivo.set(respaldo);
        else this.agregarNotaIa(texto);
        return;
      }
      case 'riesgo_recurrencia': {
        const riesgo = riesgoRecurrenciaDe(texto);
        if (riesgo) this.riesgoRecurrencia.set(riesgo);
        else this.agregarNotaIa(texto);
        return;
      }
      case 'expectativa_confianza': {
        const expectativa = expectativaConfianzaDe(texto);
        if (expectativa) this.expectativaConfianza.set(expectativa);
        else this.agregarNotaIa(texto);
        return;
      }
      case 'percepcion_actores': {
        const percepcion = percepcionActoresDe(texto);
        if (percepcion) this.percepcionActores.set(percepcion);
        else this.agregarNotaIa(texto);
        return;
      }
      case 'legitimidad_territorial':
        this.legitimidadTerritorial.set(texto);
        return;
      case 'causa_raiz':
        this.causaRaiz.set(texto);
        return;
      case 'medida_preventiva':
        this.medidaPreventiva.set(texto);
        return;
      case 'resultados_intangibles':
        this.resultadosIntangibles.set(texto);
        return;
      case 'evidencia_recepcion_social':
        this.evidenciaRecepcionSocial.set(texto);
        return;
      case 'requerimiento_oficio':
        this.requerimientoOficio.set(texto);
        return;
      case 'requerimiento_fecha':
        this.requerimientoFecha.set(texto);
        return;
      case 'requerimiento_destinatario':
        this.requerimientoDestinatario.set(texto);
        return;
      case 'proxima_revision_recurrencia':
        this.proximaRevisionRecurrencia.set(texto);
        return;
      case 'percepcion_actores_nota':
        this.percepcionActoresNota.set(texto);
        return;
      default:
        this.agregarNotaIa(texto);
    }
  }

  valorDe(evento: Event): string {
    return (evento.target as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement).value;
  }

  cerrar(): void {
    this.cerrado.emit();
  }

  async guardar(): Promise<void> {
    if (this.guardando()) return;
    const accion = this.accion().trim();
    if (!accion) {
      this.error.set('La acción o compromiso es obligatorio.');
      return;
    }
    if (this.clase() === 'accion_sensible' && !this.unidad().trim()) {
      this.error.set('Seleccione la unidad responsable.');
      return;
    }
    if (this.clase() === 'multisectorial' && !this.mesaId().trim()) {
      this.error.set('Seleccione la mesa o espacio de diálogo.');
      return;
    }

    const cuerpo: CuerpoAltaCompromiso = {
      clase: this.clase(),
      accion,
      estadoSeguimiento: this.estadoSeguimiento(),
      tipo: this.tipo(),
    };
    if (this.titulo().trim()) cuerpo.titulo = this.titulo().trim();
    if (this.descripcionInicial().trim()) {
      cuerpo.descripcionInicial = this.descripcionInicial().trim();
    }
    if (this.descripcionActual().trim()) {
      cuerpo.descripcionActual = this.descripcionActual().trim();
    }
    if (this.unidad().trim()) cuerpo.unidad = this.unidad().trim();
    if (this.clase() === 'multisectorial') {
      cuerpo.mesaId = this.mesaId().trim();
    }
    if (this.clase() === 'accion_sensible') {
      cuerpo.cadenciaDias = this.cadenciaDias();
      cuerpo.madurezProbatoria = this.madurezProbatoria() ?? 'verbal';
    } else {
      cuerpo.cadenciaMeses = this.cadenciaMeses();
    }
    if (this.climaSocial()) cuerpo.climaSocial = this.climaSocial()!;
    if (this.climaSocialNota().trim()) {
      cuerpo.climaSocialNota = this.climaSocialNota().trim();
    }
    if (this.fuenteTipo()) cuerpo.fuenteTipo = this.fuenteTipo();
    if (this.fuenteActualizacion().trim()) {
      cuerpo.fuenteActualizacion = this.fuenteActualizacion().trim();
    }
    if (this.documentoFuenteId().trim()) {
      cuerpo.documentoFuenteId = this.documentoFuenteId().trim();
    }
    if (this.iaExtraccionId()) {
      cuerpo.iaExtraccionId = this.iaExtraccionId()!;
      if (this.iaCamposAprobados().length > 0) {
        cuerpo.iaCamposAprobados = [...this.iaCamposAprobados()];
      }
    }
    if (this.extFlujoInterno()) {
      cuerpo.respaldoDirectivo = this.respaldoDirectivo();
      if (this.requerimientoOficio().trim()) {
        cuerpo.requerimientoOficio = this.requerimientoOficio().trim();
      }
      if (this.requerimientoFecha().trim()) {
        cuerpo.requerimientoFecha = this.requerimientoFecha().trim();
      }
      if (this.requerimientoDestinatario().trim()) {
        cuerpo.requerimientoDestinatario = this.requerimientoDestinatario().trim();
      }
      if (this.causaRaiz().trim()) cuerpo.causaRaiz = this.causaRaiz().trim();
      if (this.medidaPreventiva().trim()) {
        cuerpo.medidaPreventiva = this.medidaPreventiva().trim();
      }
      if (this.riesgoRecurrencia()) cuerpo.riesgoRecurrencia = this.riesgoRecurrencia()!;
      if (this.proximaRevisionRecurrencia().trim()) {
        cuerpo.proximaRevisionRecurrencia = this.proximaRevisionRecurrencia().trim();
      }
      if (this.resultadosIntangibles().trim()) {
        cuerpo.resultadosIntangibles = this.resultadosIntangibles().trim();
      }
      if (this.evidenciaRecepcionSocial().trim()) {
        cuerpo.evidenciaRecepcionSocial = this.evidenciaRecepcionSocial().trim();
      }
      if (this.extPercepcion()) {
        if (this.expectativaConfianza()) {
          cuerpo.expectativaConfianza = this.expectativaConfianza()!;
        }
        if (this.percepcionActores()) cuerpo.percepcionActores = this.percepcionActores()!;
        if (this.percepcionActoresNota().trim()) {
          cuerpo.percepcionActoresNota = this.percepcionActoresNota().trim();
        }
        if (this.legitimidadTerritorial().trim()) {
          cuerpo.legitimidadTerritorial = this.legitimidadTerritorial().trim();
        }
      }
    }

    this.guardando.set(true);
    this.error.set(null);
    try {
      await this.servicio.crearCompromiso(cuerpo);
      this.creado.emit();
    } catch (fallo) {
      this.error.set(aErrorApi(fallo, 'No se pudo crear el compromiso.').message);
    } finally {
      this.guardando.set(false);
    }
  }
}
