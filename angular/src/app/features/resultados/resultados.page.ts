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
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map, of } from 'rxjs';

import { urlApi } from '../../core/config/entorno';
import {
  normalizarColeccion,
  paramsDePagina,
  urlConParametros,
  type Coleccion,
} from '../../core/http/coleccion';
import { consulta } from '../../core/http/consulta';
import { CapacidadesService } from '../../core/permisos/capacidades.service';
import { SectorService } from '../../core/sector/sector.service';
import {
  ayudaAmbitoSectorista,
  parametroRegiones,
} from '../../core/sector/sector-filtro';
import { REGIONES_UBIGEO } from '../../core/territorio/ubigeo';
import { PaginacionComponent } from '../../shared/ui/paginacion.component';
import { IconoComponent } from '../../shared/ui/icono.component';
import {
  OrdenListadoComponent,
  ordenListadoDeSort,
  sortDeOrdenListado,
} from '../../shared/ui/orden-listado.component';
import { crearOrdenServidorUrl } from '../../shared/ui/orden-tabla';
import { resolverLista, usarPreferenciasLista } from '../../shared/ui/preferencias-lista';
import { crearSenalRecienCreado } from '../../shared/ui/recien-creado';
import { ThOrdenDirective } from '../../shared/ui/th-orden.directive';
import {
  aDocumento,
  formatearFecha as formatearFechaDocumento,
  type Documento,
} from '../documentos/documento.mapeo';
import { ListaAsistenciaComponent } from './lista-asistencia.component';
import { ProductoModalComponent } from './producto-modal.component';
import { ProductoPanelComponent } from './producto-panel.component';
import {
  claseEstadoProducto,
  etapaDeProducto,
  etapasProducto,
  type AccionFlujo,
} from './producto.mapeo';
import { ResultadosService } from './resultados.service';

type Pestana =
  | 'ayuda_memoria'
  | 'relatoria'
  | 'reporte_actividad'
  | 'acta'
  | 'reporte_rapido';

const PESTANAS: readonly {
  codigo: Pestana;
  etiqueta: string;
  uso: string;
  descripcion: string;
}[] = [
  {
    codigo: 'ayuda_memoria',
    etiqueta: 'Ayudas memoria',
    uso: 'Resumen ejecutivo',
    descripcion: 'Ayudas memoria organizadas por caso, con la fecha de la reunión.',
  },
  {
    codigo: 'relatoria',
    etiqueta: 'Relatorías',
    uso: 'Registro de intervenciones',
    descripcion: 'Relatoría de la reunión con el registro de intervenciones.',
  },
  {
    codigo: 'reporte_actividad',
    etiqueta: 'Reportes de Actividad',
    uso: 'Seguimiento rápido',
    descripcion: 'Reporte rápido después de una reunión',
  },
  {
    codigo: 'acta',
    etiqueta: 'Actas',
    uso: 'Reuniones de diálogo',
    descripcion:
      'Actas de acuerdo de las reuniones de diálogo, incluidas las que elaboran otras oficinas.',
  },
  {
    codigo: 'reporte_rapido',
    etiqueta: 'Reportes rápidos',
    uso: 'Intervención territorial',
    descripcion:
      'Reporte rápido de una intervención territorial con lugar, desarrollo, acuerdos y seguimiento.',
  },
];

/**
 * Resultados.
 *
 * Las actas, ayudas memoria y relatorías son tipos de `core.documentos`
 * (`acta`, `ayuda_memoria`, `relatoria`), así que la vista los lee del mismo
 * endpoint de documentos y los separa por pestaña. No se inventan filas: si el
 * tipo no tiene documentos, se declara el vacío.
 */
