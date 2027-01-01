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

import { Router, RouterLink } from '@angular/router';

import { urlApi } from '../../core/config/entorno';
import { paramsDePagina, urlConParametros } from '../../core/http/coleccion';
import { consulta } from '../../core/http/consulta';
import { aErrorApi } from '../../core/http/errores';
import {
  distritoPrincipal,
  regionesDeTerritorios,
  territorioDesdeOpcion,
  territoriosDeColumnas,
  type AmbitoGeografico,
  type TerritorioSeleccion,
} from '../../core/territorio/ambito';
import { esRegistro, leer, lista, texto } from '../../dominio/mapeo';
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
import {
  TerritorioBuscadorComponent,
  type OpcionTerritorio,
} from '../../shared/ui/territorio-buscador.component';
import type {
  TipoEntidadVinculo,
  VinculoEntidad,
} from '../../shared/ui/vinculo-entidad.component';
import {
  aOpcionesCompromiso,
  aOpcionesMesa,
  aOpcionesReunion,
} from '../documentos/documento.mapeo';

import {
  etiquetaCriterio as etiquetaDeCriterio,
  type DuplicadoCandidatoFila,
} from './duplicados.mapeo';
import {
  ExtraccionIaComponent,
  type SeccionesCasoAplicadas,
} from './extraccion-ia.component';

/** Cuerpo de `POST /api/v1/cases`. El código lo emite el servidor. */
export type CuerpoCasoAlta = {
  titulo: string;
  regiones: string[];
  subsector?: string;
  riesgo?: string;
  /** Texto libre: qué riesgo se observa hoy en el caso. */
  descripcionRiesgo?: string;
  unidadResponsable?: string;
  resumen?: string;
  fechaInicio?: string;
  /** `core.distritos.id`: distrito principal del catálogo INEI. */
  distritoPrincipalId?: number;
  /** `territorio.lugares.id`: puerto, caleta o desembarcadero, no un distrito. */
  lugarId?: string;
  /** Secciones revisadas del procesador de documento con IA. */
  actoresIa?: { actorId: string; posicion?: string; rol?: string; institucion?: string; cargo?: string }[];
  cronologiaIa?: { descripcion: string; fecha?: string }[];
  demandasIa?: { descripcion: string; tematica?: string }[];
  compromisosIa?: { accion: string; fechaVencimiento?: string; responsable?: string }[];
  /** Vínculos inversos que el contenedor aplica tras crear el caso. */
  vinculos?: {
    mesaCodigo?: string;
    reunionId?: string;
    compromisoId?: string;
  };
};

/** Opción de un catálogo simple (`codigo` = valor que valida la API). */
type OpcionCatalogo = {
  valor: string;
  etiqueta: string;
};

type CatalogosAlta = {
  regiones: OpcionCatalogo[];
  subsectores: OpcionCatalogo[];
  riesgos: OpcionCatalogo[];
  unidades: OpcionCatalogo[];
};

type BorradorCaso = {
  titulo: string;
  regiones: string[];
  subsector: string;
  riesgo: string;
  descripcionRiesgo: string;
  unidadResponsable: string;
  resumen: string;
  fechaInicio: string;
};

type CampoBorrador = Exclude<keyof BorradorCaso, 'regiones'>;

function opcionesDe(catalogo: Record<string, unknown>, clave: string): OpcionCatalogo[] {
  const opciones: OpcionCatalogo[] = [];
  for (const item of lista(catalogo, [clave])) {
    const fila = esRegistro(item) ? item : {};
    const valor = texto(fila, ['codigo', 'valor', 'nombre']);
    const etiqueta = texto(fila, ['etiqueta', 'nombre']) ?? valor;
    if (valor && etiqueta) opciones.push({ valor, etiqueta });
  }
  return opciones;
}

/** `GET /api/v1/catalogs` reducido a los selects del alta. */
export function aCatalogosAlta(bruto: unknown): CatalogosAlta {
  const registro = esRegistro(bruto) ? bruto : {};
  const crudo = leer(registro, ['catalogs', 'catalogos']);
  const catalogo = esRegistro(crudo) ? crudo : {};

  return {
    regiones: opcionesDe(catalogo, 'regiones'),
    subsectores: opcionesDe(catalogo, 'subsectores'),
    riesgos: opcionesDe(catalogo, 'nivelesRiesgo'),
    unidades: opcionesDe(catalogo, 'unidades'),
  };
}

