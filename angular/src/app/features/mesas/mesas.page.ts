import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterRenderEffect,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { map } from 'rxjs';

import { urlApi } from '../../core/config/entorno';
import {
  TAMANO_PAGINA,
  normalizarColeccion,
  urlConParametros,
  type Coleccion,
} from '../../core/http/coleccion';
import { consulta } from '../../core/http/consulta';
import { CapacidadesService } from '../../core/permisos/capacidades.service';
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
import {
  CeldaTablaDirectiva,
  TablaComponent,
  type ClicFila,
  type ColumnaTabla,
} from '../../shared/ui/tabla.component';
import {
  ESTADOS_VIGENCIA,
  NATURALEZAS,
  aMesa,
  avanceCompromisos,
  claseVigencia,
  leerResumen,
  type Mesa,
  type MesaFicha,
  type MesaResumen,
} from './mesa.mapeo';
import { ReunionModalComponent } from '../reuniones/reunion-modal.component';
import { MesaModalComponent } from './mesa-modal.component';
import { MesaPanelComponent } from './mesa-panel.component';
import { MesasGraficosComponent } from './mesas-graficos.component';

type FiltrosMesas = {
  q: string;
  pagina: number;
  tamano: number;
  vigencia: string;
  naturaleza: string;
  sort: string;
};

/** Cifra de la franja de indicadores; cada una filtra la tabla por vigencia. */
type IndicadorMesas = 'todos' | 'vigente' | 'porVencer' | 'vencido';

/** El listado y su resumen global vienen en la misma respuesta. */
type RespuestaMesas = {
  coleccion: Coleccion<Mesa>;
  resumen: MesaResumen | null;
};