@Component({
  selector: 'app-resultados',
  imports: [
    RouterLink,
    PaginacionComponent,
    IconoComponent,
    OrdenListadoComponent,
    ThOrdenDirective,
    ListaAsistenciaComponent,
    ProductoModalComponent,
    ProductoPanelComponent,
  ],
  template: `
    <section class="view-body" aria-labelledby="titulo-resultados">
      <header class="view-head">
        <div>
          <h1 id="titulo-resultados">Resultados</h1>
        </div>
        <div class="view-actions">
          @if (puedeEditar()) {
            <button
              type="button"
              class="button-primary"
              (click)="activarBuscarOCrear()"
            >
              <app-icono nombre="documentos" [tamano]="14" />
              Nuevo producto
            </button>
          }
          <a
            class="button-secondary"
            routerLink="/productos/reporte-rapido"
            title="Pegar y revisar un reporte rápido de WhatsApp"
          >
            <app-icono nombre="documentos" [tamano]="14" />
            Reporte rápido
          </a>
          <a
            class="button-secondary"
            routerLink="/productos/redaccion"
            title="Generar un borrador con IA a partir de una transcripción o audio"
          >
            <app-icono nombre="documentos" [tamano]="14" />
            Redactar con IA
          </a>
          <button
            type="button"
            class="button-secondary"
            title="Toma o elige una foto de la lista y revísala antes de vincular"
            (click)="abrirLista()"
          >
            <app-icono nombre="documentos" [tamano]="14" />
            Tomar foto de la lista de asistencia
          </button>
          <a
            class="button-secondary"
            routerLink="/repositorios/directorio/actores"
            title="Abre el directorio para preparar la lista de asistencia"
          >
            Cargar lista de asistencia
          </a>
          <a class="button-secondary" routerLink="/repositorios/documentos">Ver todos los documentos</a>
        </div>
      </header>

      <section class="salidas-usos" aria-labelledby="salidas-usos-titulo">
        <div class="salidas-usos-cabecera">
          <h2 id="salidas-usos-titulo">Salidas por caso de uso</h2>
          <p class="salidas-usos-ayuda">
            Elija el tipo de producto para ver sus registros o redactar un borrador con IA.
          </p>
        </div>
        <div class="salidas-usos-grid">
          @for (pestana of pestanas; track pestana.codigo) {
            <article
              class="salida-uso"
              [class.salida-uso--activa]="activa() === pestana.codigo"
            >
              <button
                type="button"
                class="salida-uso-cuerpo"
                [attr.aria-pressed]="activa() === pestana.codigo"
                (click)="cambiar(pestana.codigo)"
              >
                <span class="salida-uso-uso">{{ pestana.uso }}</span>
                <span class="salida-uso-etiqueta">{{ pestana.etiqueta }}</span>
                <small>{{ pestana.descripcion }}</small>
              </button>
              @if (pestana.codigo === 'reporte_rapido') {
                <a
                  class="salida-uso-ia"
                  routerLink="/productos/reporte-rapido"
                  title="Pegar y revisar un reporte rápido"
                >
                  Nuevo reporte rápido
                </a>
              } @else {
                <a
                  class="salida-uso-ia"
                  routerLink="/productos/redaccion"
                  [queryParams]="{ tipo: pestana.codigo }"
                  title="Redactar un borrador con IA"
                >
                  Redactar con IA
                </a>
              }
            </article>
          }
        </div>
      </section>

      <div class="filter-bar filter-bar-wrap">
        <label class="search-field" [class.search-field--crear]="modoCrear()">
          <app-icono nombre="buscar" [tamano]="14" />
          <input
            #buscarProducto
            type="search"
            [placeholder]="
              modoCrear()
                ? 'Escriba para buscar un producto o pulse Enter para crear uno nuevo…'
                : 'Buscar por código, título o resumen'
            "
            aria-label="Buscar resultados"
            [value]="q()"
            (input)="buscar($event)"
            (keydown.enter)="alEnterBuscar($event)"
          />
        </label>

        <app-orden-listado [valor]="ordenListado()" (cambio)="cambiarOrdenListado($event)" />

        <button
          type="button"
          class="button-secondary"
          [attr.aria-expanded]="avanzadaAbierta()"
          aria-controls="filtros-avanzados-resultados"
          (click)="alternarAvanzada()"
        >
          Búsqueda avanzada
          @if (filtrosAvanzadosActivos() > 0) {
            <strong>· {{ filtrosAvanzadosActivos() }}</strong>
          }
        </button>
      </div>

      @if (modoCrear()) {
        <p class="form-hint modo-crear-hint" role="status">
          Escriba para buscar un producto existente o pulse Enter para crear uno nuevo con ese título.
        </p>
      }

      @if (avanzadaAbierta()) {
        <div
          class="filter-bar filter-bar-wrap panel-avanzado"
          id="filtros-avanzados-resultados"
          role="group"
          aria-label="Búsqueda avanzada de resultados"
        >
          <label class="select-filter">
            Región
            <select
              aria-label="Filtrar resultados por región"
              [value]="valorRegion()"
              (change)="cambiarRegion($event)"
            >
              <option value="">Todas</option>
              @if (ambitoSectorista().length > 0) {
                <option value="__ambito__">{{ etiquetaAmbito() }}</option>
              }
              @for (region of regiones; track region) {
                <option [value]="region">{{ region }}</option>
              }
            </select>
          </label>

          <div class="segmented" role="tablist" aria-label="Tipo de resultado">
            @for (opcion of pestanas; track opcion.codigo) {
              <button
                type="button"
                role="tab"
                [attr.aria-selected]="activa() === opcion.codigo"
                (click)="cambiar(opcion.codigo)"
              >
                {{ opcion.etiqueta }}
              </button>
            }
          </div>

          <button type="button" class="button-secondary" (click)="limpiar()">
            Limpiar filtros
          </button>
        </div>
      }

      <!-- Mismo vocabulario que alertas: deja visible el recorrido completo. -->
      <div class="flujo-leyenda" role="note" aria-label="Etapas del flujo de aprobación">
        <span class="flujo-leyenda-titulo">Flujo de aprobación</span>
        @for (etapa of etapasFlujo; track etapa.paso) {
          <span class="flujo-leyenda-paso">
            <span class="flujo-leyenda-numero" aria-hidden="true">{{ etapa.paso }}</span>
            {{ etapa.nombre }}
          </span>
          @if (!$last) {
            <span class="flujo-leyenda-flecha" aria-hidden="true">→</span>
          }
        }
      </div>

      @if (estado() === 'error') {
        <div class="empty-state" role="alert">
          <strong>No se pudieron cargar los resultados</strong>
          <p>{{ error()?.message }}</p>
          <button type="button" class="button-secondary" (click)="recargar()">Reintentar</button>
        </div>
      } @else if (documentos().length === 0) {
        @if (estado() === 'cargando' || estado() === 'inactivo') {
          <div class="empty-state" role="status">Cargando resultados…</div>
        } @else {
          <div class="empty-state">
            <strong>Sin {{ etiquetaActiva().toLowerCase() }} registradas</strong>
            <p>El tipo existe en el catálogo, pero todavía no tiene documentos cargados.</p>
          </div>
        }
      } @else {
        <div class="table-wrap">
          <table class="data-table" [attr.aria-label]="etiquetaActiva()">
            <thead>
              <tr>
                <th scope="col" class="col-codigo" [appThOrden]="'codigo'" [orden]="orden">
                  Código
                </th>
                <th scope="col" [appThOrden]="'titulo'" [orden]="orden">Título</th>
                <th scope="col" [appThOrden]="'fecha'" [orden]="orden">Fecha de reunión</th>
                <th scope="col" [appThOrden]="'caso'" [orden]="orden">Caso vinculado</th>
                <th scope="col" [appThOrden]="'etapa'" [orden]="orden">Etapa</th>
                <th scope="col" [appThOrden]="'estado'" [orden]="orden">Estado</th>
                <th scope="col" class="col-acciones">Acciones</th>
              </tr>
            </thead>
            <tbody>
              @for (documento of filasVisibles(); track documento.id) {
                <tr
                  [class.item-nuevo]="recienCreado() && $first"
                  (click)="abrirProducto(documento)"
                >
                  <td class="col-codigo" [attr.title]="documento.codigo">
                    <button
                      type="button"
                      class="table-link"
                      [attr.aria-label]="
                        'Abrir el producto ' +
                        (documento.codigo || documento.titulo || 'sin título')
                      "
                      (click)="abrirProducto(documento); $event.stopPropagation()"
                    >
                      {{ documento.codigo || 'Sin código' }}
                    </button>
                  </td>
                  <td class="celda-titulo">{{ documento.titulo || 'Sin título' }}</td>
                  <td>{{ formatearFecha(documento.fecha) }}</td>
                  <td>
                    @if (documento.casoCode) {
                      <a
                        class="table-link"
                        [routerLink]="['/casos', documento.casoCode]"
                        [attr.title]="documento.casoTitulo"
                        (click)="$event.stopPropagation()"
                      >
                        {{ documento.casoCode }}
                      </a>
                    } @else {
                      <span class="sin-dato">Sin caso</span>
                    }
                  </td>
                  <td>
                    @if (etapaDelProducto(documento); as etapa) {
                      <div
                        class="flujo-mini"
                        [attr.title]="
                          'Paso ' + etapa.paso + ' de ' + etapasFlujo.length + ' · ' + etapa.nombre
                        "
                        [attr.aria-label]="
                          'Etapa ' + etapa.paso + ' de ' + etapasFlujo.length + ': ' + etapa.nombre
                        "
                      >
                        <span class="flujo-mini-pasos" aria-hidden="true">
                          @for (paso of etapasFlujo; track paso.paso) {
                            <span
                              class="flujo-mini-punto"
                              [class.completado]="paso.paso < etapa.paso"
                              [class.actual]="paso.paso === etapa.paso"
                            ></span>
                          }
                        </span>
                        <span class="flujo-mini-etapa">{{ etapa.nombre }}</span>
                      </div>
                    } @else {
                      <span class="sin-dato">Sin etapa</span>
                    }
                  </td>
                  <td>
                    <span [class]="'status-badge ' + claseEstado(documento.estado)">
                      <span class="status-dot"></span>
                      {{ documento.estadoUi }}
                    </span>
                  </td>
                  <td class="col-acciones">
                    <button
                      type="button"
                      class="table-link flujo-abrir"
                      [attr.aria-label]="
                        'Abrir la ficha de ' +
                        (documento.codigo || documento.titulo || 'el producto')
                      "
                      (click)="abrirProducto(documento); $event.stopPropagation()"
                    >
                      <app-icono nombre="ojo" [tamano]="14" />
                      Abrir
                    </button>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>

        @if (total() > 0) {
          <app-paginacion
            [pagina]="pagina()"
            [tamano]="tamano"
            [total]="total()"
            (paginaCambia)="cambiarPagina($event)"
            (tamanoCambia)="cambiarTamano($event)"
          />
        }
      }

      @if (mostrarLista()) {
        <app-lista-asistencia
          [regiones]="regionesEfectivas()"
          (cerrar)="cerrarLista()"
        />
      }

      @if (productoPanel(); as producto) {
        <app-producto-panel
          [producto]="producto"
          [guardando]="guardandoFlujo()"
          [errorGuardado]="errorFlujo()"
          [aviso]="avisoFlujo()"
          (cerrar)="cerrarPanel()"
          (accion)="alAccionFlujo($event)"
          (editar)="abrirEdicionProducto()"
        />
      }
    </section>


    @if (productoModalAbierto()) {
      <app-producto-modal
        [producto]="productoEdicion()"
        [tipoInicial]="tipoInicialProducto()"
        [tituloInicial]="tituloInicial()"
        [regionCaso]="region() ?? ''"
        (cerrar)="cerrarModalProducto()"
        (guardado)="alGuardarProducto($event)"
      />
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }

    .surface.panel {
      padding: 17px;
    }

    .salidas-usos {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .salidas-usos-cabecera {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: 8px 14px;
    }

    .salidas-usos-cabecera h2 {
      margin: 0;
      color: var(--ink-2);
      font-size: 13px;
      font-weight: 700;
      letter-spacing: 0.05em;
      text-transform: uppercase;
    }

    .salidas-usos-ayuda {
      margin: 0;
      color: var(--muted);
      font-size: 12.5px;
    }

    .salidas-usos-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 10px;
    }

    .salida-uso {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 12px;
      border: 1px solid var(--line);
      border-radius: 10px;
      background: var(--paper);
    }

    .salida-uso--activa {
      border-color: var(--blue);
      box-shadow: 0 0 0 1px var(--blue);
    }

    .salida-uso-cuerpo {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 4px;
      padding: 0;
      border: 0;
      background: none;
      color: var(--ink);
      text-align: left;
      cursor: pointer;
      font: inherit;
    }

    .salida-uso-uso {
      color: var(--muted);
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.05em;
      text-transform: uppercase;
    }

    .salida-uso-etiqueta {
      font-size: 14px;
      font-weight: 700;
    }

    .salida-uso-cuerpo small {
      color: var(--muted);
      font-size: 12px;
      line-height: 1.4;
    }

    .salida-uso-ia {
      align-self: flex-start;
      color: var(--blue);
      font-size: 12px;
      font-weight: 700;
      text-decoration: none;
    }

    .salida-uso-ia:hover {
      text-decoration: underline;
    }

    /* Leyenda del flujo: mismo recorrido que la ficha, visible también arriba. */
    .flujo-leyenda {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 7px;
      color: var(--muted);
      font-size: 12.5px;
    }

    .flujo-leyenda-titulo {
      color: var(--ink-2);
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.06em;
      text-transform: uppercase;
    }

    .flujo-leyenda-paso {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 3px 8px 3px 4px;
      border: 1px solid var(--line);
      border-radius: 999px;
      background: var(--paper);
    }

    .flujo-leyenda-numero {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 17px;
      height: 17px;
      border-radius: 50%;
      background: var(--blue-pale);
      color: var(--blue);
      font-size: 10.5px;
      font-weight: 700;
    }

    .flujo-leyenda-flecha {
      color: var(--muted);
    }

    /* Indicador compacto de la etapa actual dentro de cada fila. */
    .flujo-mini {
      display: flex;
      align-items: center;
      gap: 7px;
    }

    .flujo-mini-pasos {
      display: inline-flex;
      gap: 3px;
    }

    .flujo-mini-punto {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: var(--line);
    }

    .flujo-mini-punto.completado {
      background: var(--green);
    }

    .flujo-mini-punto.actual {
      background: var(--blue);
      box-shadow: 0 0 0 2px var(--blue-pale);
    }

    .flujo-mini-etapa {
      color: var(--ink-2);
      font-size: 12px;
      font-weight: 600;
      white-space: nowrap;
    }

    .data-table tbody tr {
      cursor: pointer;
    }

    .data-table th.col-acciones,
    .data-table td.col-acciones {
      width: 118px;
      min-width: 96px;
      white-space: nowrap;
    }

    .flujo-abrir {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      white-space: nowrap;
    }

    .sin-dato {
      color: var(--muted);
      font-style: italic;
    }

    .celda-titulo {
      max-width: 420px;
      white-space: normal;
    }

    /* El global fija min-width 205px a la primera celda; el código no lo necesita. */
    .data-table th.col-codigo,
    .data-table td.col-codigo {
      width: 120px;
      min-width: 96px;
      max-width: 140px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .carga-cuerpo {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
      gap: 14px;
    }

    @media (max-width: 760px) {
      .carga-cuerpo {
        grid-template-columns: 1fr;
      }
    }

    .zona-archivo {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 6px;
      min-height: 148px;
      padding: 16px;
      border: 1.5px dashed var(--line);
      border-radius: 10px;
      background: var(--canvas);
      color: var(--muted);
      text-align: center;
      cursor: pointer;
    }

    .zona-archivo:hover,
    .zona-archivo:focus-within {
      border-color: var(--blue);
      color: var(--ink-2);
    }

    .zona-archivo--llena {
      border-style: solid;
      border-color: var(--blue);
      color: var(--ink);
    }

    .zona-archivo input {
      position: absolute;
      width: 1px;
      height: 1px;
      opacity: 0;
      overflow: hidden;
    }

    .zona-archivo strong {
      font-size: 15px;
    }

    .zona-archivo small {
      font-size: 14px;
    }

    .carga-acciones {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 8px;
    }

    .carga-nota {
      margin: 0;
      color: var(--muted);
      font-size: 14px;
      line-height: 1.5;
    }
  `,
})
export class ResultadosPage {
  private readonly resultados = inject(ResultadosService);
  private readonly capacidades = inject(CapacidadesService);
  private readonly ruta = inject(ActivatedRoute, { optional: true });
  private readonly router = inject(Router, { optional: true });

