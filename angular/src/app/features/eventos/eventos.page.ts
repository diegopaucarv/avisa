import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { map } from 'rxjs';

import { urlApi } from '../../core/config/entorno';
import {
  TAMANO_PAGINA,
  normalizarColeccion,
  paramsDePagina,
  urlConParametros,
  type Coleccion,
} from '../../core/http/coleccion';
import { consulta } from '../../core/http/consulta';
import { CapacidadesService } from '../../core/permisos/capacidades.service';
import { aCaso } from '../../dominio/mapeo';
import { formatearFecha } from '../../shared/formato-fecha';
import { EMOJI_SECCION } from '../../shared/ui/entidad-emojis';
import { IconoComponent } from '../../shared/ui/icono.component';
import { ModalPanelComponent } from '../../shared/ui/modal-panel.component';
import {
  OrdenListadoComponent,
  ordenListadoDeSort,
  sortDeOrdenListado,
} from '../../shared/ui/orden-listado.component';
import { PaginacionComponent } from '../../shared/ui/paginacion.component';
import { resolverLista, usarPreferenciasLista } from '../../shared/ui/preferencias-lista';
import {
  CeldaTablaDirectiva,
  TablaComponent,
  type ColumnaTabla,
} from '../../shared/ui/tabla.component';

type FiltrosEventos = {
  q: string;
  desde: string;
  hasta: string;
  sort: string;
  pagina: number;
  tamano: number;
};

const FILTROS_INICIALES: FiltrosEventos = {
  q: '',
  desde: '',
  hasta: '',
  sort: '',
  pagina: 1,
  tamano: TAMANO_PAGINA,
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
  casoId: string | null;
  reunionId: string | null;
  mesaId: string | null;
  compromisoId: string | null;
};

type CasoOpcion = {
  codigo: string;
  titulo: string;
};

function textoONull(valor: unknown): string | null {
  return typeof valor === 'string' && valor.trim() ? valor.trim() : null;
}

function numeroONull(valor: unknown): number | null {
  if (typeof valor === 'number' && Number.isFinite(valor)) return valor;
  if (typeof valor === 'string' && valor.trim() && !Number.isNaN(Number(valor))) {
    return Number(valor);
  }
  return null;
}

function aEventoFila(bruto: unknown): EventoFila | null {
  if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return null;
  const registro = bruto as Record<string, unknown>;
  const id =
    textoONull(registro['eventoCanonicoId']) ?? textoONull(registro['evento_canonico_id']);
  if (!id) return null;

  return {
    eventoCanonicoId: id,
    fecha: textoONull(registro['fecha']),
    lugar: textoONull(registro['lugar']),
    tema: textoONull(registro['tema']),
    totalAsistencias:
      numeroONull(registro['totalAsistencias']) ?? numeroONull(registro['total_asistencias']),
    actoresUnicos:
      numeroONull(registro['actoresUnicos']) ?? numeroONull(registro['actores_unicos']),
    totalFirmas: numeroONull(registro['totalFirmas']) ?? numeroONull(registro['total_firmas']),
    ospasDistintas:
      numeroONull(registro['ospasDistintas']) ?? numeroONull(registro['ospas_distintas']),
    casoId: textoONull(registro['casoId']) ?? textoONull(registro['caso_id']),
    reunionId: textoONull(registro['reunionId']) ?? textoONull(registro['reunion_id']),
    mesaId: textoONull(registro['mesaId']) ?? textoONull(registro['mesa_id']),
    compromisoId:
      textoONull(registro['compromisoId']) ?? textoONull(registro['compromiso_id']),
  };
}

/**
 * Eventos (sesiones) registrados en `core.evento`.
 *
 * El listado se lee de `GET /api/v1/eventos` con búsqueda por identificador,
 * lugar o tema, filtro de fechas y paginación de servidor. Los filtros viven en
 * la URL con `replaceUrl` para no llenar el historial.
 *
 * «Nuevo evento» abre un diálogo para elegir el caso al que pertenece el hecho
 * y lleva a la vista de alta (`/repositorios/casos/eventos/nuevo`), que reutiliza
 * `app-evento-panel` y persiste contra `POST /v1/cases/{codigo}/events`.
 */
