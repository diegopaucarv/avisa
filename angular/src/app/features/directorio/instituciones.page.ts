import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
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
  paramsDePagina,
  urlConParametros,
  type Coleccion,
} from '../../core/http/coleccion';
import { consulta } from '../../core/http/consulta';
import { aErrorApi } from '../../core/http/errores';
import { CapacidadesService } from '../../core/permisos/capacidades.service';
import { IconoComponent } from '../../shared/ui/icono.component';
import {
  OrdenListadoComponent,
  ordenListadoDeSort,
  sortDeOrdenListado,
} from '../../shared/ui/orden-listado.component';
import { crearOrdenServidorUrl } from '../../shared/ui/orden-tabla';
import { resolverLista, usarPreferenciasLista } from '../../shared/ui/preferencias-lista';
import { crearSenalRecienCreado } from '../../shared/ui/recien-creado';
import { PaginacionComponent } from '../../shared/ui/paginacion.component';
import { ThOrdenDirective } from '../../shared/ui/th-orden.directive';
import { InstitucionModalComponent } from './institucion-modal.component';

type Institucion = {
  id: string;
  clave: string;
  entidadId: number | null;
  unidadOrganicaId: number | null;
  siglas: string;
  nombre: string;
  tipo: 'entidad' | 'unidad';
  padreId: string | null;
  estado: string | null;
  contactos: number;
};

type Contacto = {
  actorUid: string;
  nombre: string;
  cargo: string | null;
  email: string | null;
  telefono: string | null;
  activo: boolean;
};

type FiltrosInstituciones = {
  q: string;
  tipo: string;
  estado: string;
  sort: string;
  pagina: number;
  tamano: number;
};

const FILTROS_INICIALES: FiltrosInstituciones = {
  q: '',
  tipo: '',
  estado: '',
  sort: '',
  pagina: 1,
  tamano: TAMANO_PAGINA,
};

function aInstitucion(bruto: unknown): Institucion | null {
  if (typeof bruto !== 'object' || bruto === null) return null;
  const r = bruto as Record<string, unknown>;
  const id = typeof r['id'] === 'string' ? r['id'] : '';
  const siglas = typeof r['siglas'] === 'string' ? r['siglas'] : '';
  const nombre = typeof r['nombre'] === 'string' ? r['nombre'] : '';
  if (!id || !siglas) return null;
  return {
    id,
    clave: typeof r['clave'] === 'string' ? r['clave'] : '',
    entidadId: typeof r['entidadId'] === 'number' ? r['entidadId'] : null,
    unidadOrganicaId:
      typeof r['unidadOrganicaId'] === 'number' ? r['unidadOrganicaId'] : null,
    siglas,
    nombre,
    tipo: r['tipo'] === 'unidad' ? 'unidad' : 'entidad',
    padreId: typeof r['padreId'] === 'string' ? r['padreId'] : null,
    estado: typeof r['estado'] === 'string' ? r['estado'] : null,
    contactos: typeof r['contactos'] === 'number' ? r['contactos'] : 0,
  };
}

function aContacto(bruto: unknown): Contacto | null {
  if (typeof bruto !== 'object' || bruto === null) return null;
  const r = bruto as Record<string, unknown>;
  const actorUid = typeof r['actorUid'] === 'string' ? r['actorUid'] : '';
  const nombre = typeof r['nombre'] === 'string' ? r['nombre'] : '';
  if (!actorUid || !nombre) return null;
  return {
    actorUid,
    nombre,
    cargo: typeof r['cargo'] === 'string' ? r['cargo'] : null,
    email: typeof r['email'] === 'string' ? r['email'] : null,
    telefono: typeof r['telefono'] === 'string' ? r['telefono'] : null,
    activo: r['activo'] === true,
  };
}

/**
 * Directorio · Instituciones.
 *
 * Lista las entidades públicas y sus unidades orgánicas (oficinas,
 * direcciones). Al seleccionar una institución se muestran sus contactos
 * (actores públicos cuyo correo pertenece al dominio de la entidad).
 */