  readonly puedeEditar = this.capacidades.puedeEditar;
  private readonly sector = inject(SectorService);

  readonly pestanas = PESTANAS;
  readonly tamano = 25;

  /** `null` = ámbito del sectorista; `''` = todas; nombre = región concreta. */
  readonly region = signal<string | null>(null);
  readonly regiones = REGIONES_UBIGEO.map((region) => region.nombre);
  readonly ambitoSectorista = computed(() => this.sector.regiones());
  readonly regionesEfectivas = computed(() => {
    const region = this.region();
    if (region === null) return this.ambitoSectorista();
    return region === '' ? [] : [region];
  });
  readonly etiquetaAmbito = computed(() =>
    ayudaAmbitoSectorista(this.sector.nombreActivo(), this.ambitoSectorista()),
  );
  readonly valorRegion = computed(() => {
    const region = this.region();
    if (region === null) return this.ambitoSectorista().length > 0 ? '__ambito__' : '';
    return region;
  });

  readonly etapasFlujo = etapasProducto;
  readonly etapaDelProducto = etapaDeProducto;

  readonly activa = signal<Pestana>('acta');
  readonly q = signal('');
  readonly pagina = signal(1);
  private readonly porPagina = signal(this.tamano);
  /** Orden en el servidor: `sort=clave:dir,clave:dir` sobre todos los registros. */
  readonly ordenUrl = signal(this.ruta?.snapshot?.queryParamMap?.get('sort') ?? '');

