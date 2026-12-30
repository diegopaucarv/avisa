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
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { urlApi } from '../../core/config/entorno';
import { consulta } from '../../core/http/consulta';
import { aErrorApi } from '../../core/http/errores';
import { CapacidadesService } from '../../core/permisos/capacidades.service';
import { type EventoCaso, esRegistro, leer, lista, texto } from '../../dominio/mapeo';
import { IconoComponent } from '../../shared/ui/icono.component';
import { ModalPanelComponent } from '../../shared/ui/modal-panel.component';
import { salirModal } from '../../shared/ui/modal-salida';

/** Opción del catálogo `core.cat_tipos_hecho` tal como la expone `/api/v1/catalogs`. */
export type OpcionTipoHecho = {
  valor: string;
  etiqueta: string;
};

/**
 * `GET /api/v1/catalogs` → `catalogs.tiposHecho`.
 *
 * El repositorio de eventos resuelve el tipo por `nombre`, y el catálogo lo
 * devuelve igual en `codigo` y `etiqueta`, así que el valor enviado sirve para
 * ambos. El vocabulario nunca se codifica en el cliente.
 */
export function aTiposHecho(bruto: unknown): readonly OpcionTipoHecho[] {
  const registro = esRegistro(bruto) ? bruto : {};
  const crudo = leer(registro, ['catalogs', 'catalogos']);
  const catalogo = esRegistro(crudo) ? crudo : {};

  const opciones: OpcionTipoHecho[] = [];
  for (const item of lista(catalogo, ['tiposHecho'])) {
    const fila = esRegistro(item) ? item : {};
    const valor = texto(fila, ['etiqueta', 'nombre', 'codigo']);
    if (!valor) continue;
    opciones.push({ valor, etiqueta: texto(fila, ['etiqueta', 'nombre']) ?? valor });
  }
  return opciones;
}

/** Cuerpo parcial listo para `POST /events` (alta) o `PATCH /events/:id` (edición). */
export type CuerpoEvento = {
  fecha?: string | null;
  tipoHecho?: string | null;
  descripcion?: string;
  evidencia?: string | null;
  critico?: boolean;
};

/**
 * «Otro» es la salida de escape del catálogo: el ajuste del 22 nov la deja al
 * final de la lista para que no abra el desplegable.
 */
function esTipoOtro(opcion: OpcionTipoHecho): boolean {
  const valor = opcion.valor.trim().toLowerCase();
  const etiqueta = opcion.etiqueta.trim().toLowerCase();
  return valor === 'otro' || etiqueta === 'otro';
}

type BorradorEvento = {
  fecha: string;
  tipo: string;
  descripcion: string;
  evidencia: string;
  critico: boolean;
};

type CampoBorrador = keyof BorradorEvento;

/** Fila de `core.evento_asistencia` tal como la expone la API. */
export type AsistenciaEventoItem = {
  eventoCanonicoId: string;
  actorUid: string;
  actorNombre: string | null;
  asistio: boolean;
  organizacionId: string | null;
  cargo: string | null;
  nombreOriginal: string | null;
  dni: string | null;
  fuente: string | null;
  creadoEn: string;
};

type AsistenciaFormulario = {
  actorUid: string;
  asistio: boolean;
  organizacionId: string;
  cargo: string;
  nombreOriginal: string;
  dni: string;
  fuente: string;
};

function aAsistenciaEvento(bruto: unknown): AsistenciaEventoItem | null {
  if (!esRegistro(bruto)) return null;
  const actorUid = texto(bruto, ['actorUid', 'actor_uid']);
  if (!actorUid) return null;
  return {
    eventoCanonicoId: texto(bruto, ['eventoCanonicoId', 'evento_canonico_id']) ?? '',
    actorUid,
    actorNombre: texto(bruto, ['actorNombre', 'actor_nombre', 'nombre']),
    asistio: bruto['asistio'] === true,
    organizacionId: texto(bruto, ['organizacionId', 'organizacion_id']),
    cargo: texto(bruto, ['cargo']),
    nombreOriginal: texto(bruto, ['nombreOriginal', 'nombre_original']),
    dni: texto(bruto, ['dni']),
    fuente: texto(bruto, ['fuente']),
    creadoEn: texto(bruto, ['creadoEn', 'creado_en']) ?? '',
  };
}