@Component({
  selector: 'app-eventos',
  imports: [
    IconoComponent,
    ModalPanelComponent,
    OrdenListadoComponent,
    PaginacionComponent,
    TablaComponent,
    CeldaTablaDirectiva,
  ],
  templateUrl: './eventos.page.html',
  styleUrl: './eventos.page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EventosPage {
  /** Orden guardado en la cuenta del usuario. */
  private readonly prefsLista = usarPreferenciasLista('eventos');
  private readonly ruta = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destruccion = inject(DestroyRef);

  readonly capacidades = inject(CapacidadesService);
  readonly emojiEvento = EMOJI_SECCION.evento;

  private readonly parametros = toSignal(
    this.ruta.queryParamMap.pipe(
      map((params) => ({
        q: params.get('q') ?? '',
        desde: params.get('desde') ?? '',
        hasta: params.get('hasta') ?? '',
        sort: params.get('sort') ?? '',
        pagina: Math.max(1, Number(params.get('pagina') ?? '1') || 1),
        tamano: Math.min(
          100,
          Math.max(1, Number(params.get('tamano') ?? String(TAMANO_PAGINA)) || TAMANO_PAGINA),
        ),
      })),
    ),
    { initialValue: FILTROS_INICIALES },
  );

  readonly filtros = computed(() => ({
    ...this.parametros(),
    sort: resolverLista(this.parametros().sort, this.prefsLista.orden(), ''),
  }));

  /** Opción del selector de orden estándar (reciente / alfabético). */
  readonly ordenListado = computed(() => ordenListadoDeSort(this.filtros().sort, 'tema_evento'));

  /** Desplegable de «Búsqueda avanzada»: los filtros viven dentro del panel. */
  readonly avanzadaAbierta = signal(false);

  /** Filtros del panel avanzado activos (rango de fechas). */
  readonly filtrosAvanzadosActivos = computed(() => {
    const filtros = this.parametros();
    return (filtros.desde ? 1 : 0) + (filtros.hasta ? 1 : 0);
  });

  private readonly listado = consulta<Coleccion<EventoFila>>({
    fuente: () => {
      const filtros = this.parametros();
      return urlConParametros(urlApi('/v1/eventos'), {
        ...paramsDePagina({ pagina: filtros.pagina, tamano: filtros.tamano }),
        q: filtros.q,
        desde: filtros.desde,
        hasta: filtros.hasta,
        sort: filtros.sort,
      });
    },
    esquema: (bruto) => {
      const coleccion = normalizarColeccion<unknown>(bruto);
      return {
        ...coleccion,
        elementos: coleccion.elementos
          .map(aEventoFila)
          .filter((fila): fila is EventoFila => fila !== null),
      };
    },
  });

  readonly estado = this.listado.estado;
  readonly error = this.listado.error;
  readonly eventos = computed(() => this.listado.valor()?.elementos ?? []);
  readonly total = computed(() => this.listado.valor()?.total ?? 0);
  readonly filasVisibles = computed(() => this.eventos());

  readonly columnas: readonly ColumnaTabla[] = [
    { clave: 'eventoCanonicoId', titulo: 'Evento' },
    { clave: 'fecha', titulo: 'Fecha' },
    { clave: 'lugar', titulo: 'Lugar' },
    { clave: 'tema', titulo: 'Tema' },
    { clave: 'totalAsistencias', titulo: 'Asistencias', alineacion: 'derecha' },
    { clave: 'actoresUnicos', titulo: 'Actores únicos', alineacion: 'derecha' },
    { clave: 'totalFirmas', titulo: 'Firmas', alineacion: 'derecha' },
    { clave: 'ospasDistintas', titulo: 'OSPAs', alineacion: 'derecha' },
  ];

  /** Diálogo «Nuevo evento»: elige el caso antes de abrir la vista de alta. */
  readonly altaAbierta = signal(false);
  readonly busquedaCaso = signal('');

  private readonly casosConsulta = consulta<readonly CasoOpcion[]>({
    fuente: () => {
      const q = this.busquedaCaso().trim();
      if (q.length < 2) return null;
      return urlConParametros(urlApi('/v1/cases'), {
        q,
        ...paramsDePagina({ pagina: 1, tamano: 8 }),
      });
    },
    esquema: (bruto) => {
      const coleccion = normalizarColeccion<unknown>(bruto);
      return coleccion.elementos
        .map((item) => {
          const caso = aCaso(item);
          return caso.codigo ? { codigo: caso.codigo, titulo: caso.titulo } : null;
        })
        .filter((caso): caso is CasoOpcion => caso !== null);
    },
  });

  readonly casos = computed(() => this.casosConsulta.valor() ?? []);
  readonly estadoCasos = this.casosConsulta.estado;
  readonly errorCasos = this.casosConsulta.error;

  private temporizadorBusqueda?: ReturnType<typeof setTimeout>;
  private temporizadorCaso?: ReturnType<typeof setTimeout>;

  constructor() {
    this.destruccion.onDestroy(() => {
      clearTimeout(this.temporizadorBusqueda);
      clearTimeout(this.temporizadorCaso);
    });
  }

  buscar(evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    clearTimeout(this.temporizadorBusqueda);
    this.temporizadorBusqueda = setTimeout(() => {
      void this.actualizar({ q: valor, pagina: 1 });
    }, 300);
  }

  cambiarDesde(evento: Event): void {
    void this.actualizar({ desde: (evento.target as HTMLInputElement).value, pagina: 1 });
  }

  cambiarHasta(evento: Event): void {
    void this.actualizar({ hasta: (evento.target as HTMLInputElement).value, pagina: 1 });
  }

  cambiarOrdenListado(valor: string): void {
    const sort = sortDeOrdenListado(valor, 'tema_evento');
    this.prefsLista.guardarOrden(sort);
    void this.actualizar({ sort, pagina: 1 });
  }

  alternarAvanzada(): void {
    this.avanzadaAbierta.update((abierto) => !abierto);
  }

  cambiarPagina(pagina: number): void {
    void this.actualizar({ pagina });
  }

  cambiarTamano(tamano: number): void {
    void this.actualizar({ tamano, pagina: 1 });
  }

  limpiar(): void {
    clearTimeout(this.temporizadorBusqueda);
    void this.router.navigate([], {
      relativeTo: this.ruta,
      // El orden no es un filtro: `sort` se conserva.
      queryParams: { q: null, desde: null, hasta: null, pagina: null, tamano: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  recargar(): void {
    this.listado.recargar();
  }

  fechaTexto(valor: string | null): string {
    return formatearFecha(valor);
  }

  abrirAlta(): void {
    if (!this.capacidades.puedeEditar()) return;
    this.busquedaCaso.set('');
    this.altaAbierta.set(true);
  }

  cerrarAlta(): void {
    this.altaAbierta.set(false);
    this.busquedaCaso.set('');
    clearTimeout(this.temporizadorCaso);
  }

  buscarCaso(evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    clearTimeout(this.temporizadorCaso);
    this.temporizadorCaso = setTimeout(() => this.busquedaCaso.set(valor), 250);
  }

  elegirCaso(caso: CasoOpcion): void {
    this.cerrarAlta();
    void this.router.navigate(['/repositorios/casos/eventos/nuevo'], {
      queryParams: { caso: caso.codigo, volver: '/repositorios/eventos' },
    });
  }

  private actualizar(cambios: Partial<FiltrosEventos>): void {
    const siguiente = { ...this.parametros(), ...cambios };
    void this.router.navigate([], {
      relativeTo: this.ruta,
      queryParams: {
        q: siguiente.q || null,
        desde: siguiente.desde || null,
        hasta: siguiente.hasta || null,
        sort: siguiente.sort || null,
        pagina: siguiente.pagina > 1 ? siguiente.pagina : null,
        tamano: siguiente.tamano !== TAMANO_PAGINA ? siguiente.tamano : null,
      },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}