  /** Orden guardado en la cuenta del usuario. */
  private readonly prefsLista = usarPreferenciasLista('resultados');

  /** Orden efectivo: URL explícita > preferencia guardada > defecto. */
  private readonly ordenEfectivo = computed(() =>
    resolverLista(this.ordenUrl(), this.prefsLista.orden(), ''),
  );

  /** Opción del selector de orden estándar (reciente / alfabético). */
  readonly ordenListado = computed(() => ordenListadoDeSort(this.ordenEfectivo(), 'titulo'));

  /** Desplegable de «Búsqueda avanzada»: región y pestaña son filtros. */
  readonly avanzadaAbierta = signal(false);

  /** Filtros del panel avanzado activos (región explícita y pestaña no por defecto). */
  readonly filtrosAvanzadosActivos = computed(() => {
    let activos = 0;
    if (this.region() !== null) activos += 1;
    if (this.activa() !== 'acta') activos += 1;
    return activos;
  });

  private readonly destruccion = inject(DestroyRef);
  private readonly senalRecienCreado = crearSenalRecienCreado();
  readonly recienCreado = this.senalRecienCreado.recienCreado;

  private readonly listado = consulta<Coleccion<Documento>>({
    fuente: () => {
      return urlConParametros(urlApi('/v1/documents'), {
        ...paramsDePagina({ pagina: this.pagina(), tamano: this.porPagina() }),
        q: this.q().trim(),
        tipo: this.activa(),
        regiones: parametroRegiones(this.regionesEfectivas()) ?? '',
        sort: this.ordenEfectivo(),
      });
    },
    esquema: (bruto) => {
      const coleccion = normalizarColeccion<unknown>(bruto);
      return { ...coleccion, elementos: coleccion.elementos.map(aDocumento) };
    },
  });

