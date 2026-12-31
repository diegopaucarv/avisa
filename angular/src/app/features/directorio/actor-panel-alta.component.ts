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
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';

import { urlApi } from '../../core/config/entorno';
import { normalizarColeccion, urlConParametros } from '../../core/http/coleccion';
import { consulta } from '../../core/http/consulta';
import { aErrorApi } from '../../core/http/errores';
import type { OpcionEntidadVinculo } from '../../shared/ui/buscador-entidad.component';
import { IconoComponent } from '../../shared/ui/icono.component';
import { ModalPanelComponent } from '../../shared/ui/modal-panel.component';
import { rutaCrearEntidad } from '../../shared/ui/entidad-emojis';
import {
  SeccionVinculosComponent,
  type ItemVinculoSeccion,
} from '../../shared/ui/seccion-vinculos.component';
import {
  TerritorioBuscadorComponent,
  type OpcionTerritorio,
} from '../../shared/ui/territorio-buscador.component';
import {
  type TipoEntidadVinculo,
  type VinculoEntidad,
} from '../../shared/ui/vinculo-entidad.component';
import { mejorMatch, type MatchNombre } from './match-nombre';
import {
  aActorDirectorio,
  aCatalogosDirectorio,
  errorDeCorreo,
  errorDeDni,
  errorDeExpedienteOspa,
  errorDeRuc,
  errorDeTelefono,
  NIVELES_IDENTIFICACION,
  TIPOS_ACTOR,
  TIPO_ACTOR_PUBLICO,
  type ActorDirectorio,
  type CatalogosDirectorio,
} from './directorio.mapeo';

/** `persona` u `organizacion`; determina los bloques del formulario. */
export type NaturalezaAlta = 'persona' | 'organizacion';

const NIVELES_GOBIERNO = [
  '',
  'Nacional',
  'Regional',
  'Local',
  'Empresa',
  'Sociedad Civil',
] as const;

/** Base legal presente en las filas ya migradas; no hay consentimientos registrados. */
const BASE_LEGAL = 'LEGADO_AVISA_2026';

const MOTIVO_DUPLICADOS = 5;

/**
 * Alta de actor (persona u organización).
 *
 * Copia la estructura de `directorio-crud.html` → `openAlta()` y de los cuatro
 * bloques de `actores_editar_actor_modo_oscuro_2.html`: naturaleza y nombre
 * obligatorios, identificación opcional (DNI de 8 dígitos, RUC de 11), membresía
 * OSPA opcional para personas, bloque OSPA para organizaciones y contacto
 * opcional (PII). «Aviso de duplicados» compara el nombre contra el directorio
 * mientras se escribe, como el mockup.
 *
 * No conoce reglas de servidor: valida la forma y envía `POST /v1/actors`; la
 * API revalida todo (incluida la autoridad PII de la sesión).
 */