function aAsistenciaDeEvento(bruto: unknown): AsistenciaEventoItem[] {
  const filas = Array.isArray(bruto)
    ? bruto
    : esRegistro(bruto)
      ? lista(bruto, ['asistentes', 'items'])
      : [];
  return filas
    .map(aAsistenciaEvento)
    .filter((item): item is AsistenciaEventoItem => item !== null);
}

/**
 * Panel lateral de un hecho de la cronología.
 *
 * Mismo patrón que `AlertaPanelComponent`: diálogo modal (`role="dialog"`,
 * `aria-modal`), cierre con Escape o con el fondo, foco encerrado con Tab y
 * devuelto al disparador al cerrar. Sirve para alta (`evento === null`) y para
 * edición. No conoce HTTP: emite el cuerpo ya diffado y el contenedor decide
 * entre `POST` y `PATCH`.
 */
@Component({
  selector: 'app-evento-panel',
  imports: [IconoComponent, ModalPanelComponent],
  templateUrl: './evento-panel.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: contents;
    }

    .evento-panel-cabecera {
      display: flex;
      flex-direction: column;
      gap: 3px;
      min-width: 0;
    }

    .evento-panel-codigo {
      margin: 0;
      color: #8a98a5;
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.7px;
      text-transform: uppercase;
    }

    .evento-panel-sub {
      margin: 4px 0 0;
      color: #647487;
      font-size: 13px;
      line-height: 1.5;
    }

    .evento-formulario {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    /* Rótulos del modal en mayúsculas (ajuste del 22 nov). */
    .form-label {
      text-transform: uppercase;
    }

    .evento-formulario-acciones {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-top: 2px;
    }

    .asistencia-seccion {
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin-top: 18px;
      padding-top: 14px;
      border-top: 1px solid var(--line);
    }

    .asistencia-cabecera {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }

    .asistencia-cabecera h3 {
      margin: 0;
      color: var(--ink-2);
      font: 700 12px var(--font-display);
      letter-spacing: 0.06em;
      text-transform: uppercase;
    }

    .asistencia-anadir {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }

    .asistencia-lista {
      display: flex;
      flex-direction: column;
      gap: 0;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .asistencia-item {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 10px;
      padding: 8px 0;
      border-top: 1px solid var(--line);
    }

    .asistencia-item:first-child {
      border-top: 0;
      padding-top: 0;
    }

    .asistencia-texto {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
    }

    .asistencia-nombre {
      color: var(--ink);
      font-size: 13px;
      font-weight: 600;
      overflow-wrap: anywhere;
    }

    .asistencia-meta {
      display: flex;
      flex-wrap: wrap;
      gap: 4px 8px;
      color: var(--muted);
      font-size: 12px;
      overflow-wrap: anywhere;
    }

    .asistencia-acciones {
      display: flex;
      flex: none;
      gap: 4px;
    }

    .asistencia-form {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    .asistencia-form label {
      display: flex;
      flex-direction: column;
      gap: 4px;
      color: var(--ink-2);
      font-size: 12.5px;
      font-weight: 600;
    }

    .asistencia-form input:not([type='checkbox']),
    .asistencia-form select {
      width: 100%;
      box-sizing: border-box;
      padding: 8px 10px;
      border: 1px solid var(--line);
      border-radius: 8px;
      background: var(--paper);
      color: var(--ink);
      font: inherit;
      font-weight: 400;
    }

    .asistencia-check {
      flex-direction: row !important;
      align-items: center;
      gap: 8px !important;
      font-weight: 500;
    }

    .asistencia-confirmar-texto {
      margin: 0;
      color: var(--ink-2);
      font-size: 13px;
      line-height: 1.5;
    }
  `,
})
export class EventoPanelComponent {
  readonly evento = input<EventoCaso | null>(null);
  /** `evento_canonico_id` de `core.evento` para la sección de asistencia. */
  readonly eventoCanonicoId = input<string | null>(null);
  readonly tipos = input<readonly OpcionTipoHecho[]>([]);
  readonly cargandoTipos = input(false);
  readonly codigoCaso = input<string>('');
  readonly puedeModificar = input(true);
  readonly guardando = input(false);
  readonly errorGuardado = input<string | null>(null);

  readonly cerrar = output<void>();

  /** Cierra con la animación de salida y luego avisa al contenedor. */
  cerrarConSalida(): void {
    salirModal(this.panel()?.nativeElement, () => this.cerrar.emit());
  }
  readonly guardar = output<CuerpoEvento>();

  readonly borrador = signal<BorradorEvento>({
    fecha: '',
    tipo: '',
    descripcion: '',
    evidencia: '',
    critico: false,
  });
  readonly mensajeLocal = signal<string | null>(null);

  /**
   * Opciones del `<select>`: el catálogo más el tipo actual si aún no ha llegado
   * la respuesta, con «Otro» siempre al final. Así el valor precargado no se
   * pierde mientras carga.
   */
  readonly opcionesTipo = computed<OpcionTipoHecho[]>(() => {
    const base = this.tipos();
    const actual = this.borrador().tipo.trim();
    const opciones =
      !actual || base.some((opcion) => opcion.valor === actual)
        ? [...base]
        : [{ valor: actual, etiqueta: actual }, ...base];
    // `sort` es estable: el resto del catálogo conserva su orden original.
    return opciones.sort((a, b) => Number(esTipoOtro(a)) - Number(esTipoOtro(b)));
  });

  private readonly panel = viewChild<ElementRef<HTMLElement>>('panel');
  private readonly destruccion = inject(DestroyRef);
  private readonly http = inject(HttpClient);
  private readonly capacidades = inject(CapacidadesService);

  /* ------------------------------------------------------------------ */
  /* Asistencia al evento (`core.evento_asistencia`)                      */
  /* ------------------------------------------------------------------ */

  readonly puedeEliminarAsistencia = computed(() => this.capacidades.puedeEliminar());
  readonly puedeVerPiiAsistencia = computed(() => this.capacidades.puedeVerPii());

  readonly idEventoAsistencia = computed(
    () => this.eventoCanonicoId()?.trim() || this.evento()?.id || null,
  );

  private readonly asistenciaConsulta = consulta<AsistenciaEventoItem[]>({
    fuente: () => {
      const id = this.idEventoAsistencia();
      return id ? urlApi(`/v1/eventos/${encodeURIComponent(id)}/asistencia`) : null;
    },
    esquema: aAsistenciaDeEvento,
  });

  readonly asistentes = computed(() => this.asistenciaConsulta.valor() ?? []);
  readonly asistenciaCargando = computed(
    () => this.asistenciaConsulta.estado() === 'cargando',
  );
  readonly asistenciaError = computed(
    () => this.asistenciaConsulta.error()?.message ?? null,
  );
  readonly asistenciaDisponible = computed(
    () =>
      this.asistenciaConsulta.estado() === 'listo' ||
      this.asistenciaConsulta.estado() === 'cargando',
  );
  readonly mostrarAsistencia = computed(
    () =>
      this.asistenciaDisponible() &&
      (this.asistentes().length > 0 || this.puedeModificar()),
  );

  readonly asistenciaModalAbierto = signal(false);
  readonly asistenciaEditando = signal<AsistenciaEventoItem | null>(null);
  readonly asistenciaForm = signal<AsistenciaFormulario>({
    actorUid: '',
    asistio: true,
    organizacionId: '',
    cargo: '',
    nombreOriginal: '',
    dni: '',
    fuente: '',
  });
  readonly asistenciaGuardando = signal(false);
  readonly asistenciaErrorForm = signal<string | null>(null);

  readonly asistenciaAEliminar = signal<AsistenciaEventoItem | null>(null);
  readonly asistenciaEliminando = signal(false);
  readonly asistenciaErrorEliminar = signal<string | null>(null);

  /** Elemento que tenía el foco al abrir, para devolvérselo al cerrar. */
  private readonly focoPrevio =
    typeof document === 'undefined' ? null : (document.activeElement as HTMLElement | null);

  constructor() {
    afterNextRender(() => this.panel()?.nativeElement.focus({ preventScroll: true }));

    // El panel se cierra con Escape, con el clic fuera o con la ✕: ya no hay
    // guarda por cambios escritos.
    const alEscape = (evento: KeyboardEvent): void => {
      if (evento.key !== 'Escape') return;
      // Un modal de asistencia encima gestiona su propio Escape.
      if (this.asistenciaModalAbierto() || this.asistenciaAEliminar()) return;
      evento.preventDefault();
      this.cerrarConSalida();
    };
    document.addEventListener('keydown', alEscape);
    this.destruccion.onDestroy(() => {
      document.removeEventListener('keydown', alEscape);
      this.focoPrevio?.focus?.();
    });

    // El borrador se precarga con el hecho abierto (vacío en el alta) y se
    // reinicia si el contenedor cambia de hecho.
    effect(() => {
      const evento = this.evento();
      this.borrador.set({
        fecha: evento?.fecha ?? '',
        tipo: evento?.tipo ?? '',
        descripcion: evento?.descripcion ?? '',
        evidencia: evento?.evidencia ?? '',
        critico: evento?.critico ?? false,
      });
      this.asistenciaModalAbierto.set(false);
      this.asistenciaEditando.set(null);
      this.asistenciaAEliminar.set(null);
    });
  }

  campo(clave: CampoBorrador, evento: Event): void {
    const objetivo = evento.target as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
    const valor = objetivo.value;
    this.borrador.update((actual) => ({ ...actual, [clave]: valor }));
  }

  alCambiarCritico(evento: Event): void {
    const marcado = (evento.target as HTMLInputElement).checked;
    this.borrador.update((actual) => ({ ...actual, critico: marcado }));
  }

  alEnviarFormulario(evento: Event): void {
    evento.preventDefault();
    this.guardarCambios();
  }

  guardarCambios(): void {
    if (!this.puedeModificar() || this.guardando()) return;

    const borrador = this.borrador();
    const descripcion = borrador.descripcion.trim();
    if (!descripcion) {
      this.mensajeLocal.set('La descripción del hecho es obligatoria.');
      return;
    }

    const fecha = borrador.fecha.trim() || null;
    const tipo = borrador.tipo.trim() || null;
    const evidencia = borrador.evidencia.trim() || null;
    const actual = this.evento();

    if (!actual) {
      // Alta: la fecha vacía la completa el servidor con la del día.
      const cambios: CuerpoEvento = { descripcion };
      if (fecha) cambios.fecha = fecha;
      if (tipo) cambios.tipoHecho = tipo;
      if (evidencia) cambios.evidencia = evidencia;
      if (borrador.critico) cambios.critico = true;
      this.mensajeLocal.set(null);
      this.guardar.emit(cambios);
      return;
    }

    // Edición: sólo los campos que cambian. La fecha no se vacía porque la
    // columna es NOT NULL; dejarla igual no genera cambio.
    const cambios: CuerpoEvento = {};
    if (descripcion !== actual.descripcion.trim()) cambios.descripcion = descripcion;
    if (fecha && fecha !== (actual.fecha || null)) cambios.fecha = fecha;
    if (tipo !== (actual.tipo || null)) cambios.tipoHecho = tipo;
    if (evidencia !== (actual.evidencia || null)) cambios.evidencia = evidencia;
    if (borrador.critico !== actual.critico) cambios.critico = borrador.critico;

    if (Object.keys(cambios).length === 0) {
      this.mensajeLocal.set('No hay cambios que guardar.');
      return;
    }

    this.mensajeLocal.set(null);
    this.guardar.emit(cambios);
  }

  alTecla(evento: KeyboardEvent): void {
    if (evento.key === 'Tab') this.atraparFoco(evento);
  }

  /* ------------------------------------------------------------------ */
  /* Asistencia al evento (`core.evento_asistencia`)                      */
  /* ------------------------------------------------------------------ */

  abrirNuevaAsistencia(): void {
    if (!this.puedeModificar()) return;
    this.asistenciaEditando.set(null);
    this.asistenciaForm.set({
      actorUid: '',
      asistio: true,
      organizacionId: '',
      cargo: '',
      nombreOriginal: '',
      dni: '',
      fuente: '',
    });
    this.asistenciaErrorForm.set(null);
    this.asistenciaModalAbierto.set(true);
  }

  abrirEditarAsistencia(item: AsistenciaEventoItem): void {
    if (!this.puedeModificar()) return;
    this.asistenciaEditando.set(item);
    this.asistenciaForm.set({
      actorUid: item.actorUid,
      asistio: item.asistio,
      organizacionId: item.organizacionId ?? '',
      cargo: item.cargo ?? '',
      nombreOriginal: item.nombreOriginal ?? '',
      dni: item.dni ?? '',
      fuente: item.fuente ?? '',
    });
    this.asistenciaErrorForm.set(null);
    this.asistenciaModalAbierto.set(true);
  }

  cerrarAsistenciaModal(): void {
    if (this.asistenciaGuardando()) return;
    this.asistenciaModalAbierto.set(false);
    this.asistenciaErrorForm.set(null);
  }

  actualizarAsistenciaCampo(
    campo: 'actorUid' | 'organizacionId' | 'cargo' | 'nombreOriginal' | 'dni' | 'fuente',
    evento: Event,
  ): void {
    const valor = (evento.target as HTMLInputElement).value;
    this.asistenciaForm.update((actual) => ({ ...actual, [campo]: valor }));
  }

  actualizarAsistenciaAsistio(evento: Event): void {
    this.asistenciaForm.update((actual) => ({
      ...actual,
      asistio: (evento.target as HTMLInputElement).checked,
    }));
  }

  guardarAsistencia(evento: Event): void {
    evento.preventDefault();
    const idEvento = this.idEventoAsistencia();
    if (!idEvento || !this.puedeModificar() || this.asistenciaGuardando()) return;

    const form = this.asistenciaForm();
    const actorUid = form.actorUid.trim();
    if (!actorUid) {
      this.asistenciaErrorForm.set('El actor es obligatorio.');
      return;
    }

    const payload: Record<string, unknown> = {
      asistio: form.asistio,
      organizacionId: form.organizacionId.trim() || null,
      cargo: form.cargo.trim() || null,
      nombreOriginal: form.nombreOriginal.trim() || null,
      dni: form.dni.trim() || null,
      fuente: form.fuente.trim() || null,
    };
    const actual = this.asistenciaEditando();
    if (!actual) payload['actorUid'] = actorUid;

    const url = actual
      ? urlApi(
          `/v1/eventos/${encodeURIComponent(idEvento)}/asistencia/${encodeURIComponent(actual.actorUid)}`,
        )
      : urlApi(`/v1/eventos/${encodeURIComponent(idEvento)}/asistencia`);
    const peticion = actual
      ? this.http.patch<unknown>(url, payload)
      : this.http.post<unknown>(url, payload);

    this.asistenciaGuardando.set(true);
    this.asistenciaErrorForm.set(null);
    peticion.pipe(takeUntilDestroyed(this.destruccion)).subscribe({
      next: () => {
        this.asistenciaGuardando.set(false);
        this.asistenciaModalAbierto.set(false);
        this.asistenciaConsulta.recargar();
      },
      error: (fallo: unknown) => {
        this.asistenciaGuardando.set(false);
        this.asistenciaErrorForm.set(
          aErrorApi(fallo, 'No se pudo guardar la asistencia.').message,
        );
      },
    });
  }

  solicitarEliminarAsistencia(item: AsistenciaEventoItem): void {
    if (!this.puedeEliminarAsistencia()) return;
    this.asistenciaAEliminar.set(item);
    this.asistenciaErrorEliminar.set(null);
  }

  cancelarEliminarAsistencia(): void {
    if (this.asistenciaEliminando()) return;
    this.asistenciaAEliminar.set(null);
    this.asistenciaErrorEliminar.set(null);
  }

  confirmarEliminarAsistencia(): void {
    const idEvento = this.idEventoAsistencia();
    const item = this.asistenciaAEliminar();
    if (
      !idEvento ||
      !item ||
      !this.puedeEliminarAsistencia() ||
      this.asistenciaEliminando()
    ) {
      return;
    }

    this.asistenciaEliminando.set(true);
    this.asistenciaErrorEliminar.set(null);
    this.http
      .delete<unknown>(
        urlApi(
          `/v1/eventos/${encodeURIComponent(idEvento)}/asistencia/${encodeURIComponent(item.actorUid)}`,
        ),
      )
      .pipe(takeUntilDestroyed(this.destruccion))
      .subscribe({
        next: () => {
          this.asistenciaEliminando.set(false);
          this.asistenciaAEliminar.set(null);
          this.asistenciaConsulta.recargar();
        },
        error: (fallo: unknown) => {
          this.asistenciaEliminando.set(false);
          this.asistenciaErrorEliminar.set(
            aErrorApi(fallo, 'No se pudo quitar el asistente.').message,
          );
        },
      });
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
