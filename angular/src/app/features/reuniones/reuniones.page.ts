import { HttpClient } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { firstValueFrom } from 'rxjs';

import { urlApi } from '../../core/config/entorno';
import { diaIso, hoyIso } from '../../core/fecha/zona-horaria';
import {
  TAMANO_PAGINA,
  normalizarColeccion,
  paramsDePagina,
  urlConParametros,
  type Coleccion,
} from '../../core/http/coleccion';
import { consulta } from '../../core/http/consulta';
import { aErrorApi } from '../../core/http/errores';
import { CapacidadesService } from '../../core/permisos/capacidades.service';
import { SectorService } from '../../core/sector/sector.service';
import {
  ayudaAmbitoSectorista,
  parametroRegiones,
} from '../../core/sector/sector-filtro';
import { REGIONES_UBIGEO } from '../../core/territorio/ubigeo';
import { formatearFecha } from '../../shared/formato-fecha';
import { IconoComponent } from '../../shared/ui/icono.component';
import {
  OrdenListadoComponent,
  ordenListadoDeSort,
  sortDeOrdenListado,
} from '../../shared/ui/orden-listado.component';
import { PaginacionComponent } from '../../shared/ui/paginacion.component';
import { crearOrdenServidorUrl } from '../../shared/ui/orden-tabla';
import { resolverLista, usarPreferenciasLista } from '../../shared/ui/preferencias-lista';
import { crearSenalRecienCreado } from '../../shared/ui/recien-creado';
import { ThOrdenDirective } from '../../shared/ui/th-orden.directive';
import { ReunionModalComponent } from './reunion-modal.component';

/** Término mínimo para buscar un actor en el historial de asistencia. */
const MIN_BUSQUEDA = 2;
/** Tope de candidatos que se listan al buscar actores. */
const TAMANO_BUSQUEDA = 8;

type ReunionFila = {
  id: string;
  codigo: string | null;
  titulo: string | null;
  /** `YYYY-MM-DD` en horario de Lima (lo emite el endpoint de resultados). */
  fecha: string;
  lugar: string | null;
  casoCodigo: string | null;
  casoNombre: string | null;
  asistentes: number;
};

type Candidato = {
  actorId: string;
  nombre: string;
  cargo: string | null;
};

type EventoFila = {
  eventoCanonicoId: string;
  fecha: string | null;
  lugar: string | null;
  tema: string | null;
  totalAsistencias: number | null;
  actoresUnicos: number | null;
  totalFirmas: number | null;
  ospasDistintas: number | null;
};

type AsistenciaEvento = {
  eventoCanonicoId: string;
  fecha: string | null;
  lugar: string | null;
  tema: string | null;
  asistio: boolean;
};

function aEventoFila(bruto: unknown): EventoFila | null {
  if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return null;
  const r = bruto as Record<string, unknown>;
  const id = texto(r['eventoCanonicoId']);
  if (!id) return null;
  const numeroONull = (valor: unknown): number | null =>
    typeof valor === 'number' && Number.isFinite(valor) ? valor : null;
  return {
    eventoCanonicoId: id,
    fecha: textoONull(r['fecha']),
    lugar: textoONull(r['lugar']),
    tema: textoONull(r['tema']),
    totalAsistencias: numeroONull(r['totalAsistencias']),
    actoresUnicos: numeroONull(r['actoresUnicos']),
    totalFirmas: numeroONull(r['totalFirmas']),
    ospasDistintas: numeroONull(r['ospasDistintas']),
  };
}

function aAsistenciaEvento(bruto: unknown): AsistenciaEvento | null {
  if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return null;
  const r = bruto as Record<string, unknown>;
  const id = texto(r['eventoCanonicoId']);
  if (!id) return null;
  return {
    eventoCanonicoId: id,
    fecha: textoONull(r['fecha']),
    lugar: textoONull(r['lugar']),
    tema: textoONull(r['tema']),
    asistio: r['asistio'] === true,
  };
}

function texto(valor: unknown): string {
  return typeof valor === 'string' ? valor : '';
}

function textoONull(valor: unknown): string | null {
  const limpio = texto(valor).trim();
  return limpio ? limpio : null;
}

function numero(valor: unknown): number {
  if (typeof valor === 'number' && Number.isFinite(valor)) return valor;
  const convertido = Number(valor);
  return Number.isFinite(convertido) ? convertido : 0;
}

