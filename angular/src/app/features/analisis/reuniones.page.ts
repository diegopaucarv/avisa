import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { urlApi } from '../../core/config/entorno';
import {
  TAMANO_PAGINA,
  normalizarColeccion,
  paramsDePagina,
  urlConParametros,
  type Coleccion,
} from '../../core/http/coleccion';
import { consulta } from '../../core/http/consulta';
import { SectorService } from '../../core/sector/sector.service';
import { parametroRegiones } from '../../core/sector/sector-filtro';
import { formatearFecha } from '../../shared/formato-fecha';
import { IconoComponent } from '../../shared/ui/icono.component';
import { OrdenTabla } from '../../shared/ui/orden-tabla';
import { PaginacionComponent } from '../../shared/ui/paginacion.component';
import {
  CeldaTablaDirectiva,
  TablaComponent,
  type ClicFila,
  type ColumnaTabla,
} from '../../shared/ui/tabla.component';
import { esRegistro, numero, texto, textoONull, totalDe } from './analisis-comun';

type ReunionFila = {
  id: string;
  codigo: string | null;
  titulo: string | null;
  fecha: string | null;
  lugar: string | null;
  casoCodigo: string | null;
  casoNombre: string | null;
  asistentes: number;
};

function aReunionFila(bruto: unknown): ReunionFila | null {
  if (!esRegistro(bruto)) return null;
  const id = texto(bruto['id']);
  if (!id) return null;
  return {
    id,
    codigo: textoONull(bruto['codigo']),
    titulo: textoONull(bruto['titulo']),
    fecha: textoONull(bruto['fecha']),
    lugar: textoONull(bruto['lugar']),
    casoCodigo: textoONull(bruto['casoCodigo']),
    casoNombre: textoONull(bruto['casoNombre']),
    asistentes: numero(bruto['asistentes']),
  };
}

function mapearReuniones(bruto: unknown): Coleccion<ReunionFila> {
  const coleccion = normalizarColeccion<unknown>(bruto);
  return {
    ...coleccion,
    elementos: coleccion.elementos
      .map(aReunionFila)
      .filter((fila): fila is ReunionFila => fila !== null),
  };
}

/**
 * Análisis de reuniones.
 *
 * Lectura analítica del repositorio de reuniones de diálogo: totales del
 * servidor, vínculo con casos y participación por reunión. El listado es
 * paginado y respeta el ámbito territorial del sectorista elegido en la
 * cabecera (`regiones`).
 */
@Component({
  selector: 'app-analisis-reuniones',
  imports: [
    RouterLink,
    IconoComponent,
    PaginacionComponent,
    TablaComponent,
    CeldaTablaDirectiva,
  ],
  templateUrl: './reuniones.page.html',
  styleUrl: './analisis.page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReunionesAnalisisPage {
  private readonly router = inject(Router);
  private readonly sector = inject(SectorService);
  private readonly destruccion = inject(DestroyRef);

  readonly q = signal('');
  readonly pagina = signal(1);
  readonly tamano = signal(TAMANO_PAGINA);

  private readonly regiones = computed(() => parametroRegiones(this.sector.regiones()) ?? '');

  private temporizadorBusqueda?: ReturnType<typeof setTimeout>;

  constructor() {
    this.destruccion.onDestroy(() => clearTimeout(this.temporizadorBusqueda));
  }

  private readonly listado = consulta<Coleccion<ReunionFila>>({
    fuente: () =>
      urlConParametros(urlApi('/v1/resultados/reuniones'), {
        ...paramsDePagina({ pagina: this.pagina(), tamano: this.tamano() }),
        q: this.q(),
        regiones: this.regiones(),
      }),
    esquema: mapearReuniones,
  });

  private readonly totalRec = consulta<number>({
    fuente: () =>
      urlConParametros(urlApi('/v1/resultados/reuniones'), {
        ...paramsDePagina({ pagina: 1, tamano: 1 }),
        regiones: this.regiones(),
      }),
    esquema: totalDe,
  });

  private readonly eventosRec = consulta<number>({
    fuente: () =>
      urlConParametros(urlApi('/v1/eventos'), paramsDePagina({ pagina: 1, tamano: 1 })),
    esquema: totalDe,
  });

  readonly estado = this.listado.estado;
  readonly error = this.listado.error;
  readonly reuniones = computed(() => this.listado.valor()?.elementos ?? []);
  readonly total = computed(() => this.listado.valor()?.total ?? 0);
  readonly totalReuniones = computed(() => this.totalRec.valor() ?? null);
  readonly totalEventos = computed(() => this.eventosRec.valor() ?? null);
  readonly asistentesPagina = computed(() =>
    this.reuniones().reduce((suma, fila) => suma + fila.asistentes, 0),
  );
  readonly conCasoPagina = computed(
    () => this.reuniones().filter((fila) => fila.casoCodigo !== null).length,
  );

  readonly orden = new OrdenTabla<ReunionFila>();

  readonly columnas: readonly ColumnaTabla[] = [
    { clave: 'titulo', titulo: 'Reunión', ordenable: true },
    {
      clave: 'fecha',
      titulo: 'Fecha',
      ordenable: true,
      formato: (valor) => formatearFecha(typeof valor === 'string' ? valor : null),
    },
    { clave: 'lugar', titulo: 'Lugar', ordenable: true },
    {
      clave: 'caso',
      titulo: 'Caso',
      ordenable: true,
      acceso: (fila) => fila['casoCodigo'] ?? '',
    },
    { clave: 'asistentes', titulo: 'Asistentes', ordenable: true, alineacion: 'derecha' },
  ];

  alBuscar(evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    clearTimeout(this.temporizadorBusqueda);
    this.temporizadorBusqueda = setTimeout(() => {
      this.q.set(valor.trim());
      this.pagina.set(1);
    }, 250);
  }

  limpiar(): void {
    clearTimeout(this.temporizadorBusqueda);
    this.q.set('');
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
    this.totalRec.recargar();
    this.eventosRec.recargar();
  }

  alClicFila(evento: ClicFila): void {
    const id = evento.fila['id'];
    if (typeof id === 'string' && id) {
      void this.router.navigate(['/repositorios/reuniones'], { queryParams: { abrir: id } });
    }
  }
}
