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
import { FILTROS_ESTADO, ORDENES_DOCUMENTO } from '../documentos/documento.mapeo';
import { esRegistro, numero, texto, textoONull, totalDe } from './analisis-comun';

type DocumentoFila = {
  id: string;
  codigo: string | null;
  titulo: string | null;
  fecha: string | null;
  tipoNombre: string | null;
  casoCode: string | null;
  estadoUi: string;
  versionActual: number;
  tieneArchivo: boolean;
};

function aDocumentoFila(bruto: unknown): DocumentoFila | null {
  if (!esRegistro(bruto)) return null;
  const id = texto(bruto['id']);
  if (!id) return null;
  return {
    id,
    codigo: textoONull(bruto['codigo']),
    titulo: textoONull(bruto['titulo']),
    fecha: textoONull(bruto['fecha']),
    tipoNombre: textoONull(bruto['tipoNombre']),
    casoCode: textoONull(bruto['casoCode']),
    estadoUi: texto(bruto['estadoUi']) || '—',
    versionActual: numero(bruto['versionActual']),
    tieneArchivo: bruto['tieneArchivo'] === true,
  };
}

function mapearDocumentos(bruto: unknown): Coleccion<DocumentoFila> {
  const coleccion = normalizarColeccion<unknown>(bruto);
  return {
    ...coleccion,
    elementos: coleccion.elementos
      .map(aDocumentoFila)
      .filter((fila): fila is DocumentoFila => fila !== null),
  };
}

/**
 * Análisis de documentos.
 *
 * Indicadores del flujo documental (validados, en análisis y extraídos) y
 * listado analítico paginado con los filtros que expone `GET /v1/documents`.
 * Respeta el ámbito territorial del sectorista elegido en la cabecera.
 */
@Component({
  selector: 'app-analisis-documentos',
  imports: [
    RouterLink,
    IconoComponent,
    PaginacionComponent,
    TablaComponent,
    CeldaTablaDirectiva,
  ],
  templateUrl: './documentos.page.html',
  styleUrl: './analisis.page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DocumentosAnalisisPage {
  private readonly router = inject(Router);
  private readonly sector = inject(SectorService);
  private readonly destruccion = inject(DestroyRef);

  readonly q = signal('');
  readonly estadoFiltro = signal('');
  readonly ordenFiltro = signal('recent');
  readonly pagina = signal(1);
  readonly tamano = signal(TAMANO_PAGINA);

  readonly estados = FILTROS_ESTADO;
  readonly ordenes = ORDENES_DOCUMENTO;

  private readonly regiones = computed(() => parametroRegiones(this.sector.regiones()) ?? '');

  private temporizadorBusqueda?: ReturnType<typeof setTimeout>;

  constructor() {
    this.destruccion.onDestroy(() => clearTimeout(this.temporizadorBusqueda));
  }

  private readonly listado = consulta<Coleccion<DocumentoFila>>({
    fuente: () =>
      urlConParametros(urlApi('/v1/documents'), {
        ...paramsDePagina({ pagina: this.pagina(), tamano: this.tamano() }),
        q: this.q(),
        estado: this.estadoFiltro(),
        sort: this.ordenFiltro(),
        regiones: this.regiones(),
      }),
    esquema: mapearDocumentos,
  });

  private readonly totalRec = consulta<number>({
    fuente: () =>
      urlConParametros(urlApi('/v1/documents'), {
        ...paramsDePagina({ pagina: 1, tamano: 1 }),
        regiones: this.regiones(),
      }),
    esquema: totalDe,
  });

  private readonly validadosRec = consulta<number>({
    fuente: () =>
      urlConParametros(urlApi('/v1/documents'), {
        ...paramsDePagina({ pagina: 1, tamano: 1 }),
        estado: 'Validado',
        regiones: this.regiones(),
      }),
    esquema: totalDe,
  });

  private readonly enAnalisisRec = consulta<number>({
    fuente: () =>
      urlConParametros(urlApi('/v1/documents'), {
        ...paramsDePagina({ pagina: 1, tamano: 1 }),
        estado: 'En análisis',
        regiones: this.regiones(),
      }),
    esquema: totalDe,
  });

  private readonly extraidosRec = consulta<number>({
    fuente: () =>
      urlConParametros(urlApi('/v1/documents'), {
        ...paramsDePagina({ pagina: 1, tamano: 1 }),
        estado: 'Extraído',
        regiones: this.regiones(),
      }),
    esquema: totalDe,
  });

  readonly estado = this.listado.estado;
  readonly error = this.listado.error;
  readonly documentos = computed(() => this.listado.valor()?.elementos ?? []);
  readonly total = computed(() => this.listado.valor()?.total ?? 0);
  readonly totalDocumentos = computed(() => this.totalRec.valor() ?? null);
  readonly totalValidados = computed(() => this.validadosRec.valor() ?? null);
  readonly totalEnAnalisis = computed(() => this.enAnalisisRec.valor() ?? null);
  readonly totalExtraidos = computed(() => this.extraidosRec.valor() ?? null);

  readonly orden = new OrdenTabla<DocumentoFila>();

  readonly columnas: readonly ColumnaTabla[] = [
    { clave: 'titulo', titulo: 'Documento', ordenable: true },
    { clave: 'tipoNombre', titulo: 'Tipo', ordenable: true },
    {
      clave: 'fecha',
      titulo: 'Fecha',
      ordenable: true,
      formato: (valor) => formatearFecha(typeof valor === 'string' ? valor : null),
    },
    { clave: 'casoCode', titulo: 'Caso', ordenable: true },
    { clave: 'estadoUi', titulo: 'Estado', ordenable: true },
    { clave: 'versionActual', titulo: 'Versión', ordenable: true, alineacion: 'derecha' },
    { clave: 'tieneArchivo', titulo: 'Archivo', ordenable: true },
  ];

  alBuscar(evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    clearTimeout(this.temporizadorBusqueda);
    this.temporizadorBusqueda = setTimeout(() => {
      this.q.set(valor.trim());
      this.pagina.set(1);
    }, 250);
  }

  cambiarEstado(evento: Event): void {
    this.estadoFiltro.set((evento.target as HTMLSelectElement).value);
    this.pagina.set(1);
  }

  cambiarOrden(evento: Event): void {
    this.ordenFiltro.set((evento.target as HTMLSelectElement).value);
    this.pagina.set(1);
  }

  limpiar(): void {
    clearTimeout(this.temporizadorBusqueda);
    this.q.set('');
    this.estadoFiltro.set('');
    this.ordenFiltro.set('recent');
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
    this.validadosRec.recargar();
    this.enAnalisisRec.recargar();
    this.extraidosRec.recargar();
  }

  alClicFila(evento: ClicFila): void {
    const id = evento.fila['id'];
    if (typeof id === 'string' && id) {
      void this.router.navigate(['/repositorios/documentos'], { queryParams: { abrir: id } });
    }
  }
}
