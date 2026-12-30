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
import { IconoComponent } from '../../shared/ui/icono.component';
import { OrdenTabla } from '../../shared/ui/orden-tabla';
import { PaginacionComponent } from '../../shared/ui/paginacion.component';
import {
  CeldaTablaDirectiva,
  TablaComponent,
  type ClicFila,
  type ColumnaTabla,
} from '../../shared/ui/tabla.component';
import { esRegistro, texto, textoONull, totalDe } from './analisis-comun';

type ActorFila = {
  id: string;
  nombre: string;
  abreviatura: string | null;
  naturaleza: string;
  esOrganizacion: boolean;
  tipo: string | null;
  cargo: string | null;
  region: string | null;
  organizacionAncla: string | null;
  priorizado: boolean;
  validado: boolean;
};

function aActorFila(bruto: unknown): ActorFila | null {
  if (!esRegistro(bruto)) return null;
  const id = texto(bruto['id']);
  if (!id) return null;
  const naturalezaRaw = texto(bruto['naturaleza']).toLowerCase();
  const esOrganizacion = naturalezaRaw === 'organizacion';
  return {
    id,
    nombre: texto(bruto['nombre']) || 'Sin nombre',
    abreviatura: textoONull(bruto['abreviatura']),
    naturaleza: esOrganizacion ? 'Organización' : 'Persona',
    esOrganizacion,
    tipo: textoONull(bruto['tipo']),
    cargo: textoONull(bruto['cargo']),
    region: textoONull(bruto['region']),
    organizacionAncla: textoONull(bruto['organizacionAncla']),
    priorizado: bruto['priorizado'] === true,
    validado: bruto['validado'] === true,
  };
}

function mapearActores(bruto: unknown): Coleccion<ActorFila> {
  const coleccion = normalizarColeccion<unknown>(bruto);
  return {
    ...coleccion,
    elementos: coleccion.elementos
      .map(aActorFila)
      .filter((fila): fila is ActorFila => fila !== null),
  };
}

/**
 * Análisis de actores.
 *
 * Indicadores del directorio (personas, organizaciones y priorizados) y
 * listado analítico paginado. Respeta el ámbito territorial del sectorista
 * elegido en la cabecera (`regiones`).
 */
@Component({
  selector: 'app-analisis-actores',
  imports: [
    RouterLink,
    IconoComponent,
    PaginacionComponent,
    TablaComponent,
    CeldaTablaDirectiva,
  ],
  templateUrl: './actores.page.html',
  styleUrl: './analisis.page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ActoresAnalisisPage {
  private readonly router = inject(Router);
  private readonly sector = inject(SectorService);
  private readonly destruccion = inject(DestroyRef);

  readonly q = signal('');
  readonly naturaleza = signal('');
  readonly pagina = signal(1);
  readonly tamano = signal(TAMANO_PAGINA);

  private readonly regiones = computed(() => parametroRegiones(this.sector.regiones()) ?? '');

  private temporizadorBusqueda?: ReturnType<typeof setTimeout>;

  constructor() {
    this.destruccion.onDestroy(() => clearTimeout(this.temporizadorBusqueda));
  }

  private readonly listado = consulta<Coleccion<ActorFila>>({
    fuente: () =>
      urlConParametros(urlApi('/v1/actors'), {
        ...paramsDePagina({ pagina: this.pagina(), tamano: this.tamano() }),
        q: this.q(),
        naturaleza: this.naturaleza(),
        regiones: this.regiones(),
      }),
    esquema: mapearActores,
  });

  private readonly totalRec = consulta<number>({
    fuente: () =>
      urlConParametros(urlApi('/v1/actors'), {
        ...paramsDePagina({ pagina: 1, tamano: 1 }),
        regiones: this.regiones(),
      }),
    esquema: totalDe,
  });

  private readonly personasRec = consulta<number>({
    fuente: () =>
      urlConParametros(urlApi('/v1/actors'), {
        ...paramsDePagina({ pagina: 1, tamano: 1 }),
        naturaleza: 'persona',
        regiones: this.regiones(),
      }),
    esquema: totalDe,
  });

  private readonly organizacionesRec = consulta<number>({
    fuente: () =>
      urlConParametros(urlApi('/v1/actors'), {
        ...paramsDePagina({ pagina: 1, tamano: 1 }),
        naturaleza: 'organizacion',
        regiones: this.regiones(),
      }),
    esquema: totalDe,
  });

  private readonly priorizadosRec = consulta<number>({
    fuente: () =>
      urlConParametros(urlApi('/v1/actors'), {
        ...paramsDePagina({ pagina: 1, tamano: 1 }),
        priorizado: 'true',
        regiones: this.regiones(),
      }),
    esquema: totalDe,
  });

  readonly estado = this.listado.estado;
  readonly error = this.listado.error;
  readonly actores = computed(() => this.listado.valor()?.elementos ?? []);
  readonly total = computed(() => this.listado.valor()?.total ?? 0);
  readonly totalActores = computed(() => this.totalRec.valor() ?? null);
  readonly totalPersonas = computed(() => this.personasRec.valor() ?? null);
  readonly totalOrganizaciones = computed(() => this.organizacionesRec.valor() ?? null);
  readonly totalPriorizados = computed(() => this.priorizadosRec.valor() ?? null);

  readonly orden = new OrdenTabla<ActorFila>();

  readonly columnas: readonly ColumnaTabla[] = [
    { clave: 'nombre', titulo: 'Actor', ordenable: true },
    { clave: 'naturaleza', titulo: 'Naturaleza', ordenable: true },
    { clave: 'tipo', titulo: 'Tipo', ordenable: true },
    { clave: 'region', titulo: 'Región', ordenable: true },
    { clave: 'organizacionAncla', titulo: 'Organización', ordenable: true },
    { clave: 'priorizado', titulo: 'Priorizado', ordenable: true },
    { clave: 'validado', titulo: 'Validado', ordenable: true },
  ];

  alBuscar(evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    clearTimeout(this.temporizadorBusqueda);
    this.temporizadorBusqueda = setTimeout(() => {
      this.q.set(valor.trim());
      this.pagina.set(1);
    }, 250);
  }

  cambiarNaturaleza(evento: Event): void {
    this.naturaleza.set((evento.target as HTMLSelectElement).value);
    this.pagina.set(1);
  }

  limpiar(): void {
    clearTimeout(this.temporizadorBusqueda);
    this.q.set('');
    this.naturaleza.set('');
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
    this.personasRec.recargar();
    this.organizacionesRec.recargar();
    this.priorizadosRec.recargar();
  }

  alClicFila(evento: ClicFila): void {
    const fila = evento.fila as unknown as ActorFila;
    if (fila.esOrganizacion) {
      void this.router.navigate(['/repositorios/directorio/organizaciones'], {
        queryParams: { q: fila.nombre },
      });
    } else {
      void this.router.navigate(['/repositorios/directorio/actores'], {
        queryParams: { abrir: fila.id },
      });
    }
  }
}