@Component({
  selector: 'app-actor-panel-alta',
  imports: [
    IconoComponent,
    ModalPanelComponent,
    SeccionVinculosComponent,
    TerritorioBuscadorComponent,
  ],
  templateUrl: './actor-panel-alta.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: contents;
    }

    .alta-bloque {
      margin: 0 0 18px;
      padding-bottom: 14px;
      border-bottom: 1px solid #eef2f6;
    }

    .alta-bloque:last-child {
      border-bottom: 0;
    }

    .alta-bloque h3 {
      display: flex;
      align-items: center;
      gap: 8px;
      margin: 0 0 10px;
      color: #465a6c;
      font: 700 11px/1.3 var(--font-display);
      letter-spacing: 0.6px;
      text-transform: uppercase;
    }

    .alta-bloque h3 .num {
      display: inline-grid;
      place-items: center;
      min-width: 20px;
      height: 20px;
      border-radius: 5px;
      background: var(--blue-pale);
      color: #2455a2;
      font-size: 12px;
    }

    .alta-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px 16px;
    }

    .alta-grid label,
    .alta-campo {
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 0;
      color: #33475b;
      font-size: 12.5px;
      font-weight: 600;
    }

    .ancho {
      grid-column: 1 / -1;
    }

    .alta-grid input:not([type='radio']):not([type='checkbox']),
    .alta-grid select {
      height: 36px;
      padding: 0 10px;
      border: 1px solid #dbe3ea;
      border-radius: 8px;
      background: var(--canvas);
      color: #1c2a38;
      font: 400 13.5px/1 var(--font-body, inherit);
      box-sizing: border-box;
    }

    .alta-grid input:focus-visible,
    .alta-grid select:focus-visible {
      outline: 2px solid #2455a2;
      outline-offset: 1px;
    }

    .alta-radios {
      display: flex;
      flex-wrap: wrap;
      gap: 8px 18px;
      margin-top: 4px;
    }

    .alta-radios label {
      display: inline-flex;
      flex-direction: row;
      align-items: center;
      gap: 6px;
      font-weight: 500;
    }

    .alta-check {
      flex-direction: row !important;
      align-items: center;
      gap: 6px !important;
      font-weight: 500 !important;
    }

    .alta-pista {
      color: #8a98a5;
      font-size: 11.5px;
      font-weight: 400;
      line-height: 1.45;
    }

    .alta-dup {
      margin-top: 12px;
      padding: 10px 12px;
      border: 1px solid #e6e0cf;
      border-radius: 8px;
      background: #fdfaf1;
    }

    .alta-dup h4 {
      margin: 0 0 4px;
      color: #7d6a35;
      font: 700 12px/1.3 var(--font-display);
    }

    .alta-dup p,
    .alta-dup li {
      margin: 0;
      color: #7d6a35;
      font-size: 12px;
      line-height: 1.5;
    }

    .alta-dup ul {
      margin: 6px 0 0;
      padding: 0;
      list-style: none;
    }

    .alta-error {
      margin: 4px 0 0;
      padding: 9px 11px;
      border: 1px solid #f0d9d5;
      border-radius: 7px;
      background: var(--red-pale);
      color: #a3402f;
      font-size: 13px;
      line-height: 1.5;
    }

    .alta-vinculos {
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin: 0 0 18px;
    }

    .alta-buscador-vinculo {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 10px 12px;
      border: 1px solid var(--line, #e2e8ee);
      border-radius: 10px;
      background: var(--paper, #fff);
    }

    .alta-buscador-vinculo-acciones {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
    }

    .org-buscador {
      display: flex;
      align-items: flex-end;
      gap: 8px;
    }

    .org-buscador-campo {
      display: flex;
      flex: 1;
      flex-direction: column;
      gap: 4px;
      min-width: 0;
      color: #33475b;
      font-size: 12.5px;
      font-weight: 600;
    }

    .org-buscador-campo input {
      height: 36px;
      padding: 0 10px;
      border: 1px solid #dbe3ea;
      border-radius: 8px;
      background: var(--canvas);
      color: #1c2a38;
      font: 400 13.5px/1 var(--font-body, inherit);
      box-sizing: border-box;
    }

    .org-buscador-campo input:focus-visible {
      outline: 2px solid #2455a2;
      outline-offset: 1px;
    }

    .org-match {
      display: inline-grid;
      place-items: center;
      width: 24px;
      height: 24px;
      flex: none;
      margin-bottom: 6px;
      border-radius: 50%;
      font-size: 12px;
      font-weight: 700;
    }

    .org-match--total {
      background: #e6f4ea;
      color: #1e7e34;
    }

    .org-match--parcial {
      background: #fff4e5;
      color: #b26a00;
    }

    .org-match--ninguno {
      background: #fdecea;
      color: #c0392b;
    }

    .org-match--buscando {
      background: var(--blue-pale);
      color: var(--blue);
    }

    .org-resultados {
      display: flex;
      flex-direction: column;
      gap: 4px;
      max-height: 200px;
      overflow-y: auto;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .org-opcion {
      display: flex;
      flex-direction: column;
      gap: 2px;
      width: 100%;
      padding: 7px 9px;
      border: 1px solid #e8edf1;
      border-radius: 7px;
      background: var(--paper);
      text-align: left;
      font: inherit;
      cursor: pointer;
    }

    .org-opcion:hover {
      border-color: #1f5597;
    }

    .org-nombre {
      color: #17283a;
      font-size: 13px;
      font-weight: 600;
    }

    .org-meta {
      color: #8b97a1;
      font-size: 11.5px;
    }

    .org-crear-btn {
      align-self: flex-start;
      padding: 4px 8px;
      font-size: 12px;
    }

    .org-alta-inline {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 10px;
      border: 1px dashed #c9d6e2;
      border-radius: 8px;
      background: var(--canvas);
    }

    .org-alta-titulo {
      margin: 0;
      color: #33475b;
      font-size: 12px;
      font-weight: 700;
    }

    .org-alta-inline label {
      display: flex;
      flex-direction: column;
      gap: 4px;
      color: #33475b;
      font-size: 12.5px;
      font-weight: 600;
    }

    .org-alta-inline input,
    .org-alta-inline select {
      height: 36px;
      padding: 0 10px;
      border: 1px solid #dbe3ea;
      border-radius: 8px;
      background: var(--paper);
      color: #1c2a38;
      font: 400 13.5px/1 var(--font-body, inherit);
      box-sizing: border-box;
    }

    .org-alta-inline-acciones {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
    }

    @media (max-width: 640px) {
      .alta-grid {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class ActorPanelAltaComponent {
  /** Naturaleza con la que se abre (`Nueva organización` la fuerza). */
  readonly naturalezaInicial = input<NaturalezaAlta>('persona');
  /** Variante compacta: sólo datos clave (naturaleza, nombre, tipo, organización, cargo y contacto). */
  readonly compacto = input(false);

  /**
   * Tipo de actor preseleccionado. El menú «Nuevo → Institución» la usa para
   * abrir la ficha como organización pública sin que el usuario tenga que
   * buscarlo en el catálogo.
   */
  readonly tipoInicial = input('');

  /** Nivel de gobierno preseleccionado; sólo tiene sentido con `tipoInicial`. */
  readonly nivelGobiernoInicial = input('');
  /**
   /** Región del caso en curso, si el contenedor la conoce. Acota las
   * sugerencias de coincidencia, precarga la región editable y dispara el
   * aviso de región divergente.
   */
  readonly regionCaso = input('');
  /** Nombre con el que se abre el alta (p. ej. la fila de la lista de asistencia). */
  readonly nombreInicial = input('');
  /** Cargo con el que se abre el alta (p. ej. la fila de la lista de asistencia). */
  readonly cargoInicial = input('');

  readonly cerrar = output<void>();
  readonly creado = output<ActorDirectorio>();

  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly destruccion = inject(DestroyRef);

  readonly naturaleza = signal<NaturalezaAlta>('persona');
  readonly nivelIdentificacion = signal('IDENTIFICADO_DNI');
  readonly nombre = signal('');
  readonly abreviatura = signal('');
  readonly cargo = signal('');
  readonly nivelGobierno = signal('');
  readonly region = signal('');
  readonly distritoId = signal<number | null>(null);
  readonly distritoNombre = signal('');
  readonly provincia = signal('');
  readonly tipo = signal('');
  readonly funcion = signal('');
  readonly posicionamiento = signal('');
  readonly dni = signal('');
  readonly ruc = signal('');
  readonly telefono = signal('');
  readonly correo = signal('');
  readonly expedienteOspa = signal('');
  readonly estadoOspa = signal('');
  readonly vigenciaDesde = signal('');
  readonly vigenciaHasta = signal('');
  readonly organizacionUid = signal('');
  readonly membresiaCargo = signal('');
  readonly membresiaDesde = signal('');
  readonly priorizado = signal(false);
  readonly porCompletar = signal(false);

  readonly enviando = signal(false);
  readonly error = signal<string | null>(null);

  /** Coincidencias del nombre contra el directorio (aviso de duplicados). */
  readonly duplicados = signal<ActorDirectorio[]>([]);
  readonly buscandoDuplicados = signal(false);
  private temporizadorDuplicados?: ReturnType<typeof setTimeout>;

  /** Aviso transitorio (4 s) cuando la región difiere de la del caso. */
  readonly avisoRegion = signal<string | null>(null);
  private temporizadorRegion?: ReturnType<typeof setTimeout>;

  readonly esOrganizacion = computed(() => this.naturaleza() === 'organizacion');

  /**
   * Rótulo de la cabecera. «Institución» es la palabra de la interfaz para una
   * organización con tipo «Actor público» (ver `TIPOS_ACTOR`): no es otra
   * naturaleza ni otra ficha.
   */
  readonly tituloAlta = computed(() => {
    if (!this.esOrganizacion()) return 'Nuevo actor';
    return this.tipo() === TIPO_ACTOR_PUBLICO ? 'Nueva institución' : 'Nueva organización';
  });

  readonly subtituloAlta = computed(() =>
    this.compacto()
      ? 'Datos clave del actor: naturaleza, nombre, tipo, organización, cargo y contacto.'
      : 'Alta con o sin documento, membresía OSPA opcional y contacto opcional. El aviso de duplicados compara el nombre contra el directorio mientras escribe.',
  );

  readonly nivelesGobierno = NIVELES_GOBIERNO;
  readonly tiposActor = TIPOS_ACTOR;
  readonly nivelesIdentificacion = NIVELES_IDENTIFICACION;

  private readonly catalogos = consulta<CatalogosDirectorio>({
    fuente: () => urlApi('/v1/catalogs'),
    esquema: aCatalogosDirectorio,
  });

  readonly regiones = computed(() => this.catalogos.valor()?.regiones ?? []);
  readonly funciones = computed(() => this.catalogos.valor()?.funcionesActor ?? []);
  readonly perfiles = computed(() => this.catalogos.valor()?.perfilesActor ?? []);

  /** Organizaciones disponibles para la membresía OSPA de una persona. */
  private readonly organizaciones = consulta<ActorDirectorio[]>({
    fuente: () =>
      urlConParametros(urlApi('/v1/actors'), {
        naturaleza: 'organizacion',
        sort: 'name',
        tamano: '100',
        pagina: '1',
      }),
    esquema: (bruto) => normalizarColeccion<unknown>(bruto).elementos.map(aActorDirectorio),
  });

  /** Organizaciones creadas en línea desde el vínculo (aún no están en el catálogo). */
  private readonly organizacionesCreadas = signal<readonly ActorDirectorio[]>([]);

  readonly opcionesOrganizacion = computed(() => {
    const vistos = new Set<string>();
    const lista: ActorDirectorio[] = [];
    for (const org of [...this.organizacionesCreadas(), ...(this.organizaciones.valor() ?? [])]) {
      if (vistos.has(org.id)) continue;
      vistos.add(org.id);
      lista.push(org);
    }
    return lista;
  });

  readonly cargandoOrganizaciones = computed(() => this.organizaciones.estado() === 'cargando');
  readonly errorOrganizaciones = computed(() => this.organizaciones.error()?.message ?? null);

  /** Búsqueda de organizaciones del vínculo (patrón de actores: debounce + similitud). */
  readonly busquedaOrganizacion = signal('');
  readonly vinculoBuscando = signal<TipoEntidadVinculo | null>(null);
  readonly matchOrganizacion = signal<MatchNombre<ActorDirectorio> | null>(null);
  readonly sugerenciasOrganizacion = signal<readonly ActorDirectorio[]>([]);
  readonly errorOrganizacion = signal<string | null>(null);
  private readonly organizacionElegida = signal<ActorDirectorio | null>(null);
  private temporizadorOrganizacion?: ReturnType<typeof setTimeout>;
  private turnoOrganizacion = 0;

  /** Alta rápida de organización desde el buscador de vínculo. */
  readonly altaOrganizacionInline = signal(false);
  readonly nombreNuevaOrganizacion = signal('');
  readonly tipoNuevaOrganizacion = signal('Actor social');
  readonly creandoOrganizacion = signal(false);
  readonly errorNuevaOrganizacion = signal<string | null>(null);

  readonly resultadosOrganizacion = computed<OpcionEntidadVinculo[]>(() => {
    const termino = this.busquedaOrganizacion().trim();
    const fuente = termino ? this.sugerenciasOrganizacion() : this.opcionesOrganizacion();
    return fuente.map((org) => ({
      id: org.id,
      codigo: org.abreviatura,
      titulo: org.nombre,
      etiqueta: org.nombre,
    }));
  });

  readonly vinculoOrganizacion = computed<VinculoEntidad | null>(() => {
    const uid = this.organizacionUid();
    if (!uid) return null;
    const elegida = this.organizacionElegida();
    const org =
      elegida?.id === uid
        ? elegida
        : (this.opcionesOrganizacion().find((opcion) => opcion.id === uid) ?? null);
    return {
      tipo: 'organizacion',
      id: uid,
      codigo: org?.abreviatura ?? null,
      titulo: org?.nombre ?? 'Organización seleccionada',
      etiqueta: org?.nombre ?? 'Organización',
    };
  });

  readonly vinculos = computed<ItemVinculoSeccion[]>(() => {
    if (this.esOrganizacion()) return [];
    return [
      {
        tipo: 'organizacion',
        vinculo: this.vinculoOrganizacion(),
        editable: true,
      },
    ];
  });

  constructor() {
    effect(() => {
      const naturaleza = this.naturalezaInicial();
      const compacto = this.compacto();
      this.naturaleza.set(naturaleza);
      this.nivelIdentificacion.set(
        compacto
          ? naturaleza === 'organizacion'
            ? 'IDENTIFICADO_OTRO_DOC'
            : 'IDENTIFICADO_SIN_DOC'
          : naturaleza === 'organizacion'
            ? 'IDENTIFICADO_OTRO_DOC'
            : 'IDENTIFICADO_DNI',
      );
      const tipo = this.tipoInicial();
      if (tipo) this.tipo.set(tipo);
      const nivel = this.nivelGobiernoInicial();
      if (nivel) this.nivelGobierno.set(nivel);

      // Herencia de contexto: la región del caso precarga el campo editable y,
      // en modo compacto, queda fijada al no mostrarse el selector. «Nacional»
      // es un ámbito, no una región del catálogo: sólo se muestra en compacto.
      const regionCaso = this.regionCaso().trim();
      if (
        regionCaso &&
        !untracked(this.region) &&
        (compacto || regionCaso.toLowerCase() !== 'nacional')
      ) {
        this.region.set(regionCaso);
      }

      const nombreInicial = this.nombreInicial().trim();
      if (nombreInicial) this.nombre.set(nombreInicial);
      const cargoInicial = this.cargoInicial().trim();
      if (cargoInicial) this.cargo.set(cargoInicial);

      // El modo compacto es un alta rápida: queda marcada «Por completar».
      if (compacto) this.porCompletar.set(true);
    });

    this.destruccion.onDestroy(() => {
      clearTimeout(this.temporizadorDuplicados);
      clearTimeout(this.temporizadorRegion);
      clearTimeout(this.temporizadorOrganizacion);
    });
  }

  cambiarNaturaleza(valor: NaturalezaAlta): void {
    this.naturaleza.set(valor);
    this.nivelIdentificacion.set(
      this.compacto()
        ? valor === 'organizacion'
          ? 'IDENTIFICADO_OTRO_DOC'
          : 'IDENTIFICADO_SIN_DOC'
        : valor === 'organizacion'
          ? 'IDENTIFICADO_OTRO_DOC'
          : 'IDENTIFICADO_DNI',
    );
    this.dni.set('');
    this.ruc.set('');
    if (valor === 'organizacion') {
      this.vinculoBuscando.set(null);
      this.busquedaOrganizacion.set('');
      this.limpiarBusquedaOrganizacion();
      this.altaOrganizacionInline.set(false);
    }
    if (this.nombre().trim().length >= 3) this.buscarDuplicados(this.nombre());
  }

  alVincular(tipo: TipoEntidadVinculo): void {
    if (tipo !== 'organizacion' || this.esOrganizacion()) return;
    this.busquedaOrganizacion.set('');
    this.limpiarBusquedaOrganizacion();
    this.altaOrganizacionInline.set(false);
    this.vinculoBuscando.set(tipo);
  }

  alBuscarOrganizacionVinculo(termino: string): void {
    this.busquedaOrganizacion.set(termino);
    this.altaOrganizacionInline.set(false);
    const q = termino.trim();
    if (q.length < 2) {
      this.limpiarBusquedaOrganizacion();
      return;
    }
    this.limpiarBusquedaOrganizacion();
    this.matchOrganizacion.set({ estado: 'buscando', candidato: null, puntaje: 0 });
    this.temporizadorOrganizacion = setTimeout(() => {
      this.temporizadorOrganizacion = undefined;
      this.buscarOrganizacion(q);
    }, 300);
  }

  private buscarOrganizacion(termino: string): void {
    const turno = (this.turnoOrganizacion += 1);
    const url = urlConParametros(urlApi('/v1/actors'), {
      q: termino,
      naturaleza: 'organizacion',
      tamano: '10',
      pagina: '1',
    });
    this.http
      .get<unknown>(url)
      .pipe(takeUntilDestroyed(this.destruccion))
      .subscribe({
        next: (bruto) => {
          if (this.turnoOrganizacion !== turno) return;
          const candidatos = normalizarColeccion<unknown>(bruto).elementos.map(aActorDirectorio);
          this.matchOrganizacion.set(mejorMatch(termino, candidatos, (c) => c.nombre));
          this.sugerenciasOrganizacion.set(candidatos);
          this.errorOrganizacion.set(null);
        },
        error: (fallo: unknown) => {
          if (this.turnoOrganizacion !== turno) return;
          this.matchOrganizacion.set({ estado: 'ninguno', candidato: null, puntaje: 0 });
          this.sugerenciasOrganizacion.set([]);
          this.errorOrganizacion.set(
            aErrorApi(fallo, 'No se pudo buscar organizaciones.').message,
          );
        },
      });
  }

  private limpiarBusquedaOrganizacion(): void {
    clearTimeout(this.temporizadorOrganizacion);
    this.temporizadorOrganizacion = undefined;
    this.turnoOrganizacion += 1;
    this.matchOrganizacion.set(null);
    this.sugerenciasOrganizacion.set([]);
    this.errorOrganizacion.set(null);
  }

  alTeclaBuscadorVinculo(evento: KeyboardEvent): void {
    if (evento.key === 'Escape' && this.vinculoBuscando()) {
      evento.stopPropagation();
      this.cerrarBuscadorVinculo();
    }
  }

  alElegirOrganizacionVinculo(opcion: OpcionEntidadVinculo | ActorDirectorio): void {
    const id = opcion.id;
    this.organizacionUid.set(id);
    const actor =
      'nombre' in opcion
        ? opcion
        : (this.sugerenciasOrganizacion().find((item) => item.id === id) ??
          this.opcionesOrganizacion().find((item) => item.id === id) ??
          null);
    this.organizacionElegida.set(actor);
    this.cerrarBuscadorVinculo();
  }

  alQuitarVinculo(item: ItemVinculoSeccion): void {
    if (item.tipo === 'organizacion') {
      this.organizacionUid.set('');
      this.organizacionElegida.set(null);
    }
  }

  alAbrirVinculo(item: ItemVinculoSeccion): void {
    if (item.tipo === 'organizacion') this.alVincular('organizacion');
  }

  cerrarBuscadorVinculo(): void {
    this.vinculoBuscando.set(null);
    this.busquedaOrganizacion.set('');
    this.limpiarBusquedaOrganizacion();
    this.altaOrganizacionInline.set(false);
    this.errorNuevaOrganizacion.set(null);
  }

  abrirAltaOrganizacionInline(): void {
    this.nombreNuevaOrganizacion.set(this.busquedaOrganizacion().trim());
    this.tipoNuevaOrganizacion.set('Actor social');
    this.errorNuevaOrganizacion.set(null);
    this.altaOrganizacionInline.set(true);
  }

  alEscribirNombreNuevaOrganizacion(evento: Event): void {
    this.nombreNuevaOrganizacion.set((evento.target as HTMLInputElement).value);
  }

  crearOrganizacionInline(): void {
    if (this.creandoOrganizacion()) return;
    const nombre = this.nombreNuevaOrganizacion().trim();
    if (!nombre) {
      this.errorNuevaOrganizacion.set('El nombre de la organización es obligatorio.');
      return;
    }
    const region = this.region().trim();
    const payload: Record<string, unknown> = {
      naturaleza: 'organizacion',
      nombre,
      tipo: this.tipoNuevaOrganizacion() || undefined,
      nivelIdentificacion: 'IDENTIFICADO_OTRO_DOC',
      region: region && region.toLowerCase() !== 'nacional' ? region : undefined,
      baseLegal: BASE_LEGAL,
    };
    this.creandoOrganizacion.set(true);
    this.errorNuevaOrganizacion.set(null);
    this.http
      .post<unknown>(urlApi('/v1/actors'), payload)
      .pipe(takeUntilDestroyed(this.destruccion))
      .subscribe({
        next: (respuesta) => {
          this.creandoOrganizacion.set(false);
          const actor = aActorDirectorio(respuesta);
          this.organizacionesCreadas.update((lista) => [actor, ...lista]);
          this.altaOrganizacionInline.set(false);
          this.alElegirOrganizacionVinculo(actor);
        },
        error: (fallo: unknown) => {
          this.creandoOrganizacion.set(false);
          this.errorNuevaOrganizacion.set(
            aErrorApi(fallo, 'No se pudo crear la organización.').message,
          );
        },
      });
  }

  crearEntidad(tipo: TipoEntidadVinculo): void {
    const nombre = this.busquedaOrganizacion().trim();
    this.cerrarBuscadorVinculo();
    const ruta = rutaCrearEntidad(tipo);
    void this.router.navigateByUrl(nombre ? `${ruta}?nombre=${encodeURIComponent(nombre)}` : ruta);
  }

  cambiarRegion(evento: Event): void {
    const valor = (evento.target as HTMLSelectElement).value;
    this.region.set(valor);
    this.comprobarAvisoRegion(valor);
    if (this.nombre().trim().length >= 3) this.buscarDuplicados(this.nombre());
  }

  /**
   * Avisa durante 4 s cuando la región del actor u organización difiere de la
   * del caso. La comparación sólo aplica si el contenedor conoce esa región.
   */
  private comprobarAvisoRegion(region: string): void {
    const regionCaso = this.regionCaso().trim();
    const actual = region.trim();
    if (regionCaso && actual && actual !== regionCaso) {
      const sujeto = this.esOrganizacion() ? 'de la organización' : 'del actor';
      this.mostrarAvisoRegion(
        `La región ${sujeto} (${actual}) difiere de la del caso (${regionCaso}).`,
      );
    } else {
      this.avisoRegion.set(null);
    }
  }

  private mostrarAvisoRegion(texto: string): void {
    if (this.temporizadorRegion) clearTimeout(this.temporizadorRegion);
    this.avisoRegion.set(texto);
    this.temporizadorRegion = setTimeout(() => {
      this.temporizadorRegion = undefined;
      this.avisoRegion.set(null);
    }, 4000);
  }

  alElegirDistrito(opcion: OpcionTerritorio | null): void {
    if (!opcion || opcion.tipo !== 'distrito') {
      this.distritoId.set(null);
      this.distritoNombre.set('');
      this.provincia.set('');
      return;
    }
    this.distritoId.set(opcion.id);
    this.distritoNombre.set(opcion.nombre);
    this.provincia.set(opcion.provincia ?? '');
    if (opcion.region) {
      this.region.set(opcion.region);
      this.comprobarAvisoRegion(opcion.region);
    }
    if (this.nombre().trim().length >= 3) this.buscarDuplicados(this.nombre());
  }

  alEscribirNombre(evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    this.nombre.set(valor);
    this.buscarDuplicados(valor);
  }

  private buscarDuplicados(valor: string): void {
    clearTimeout(this.temporizadorDuplicados);
    const q = valor.trim();
    if (q.length < 3) {
      this.duplicados.set([]);
      this.buscandoDuplicados.set(false);
      return;
    }

    this.buscandoDuplicados.set(true);
    this.temporizadorDuplicados = setTimeout(() => {
      // Se acota al ámbito territorial del caso si está disponible; sin caso,
      // se usa la región elegida en el formulario.
      const region = this.regionCaso().trim() || this.region().trim();
      const url = urlConParametros(urlApi('/v1/actors'), {
        q,
        naturaleza: this.esOrganizacion() ? 'organizacion' : 'persona',
        region: region && region.toLowerCase() !== 'nacional' ? region : undefined,
        tamano: String(MOTIVO_DUPLICADOS),
        pagina: '1',
      });
      this.http
        .get<unknown>(url)
        .pipe(takeUntilDestroyed(this.destruccion))
        .subscribe({
          next: (bruto) => {
            this.duplicados.set(
              normalizarColeccion<unknown>(bruto).elementos.map(aActorDirectorio),
            );
            this.buscandoDuplicados.set(false);
          },
          error: () => {
            this.duplicados.set([]);
            this.buscandoDuplicados.set(false);
          },
        });
    }, 350);
  }

  /** Valida la forma del formulario y devuelve el primer error, o `null`. */
  private validar(): string | null {
    if (!this.nombre().trim()) return 'El nombre del actor es obligatorio.';

    if (this.nivelIdentificacion() === 'IDENTIFICADO_DNI') {
      const error = errorDeDni(this.dni());
      if (error) return error;
    }

    const ruc = this.ruc().trim();
    if (ruc) {
      const error = errorDeRuc(ruc);
      if (error) return error;
      if (!this.esOrganizacion()) {
        return 'El RUC sólo aplica a organizaciones.';
      }
    }

    const expediente = errorDeExpedienteOspa(this.expedienteOspa());
    if (expediente) return expediente;

    if (this.esOrganizacion() && this.vigenciaDesde() && this.vigenciaHasta()) {
      if (this.vigenciaHasta() < this.vigenciaDesde()) {
        return 'La vigencia OSPA no puede terminar antes de empezar.';
      }
    }

    const telefono = errorDeTelefono(this.telefono());
    if (telefono) return telefono;
    const correo = errorDeCorreo(this.correo());
    if (correo) return correo;

    return null;
  }

  guardar(evento: Event): void {
    evento.preventDefault();
    if (this.enviando()) return;

    const error = this.validar();
    if (error) {
      this.error.set(error);
      return;
    }

    const esOrganizacion = this.esOrganizacion();
    const region = this.region().trim();
    const payload: Record<string, unknown> = {
      naturaleza: esOrganizacion ? 'organizacion' : 'persona',
      nombre: this.nombre().trim(),
      abreviatura: this.abreviatura().trim() || null,
      cargo: this.cargo().trim() || null,
      nivelGobierno: this.nivelGobierno() || null,
      tipo: this.tipo() || undefined,
      funcion: this.funcion() || undefined,
      posicionamiento: this.posicionamiento() || undefined,
      // «Nacional» es un ámbito, no una región del catálogo: no se envía.
      region: region && region.toLowerCase() !== 'nacional' ? region : undefined,
      distritoId: this.distritoId() ?? undefined,
      nivelIdentificacion: this.nivelIdentificacion() || undefined,
      priorizado: this.priorizado(),
      porCompletar: this.porCompletar(),
      baseLegal: BASE_LEGAL,
    };

    const dni = this.dni().trim();
    if (!esOrganizacion && this.nivelIdentificacion() === 'IDENTIFICADO_DNI' && dni) {
      payload['dni'] = dni;
    }

    const ruc = this.ruc().trim();
    if (esOrganizacion && ruc) payload['ruc'] = ruc;

    if (esOrganizacion) {
      if (this.expedienteOspa().trim()) {
        payload['expedienteOspa'] = this.expedienteOspa().trim();
      }
      if (this.estadoOspa().trim()) payload['estadoOspa'] = this.estadoOspa().trim();
      if (this.vigenciaDesde()) payload['vigenciaDesde'] = this.vigenciaDesde();
      if (this.vigenciaHasta()) payload['vigenciaHasta'] = this.vigenciaHasta();
    } else if (this.organizacionUid()) {
      payload['organizacionUid'] = this.organizacionUid();
      if (this.membresiaCargo().trim()) {
        payload['membresiaCargo'] = this.membresiaCargo().trim();
      }
      if (this.membresiaDesde()) payload['membresiaDesde'] = this.membresiaDesde();
    }

    if (this.telefono().trim()) payload['telefono'] = this.telefono().trim();
    if (this.correo().trim()) payload['email'] = this.correo().trim();

    this.enviando.set(true);
    this.error.set(null);

    this.http
      .post<unknown>(urlApi('/v1/actors'), payload)
      .pipe(takeUntilDestroyed(this.destruccion))
      .subscribe({
        next: (respuesta) => {
          this.enviando.set(false);
          this.creado.emit(aActorDirectorio(respuesta));
        },
        error: (fallo: unknown) => {
          this.enviando.set(false);
          this.error.set(aErrorApi(fallo).message);
        },
      });
  }
}
