import { HttpClient } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';

import { urlApi } from '../../core/config/entorno';
import { normalizarColeccion } from '../../core/http/coleccion';
import { consulta } from '../../core/http/consulta';
import { aErrorApi } from '../../core/http/errores';
import { CapacidadesService } from '../../core/permisos/capacidades.service';
import type { DemandaCaso } from '../../dominio/mapeo';
import {
  ActorMultipleComponent,
  etiquetaActorSolicitante,
  type ActorSeleccion,
} from '../../shared/ui/actor-multiple.component';
import { IconoComponent } from '../../shared/ui/icono.component';
import { salirModal } from '../../shared/ui/modal-salida';
import { ESTADOS_DEMANDA } from './demanda-sin-caso.mapeo';

/** Opción del catálogo de temáticas. El `id` es lo que viaja como `tematicaId`. */
export type OpcionTematicaDemanda = {
  id: number;
  nombre: string;
};

/** Demanda con su temática ya resuelta por la API (`A4`). */
export type DemandaConTematica = DemandaCaso & {
  tematica: string | null;
  tematicaId: number | null;
};

/**
 * Cuerpo parcial de `POST /api/v1/demandas` (alta) y
 * `PATCH /api/v1/demandas/:id` (edición). Las demandas se registran como un
 * único texto (`descripcion`) desde el ajuste del 22 nov: las 3P se retiraron
 * de la interfaz y ya no viajan en el cuerpo.
 *
 * `tematicaId` es obligatorio en el contrato nuevo (la API responde 422 sin
 * temática). `tematica` viaja con el nombre porque el repositorio anterior
 * resolvía la temática por id o por nombre; enviar ambos mantiene la escritura
 * correcta durante el despliegue en paralelo de la API.
 */