@Component({
  selector: 'app-instituciones-page',
  imports: [
    IconoComponent,
    PaginacionComponent,
    ThOrdenDirective,
    InstitucionModalComponent,
    OrdenListadoComponent,
  ],
  templateUrl: './instituciones.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }
    .instituciones-layout {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(280px, 360px);
      gap: 16px;
      align-items: start;
    }
    .instituciones-tabla {
      width: 100%;
      border-collapse: collapse;
      font-size: 12.5px;
    }
    .instituciones-tabla th,
    .instituciones-tabla td {
      padding: 9px 10px;
      border-bottom: 1px solid var(--line);
      text-align: left;
      vertical-align: middle;
    }
    .instituciones-tabla th {
      color: var(--muted);
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      white-space: nowrap;
    }
    .instituciones-tabla tbody tr {
      cursor: pointer;
    }
    .instituciones-tabla tbody tr:hover td {
      background: var(--blue-pale);
    }
    .instituciones-tabla tbody tr.seleccionada td {
      background: var(--blue-pale);
    }
    .institucion-siglas {
      font-weight: 700;
      color: var(--ink);
    }
    .institucion-nombre {
      color: var(--ink-2);
    }
    .institucion-tipo {
      color: var(--muted);
      font-size: 11.5px;
    }
    .panel-contactos {
      border: 1px solid var(--line);
      border-radius: 10px;
      background: var(--paper);
      padding: 14px;
    }
    .panel-contactos h2 {
      margin: 0 0 4px;
      font-size: 14px;
    }
    .panel-contactos p {
      margin: 0 0 10px;
      color: var(--muted);
      font-size: 12px;
    }
    .panel-contactos-cabecera {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 10px;
    }
    .panel-contactos-cabecera .button-secondary {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      flex: none;
    }
    .contacto {
      padding: 9px 0;
      border-top: 1px solid var(--line);
    }
    .contacto strong {
      display: block;
      color: var(--ink);
      font-size: 12.5px;
    }
    .contacto span {
      display: block;
      color: var(--muted);
      font-size: 12px;
      line-height: 1.4;
    }
    .filtro-avanzado {
      position: relative;
      margin-left: auto;
    }
    .filtro-avanzado .avanzado-enlace {
      white-space: nowrap;
    }
    .panel-avanzado {
      position: absolute;
      top: calc(100% + 6px);
      right: 0;
      z-index: 40;
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      gap: 8px 10px;
      width: max-content;
      max-width: min(560px, calc(100vw - 32px));
      padding: 10px 12px;
      border: 1px solid var(--line);
      border-radius: 10px;
      background: var(--paper);
      box-shadow: 0 12px 32px rgb(26 43 62 / 14%);
    }
    @media (max-width: 900px) {
      .instituciones-layout {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class InstitucionesPage {
  /** Orden guardado en la cuenta del usuario. */
  private readonly prefsLista = usarPreferenciasLista('instituciones');
  private readonly ruta = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly capacidades = inject(CapacidadesService);
  private readonly destruccion = inject(DestroyRef);

  readonly puedeEditar = this.capacidades.puedeEditar;

  private readonly parametros = toSignal(
    this.ruta.queryParamMap.pipe(
      map((params) => ({
        q: params.get('q') ?? '',
        tipo: params.get('tipo') ?? '',
        estado: params.get('estado') ?? '',
        sort: params.get('sort') ?? '',
        pagina: Math.max(1, Number(params.get('pagina') ?? '1') || 1),
        tamano: Math.max(
          1,
          Number(params.get('tamano') ?? String(TAMANO_PAGINA)) || TAMANO_PAGINA,
        ),
      })),
    ),
    { initialValue: FILTROS_INICIALES },
  );

  readonly filtros = computed(() => ({
    ...this.parametros(),
    sort: resolverLista(this.parametros().sort, this.prefsLista.orden(), ''),
  }));

  /** `?registrar=institucion`: alta solicitada desde Inicio/Entrada. */
  private readonly registrarSolicitado = toSignal(
    this.ruta.queryParamMap.pipe(map((params) => params.get('registrar'))),
    { initialValue: null },
  );

  /** `?titulo=`: texto escrito en la búsqueda global para prellenar el alta. */
  private readonly tituloSolicitado = toSignal(
    this.ruta.queryParamMap.pipe(map((params) => params.get('titulo'))),
    { initialValue: null },
  );

  private readonly listado = consulta<Coleccion<Institucion>>({
    fuente: () => {
      const filtros = this.parametros();
      return urlConParametros(urlApi('/v1/instituciones'), {
        ...paramsDePagina({ pagina: filtros.pagina, tamano: filtros.tamano }),
        q: filtros.q,
        tipo: filtros.tipo,
        estado: filtros.estado,
        sort: filtros.sort,
      });
    },
    esquema: (bruto) => {
      const coleccion = normalizarColeccion<unknown>(bruto);
      return {
        ...coleccion,
        elementos: coleccion.elementos
          .map(aInstitucion)
          .filter((item): item is Institucion => item !== null),
      } satisfies Coleccion<Institucion>;
    },
  });

  readonly instituciones = computed(() => this.listado.valor()?.elementos ?? []);
  readonly total = computed(() => this.listado.valor()?.total ?? 0);
  readonly estadoListado = this.listado.estado;
  readonly errorListado = this.listado.error;

  readonly seleccionada = signal<Institucion | null>(null);
  readonly modalAbierto = signal(false);
  readonly institucionEdicion = signal<Institucion | null>(null);
  readonly contactos = signal<readonly Contacto[]>([]);
  readonly cargandoContactos = signal(false);
  readonly errorContactos = signal<string | null>(null);

  readonly orden = crearOrdenServidorUrl({
    leer: () => this.filtros().sort,
    escribir: (sort) => void this.actualizar({ sort, pagina: 1 }),
  });

  /** Orden estándar del listado: última modificación (por defecto) o alfabético. */
  readonly ordenListado = computed(() => ordenListadoDeSort(this.filtros().sort, 'nombre'));

  /** Panel de filtros avanzados: cerrado por defecto. */
  readonly filtrosAvanzadosAbiertos = signal(false);

  /** Cuántos filtros avanzados están activos. */
  readonly filtrosAvanzadosActivos = computed(() => {
    const filtros = this.filtros();
    return [filtros.tipo, filtros.estado].filter(Boolean).length;
  });

  private readonly senalRecienCreado = crearSenalRecienCreado();
  /** Marca el primer elemento tras un alta para animarlo. */
  readonly recienCreado = this.senalRecienCreado.recienCreado;

  constructor() {
    this.destruccion.onDestroy(() => this.senalRecienCreado.limpiar());

    effect(() => {
      const registrar = this.registrarSolicitado();
      if (registrar !== 'institucion') return;
      this.activarBuscarOCrear();
      void this.router.navigate([], {
        relativeTo: this.ruta,
        queryParams: { registrar: null, titulo: null },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    });
  }

  alternarFiltrosAvanzados(): void {
    this.filtrosAvanzadosAbiertos.update((abierto) => !abierto);
  }

  cambiarOrdenListado(valor: string): void {
    const sort = sortDeOrdenListado(valor, 'nombre');
    this.prefsLista.guardarOrden(sort);
    void this.actualizar({ sort, pagina: 1 });
  }

  buscar(evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    void this.actualizar({ q: valor, pagina: 1 });
  }

  cambiarTipo(evento: Event): void {
    void this.actualizar({ tipo: (evento.target as HTMLSelectElement).value, pagina: 1 });
  }

  cambiarEstado(evento: Event): void {
    void this.actualizar({ estado: (evento.target as HTMLSelectElement).value, pagina: 1 });
  }

  cambiarPagina(pagina: number): void {
    void this.actualizar({ pagina });
  }

  cambiarTamano(tamano: number): void {
    void this.actualizar({ tamano, pagina: 1 });
  }

  limpiar(): void {
    void this.router.navigate([], {
      relativeTo: this.ruta,
      // El orden no es un filtro: se conserva `sort`.
      queryParams: { sort: this.filtros().sort || null },
      replaceUrl: true,
    });
  }

  readonly tituloInicial = signal('');
  /** Modo «buscar o crear»: el buscador queda enfocado y listo para escribir. */
  readonly modoCrear = signal(false);
  readonly buscarInput = viewChild<ElementRef<HTMLInputElement>>('buscarInstitucion');

  /** Botón «Nueva institución»: lleva arriba y enfoca el buscador en modo crear. */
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
    const exacto = this.instituciones().find(
      (institucion) =>
        (institucion.clave ?? '').toLowerCase() === norm ||
        (institucion.siglas ?? '').toLowerCase() === norm ||
        (institucion.nombre ?? '').toLowerCase() === norm,
    );
    if (exacto) {
      void this.seleccionar(exacto);
      return;
    }
    this.abrirAlta(texto);
  }

  abrirAlta(nombre = ''): void {
    if (!this.puedeEditar()) return;
    this.tituloInicial.set(nombre.trim());
    this.institucionEdicion.set(null);
    this.modalAbierto.set(true);
  }


  abrirEdicion(institucion: Institucion): void {
    this.institucionEdicion.set(institucion);
    this.modalAbierto.set(true);
  }

  cerrarModal(): void {
    this.modalAbierto.set(false);
    this.institucionEdicion.set(null);
  }

  alGuardarInstitucion(): void {
    const esAlta = this.institucionEdicion() === null;
    this.cerrarModal();
    this.listado.recargar();
    if (esAlta) this.senalRecienCreado.marcar();
  }

  async seleccionar(institucion: Institucion): Promise<void> {
    this.seleccionada.set(institucion);
    this.contactos.set([]);
    this.errorContactos.set(null);
    this.cargandoContactos.set(true);
    try {
      const respuesta = await fetch(
        urlApi(`/v1/instituciones/${encodeURIComponent(institucion.id)}/contactos`),
        { credentials: 'include' },
      );
      if (!respuesta.ok) {
        throw new Error('No se pudieron cargar los contactos.');
      }
      const cuerpo = (await respuesta.json()) as { contactos?: unknown[] };
      const lista = Array.isArray(cuerpo.contactos) ? cuerpo.contactos : [];
      this.contactos.set(
        lista.map(aContacto).filter((item): item is Contacto => item !== null),
      );
    } catch (fallo) {
      this.errorContactos.set(
        aErrorApi(fallo, 'No se pudieron cargar los contactos.').message,
      );
    } finally {
      this.cargandoContactos.set(false);
    }
  }

  private actualizar(cambios: Partial<FiltrosInstituciones>): void {
    const siguiente = { ...this.parametros(), ...cambios };
    void this.router.navigate([], {
      relativeTo: this.ruta,
      queryParams: {
        q: siguiente.q || null,
        tipo: siguiente.tipo || null,
        estado: siguiente.estado || null,
        sort: siguiente.sort || null,
        pagina: siguiente.pagina > 1 ? siguiente.pagina : null,
        tamano: siguiente.tamano !== TAMANO_PAGINA ? siguiente.tamano : null,
      },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}