const CATALOGOS_VACIOS: CatalogosAlta = {
  regiones: [],
  subsectores: [],
  riesgos: [],
  unidades: [],
};

/**
 * Panel lateral de alta de un caso.
 *
 * Mismo patrón que `EventoPanelComponent` y `DemandaPanelComponent`: diálogo
 * modal (`role="dialog"`, `aria-modal`), cierre con Escape o con el fondo, foco
 * encerrado con Tab y devuelto al disparador al cerrar. No conoce HTTP: valida
 * el borrador y emite el cuerpo; el contenedor decide el `POST`.
 *
 * El código del caso y el alcance no son campos: el primero lo emite el
 * servidor y el segundo se deriva de las regiones.
 */
@Component({
  selector: 'app-caso-panel',
  imports: [
    RouterLink,
    ModalPanelComponent,
    AmbitoGeograficoComponent,
    TerritorioBuscadorComponent,
    ExtraccionIaComponent,
    SeccionVinculosComponent,
    BuscadorEntidadComponent,
  ],
  templateUrl: './caso-panel.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: contents;
    }

    .caso-vinculos {
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin-bottom: 12px;
    }

    .caso-vinculos-buscador {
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

    .caso-formulario {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    /* Rótulos del modal en mayúsculas (ajuste del 22 nov). */
    .form-label {
      text-transform: uppercase;
    }

    /*
     * Campos del alta sin recuadro: sólo rótulo tenue y valor, separados por
     * espacio del flujo del formulario. Los colores salen de variables de tema
     * para no romper el modo noche.
     */
    .form-campo {
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 0;
    }

    .form-campo > span {
      color: var(--muted);
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.05em;
      text-transform: uppercase;
    }

    /*
     * Descripción del riesgo y nivel en la misma fila: el texto ocupa el ancho
     * disponible y el nivel queda a su derecha, como pide el diseño.
     */
    .fila-riesgo {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 190px;
      gap: 12px;
      align-items: start;
    }

    @media (max-width: 640px) {
      .fila-riesgo {
        grid-template-columns: minmax(0, 1fr);
      }
    }

    .caso-formulario .form-input,
    .caso-formulario .form-select,
    .caso-formulario .form-textarea {
      border: 0;
      border-radius: 0;
      background: transparent;
      padding-left: 0;
      padding-right: 0;
      color: var(--ink);
    }



    /* Aviso de duplicados: se lee antes de confirmar, no después. */
    .duplicados-aviso {
      margin: 0 0 12px;
      padding: 11px 12px;
      border: 1px solid #e8d3a3;
      border-radius: 7px;
      background: var(--amber-pale);
    }

    .duplicados-aviso h3 {
      margin: 0 0 3px;
      color: #7a5a16;
      font: 700 14px var(--font-display);
    }

    .duplicados-lista {
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin: 10px 0 0;
      padding: 0;
      list-style: none;
    }

    .duplicado-item {
      padding: 8px 9px;
      border: 1px solid #e6e0cd;
      border-radius: 6px;
      background: var(--paper);
    }

    .duplicado-item.descartado {
      border-style: dashed;
      background: rgba(100, 116, 135, 0.05);
    }

    .duplicado-cabecera {
      display: flex;
      align-items: baseline;
      gap: 7px;
    }

    .duplicado-titulo {
      color: #22303f;
      font-size: 13.5px;
      line-height: 1.35;
    }

    .duplicado-meta {
      margin: 3px 0 0;
      color: #647487;
      font-size: 12.5px;
    }

    .duplicado-criterios {
      display: flex;
      flex-wrap: wrap;
      gap: 5px;
      margin: 6px 0 0;
    }

    .duplicado-chip {
      padding: 1px 7px;
      border: 1px solid #e8d3a3;
      border-radius: 10px;
      background: var(--paper);
      color: #7a5a16;
      font-size: 11.5px;
      font-weight: 600;
    }

    .duplicado-item .button-secondary {
      margin-top: 7px;
    }

    .caso-ia-bloque {
      margin: 0 0 12px;
      padding: 10px 12px;
      border: 1px solid var(--line, #dce4ea);
      border-radius: 8px;
      background: var(--canvas, #f7f9fb);
    }

    .caso-ia-cabecera {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      justify-content: space-between;
      gap: 8px;
    }

    .caso-ia-cabecera h3 {
      margin: 0 0 2px;
      font-size: 13px;
      color: var(--ink, #17283a);
    }

    .caso-ia-resumen {
      margin-top: 8px;
      font-size: 12.5px;
      color: var(--ink-2, #33475b);
    }
  `,
})
export class CasoPanelComponent {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly destruccion = inject(DestroyRef);

  readonly guardando = input(false);
  readonly errorGuardado = input<string | null>(null);
  /** Variante del alta pedida por el launcher (`?modo=minimo|prioridad`). */
  readonly modo = input<'minimo' | 'prioridad' | null>(null);
  /** Título con el que se abre el alta desde el buscador «buscar o crear». */
  readonly tituloInicial = input('');

  readonly esMinimo = computed(() => this.modo() === 'minimo');
  readonly tituloPanel = computed(() => {
    switch (this.modo()) {
      case 'minimo':
        return 'Alta de caso mínimo';
      case 'prioridad':
        return 'Alta de caso priorizado';
      default:
        return 'Alta de caso';
    }
  });

  /**
   * Posibles duplicados del título/distrito en curso. El contenedor los pide
   * antes de confirmar; el panel sólo los muestra y permite descartarlos.
   */
  readonly duplicados = input<readonly DuplicadoCandidatoFila[]>([]);
  readonly verificando = input(false);
  /** Códigos de los candidatos ya marcados como «no es duplicado». */
  readonly descartes = input<readonly string[]>([]);
  readonly errorDuplicados = input<string | null>(null);

  readonly cerrar = output<void>();
  readonly guardar = output<CuerpoCasoAlta>();
  /** Pide registrar que el candidato (por código) no es un duplicado. */
  readonly descartar = output<string>();

  readonly borrador = signal<BorradorCaso>({
    titulo: '',
    regiones: [],
    subsector: '',
    riesgo: '',
    descripcionRiesgo: '',
    unidadResponsable: '',
    resumen: '',
    fechaInicio: '',
  });
  readonly mensajeLocal = signal<string | null>(null);

  /** Vínculos inversos del caso: mesa, reunión y compromiso. */
  readonly mesaVinculada = signal<VinculoEntidad | null>(null);
  readonly reunionVinculada = signal<VinculoEntidad | null>(null);
  readonly compromisoVinculado = signal<VinculoEntidad | null>(null);
  readonly vinculos = computed<readonly ItemVinculoSeccion[]>(() => [
    { tipo: 'mesa', vinculo: this.mesaVinculada() },
    { tipo: 'reunion', vinculo: this.reunionVinculada() },
    { tipo: 'compromiso', vinculo: this.compromisoVinculado() },
  ]);
  readonly hayVinculos = computed(
    () =>
      this.mesaVinculada() !== null ||
      this.reunionVinculada() !== null ||
      this.compromisoVinculado() !== null,
  );

  readonly buscadorVinculo = signal<TipoEntidadVinculo | null>(null);
  readonly resultadosVinculo = signal<readonly OpcionEntidadVinculo[]>([]);
  readonly buscandoVinculo = signal(false);
  readonly errorVinculo = signal<string | null>(null);
  private timerVinculo: ReturnType<typeof setTimeout> | null = null;
  private turnoVinculo = 0;

  /** Procesador de documento con IA (aplica secciones al borrador). */
  readonly panelIaAbierto = signal(false);
  readonly propuestasIa = signal<SeccionesCasoAplicadas | null>(null);

  abrirProcesadorIa(): void {
    this.panelIaAbierto.set(true);
  }

  cerrarProcesadorIa(): void {
    this.panelIaAbierto.set(false);
  }

  /** Aplica sólo las secciones revisadas por el usuario al borrador del alta. */
  aplicarSeccionesIa(secciones: SeccionesCasoAplicadas): void {
    this.propuestasIa.set(secciones);
    this.borrador.update((actual) => {
      const siguiente = { ...actual };
      if (secciones.documento) {
        const titulo = secciones.documento.titulo?.trim();
        if (titulo) siguiente.titulo = titulo;
        if (secciones.documento.fecha) siguiente.fechaInicio = secciones.documento.fecha;
      }
      if (secciones.riesgo) {
        if (secciones.riesgo.resumen) siguiente.resumen = secciones.riesgo.resumen;
        const descripcion = secciones.riesgo.descripcionRiesgo ?? secciones.riesgo.resumen;
        if (descripcion) siguiente.descripcionRiesgo = descripcion;
        if (secciones.riesgo.nivel) siguiente.riesgo = secciones.riesgo.nivel;
      }
      return siguiente;
    });
    this.mensajeLocal.set(null);
  }

  /**
   * Territorios del ámbito geográfico. Sin territorios = Nacional; la API exige
   * al menos una región y deriva el alcance de ellas, así que «Nacional» se
   * representa enviando todo el catálogo de regiones (ver `guardarCambios`).
   */
  readonly territorios = signal<TerritorioSeleccion[]>([]);

  /** Cobertura nacional derivada: ningún territorio seleccionado. */
  readonly nacional = computed(() => this.territorios().length === 0);

  /**
   * Territorios iniciales para `app-ambito-geografico`: los ya elegidos o, si
   * aún no hay, los sintetizados desde las regiones del borrador y la ubicación
   * principal (distrito).
   */
  readonly territoriosIniciales = computed<TerritorioSeleccion[]>(() => {
    const actuales = this.territorios();
    if (actuales.length > 0) return actuales;

    const sintetizados: TerritorioSeleccion[] = [];
    for (const region of this.borrador().regiones) {
      sintetizados.push(...territoriosDeColumnas({ region }));
    }
    const opcion = this.territorio();
    const distrito = opcion?.tipo === 'distrito' ? territorioDesdeOpcion(opcion) : null;
    if (
      distrito &&
      !sintetizados.some((t) => t.nivel === 'distrito' && t.id === distrito.id)
    ) {
      sintetizados.push(distrito);
    }
    return sintetizados;
  });

  /**
   * Ubicación elegida: distrito del INEI o lugar operativo. Se guarda aparte
   * del borrador de texto porque son dos tipos distintos y el payload los
   * envía a columnas distintas (`distrito_principal_id` vs `core.caso_lugares`).
   */
  readonly territorio = signal<OpcionTerritorio | null>(null);

  private readonly catalogoRecurso = consulta<CatalogosAlta>({
    fuente: () => urlApi('/v1/catalogs'),
    esquema: aCatalogosAlta,
  });

  private readonly catalogos = computed(() => this.catalogoRecurso.valor() ?? CATALOGOS_VACIOS);

  readonly regiones = computed(() => this.catalogos().regiones);
  readonly subsectores = computed(() => this.catalogos().subsectores);
  readonly riesgos = computed(() => this.catalogos().riesgos);
  readonly unidades = computed(() => this.catalogos().unidades);
  readonly cargandoCatalogos = computed(() => this.catalogoRecurso.estado() === 'cargando');

  constructor() {
    this.destruccion.onDestroy(() => {
      if (this.timerVinculo) clearTimeout(this.timerVinculo);
    });

    effect(() => {
      const inicial = this.tituloInicial().trim();
      if (!inicial) return;
      this.borrador.update((actual) =>
        actual.titulo ? actual : { ...actual, titulo: inicial },
      );
    });
  }

  campo(clave: CampoBorrador, evento: Event): void {
    const objetivo = evento.target as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
    const valor = objetivo.value;
    this.borrador.update((actual) => ({ ...actual, [clave]: valor }));
    this.mensajeLocal.set(null);
  }

  /** Cambia el ámbito geográfico y sincroniza las regiones del borrador. */
  alCambiarAmbito(ambito: AmbitoGeografico): void {
    this.territorios.set([...ambito.territorios]);
    this.borrador.update((actual) => ({
      ...actual,
      regiones: regionesDeTerritorios(ambito.territorios),
    }));
    this.mensajeLocal.set(null);
  }

  /**
   * Texto del botón de envío. Con el aviso a la vista, el segundo envío confirma
   * el registro («Registrar igualmente»): nunca se envía dos veces sin avisar.
   */
  readonly textoEnviar = computed(() => {
    if (this.guardando()) return 'Registrando…';
    if (this.verificando()) return 'Verificando duplicados…';
    return this.duplicados().length > 0 ? 'Registrar igualmente' : 'Registrar caso';
  });

  etiquetaCriterio(criterio: DuplicadoCandidatoFila['coincidencias'][number]): string {
    return etiquetaDeCriterio(criterio);
  }

  estaDescartado(candidato: DuplicadoCandidatoFila): boolean {
    return this.descartes().includes(candidato.codigo);
  }

  alEnviarFormulario(evento: Event): void {
    evento.preventDefault();
    this.guardarCambios();
  }

  guardarCambios(): void {
    if (this.guardando() || this.verificando()) return;

    const borrador = this.borrador();
    const titulo = borrador.titulo.trim();
    if (!titulo) {
      this.mensajeLocal.set('El título del caso es obligatorio.');
      return;
    }

    if (
      this.territorios().length > 0 &&
      regionesDeTerritorios(this.territorios()).length === 0
    ) {
      this.mensajeLocal.set('Seleccione al menos una región o territorio.');
      return;
    }

    // El código no se pide ni se valida: lo emite `core.siguiente_codigo_caso`.
    // Los opcionales vacíos se omiten para que el servidor aplique su valor por
    // defecto en vez de recibir una cadena vacía (que rechazaría con 422).
    //
    // «Nacional» no se envía como tal: el alcance es derivado y la API rechaza
    // cualquier `alcance`/`alcanceId` (422 ALCANCE_DERIVADO) además de exigir
    // regiones. La única vía para que `core.alcance_caso` devuelva «Nacional»
    // es enviar regiones que cubran más de un alcance, así que se envía todo el
    // catálogo de regiones. Requiere confirmación de producto: el caso queda
    // vinculado a las 25 regiones.
    const regiones = this.nacional()
      ? this.regiones().map((region) => region.valor)
      : regionesDeTerritorios(this.territorios());
    const cuerpo: CuerpoCasoAlta = {
      titulo,
      regiones,
    };
    if (borrador.subsector) cuerpo.subsector = borrador.subsector;
    if (borrador.riesgo) cuerpo.riesgo = borrador.riesgo;
    if (borrador.descripcionRiesgo.trim()) {
      cuerpo.descripcionRiesgo = borrador.descripcionRiesgo.trim();
    }
    if (borrador.unidadResponsable) cuerpo.unidadResponsable = borrador.unidadResponsable;
    if (borrador.resumen.trim()) cuerpo.resumen = borrador.resumen.trim();
    if (borrador.fechaInicio) cuerpo.fechaInicio = borrador.fechaInicio;

    const territorio = this.territorio();
    if (territorio?.tipo === 'distrito') {
      cuerpo.distritoPrincipalId = territorio.id;
    } else {
      const distrito = distritoPrincipal(this.territorios());
      if (distrito) cuerpo.distritoPrincipalId = distrito.id;
    }
    if (territorio?.tipo === 'lugar') cuerpo.lugarId = territorio.id;

    const aplicadas = this.propuestasIa();
    if (aplicadas) {
      const actores = aplicadas.actores
        .filter((actor) => Boolean(actor.actorId))
        .map((actor) => ({
          actorId: actor.actorId as string,
          posicion: actor.posicion,
          ...(actor.rol ? { rol: actor.rol } : {}),
          ...(actor.organizacion ? { institucion: actor.organizacion } : {}),
          ...(actor.cargo ? { cargo: actor.cargo } : {}),
        }));
      if (actores.length > 0) cuerpo.actoresIa = actores;
      if (aplicadas.cronologia.length > 0) {
        cuerpo.cronologiaIa = aplicadas.cronologia.map((hecho) => ({
          descripcion: hecho.descripcion,
          ...(hecho.fecha ? { fecha: hecho.fecha } : {}),
        }));
      }
      if (aplicadas.demandas.length > 0) {
        cuerpo.demandasIa = aplicadas.demandas.map((demanda) => ({
          descripcion: demanda.descripcion,
          ...(demanda.tematica ? { tematica: demanda.tematica } : {}),
        }));
      }
      if (aplicadas.compromisos.length > 0) {
        cuerpo.compromisosIa = aplicadas.compromisos.map((compromiso) => ({
          accion: compromiso.accion,
          ...(compromiso.fechaVencimiento
            ? { fechaVencimiento: compromiso.fechaVencimiento }
            : {}),
          ...(compromiso.responsable ? { responsable: compromiso.responsable } : {}),
        }));
      }
    }

    const vinculos: NonNullable<CuerpoCasoAlta['vinculos']> = {};
    const mesa = this.mesaVinculada();
    if (mesa?.codigo) vinculos.mesaCodigo = mesa.codigo;
    const reunion = this.reunionVinculada();
    if (reunion?.id) vinculos.reunionId = reunion.id;
    const compromiso = this.compromisoVinculado();
    if (compromiso?.id) vinculos.compromisoId = compromiso.id;
    if (Object.keys(vinculos).length > 0) cuerpo.vinculos = vinculos;

    this.mensajeLocal.set(null);
    this.guardar.emit(cuerpo);
  }

  /* ------------------------------ Vínculos ------------------------------ */

  etiquetaBuscador(tipo: TipoEntidadVinculo): string {
    if (tipo === 'mesa') return 'Buscar mesa de diálogo';
    if (tipo === 'reunion') return 'Buscar reunión';
    return 'Buscar compromiso';
  }

  placeholderBuscador(tipo: TipoEntidadVinculo): string {
    if (tipo === 'mesa') return 'Buscar mesa por código o título…';
    if (tipo === 'reunion') return 'Buscar reunión por código o título…';
    return 'Buscar compromiso por código o acción…';
  }

  alVincular(tipo: TipoEntidadVinculo): void {
    if (tipo !== 'mesa' && tipo !== 'reunion' && tipo !== 'compromiso') return;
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
    const ruta =
      tipo === 'mesa'
        ? '/v1/mesas'
        : tipo === 'reunion'
          ? '/v1/reuniones'
          : '/v1/commitments';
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
            tipo === 'mesa'
              ? aOpcionesMesa(bruto)
              : tipo === 'reunion'
                ? aOpcionesReunion(bruto)
                : aOpcionesCompromiso(bruto),
          );
        },
        error: (fallo: unknown) => {
          if (turno !== this.turnoVinculo) return;
          this.buscandoVinculo.set(false);
          this.resultadosVinculo.set([]);
          this.errorVinculo.set(
            aErrorApi(
              fallo,
              tipo === 'mesa'
                ? 'No se pudieron buscar mesas.'
                : tipo === 'reunion'
                  ? 'No se pudieron buscar reuniones.'
                  : 'No se pudieron buscar compromisos.',
            ).message,
          );
        },
      });
  }

  elegirVinculo(opcion: OpcionEntidadVinculo): void {
    const tipo = this.buscadorVinculo();
    if (!tipo) return;
    const vinculo: VinculoEntidad = {
      tipo,
      id: opcion.id,
      codigo: opcion.codigo ?? null,
      titulo: opcion.titulo ?? null,
    };
    if (tipo === 'mesa') this.mesaVinculada.set(vinculo);
    else if (tipo === 'reunion') this.reunionVinculada.set(vinculo);
    else if (tipo === 'compromiso') this.compromisoVinculado.set(vinculo);
    this.cerrarBuscadorVinculo();
  }

  alQuitarVinculo(item: ItemVinculoSeccion): void {
    if (item.tipo === 'mesa') this.mesaVinculada.set(null);
    else if (item.tipo === 'reunion') this.reunionVinculada.set(null);
    else if (item.tipo === 'compromiso') this.compromisoVinculado.set(null);
  }

  alAbrirVinculo(item: ItemVinculoSeccion): void {
    if (item.tipo === 'mesa') {
      void this.router.navigate(['/repositorios/mesas']);
    } else if (item.tipo === 'reunion') {
      const id = item.vinculo?.id;
      if (id) {
        void this.router.navigate(['/repositorios/reuniones'], {
          queryParams: { abrir: id },
        });
      }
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


  /**
   * Elegir la ubicación principal agrega su distrito (o su región, si es un
   * lugar) al ámbito si no estaba: un caso no debería quedar con un distrito de
   * una región que no figura entre las regiones del expediente.
   */
  alElegirTerritorio(opcion: OpcionTerritorio | null): void {
    this.territorio.set(opcion);
    this.mensajeLocal.set(null);
    if (!opcion) return;

    const agregado: TerritorioSeleccion | null =
      opcion.tipo === 'distrito'
        ? territorioDesdeOpcion(opcion)
        : opcion.region.trim()
          ? { nivel: 'region', id: 0, nombre: opcion.region.trim() }
          : null;
    if (!agregado) return;

    const actuales = this.territorios();
    const yaEsta = actuales.some((t) =>
      agregado.nivel === 'region'
        ? t.nivel === 'region' && t.nombre.toLowerCase() === agregado.nombre.toLowerCase()
        : t.nivel === agregado.nivel && t.id === agregado.id,
    );
    const siguientes = yaEsta ? actuales : [...actuales, agregado];
    this.territorios.set(siguientes);
    this.borrador.update((actual) => ({
      ...actual,
      regiones: regionesDeTerritorios(siguientes),
    }));
  }

}