/** Una fila del listado; se descarta la que no traiga identificador. */
function aReunionFila(bruto: unknown): ReunionFila | null {
  if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return null;
  const registro = bruto as Record<string, unknown>;
  const id = texto(registro['id']);
  if (!id) return null;
  return {
    id,
    codigo: textoONull(registro['codigo']),
    titulo: textoONull(registro['titulo']),
    fecha: texto(registro['fecha']),
    lugar: textoONull(registro['lugar']),
    casoCodigo: textoONull(registro['casoCodigo']),
    casoNombre: textoONull(registro['casoNombre']),
    asistentes: numero(registro['asistentes']),
  };
}

function mapearColeccion(bruto: unknown): Coleccion<ReunionFila> {
  const coleccion = normalizarColeccion<unknown>(bruto);
  return {
    ...coleccion,
    elementos: coleccion.elementos
      .map(aReunionFila)
      .filter((fila): fila is ReunionFila => fila !== null),
  };
}

function aCandidato(bruto: unknown): Candidato | null {
  if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return null;
  const registro = bruto as Record<string, unknown>;
  const actorId = texto(registro['id']);
  if (!actorId) return null;
  return {
    actorId,
    nombre: texto(registro['nombre']) || 'Sin nombre',
    cargo: textoONull(registro['cargo']),
  };
}

/**
 * Reuniones de diálogo como mesa de trabajo (CRM).
 *
 * El listado paginado se lee de `GET /v1/resultados/reuniones`. Al abrir una
 * reunión se monta `app-reunion-modal`, que concentra la ficha, la edición de
 * participantes, el botón «Tomar foto de la lista de asistencia» y el inicio de
 * la reunión. El mismo modal se abre sin preselección desde la vista de Eventos
 * y desde Espacios de diálogo (`/mesas`).
 *
 * La base NO tiene una columna de estado de reunión. Lo más cercano es el par
 * `fecha` + `programada`: «iniciar la reunión ahora» mueve `fecha` al instante
 * actual y marca `programada = false` (ver `PATCH /api/v1/reuniones/{id}`).
 *
 * Las reuniones con fecha anterior a hoy se atenúan con `var(--muted)` sin tocar
 * la selección del texto: siguen siendo legibles y copiables.
 */