  readonly documentos = computed(() => this.listado.valor()?.elementos ?? []);
  readonly total = computed(() => this.listado.valor()?.total ?? 0);
  readonly estado = this.listado.estado;
  readonly error = this.listado.error;

  readonly orden = crearOrdenServidorUrl({
    leer: () => this.ordenEfectivo(),
    escribir: (sort) => this.escribirOrden(sort),
  });

  readonly filasVisibles = computed(() => this.documentos());

  private readonly registroSolicitado = toSignal(
    this.ruta?.queryParamMap.pipe(map((params) => params.get('registrar'))) ?? of(null),
    { initialValue: null },
  );

  /** `?tipo=reporte_rapido|acta|...` abre la pestaña indicada desde el launcher. */
  private readonly tipoSolicitado = toSignal(
    this.ruta?.queryParamMap.pipe(map((params) => params.get('tipo'))) ?? of(null),
    { initialValue: null },
  );

  constructor() {
    if (this.ruta) {
      this.ruta.queryParamMap
        .pipe(takeUntilDestroyed(this.destruccion))
        .subscribe((params) => this.ordenUrl.set(params.get('sort') ?? ''));
    }
    effect(() => {
      const tipo = this.tipoSolicitado();
      if (!tipo) return;
      if (PESTANAS.some((pestana) => pestana.codigo === tipo)) {
        this.activa.set(tipo as Pestana);
      }
    });
    effect(() => {
      if (this.registroSolicitado() !== 'producto') return;
      this.activarBuscarOCrear();
      void this.router?.navigate([], {
        relativeTo: this.ruta ?? undefined,
        queryParams: { registrar: null, titulo: null },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    });
    this.destruccion.onDestroy(() => this.senalRecienCreado.limpiar());
  }

  readonly etiquetaActiva = computed(
    () => PESTANAS.find((pestana) => pestana.codigo === this.activa())?.etiqueta ?? 'Resultados',
  );

  readonly descripcionActiva = computed(
    () => PESTANAS.find((pestana) => pestana.codigo === this.activa())?.descripcion ?? '',
  );

  cambiar(pestana: Pestana): void {
    if (this.activa() === pestana) return;
    this.pagina.set(1);
    this.activa.set(pestana);
    // La ficha abierta pertenece a la pestaña anterior; no se reutiliza.
    this.productoPanel.set(null);
  }

  buscar(evento: Event): void {
    this.q.set((evento.target as HTMLInputElement).value);
    this.pagina.set(1);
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

  private escribirOrden(sort: string): void {
    this.prefsLista.guardarOrden(sort);
    this.ordenUrl.set(sort);
    this.pagina.set(1);
    if (!this.router) return;
    void this.router.navigate([], {
      relativeTo: this.ruta ?? undefined,
      queryParams: { sort: sort || null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  alternarAvanzada(): void {
    this.avanzadaAbierta.update((abierto) => !abierto);
  }

  limpiar(): void {
    this.q.set('');
    this.region.set(null);
    this.activa.set('acta');
    this.pagina.set(1);
    this.productoPanel.set(null);
  }

  cambiarPagina(pagina: number): void {
    this.productoPanel.set(null);
    this.pagina.set(pagina);
  }

  cambiarTamano(tamano: number): void {
    this.productoPanel.set(null);
    this.porPagina.set(tamano);
    this.pagina.set(1);
  }

  recargar(): void {
    this.listado.recargar();
  }

  readonly mostrarLista = signal(false);

  abrirLista(): void {
    this.mostrarLista.set(true);
  }

  cerrarLista(): void {
    this.mostrarLista.set(false);
  }

  /* -------- Ficha y flujo de aprobación del producto -------- */

  readonly productoPanel = signal<Documento | null>(null);
  readonly guardandoFlujo = signal(false);
  readonly errorFlujo = signal<string | null>(null);
  readonly avisoFlujo = signal<string | null>(null);

  abrirProducto(documento: Documento): void {
    this.errorFlujo.set(null);
    this.avisoFlujo.set(null);
    this.guardandoFlujo.set(false);
    this.productoPanel.set(documento);
  }

  cerrarPanel(): void {
    this.productoPanel.set(null);
  }

  /**
   * Aplica una transición confirmada por la ficha.
   *
   * El panel ya filtró por rol y la ficha pidió confirmación; aquí sólo se
   * hace el `PATCH` y se refleja la fila devuelta para que la tabla y la
   * cabecera del panel no esperen a la recarga.
   */
  alAccionFlujo(accion: AccionFlujo): void {
    const producto = this.productoPanel();
    if (!producto || this.guardandoFlujo()) return;

    this.guardandoFlujo.set(true);
    this.errorFlujo.set(null);
    this.avisoFlujo.set(null);

    this.resultados.actualizarEstado(producto.id, accion.estado).subscribe({
      next: (actualizado) => {
        this.guardandoFlujo.set(false);
        this.productoPanel.set(actualizado);
        const etapa = etapaDeProducto(actualizado);
        const destino = etapa ? `paso ${etapa.paso} · ${etapa.nombre}` : `paso ${accion.paso}`;
        this.avisoFlujo.set(`${actualizado.codigo || 'El producto'}: ${destino}.`);
        this.listado.recargar();
      },
      error: (fallo: unknown) => {
        this.guardandoFlujo.set(false);
        this.errorFlujo.set(this.mensajeDeError(fallo));
      },
    });
  }

  private mensajeDeError(fallo: unknown): string {
    if (fallo && typeof fallo === 'object' && 'message' in fallo) {
      const mensaje = (fallo as { message?: unknown }).message;
      if (typeof mensaje === 'string' && mensaje.trim()) return mensaje;
    }
    return 'No se pudo cambiar la etapa del producto.';
  }

  /* -------- Modal canónico de alta/edición de producto -------- */

  readonly productoModalAbierto = signal(false);
  readonly productoEdicion = signal<Documento | null>(null);
  readonly tipoInicialProducto = signal<string>('acta');
  readonly tituloInicial = signal('');
  /** Modo «buscar o crear»: el buscador queda enfocado y listo para escribir. */
  readonly modoCrear = signal(false);
  readonly buscarInput = viewChild<ElementRef<HTMLInputElement>>('buscarProducto');

  /** Botón «Nuevo producto»: lleva arriba y enfoca el buscador en modo crear. */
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
    const exacto = this.documentos().find(
      (documento) =>
        (documento.codigo ?? '').toLowerCase() === norm ||
        (documento.titulo ?? '').toLowerCase() === norm,
    );
    if (exacto) {
      this.abrirProducto(exacto);
      return;
    }
    this.abrirAltaProducto(texto);
  }

  abrirAltaProducto(titulo = ''): void {
    if (!this.puedeEditar()) return;
    if (this.activa() === 'reporte_rapido') {
      void this.router?.navigate(['/productos/reporte-rapido']);
      return;
    }
    this.productoEdicion.set(null);
    this.tipoInicialProducto.set(this.activa());
    this.tituloInicial.set(titulo.trim());
    this.productoModalAbierto.set(true);
  }


  abrirEdicionProducto(): void {
    const producto = this.productoPanel();
    if (!producto) return;
    this.productoEdicion.set(producto);
    this.tipoInicialProducto.set(producto.tipo ?? this.activa());
    this.productoModalAbierto.set(true);
  }

  cerrarModalProducto(): void {
    this.productoModalAbierto.set(false);
    this.productoEdicion.set(null);
  }

  alGuardarProducto(producto: Documento): void {
    const esAlta = this.productoEdicion() === null;
    this.cerrarModalProducto();
    if (esAlta) this.senalRecienCreado.marcar();
    this.listado.recargar();
    this.productoPanel.set(producto);
  }

  /**
   * Se delega en el formateador de documentos para no duplicar las reglas de
   * fecha; el import va con alias para que el nombre del método no choque.
   */
  formatearFecha(valor: string | null | undefined): string {
    return formatearFechaDocumento(valor);
  }

  /** Clase de estado compartida con la leyenda del flujo y la ficha lateral. */
  readonly claseEstado = claseEstadoProducto;
}