export type CuerpoDemanda = {
  casoCode?: string;
  descripcion?: string | null;
  estado?: string;
  tematicaId?: number | null;
  tematica?: string | null;
  /** Ids de actores (`core.actores.actor_uid`) que plantean o respaldan la demanda. */
  actores?: string[];
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Compara nombres de temática sin tildes ni mayúsculas. */
function normalizarTematica(valor: string): string {
  return valor
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

function hoyIso(): string {
  const ahora = new Date();
  const anio = ahora.getFullYear();
  const mes = String(ahora.getMonth() + 1).padStart(2, '0');
  const dia = String(ahora.getDate()).padStart(2, '0');
  return `${anio}-${mes}-${dia}`;
}

function aEvidenciaDemanda(bruto: unknown): EvidenciaDemanda | null {
  if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return null;
  const fila = bruto as Record<string, unknown>;
  const id = fila['id'];
  const demandaId = fila['demandaId'] ?? fila['demanda_id'];
  const fuenteTipo = fila['fuenteTipo'] ?? fila['fuente_tipo'];
  if (typeof id !== 'string' || typeof demandaId !== 'string') return null;
  if (typeof fuenteTipo !== 'string') return null;
  const fuente = FUENTES_EVIDENCIA.find(
    (opcion) => opcion.toLowerCase() === fuenteTipo.trim().toLowerCase(),
  );
  if (!fuente) return null;
  const url = fila['urlReferencia'] ?? fila['url_referencia'];
  const archivo = fila['archivoAdjuntoUrl'] ?? fila['archivo_adjunto_url'];
  const fecha = fila['fechaIncorporacion'] ?? fila['fecha_incorporacion'];
  return {
    id,
    demandaId,
    fuenteTipo: fuente,
    urlReferencia: typeof url === 'string' ? url : null,
    archivoAdjuntoUrl: typeof archivo === 'string' ? archivo : null,
    fechaIncorporacion: typeof fecha === 'string' ? fecha : null,
  };
}

function aEvidenciasDemanda(bruto: unknown): readonly EvidenciaDemanda[] {
  const evidencias: EvidenciaDemanda[] = [];
  for (const elemento of normalizarColeccion<unknown>(bruto).elementos) {
    const evidencia = aEvidenciaDemanda(elemento);
    if (evidencia) evidencias.push(evidencia);
  }
  return evidencias;
}

type BorradorDemanda = {
  demanda: string;
  estado: string;
};

/** Fuentes admitidas por el CHECK de `core.demandas_evidencias`. */
export const FUENTES_EVIDENCIA = [
  'Medios',
  'Institucional',
  'Relacionamiento',
] as const;

export type FuenteEvidencia = (typeof FUENTES_EVIDENCIA)[number];

export type EvidenciaDemanda = {
  id: string;
  demandaId: string;
  fuenteTipo: FuenteEvidencia;
  urlReferencia: string | null;
  archivoAdjuntoUrl: string | null;
  fechaIncorporacion: string | null;
};

type CampoBorrador = keyof BorradorDemanda;

/**
 * Panel lateral de una demanda de la ficha.
 *
 * Mismo patrón que `EventoPanelComponent`: diálogo modal, cierre con Escape o
 * con el fondo, foco encerrado con Tab y devuelto al disparador al cerrar.
 * Sirve para alta (`demanda === null`) y para edición. No conoce HTTP: emite el
 * cuerpo ya diffado y el contenedor decide entre `POST` y `PATCH`.
 *
 * La demanda es un único texto: el ajuste del 22 nov retiró la estructura 3P
 * (Problema · Propuesta · Pedido). Las organizaciones solicitantes se muestran
 * como distintivos de solo lectura: el caso ya las relaciona como actores.
 */
@Component({
  selector: 'app-demanda-panel',
  imports: [IconoComponent, ActorMultipleComponent],
  templateUrl: './demanda-panel.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: contents;
    }

    .demanda-panel-cabecera {
      display: flex;
      flex-direction: column;
      gap: 3px;
      min-width: 0;
    }

    .demanda-panel-codigo {
      margin: 0;
      color: #8a98a5;
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.7px;
      text-transform: uppercase;
    }

    .demanda-panel-sub {
      margin: 4px 0 0;
      color: #647487;
      font-size: 13px;
      line-height: 1.5;
    }

    .demanda-formulario {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    /* Los rótulos de los campos del modal van en mayúsculas por el ajuste
       del 22 nov, aunque el tema global ya los estilice así. */
    .form-label {
      text-transform: uppercase;
    }

    /* Organizaciones solicitantes: distintivos de solo lectura. */
    .demanda-organizaciones {
      display: flex;
      flex-direction: column;
      gap: 6px;
      margin-bottom: 14px;
    }

    .demanda-organizaciones-titulo {
      margin: 0;
      color: #7b8896;
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.07em;
      text-transform: uppercase;
    }

    .demanda-badges {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }

    .demanda-formulario-acciones {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-top: 2px;
    }

    .demanda-evidencias {
      display: flex;
      flex-direction: column;
      gap: 10px;
      margin-top: 18px;
    }
  `,
})
export class DemandaPanelComponent {
  readonly demanda = input<DemandaConTematica | null>(null);
  readonly codigoCaso = input<string>('');
  readonly organizaciones = input<readonly string[]>([]);
  /** Organizaciones del caso con id (para el selector múltiple de actores). */
  readonly actores = input<readonly ActorSeleccion[]>([]);
  /** Catálogo de temáticas (`id` + nombre) que resuelve el contenedor. */
  readonly tematicas = input<readonly OpcionTematicaDemanda[]>([]);
  readonly cargandoTematicas = input(false);
  readonly puedeModificar = input(true);
  readonly guardando = input(false);
  readonly errorGuardado = input<string | null>(null);

  readonly cerrar = output<void>();

  /** Cierra con la animación de salida y luego avisa al contenedor. */
  cerrarConSalida(): void {
    salirModal(this.panel()?.nativeElement, () => this.cerrar.emit());
  }
  readonly guardar = output<CuerpoDemanda>();

  readonly borrador = signal<BorradorDemanda>({
    demanda: '',
    estado: 'Pendiente',
  });
  readonly mensajeLocal = signal<string | null>(null);

  /** Actores disponibles: los del caso o, si no llegan, los nombres heredados. */
  readonly actoresDisponibles = computed<readonly ActorSeleccion[]>(() => {
    if (this.actores().length > 0) return this.actores();
    return this.organizaciones().map((nombre) => ({ id: nombre, nombre }));
  });

  /** Etiquetas de los actores seleccionados para la demanda. */
  readonly actoresSeleccionados = signal<readonly string[]>([]);

  alCambiarActores(etiquetas: readonly string[]): void {
    this.actoresSeleccionados.set([...etiquetas]);
    this.mensajeLocal.set(null);
  }

  /** Ids reales (UUID) de los actores seleccionados; descarta ids sintéticos. */
  private actoresIdsSeleccionados(): string[] {
    const seleccion = new Set(this.actoresSeleccionados());
    return this.actoresDisponibles()
      .filter((actor) => seleccion.has(etiquetaActorSolicitante(actor)))
      .map((actor) => actor.id)
      .filter((id) => UUID.test(id));
  }

  /** Temática elegida; `null` hasta que el usuario o la carga inicial la fijen. */
  readonly tematicaId = signal<number | null>(null);

  /** Nombre de la temática elegida; acompaña al id en el cuerpo. */
  private readonly tematicaNombre = computed(() => {
    const id = this.tematicaId();
    if (id === null) return null;
    return this.tematicas().find((opcion) => opcion.id === id)?.nombre ?? null;
  });

  /**
   * Temática con la que abre la edición. Prefiere el `tematicaId` que ya trae
   * la demanda y, si el contrato sólo trae el nombre, lo resuelve contra el
   * catálogo en cuanto termina de cargar.
   */
  private readonly tematicaInicial = computed<number | null>(() => {
    const demanda = this.demanda();
    if (!demanda) return null;
    if (typeof demanda.tematicaId === 'number') return demanda.tematicaId;
    return this.idDeTematica(demanda.tematica);
  });

  /**
   * Valores admitidos por `ESTADOS_ATENCION` en `lib/db/repos/demandas.ts`
   * (Pendiente · En proceso · Atendida · Desestimada). Si la demanda trae un
   * estado fuera del catálogo se añade para no perder el valor precargado.
   */
  readonly opcionesEstado = computed<readonly string[]>(() => {
    const actual = this.borrador().estado.trim();
    if (!actual || ESTADOS_DEMANDA.includes(actual as (typeof ESTADOS_DEMANDA)[number])) {
      return ESTADOS_DEMANDA;
    }
    return [...ESTADOS_DEMANDA, actual];
  });

  private readonly http = inject(HttpClient);
  private readonly capacidades = inject(CapacidadesService);
  private readonly panel = viewChild<ElementRef<HTMLElement>>('panel');

  /** `core.demandas_evidencias` exige `puede_eliminar` en la RLS. */
  readonly puedeEliminar = computed(() => this.capacidades.puedeEliminar());
  private readonly destruccion = inject(DestroyRef);

  /* -------- Evidencias de la demanda (`core.demandas_evidencias`) -------- */

  private readonly evidenciasRecurso = consulta<readonly EvidenciaDemanda[]>({
    fuente: () => {
      const id = this.demanda()?.id;
      return id ? urlApi(`/v1/demandas/${encodeURIComponent(id)}/evidencias`) : null;
    },
    esquema: aEvidenciasDemanda,
  });

  readonly evidencias = computed<readonly EvidenciaDemanda[]>(() => {
    const id = this.demanda()?.id;
    if (!id) return [];
    return (this.evidenciasRecurso.valor() ?? []).filter(
      (evidencia) => evidencia.demandaId === id,
    );
  });
  readonly cargandoEvidencias = computed(
    () => this.evidenciasRecurso.estado() === 'cargando',
  );
  readonly errorCargaEvidencias = this.evidenciasRecurso.error;

  /** Sección acumulable: sólo se muestra si hay evidencias o se puede editar. */
  readonly mostrarEvidencias = computed(() => {
    const id = this.demanda()?.id;
    if (!id) return false;
    return this.evidencias().length > 0 || this.puedeModificar();
  });

  readonly fuentesEvidencia = FUENTES_EVIDENCIA;
  readonly evidenciaFormularioAbierto = signal(false);
  readonly evidenciaEditandoId = signal<string | null>(null);
  readonly evidenciaFuente = signal<FuenteEvidencia>('Medios');
  readonly evidenciaUrl = signal('');
  readonly evidenciaArchivo = signal('');
  readonly evidenciaFecha = signal(hoyIso());
  readonly guardandoEvidencia = signal(false);
  readonly errorEvidencia = signal<string | null>(null);
  readonly avisoEvidencia = signal<string | null>(null);
  readonly evidenciaPorQuitar = signal<string | null>(null);
  private demandaIdAnterior: string | null = null;

  /** Elemento que tenía el foco al abrir, para devolvérselo al cerrar. */
  private readonly focoPrevio =
    typeof document === 'undefined' ? null : (document.activeElement as HTMLElement | null);

  constructor() {
    afterNextRender(() => this.panel()?.nativeElement.focus({ preventScroll: true }));

    // El panel se cierra con Escape, con el clic fuera o con la ✕: ya no hay
    // guarda por cambios escritos.
    const alEscape = (evento: KeyboardEvent): void => {
      if (evento.key !== 'Escape') return;
      evento.preventDefault();
      this.cerrarConSalida();
    };
    document.addEventListener('keydown', alEscape);
    this.destruccion.onDestroy(() => {
      document.removeEventListener('keydown', alEscape);
      this.focoPrevio?.focus?.();
    });

    // El borrador se precarga con la demanda abierta (vacío en el alta) y se
    // reinicia si el contenedor cambia de demanda. La ficha heredada puede
    // traer el texto en `problema` (3P del legado): se toma como semilla.
    effect(() => {
      const demanda = this.demanda();
      this.borrador.set({
        demanda: (demanda?.descripcion ?? demanda?.problema ?? '').trim(),
        estado: demanda?.estado?.trim() || 'Pendiente',
      });
      this.actoresSeleccionados.set((demanda?.actores ?? []).map((actor) => actor.nombre));
    });

    // La temática inicial se resuelve con el catálogo ya cargado, sin pisar una
    // elección explícita del usuario (si `tematicaId` ya tiene valor, no se toca).
    effect(() => {
      const inicial = this.tematicaInicial();
      if (untracked(() => this.tematicaId()) !== null) return;
      if (inicial !== null) this.tematicaId.set(inicial);
    });

    // Al cambiar de demanda se descarta cualquier borrador o aviso de evidencias.
    effect(() => {
      const id = this.demanda()?.id ?? null;
      if (id === this.demandaIdAnterior) return;
      this.demandaIdAnterior = id;
      this.evidenciaFormularioAbierto.set(false);
      this.evidenciaEditandoId.set(null);
      this.evidenciaFuente.set('Medios');
      this.evidenciaUrl.set('');
      this.evidenciaArchivo.set('');
      this.evidenciaFecha.set(hoyIso());
      this.guardandoEvidencia.set(false);
      this.errorEvidencia.set(null);
      this.avisoEvidencia.set(null);
      this.evidenciaPorQuitar.set(null);
    });
  }

  /** Id del catálogo que corresponde a un nombre de temática; `null` si no hay. */
  private idDeTematica(nombre: string | null | undefined): number | null {
    const buscado = normalizarTematica(nombre ?? '');
    if (!buscado) return null;
    const opcion = this.tematicas().find(
      (candidata) => normalizarTematica(candidata.nombre) === buscado,
    );
    return opcion?.id ?? null;
  }

  elegirTematica(evento: Event): void {
    const valor = (evento.target as HTMLSelectElement).value;
    this.tematicaId.set(valor ? Number(valor) : null);
  }

  campo(clave: CampoBorrador, evento: Event): void {
    const objetivo = evento.target as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
    const valor = objetivo.value;
    this.borrador.update((actual) => ({ ...actual, [clave]: valor }));
  }

  alEnviarFormulario(evento: Event): void {
    evento.preventDefault();
    this.guardarCambios();
  }

  guardarCambios(): void {
    if (!this.puedeModificar() || this.guardando()) return;

    const borrador = this.borrador();
    const texto = borrador.demanda.trim();
    const estado = borrador.estado.trim();
    const actual = this.demanda();

    if (!texto) {
      this.mensajeLocal.set('La demanda es obligatoria.');
      return;
    }

    // La temática es obligatoria en el contrato nuevo: se comprueba antes de
    // enviar para no depender del 422 de la API.
    const tematicaId = this.tematicaId();
    if (tematicaId === null) {
      this.mensajeLocal.set('La temática es obligatoria.');
      return;
    }
    const tematica = this.tematicaNombre();

    if (!actual) {
      const casoCode = this.codigoCaso().trim();
      if (!casoCode) {
        this.mensajeLocal.set('No se pudo identificar el caso de la demanda.');
        return;
      }

      // Alta: `POST /api/v1/demandas` exige `descripcion` no vacía y temática.
      const actores = this.actoresIdsSeleccionados();
      const cambios: CuerpoDemanda = {
        casoCode,
        descripcion: texto,
        estado: estado || 'Pendiente',
        tematicaId,
        ...(tematica ? { tematica } : {}),
        ...(this.actoresDisponibles().length > 0 ? { actores } : {}),
      };

      this.mensajeLocal.set(null);
      this.guardar.emit(cambios);
      return;
    }

    // Edición: sólo los campos que cambian, salvo la temática, que viaja
    // siempre porque el contrato nuevo la exige también al editar. La
    // descripción no se vacía: el cuerpo del `PATCH` la exige.
    const anterior = (actual.descripcion ?? actual.problema ?? '').trim();
    const cambiaDemanda = texto !== anterior;
    const cambiaEstado = Boolean(estado) && estado !== (actual.estado ?? '');
    const cambiaTematica = tematicaId !== this.tematicaInicial();
    const actores = this.actoresIdsSeleccionados();
    const actoresActuales = (actual.actores ?? []).map((actor) => actor.id).sort();
    const cambiaActores =
      this.actoresDisponibles().length > 0 &&
      JSON.stringify([...actores].sort()) !== JSON.stringify(actoresActuales);

    if (!cambiaDemanda && !cambiaEstado && !cambiaTematica && !cambiaActores) {
      this.mensajeLocal.set('No hay cambios que guardar.');
      return;
    }

    const cambios: CuerpoDemanda = {
      tematicaId,
      ...(tematica ? { tematica } : {}),
    };
    if (cambiaDemanda) cambios.descripcion = texto;
    if (cambiaEstado) cambios.estado = estado;
    if (cambiaActores) cambios.actores = actores;

    this.mensajeLocal.set(null);
    this.guardar.emit(cambios);
  }

  /* -------- Evidencias de la demanda -------- */

  esEnlace(valor: string | null): boolean {
    return Boolean(valor && /^https?:\/\//i.test(valor));
  }

  abrirEvidenciaNueva(): void {
    this.evidenciaEditandoId.set(null);
    this.evidenciaFormularioAbierto.set(true);
    this.evidenciaFuente.set('Medios');
    this.evidenciaUrl.set('');
    this.evidenciaArchivo.set('');
    this.evidenciaFecha.set(hoyIso());
    this.errorEvidencia.set(null);
    this.avisoEvidencia.set(null);
  }

  editarEvidencia(evidencia: EvidenciaDemanda): void {
    this.evidenciaEditandoId.set(evidencia.id);
    this.evidenciaFormularioAbierto.set(true);
    this.evidenciaFuente.set(evidencia.fuenteTipo);
    this.evidenciaUrl.set(evidencia.urlReferencia ?? '');
    this.evidenciaArchivo.set(evidencia.archivoAdjuntoUrl ?? '');
    this.evidenciaFecha.set(evidencia.fechaIncorporacion ?? hoyIso());
    this.errorEvidencia.set(null);
    this.avisoEvidencia.set(null);
  }

  cancelarEvidenciaFormulario(): void {
    this.evidenciaFormularioAbierto.set(false);
    this.evidenciaEditandoId.set(null);
    this.evidenciaUrl.set('');
    this.evidenciaArchivo.set('');
    this.evidenciaFecha.set(hoyIso());
    this.evidenciaFuente.set('Medios');
  }

  campoEvidenciaFuente(evento: Event): void {
    const valor = (evento.target as HTMLSelectElement).value;
    const fuente = FUENTES_EVIDENCIA.find((opcion) => opcion === valor);
    if (fuente) this.evidenciaFuente.set(fuente);
  }

  campoEvidenciaUrl(evento: Event): void {
    this.evidenciaUrl.set((evento.target as HTMLInputElement).value);
  }

  campoEvidenciaArchivo(evento: Event): void {
    this.evidenciaArchivo.set((evento.target as HTMLInputElement).value);
  }

  campoEvidenciaFecha(evento: Event): void {
    this.evidenciaFecha.set((evento.target as HTMLInputElement).value);
  }

  alEnviarEvidencia(evento: Event): void {
    evento.preventDefault();
    this.guardarEvidencia();
  }

  guardarEvidencia(): void {
    if (!this.puedeModificar() || this.guardandoEvidencia()) return;
    const demandaId = this.demanda()?.id;
    if (!demandaId) return;

    const fuenteTipo = this.evidenciaFuente();
    const fecha = this.evidenciaFecha().trim();
    if (!fecha) {
      this.errorEvidencia.set('La fecha de incorporación es obligatoria.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
      this.errorEvidencia.set('La fecha debe tener formato AAAA-MM-DD.');
      return;
    }

    const cuerpo = {
      fuenteTipo,
      urlReferencia: this.evidenciaUrl().trim() || null,
      archivoAdjuntoUrl: this.evidenciaArchivo().trim() || null,
      fechaIncorporacion: fecha,
    };
    const editando = this.evidenciaEditandoId();
    this.guardandoEvidencia.set(true);
    this.errorEvidencia.set(null);
    this.avisoEvidencia.set(null);

    const peticion = editando
      ? this.http.patch<unknown>(
          urlApi(
            `/v1/demandas/${encodeURIComponent(demandaId)}/evidencias/${encodeURIComponent(editando)}`,
          ),
          cuerpo,
        )
      : this.http.post<unknown>(
          urlApi(`/v1/demandas/${encodeURIComponent(demandaId)}/evidencias`),
          cuerpo,
        );

    peticion.subscribe({
      next: () => {
        this.guardandoEvidencia.set(false);
        this.evidenciaFormularioAbierto.set(false);
        this.evidenciaEditandoId.set(null);
        this.avisoEvidencia.set(
          editando ? 'Evidencia actualizada.' : 'Evidencia registrada.',
        );
        this.evidenciasRecurso.recargar();
      },
      error: (fallo: unknown) => {
        this.guardandoEvidencia.set(false);
        this.errorEvidencia.set(
          aErrorApi(fallo, 'No se pudo guardar la evidencia.').message,
        );
      },
    });
  }

  pedirQuitarEvidencia(evidencia: EvidenciaDemanda): void {
    this.evidenciaPorQuitar.set(evidencia.id);
  }

  cancelarQuitarEvidencia(): void {
    this.evidenciaPorQuitar.set(null);
  }

  quitarEvidencia(evidencia: EvidenciaDemanda): void {
    if (!this.puedeModificar() || this.guardandoEvidencia()) return;
    const demandaId = this.demanda()?.id;
    if (!demandaId) return;

    this.evidenciaPorQuitar.set(null);
    this.guardandoEvidencia.set(true);
    this.errorEvidencia.set(null);
    this.avisoEvidencia.set(null);

    this.http
      .delete<unknown>(
        urlApi(
          `/v1/demandas/${encodeURIComponent(demandaId)}/evidencias/${encodeURIComponent(evidencia.id)}`,
        ),
      )
      .subscribe({
        next: () => {
          this.guardandoEvidencia.set(false);
          this.avisoEvidencia.set('Evidencia eliminada.');
          this.evidenciasRecurso.recargar();
        },
        error: (fallo: unknown) => {
          this.guardandoEvidencia.set(false);
          this.errorEvidencia.set(
            aErrorApi(fallo, 'No se pudo eliminar la evidencia.').message,
          );
        },
      });
  }

  alTecla(evento: KeyboardEvent): void {
    if (evento.key === 'Tab') this.atraparFoco(evento);
  }

  /** El clic fuera cierra; arrastrar dentro del contenido no. */
  alFondo(evento: MouseEvent): void {
    if (evento.target === evento.currentTarget) this.cerrarConSalida();
  }

  /** El panel es modal: Tab y Shift+Tab ciclan dentro de él. */
  private atraparFoco(evento: KeyboardEvent): void {
    const panel = this.panel()?.nativeElement;
    if (!panel) return;

    const enfocables = Array.from(
      panel.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
      ),
    );

    const primero = enfocables[0];
    const ultimo = enfocables[enfocables.length - 1];
    if (!primero || !ultimo) return;

    const activo = document.activeElement;

    if (!evento.shiftKey && activo === ultimo) {
      evento.preventDefault();
      primero.focus();
      return;
    }

    if (evento.shiftKey && (activo === primero || !panel.contains(activo))) {
      evento.preventDefault();
      ultimo.focus();
    }
  }
}