@Component({
  selector: 'app-mesas',
  imports: [
    IconoComponent,
    OrdenListadoComponent,
    PaginacionComponent,
    TablaComponent,
    CeldaTablaDirectiva,
    MesasGraficosComponent,
    MesaModalComponent,
    MesaPanelComponent,
    ReunionModalComponent,
  ],
  templateUrl: './mesas.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    /*
     * El td de app-tabla es nowrap; el bloque interno concede el salto de línea
     * al código y al título de la mesa, que puede ser largo.
     */
    .celda-mesa {
      display: block;
      max-width: 340px;
      white-space: normal;
    }
    .celda-mesa .mesa-codigo {
      display: block;
      margin: 0 0 2px;
      font-size: 12px;
    }
    .mesa-titulo {
      display: block;
    }
    .panel-avanzado {
      margin-bottom: 14px;
    }
  `,
})
export class MesasPage {
  /** Orden guardado en la cuenta del usuario. */
  private readonly prefsLista = usarPreferenciasLista('mesas');
  private readonly ruta = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly capacidades = inject(CapacidadesService);

  readonly puedeEditar = this.capacidades.puedeEditar;

  readonly estados = ESTADOS_VIGENCIA;
  readonly naturalezas = NATURALEZAS;

  /** Fila abierta en el panel de ficha; `null` cuando está cerrado. */
  readonly seleccionada = signal<string | null>(null);

  /** Modal de reunión compartido (crear/ver/editar reunión y lista de asistencia). */
  readonly reunionAbierta = signal(false);
  /** Caso espejo de la mesa desde la que se abrió la reunión, si lo hay. */
  readonly casoReunion = signal<string | null>(null);

  /** Modal canónico de alta/edición de mesa. */
  readonly mesaModalAbierta = signal(false);
  readonly mesaEdicion = signal<MesaFicha | null>(null);
  readonly tituloInicial = signal('');
  /** Modo «buscar o crear»: el buscador queda enfocado y listo para escribir. */
  readonly modoCrear = signal(false);
  readonly buscarInput = viewChild<ElementRef<HTMLInputElement>>('buscarMesa');

  private readonly registroSolicitado = toSignal(
    this.ruta.queryParamMap.pipe(map((params) => params.get('registrar'))),
    { initialValue: null },
  );
  private readonly tituloSolicitado = toSignal(
    this.ruta.queryParamMap.pipe(map((params) => params.get('titulo'))),
    { initialValue: null },
  );
  readonly tipoSolicitado = toSignal(
    this.ruta.queryParamMap.pipe(map((params) => params.get('tipo') ?? '')),
    { initialValue: '' },
  );

  private readonly parametros = toSignal(
    this.ruta.queryParamMap.pipe(
      map((params) => ({
        q: params.get('q') ?? '',
        pagina: Math.max(1, Number(params.get('pagina') ?? '1') || 1),
        tamano: Math.max(1, Number(params.get('tamano') ?? String(TAMANO_PAGINA)) || TAMANO_PAGINA),
        vigencia: params.get('vigencia') ?? '',
        naturaleza: params.get('naturaleza') ?? '',
        sort: params.get('sort') ?? '',
      })),
    ),
    {
      initialValue: {
        q: '',
        pagina: 1,
        tamano: TAMANO_PAGINA,
        vigencia: '',
        naturaleza: '',
        sort: '',
      } satisfies FiltrosMesas,
    },
  );

  readonly filtros = computed(() => ({
    ...this.parametros(),
    sort: resolverLista(this.parametros().sort, this.prefsLista.orden(), ''),
  }));

  /** Opción del selector de orden estándar (reciente / alfabético). */
  readonly ordenListado = computed(() => ordenListadoDeSort(this.filtros().sort, 'mesa'));

  /** Desplegable de «Búsqueda avanzada»: los filtros viven dentro del panel. */
  readonly avanzadaAbierta = signal(false);

  /** Filtros del panel avanzado activos (vigencia y naturaleza). */
  readonly filtrosAvanzadosActivos = computed(() => {
    const filtros = this.parametros();
    return (filtros.vigencia ? 1 : 0) + (filtros.naturaleza ? 1 : 0);
  });

  private readonly senalRecienCreado = crearSenalRecienCreado();
  readonly recienCreado = this.senalRecienCreado.recienCreado;

  /** Host de la tabla: permite marcar la primera fila tras un alta. */
  private readonly tablaListado = viewChild<ElementRef<HTMLElement>, ElementRef<HTMLElement>>('tablaListado', {
    read: ElementRef,
  });

  /** Ventana de paginación pedida al servidor, derivada de la URL. */
  readonly peticion = computed(() => {
    const { pagina, tamano } = this.parametros();
    return { pagina, tamano };
  });

  private readonly recurso = consulta<RespuestaMesas>({
    fuente: () => {
      const filtros = this.parametros();
      const { pagina, tamano } = this.peticion();
      return urlConParametros(urlApi('/v1/mesas'), {
        q: filtros.q,
        vigencia: filtros.vigencia,
        naturaleza: filtros.naturaleza,
        sort: filtros.sort,
        pagina,
        tamano,
      });
    },
    esquema: (bruto) => {
      const coleccion = normalizarColeccion<unknown>(bruto);
      return {
        coleccion: {
          ...coleccion,
          elementos: coleccion.elementos.map(aMesa),
        } satisfies Coleccion<Mesa>,
        resumen: leerResumen(bruto),
      };
    },
  });

  readonly mesas = computed(() => {
    const elementos = this.recurso.valor()?.coleccion.elementos ?? [];
    const tipo = this.tipoSolicitado().trim().toLowerCase();
    if (!tipo) return elementos;
    return elementos.filter(
      (mesa) =>
        (mesa.tipoInstrumento ?? '').toLowerCase().includes(tipo) ||
        mesa.titulo.toLowerCase().includes(tipo),
    );
  });
  readonly total = computed(() => {
    if (this.tipoSolicitado().trim()) return this.mesas().length;
    return this.recurso.valor()?.coleccion.total ?? 0;
  });
  readonly error = this.recurso.error;

  readonly cargando = computed(() => {
    const estado = this.recurso.estado();
    return estado === 'inactivo' || estado === 'cargando';
  });

  /** Cifras globales del servidor: no cambian con la búsqueda ni los filtros. */
  readonly resumen = computed(() => this.recurso.valor()?.resumen ?? null);

  readonly hayFiltros = computed(() => {
    const filtros = this.parametros();
    return Boolean(filtros.q.trim() || filtros.vigencia || filtros.naturaleza);
  });

  readonly columnas: readonly ColumnaTabla[] = [
    { clave: 'mesa', titulo: 'Mesa', ordenable: true },
    { clave: 'priorizado', titulo: 'Priorizado', ancho: '100px', ordenable: true },
    { clave: 'vigencia', titulo: 'Vigencia', ordenable: true },
    { clave: 'ambito', titulo: 'Ámbito', ordenable: true },
    { clave: 'compromisos', titulo: 'Compromisos', ordenable: true },
    { clave: 'miembros', titulo: 'Integrantes', ordenable: true },
  ];

  readonly orden = crearOrdenServidorUrl({
    leer: () => this.filtros().sort,
    escribir: (sort) => void this.actualizar({ sort, pagina: 1 }),
  });

  /** Utilidades de `mesa.mapeo` expuestas como miembros para la plantilla. */
  readonly avanceCompromisos = avanceCompromisos;
  readonly claseVigencia = claseVigencia;

  /** Cifra marcada en la franja; sólo la vigencia se puede fijar desde ella. */
  readonly indicadorActivo = computed<IndicadorMesas>(() => {
    switch (this.parametros().vigencia) {
      case 'Vigente':
        return 'vigente';
      case 'Por vencer':
        return 'porVencer';
      case 'Vencido':
        return 'vencido';
      default:
        return 'todos';
    }
  });

  private temporizador?: ReturnType<typeof setTimeout>;

  constructor() {
    // Una navegación de búsqueda pendiente no debe ejecutarse tras salir.
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.temporizador);
      this.senalRecienCreado.limpiar();
    });

    // `app-tabla` pinta sus filas internamente: se marca la primera fila visible
    // con `.item-nuevo` cuando el listado se recarga tras un alta.
    afterRenderEffect(() => {
      const activo = this.recienCreado();
      const filas = this.mesas();
      const host = this.tablaListado()?.nativeElement;
      if (!host) return;
      for (const fila of host.querySelectorAll('tbody tr.item-nuevo')) {
        fila.classList.remove('item-nuevo');
      }
      if (!activo || filas.length === 0) return;
      host.querySelector('tbody tr')?.classList.add('item-nuevo');
    });

    effect(() => {
      if (this.registroSolicitado() !== 'mesa') return;
      this.modoCrear.set(true);
      this.tituloInicial.set(this.tituloSolicitado()?.trim() ?? '');
      void this.actualizar({ q: '', pagina: 1 });
      setTimeout(() => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        this.buscarInput()?.nativeElement.focus();
      }, 0);
      void this.router.navigate([], {
        relativeTo: this.ruta,
        queryParams: { registrar: null, titulo: null, tipo: null },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    });
  }

  buscar(evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    clearTimeout(this.temporizador);
    this.temporizador = setTimeout(() => {
      void this.actualizar({ q: valor, pagina: 1 });
    }, 300);
  }


  filtrarVigencia(evento: Event): void {
    void this.actualizar({ vigencia: this.valorDe(evento), pagina: 1 });
  }

  filtrarNaturaleza(evento: Event): void {
    void this.actualizar({ naturaleza: this.valorDe(evento), pagina: 1 });
  }

  cambiarOrdenListado(valor: string): void {
    const sort = sortDeOrdenListado(valor, 'mesa');
    this.prefsLista.guardarOrden(sort);
    void this.actualizar({ sort, pagina: 1 });
  }

  alternarAvanzada(): void {
    this.avanzadaAbierta.update((abierto) => !abierto);
  }

  /** Cada cifra filtra por vigencia; «todos» limpia ese filtro. */
  filtrarIndicador(indicador: IndicadorMesas): void {
    let vigencia = '';
    if (indicador === 'vigente') vigencia = 'Vigente';
    else if (indicador === 'porVencer') vigencia = 'Por vencer';
    else if (indicador === 'vencido') vigencia = 'Vencido';

    void this.actualizar({ vigencia, pagina: 1 });
  }

  cambiarPagina(pagina: number): void {
    void this.actualizar({ pagina });
  }

  /** Un tamaño distinto reordena los cortes: se vuelve a la primera página. */
  cambiarTamano(tamano: number): void {
    void this.actualizar({ tamano, pagina: 1 });
  }

  limpiar(): void {
    void this.router.navigate([], {
      relativeTo: this.ruta,
      // Sólo se borran los filtros y la página; `tamano` no es un filtro.
      queryParams: { q: null, vigencia: null, naturaleza: null, pagina: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  recargar(): void {
    this.recurso.recargar();
  }

  /** La fila entera abre la ficha de su mesa, igual que el código. */
  alClicFila(evento: ClicFila): void {
    this.seleccionada.set((evento.fila as Mesa).codigo);
  }

  cerrarPanel(): void {
    this.seleccionada.set(null);
  }

  /** Botón «Nueva mesa»: lleva arriba y enfoca el buscador en modo crear. */
  activarBuscarOCrear(): void {
    if (!this.puedeEditar()) return;
    this.modoCrear.set(true);
    this.tituloInicial.set('');
    void this.actualizar({ q: '', pagina: 1 });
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
    const exacta = this.mesas().find(
      (mesa) =>
        (mesa.codigo ?? '').toLowerCase() === norm ||
        (mesa.titulo ?? '').toLowerCase() === norm,
    );
    if (exacta) {
      this.seleccionada.set(exacta.codigo);
      return;
    }
    this.abrirAltaMesa(texto);
  }

  abrirAltaMesa(titulo = ''): void {
    if (!this.puedeEditar()) return;
    this.mesaEdicion.set(null);
    this.tituloInicial.set(titulo.trim());
    this.mesaModalAbierta.set(true);
  }

  abrirEdicionMesa(mesa: MesaFicha): void {
    this.mesaEdicion.set(mesa);
    this.mesaModalAbierta.set(true);
  }

  cerrarModalMesa(): void {
    this.mesaModalAbierta.set(false);
    this.mesaEdicion.set(null);
  }

  alGuardarMesa(): void {
    const esAlta = this.mesaEdicion() === null;
    this.cerrarModalMesa();
    if (esAlta) this.senalRecienCreado.marcar();
    this.recurso.recargar();
  }

  abrirReunion(caso: string | null = null): void {
    this.casoReunion.set(caso);
    this.reunionAbierta.set(true);
  }

  cerrarReunion(): void {
    this.reunionAbierta.set(false);
    this.casoReunion.set(null);
  }

  alActualizarReunion(): void {
    this.recurso.recargar();
  }

  private valorDe(evento: Event): string {
    return (evento.target as HTMLSelectElement).value;
  }

  private actualizar(cambios: Partial<FiltrosMesas>): void {
    const siguiente = { ...this.parametros(), ...cambios };

    void this.router.navigate([], {
      relativeTo: this.ruta,
      queryParams: {
        q: siguiente.q || null,
        vigencia: siguiente.vigencia || null,
        naturaleza: siguiente.naturaleza || null,
        sort: siguiente.sort || null,
        pagina: siguiente.pagina > 1 ? siguiente.pagina : null,
        tamano: siguiente.tamano !== TAMANO_PAGINA ? siguiente.tamano : null,
      },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}