@Component({
  selector: 'app-reuniones',
  imports: [
    RouterLink,
    IconoComponent,
    OrdenListadoComponent,
    PaginacionComponent,
    ReunionModalComponent,
    ThOrdenDirective,
  ],
  templateUrl: './reuniones.page.html',
  styleUrl: './reuniones.page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReunionesPage {
  private readonly http = inject(HttpClient);
  private readonly ruta = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destruccion = inject(DestroyRef);
  private readonly sector = inject(SectorService);
  private readonly capacidades = inject(CapacidadesService);

  readonly puedeEditar = this.capacidades.puedeEditar;

  readonly q = signal('');
  readonly pagina = signal(1);
  readonly tamano = signal(TAMANO_PAGINA);
  /** `null` = ámbito del sectorista; `''` = todas; nombre = región concreta. */
  readonly region = signal<string | null>(null);
  readonly regiones = REGIONES_UBIGEO.map((region) => region.nombre);

  readonly regionesEfectivas = computed(() => {
    const region = this.region();
    if (region === null) return this.sector.regiones();
    return region === '' ? [] : [region];
  });
  readonly ambitoSectorista = computed(() => this.sector.regiones());
  readonly usaAmbito = computed(
    () => this.region() === null && this.ambitoSectorista().length > 0,
  );
  readonly etiquetaAmbito = computed(() =>
    ayudaAmbitoSectorista(this.sector.nombreActivo(), this.sector.regiones()),
  );
  readonly valorRegion = computed(() => {
    const region = this.region();
    if (region === null) return this.sector.regiones().length > 0 ? '__ambito__' : '';
    return region;
  });
  /** Orden en el servidor: `sort=clave:dir,clave:dir` sobre todos los registros. */
  readonly ordenUrl = signal(
    this.ruta.snapshot?.queryParamMap?.get('sort') ?? '',
  );

  /** Orden guardado en la cuenta del usuario. */
  private readonly prefsLista = usarPreferenciasLista('reuniones');

  /** Orden efectivo: URL explícita > preferencia guardada > defecto. */
  private readonly ordenEfectivo = computed(() =>
    resolverLista(this.ordenUrl(), this.prefsLista.orden(), ''),
  );

  /** Opción del selector de orden estándar (reciente / alfabético). */
  readonly ordenListado = computed(() => ordenListadoDeSort(this.ordenEfectivo(), 'titulo'));

  readonly orden = crearOrdenServidorUrl({
    leer: () => this.ordenEfectivo(),
    escribir: (sort) => this.escribirOrden(sort),
  });

  private readonly listado = consulta<Coleccion<ReunionFila>>({
    fuente: () => this.urlListado(),
    esquema: mapearColeccion,
  });

  readonly estado = this.listado.estado;
  readonly error = this.listado.error;
  readonly reuniones = computed(() => this.listado.valor()?.elementos ?? []);
  readonly total = computed(() => this.listado.valor()?.total ?? 0);

  /** Modal de reunión compartido: abierto con o sin reunión preseleccionada. */
  readonly descargandoLista = signal<string | null>(null);
  readonly errorDescarga = signal<string | null>(null);

  readonly modalReunionAbierto = signal(false);
  readonly tituloInicial = signal('');
  /** Modo «buscar o crear»: el buscador queda enfocado y listo para escribir. */
  readonly modoCrear = signal(false);
  readonly buscarInput = viewChild<ElementRef<HTMLInputElement>>('buscarReunion');
  readonly reunionSeleccionada = signal<ReunionFila | null>(null);
  /** Reunión a cargar por id cuando se llega con `?abrir=<id>`. */
  readonly reunionIdAbierta = signal<string | null>(null);

  /** Vista activa: por defecto reuniones; `?vista=eventos` muestra los eventos. */
  readonly vista = signal<'reuniones' | 'eventos'>('reuniones');

  /** Desplegable de «Búsqueda avanzada»: la región es un filtro, no un control fijo. */
  readonly avanzadaAbierta = signal(false);

  /** Filtros del panel avanzado activos (región elegida explícitamente). */
  readonly filtrosAvanzadosActivos = computed(() => (this.region() !== null ? 1 : 0));

  private readonly senalRecienCreado = crearSenalRecienCreado();
  readonly recienCreado = this.senalRecienCreado.recienCreado;
  /** `true` mientras el modal se abrió como alta: el primer `actualizado` es creación. */
  private creandoReunion = false;

  /** Buscador de actor para su historial de asistencia. */
  readonly busquedaAsistencia = signal('');
  readonly resultadosAsistencia = signal<Candidato[]>([]);
  readonly buscandoAsistencia = signal(false);
  readonly errorAsistencia = signal<string | null>(null);
  readonly actorAsistencia = signal<Candidato | null>(null);
  readonly asistenciaEventos = signal<AsistenciaEvento[]>([]);
  readonly cargandoAsistencia = signal(false);

  private readonly eventosRecurso = consulta<Coleccion<EventoFila>>({
    fuente: () =>
      urlConParametros(urlApi('/v1/eventos'), paramsDePagina({ pagina: 1, tamano: 100 })),
    esquema: (bruto) => {
      const coleccion = normalizarColeccion<unknown>(bruto);
      return {
        ...coleccion,
        elementos: coleccion.elementos
          .map(aEventoFila)
          .filter((evento): evento is EventoFila => evento !== null),
      } satisfies Coleccion<EventoFila>;
    },
  });

  readonly eventos = computed(() => this.eventosRecurso.valor()?.elementos ?? []);
  readonly estadoEventos = this.eventosRecurso.estado;
  readonly errorEventos = this.eventosRecurso.error;

  private tokenAsistencia = 0;
  private temporizadorAsistencia?: ReturnType<typeof setTimeout>;

  constructor() {
    this.ruta.queryParamMap.pipe(takeUntilDestroyed(this.destruccion)).subscribe((params) => {
      const vista = params.get('vista');
      this.vista.set(vista === 'eventos' ? 'eventos' : 'reuniones');
      this.ordenUrl.set(params.get('sort') ?? '');

      const registrar = params.get('registrar');
      if (registrar === 'reunion' || registrar === 'evento') {
        if (registrar === 'evento') this.vista.set('eventos');
        this.modoCrear.set(true);
        this.tituloInicial.set(params.get('titulo')?.trim() ?? '');
        this.q.set('');
        this.pagina.set(1);
        setTimeout(() => {
          window.scrollTo({ top: 0, behavior: 'smooth' });
          this.buscarInput()?.nativeElement.focus();
        }, 0);
        void this.router.navigate([], {
          relativeTo: this.ruta,
          queryParams: { registrar: null, titulo: null },
          queryParamsHandling: 'merge',
          replaceUrl: true,
        });
        return;
      }

      const abrir = params.get('abrir')?.trim();
      if (!abrir) return;
      this.reunionIdAbierta.set(abrir);
      this.reunionSeleccionada.set(null);
      this.modalReunionAbierto.set(true);
    });
    this.destruccion.onDestroy(() => {
      clearTimeout(this.temporizadorAsistencia);
      this.senalRecienCreado.limpiar();
    });
  }

  /** `true` si la reunión es anterior a hoy en Lima (se pinta atenuada). */
  esPasada(fecha: string | null | undefined): boolean {
    const dia = diaIso(fecha);
    return !!dia && dia < hoyIso();
  }

  fechaTexto(valor: string | null | undefined): string {
    return formatearFecha(valor);
  }

  buscar(evento: Event): void {
    this.q.set((evento.target as HTMLInputElement).value);
    this.pagina.set(1);
  }

  cambiarPagina(pagina: number): void {
    this.pagina.set(pagina);
  }

  cambiarTamano(tamano: number): void {
    this.tamano.set(tamano);
    this.pagina.set(1);
  }

  recargar(): void {
    this.listado.recargar();
  }

  /** Descarga las listas de asistencia de una reunión en Excel o PDF. */
  descargarLista(
    reunion: ReunionFila,
    formato: 'pdf' | 'xlsx',
    evento?: Event,
  ): void {
    evento?.stopPropagation();
    if (this.descargandoLista()) return;
    const clave = `${reunion.id}:${formato}`;
    this.descargandoLista.set(clave);
    this.errorDescarga.set(null);
    const url = urlConParametros(
      urlApi(`/v1/reuniones/${encodeURIComponent(reunion.id)}/lista-asistencia/pdf`),
      { formato },
    );
    this.http
      .get(url, { observe: 'response', responseType: 'blob' })
      .subscribe({
        next: (respuesta) => {
          this.descargandoLista.set(null);
          const blob = respuesta.body;
          if (!blob) {
            this.errorDescarga.set('La API no devolvió el archivo.');
            return;
          }
          const nombre = `listas-asistencia-${reunion.codigo || reunion.id}.${formato}`;
          const enlace = document.createElement('a');
          const objectUrl = URL.createObjectURL(blob);
          enlace.href = objectUrl;
          enlace.download = nombre;
          enlace.click();
          window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
        },
        error: (fallo: unknown) => {
          this.descargandoLista.set(null);
          this.errorDescarga.set(
            aErrorApi(fallo, 'No se pudo descargar la lista de asistencia.').message,
          );
        },
      });
  }

  abrir(reunion: ReunionFila): void {
    this.creandoReunion = false;
    this.reunionIdAbierta.set(null);
    this.reunionSeleccionada.set(reunion);
    this.modalReunionAbierto.set(true);
  }

  /** Botón «Nueva reunión»: lleva arriba y enfoca el buscador en modo crear. */
  activarBuscarOCrear(): void {
    if (!this.puedeEditar()) return;
    this.modoCrear.set(true);
    this.tituloInicial.set('');
    this.q.set('');
    this.pagina.set(1);
    setTimeout(() => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      this.buscarInput()?.nativeElement.focus();
    }, 0);
  }

  /** Enter en el buscador: abre la coincidencia exacta o crea con el texto. */
  alEnterBuscar(evento: Event): void {
    const texto = (evento.target as HTMLInputElement).value.trim();
    if (!texto) return;
    const norm = texto.toLowerCase();
    const exacta = this.reuniones().find(
      (reunion) =>
        (reunion.codigo ?? '').toLowerCase() === norm ||
        (reunion.titulo ?? '').toLowerCase() === norm,
    );
    if (exacta) {
      this.abrir(exacta);
      return;
    }
    this.abrirModalReunion(texto);
  }

  /** Abre el modal sin reunión preseleccionada (vista de Eventos). */
  abrirModalReunion(titulo = ''): void {
    this.creandoReunion = true;
    this.reunionIdAbierta.set(null);
    this.reunionSeleccionada.set(null);
    this.tituloInicial.set(titulo.trim());
    this.modalReunionAbierto.set(true);
  }

  /**
   * Clic en una fila de Eventos: abre el modal de reunión.
   *
   * `GET /v1/eventos` no expone una relación directa con `core.reuniones_dialogo`
   * ni un detalle por evento; por eso el modal abre en modo nueva reunión y el
   * evento queda como contexto visual, sin inventar un identificador de reunión.
   */
  abrirEvento(_evento: EventoFila): void {
    this.abrirModalReunion();
  }

  cerrarModalReunion(): void {
    this.creandoReunion = false;
    this.modalReunionAbierto.set(false);
    this.reunionSeleccionada.set(null);
    this.reunionIdAbierta.set(null);
  }

  alActualizarReunion(): void {
    if (this.creandoReunion) {
      this.creandoReunion = false;
      this.senalRecienCreado.marcar();
    }
    this.listado.recargar();
  }

  private urlListado(): string {
    return urlConParametros(urlApi('/v1/resultados/reuniones'), {
      q: this.q().trim(),
      regiones: parametroRegiones(this.regionesEfectivas()) ?? '',
      sort: this.ordenEfectivo(),
      ...paramsDePagina({ pagina: this.pagina(), tamano: this.tamano() }),
    });
  }

  cambiarRegion(evento: Event): void {
    const valor = (evento.target as HTMLSelectElement).value;
    this.region.set(valor === '__ambito__' ? null : valor);
    this.pagina.set(1);
    this.listado.recargar();
  }

  cambiarOrdenListado(valor: string): void {
    this.escribirOrden(sortDeOrdenListado(valor, 'titulo'));
  }

  limpiar(): void {
    this.q.set('');
    this.region.set(null);
    this.pagina.set(1);
    this.listado.recargar();
  }

  private escribirOrden(sort: string): void {
    this.prefsLista.guardarOrden(sort);
    this.ordenUrl.set(sort);
    this.pagina.set(1);
    void this.router.navigate([], {
      relativeTo: this.ruta,
      queryParams: { sort: sort || null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  alternarAvanzada(): void {
    this.avanzadaAbierta.update((abierto) => !abierto);
  }

  buscarAsistencia(evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    this.busquedaAsistencia.set(valor);
    clearTimeout(this.temporizadorAsistencia);
    this.temporizadorAsistencia = setTimeout(() => void this.buscarActorAsistencia(valor), 250);
  }

  private async buscarActorAsistencia(textoBruto: string): Promise<void> {
    const termino = textoBruto.trim();
    this.tokenAsistencia += 1;
    const token = this.tokenAsistencia;
    this.errorAsistencia.set(null);

    if (termino.length < MIN_BUSQUEDA) {
      this.resultadosAsistencia.set([]);
      this.buscandoAsistencia.set(false);
      return;
    }

    this.buscandoAsistencia.set(true);
    try {
      const bruto = await firstValueFrom(
        this.http.get<unknown>(
          urlConParametros(urlApi('/v1/actors'), {
            q: termino,
            ...paramsDePagina({ pagina: 1, tamano: TAMANO_BUSQUEDA }),
          }),
        ),
      );
      if (token !== this.tokenAsistencia) return;
      const coleccion = normalizarColeccion<unknown>(bruto);
      this.resultadosAsistencia.set(
        coleccion.elementos
          .map(aCandidato)
          .filter((candidato): candidato is Candidato => candidato !== null),
      );
    } catch (fallo) {
      if (token !== this.tokenAsistencia) return;
      this.errorAsistencia.set(aErrorApi(fallo, 'No se pudo buscar el actor.').message);
    } finally {
      if (token === this.tokenAsistencia) this.buscandoAsistencia.set(false);
    }
  }

  async verAsistencia(candidato: Candidato): Promise<void> {
    this.actorAsistencia.set(candidato);
    this.asistenciaEventos.set([]);
    this.errorAsistencia.set(null);
    this.cargandoAsistencia.set(true);
    try {
      const bruto = await firstValueFrom(
        this.http.get<unknown>(
          urlConParametros(urlApi('/v1/eventos/asistencia'), { actor: candidato.actorId }),
        ),
      );
      const registro = (bruto ?? {}) as Record<string, unknown>;
      const lista = Array.isArray(registro['eventos']) ? registro['eventos'] : [];
      this.asistenciaEventos.set(
        lista
          .map(aAsistenciaEvento)
          .filter((evento): evento is AsistenciaEvento => evento !== null),
      );
    } catch (fallo) {
      this.errorAsistencia.set(
        aErrorApi(fallo, 'No se pudo cargar el historial de asistencia.').message,
      );
    } finally {
      this.cargandoAsistencia.set(false);
    }
  }
}
