import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  HostListener,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import {
  ActivatedRouteSnapshot,
  NavigationEnd,
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from '@angular/router';
import { Title } from '@angular/platform-browser';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map, startWith } from 'rxjs';

import { AtajosService } from '../../core/atajos/atajos.service';
import { SesionStore } from '../../core/auth/sesion.store';
import { ENTORNO } from '../../core/config/entorno';
import { NotificacionesService } from '../../core/http/notificaciones.service';
import { CapacidadesService } from '../../core/permisos/capacidades.service';
import { SectorService } from '../../core/sector/sector.service';
import { ActorPanelAltaComponent } from '../../features/directorio/actor-panel-alta.component';
import { TIPO_ACTOR_PUBLICO } from '../../features/directorio/directorio.mapeo';
import { ImportacionService } from '../../features/importacion/importacion.service';
import { ImportarPanelComponent } from '../../features/importacion/importar-panel.component';
import {
  tiposPorGrupo,
  type TipoImportacionId,
} from '../../features/importacion/importacion.tipos';
import {
  enlaceVisible,
  MODOS,
  TRANSVERSAL,
  type EnlaceNav,
} from '../../features/inicio/navegacion';
import { AvisosComponent } from '../../shared/ui/avisos.component';
import { AvisosService } from '../../shared/ui/avisos.service';
import { IconoComponent } from '../../shared/ui/icono.component';
import { BreadcrumbComponent, construirMigajas } from '../../shared/ui/breadcrumb.component';

/**
 * Variante del alta de actor que ofrece el menú «Nuevo»: «Persona» y
 * «Organización» son naturalezas; «Institución» es una organización pública
 * (se abre con tipo y nivel de gobierno preseleccionados).
 */
type AltaDesdeMenu = 'persona' | 'organizacion' | 'institucion';

/**
 * Accesos transversales del Slice 7 (AUD-01 y PAN-09).
 *
 * Se declaran aquí, junto al shell, para no tocar el catálogo de navegación de
 * los modos; se insertan en el grupo ADMINISTRACIÓN y se filtran con las
 * capacidades de la sesión.
 */
const ENLACES_TRANSVERSALES_NUEVOS: readonly EnlaceNav[] = [
  {
    modo: 'transversal',
    grupo: 'ADMINISTRACIÓN',
    etiqueta: 'Auditoría',
    ruta: '/auditoria',
    icono: 'escudo',
    descripcion: 'Bitácora de accesos a datos personales y descargas.',
  },
  {
    modo: 'transversal',
    grupo: 'ADMINISTRACIÓN',
    etiqueta: 'Envíos y comunicaciones',
    ruta: '/envios',
    icono: 'correo',
    descripcion: 'Registro de envíos por correo, WhatsApp u otro canal.',
  },
];

@Component({
  selector: 'app-shell',
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    IconoComponent,
    BreadcrumbComponent,
    ActorPanelAltaComponent,
    ImportarPanelComponent,
    AvisosComponent,
  ],
  templateUrl: './shell.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    /*
     * Globo de avisos sin leer sobre la campana. Es puramente informativo:
     * el número lo calcula el servidor y se corta en «99+».
     */
    .header-icon-button {
      position: relative;
    }

    .header-badge {
      position: absolute;
      top: -4px;
      right: -6px;
      min-width: 17px;
      height: 17px;
      padding: 0 4px;
      border-radius: 9px;
      background: var(--red, #c0392b);
      color: #fff;
      font-size: 10.5px;
      font-weight: 700;
      line-height: 17px;
      text-align: center;
      letter-spacing: 0;
    }

    /*
     * El ámbito ocupa el lugar del antiguo indicador «Sistema operativo», que era
     * texto fijo sin dato. Es un disparador de menú: necesita hover, estado
     * abierto, foco visible y un valor con más peso que la etiqueta.
     */
    .ambito-chip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-height: 36px;
      padding: 0 12px;
      border: 1px solid var(--line);
      border-radius: 8px;
      background: var(--paper, #fff);
      color: var(--ink-2);
      font-size: 14.5px;
      font-weight: 600;
      transition:
        background-color 120ms ease,
        border-color 120ms ease;
    }

    .ambito-chip strong {
      color: var(--ink);
      font-weight: 700;
    }

    .ambito-chip:hover,
    .ambito-chip:focus-visible,
    .ambito-chip[aria-expanded='true'] {
      border-color: var(--blue);
      background: var(--blue-pale, #eef4fd);
    }

    .ambito-chip:focus-visible {
      outline: 3px solid #7aa2e8;
      outline-offset: 2px;
    }

    /*
     * La marca es el acceso a la ventana principal. El enlace envuelve el icono
     * y el nombre; el nombre institucional queda fuera para que su recorte por
     * puntos suspensivos no dependa del área de clic.
     */
    .brand-home {
      display: flex;
      align-items: center;
      gap: 10px;
      min-width: 0;
      border-radius: 8px;
      color: inherit;
      cursor: pointer;
      pointer-events: auto;
      text-decoration: none;
    }

    .brand-home:hover .brand-symbol {
      background: #1d427f;
    }

    .brand-home:focus-visible {
      outline: 3px solid #7aa2e8;
      outline-offset: 3px;
    }

    .ambito-wrap {
      position: relative;
    }

    .ambito-trigger {
      border: 0;
      background: transparent;
      font-family: inherit;
      cursor: pointer;
    }

    .ambito-panel {
      width: min(240px, calc(100vw - 24px));
    }

    .ambito-opcion {
      min-height: 32px;
    }

    .ambito-opcion[aria-checked='true'] {
      background: var(--blue-pale);
      color: #1d427f;
      font-weight: 700;
    }

    .ambito-nota {
      margin: 4px 2px 0;
      padding: 7px 9px 1px;
      border-top: 1px solid var(--line);
      color: var(--muted);
      font-size: 14px;
      line-height: 1.4;
    }

    /*
     * El nombre institucional es mucho más largo que «Producción · OAIPCS».
     * La marca no debe empujar ni envolver la barra: se recorta con puntos
     * suspensivos y, en anchos cortos, se usa la forma abreviada. Por debajo de
     * 760 px la regla global ya oculta este elemento small.
     */
    .header-brand {
      min-width: 0;
    }

    .brand-org {
      min-width: 0;
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
    }

    .brand-org-corta {
      display: none;
    }

    .header-right {
      flex: none;
    }

    .registrar-wrap {
      position: relative;
    }

    .registrar-trigger {
      min-height: 36px;
      padding: 0 14px;
      border: 1px solid var(--blue);
      border-radius: 8px;
      background: var(--blue);
      color: #fff;
      font: 600 14.5px/1 var(--font-body);
      white-space: nowrap;
    }

    .registrar-trigger:hover,
    .registrar-trigger[aria-expanded='true'] {
      background: var(--blue-dark);
      border-color: var(--blue-dark);
    }

    /*
     * «Importar» es la acción secundaria de la barra: mismo tamaño que «Nuevo»
     * para que la pareja se lea como un grupo, pero con el azul sólo en el
     * borde —crea registros de golpe y no debe competir con el alta unitaria.
     */
    .registrar-trigger-suave {
      background: var(--paper, #fff);
      color: var(--blue-dark);
    }

    .registrar-trigger-suave:hover,
    .registrar-trigger-suave[aria-expanded='true'] {
      background: var(--blue-pale, #eef4fd);
      border-color: var(--blue-dark);
      color: var(--blue-dark);
    }

    .importar-menu-nota {
      margin: 6px 2px 2px;
      padding-top: 7px;
      border-top: 1px solid var(--line);
      color: var(--muted);
      font-size: 13px;
      line-height: 1.4;
    }

    .registrar-panel {
      position: absolute;
      z-index: 50;
      top: calc(100% + 9px);
      right: 0;
      width: min(280px, calc(100vw - 24px));
      padding: 7px;
      border: 1px solid var(--line);
      border-radius: 9px;
      background: var(--paper, #fff);
      box-shadow: 0 12px 30px rgb(23 40 58 / 16%);
    }

    .registrar-titulo {
      margin: 0;
      padding: 7px 9px 5px;
      color: var(--muted);
      font-size: 14px;
      font-weight: 700;
      letter-spacing: 0.06em;
      text-transform: uppercase;
    }

    .registrar-separador {
      height: 1px;
      margin: 6px 4px;
      background: var(--line);
    }

    .registrar-opcion {
      display: flex;
      width: 100%;
      min-height: 36px;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 0 9px;
      border: 0;
      border-radius: 6px;
      background: transparent;
      color: var(--ink-2);
      font-size: 14.5px;
      text-align: left;
      cursor: pointer;
    }

    .registrar-opcion:hover:not(:disabled),
    .registrar-opcion:focus-visible:not(:disabled) {
      background: var(--blue-pale, #f0f5fb);
      color: var(--blue-dark);
    }

    .registrar-opcion:disabled {
      color: var(--muted);
      cursor: not-allowed;
    }

    .registrar-ayuda {
      color: var(--muted);
      font-size: 14px;
    }

    @media (max-width: 620px) {
      .registrar-trigger {
        width: 34px;
        padding: 0;
        overflow: hidden;
        font-size: 0;
      }

      .registrar-trigger::before {
        content: '+';
        font-size: 20px;
      }

      /* En móvil «Importar» pasa a icono: no cabe otra palabra en la barra. */
      .registrar-trigger-suave::before {
        content: '↓';
        font-size: 18px;
      }
    }

    @media (max-width: 1120px) {
      .brand-org-largo {
        display: none;
      }

      .brand-org-corta {
        display: inline;
      }
    }

    /*
     * En móvil el chip conserva el acceso con sólo el icono; el valor sigue
     * disponible en title y aria-label. La regla global oculta
     * .system-status, así que aquí se recupera la visibilidad.
     */
    @media (max-width: 760px) {
      .ambito-chip {
        display: flex;
        width: 32px;
        height: 32px;
        padding: 0;
        justify-content: center;
      }

      .ambito-etiqueta,
      .ambito-flecha {
        display: none;
      }
    }

    /* Por debajo de 380 px el chip ya no cabe junto a los demás iconos. */
    @media (max-width: 380px) {
      .ambito-wrap {
        display: none;
      }
    }

    /*
     * Anclado a la derecha del chip, el panel se saldría por el borde
     * izquierdo cuando la fila de iconos ocupa espacio; en pantallas
     * estrechas se centra sobre el chip.
     */
    @media (max-width: 430px) {
      .ambito-panel {
        right: auto;
        left: 50%;
        transform: translateX(-50%);
      }
    }

    .profile-menu-link {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 7px 9px;
      border-radius: 7px;
      color: var(--ink-2);
      font-size: 14.5px;
      font-weight: 600;
      text-decoration: none;
    }

    .profile-menu-link:hover {
      background: var(--blue-pale, #f0f5fb);
      color: var(--blue-dark);
    }

    .profile-menu-separador {
      height: 1px;
      margin: 5px 4px;
      background: var(--line);
    }
  `,
})
export class ShellComponent {
  private readonly sesion = inject(SesionStore);
  private readonly capacidades = inject(CapacidadesService);
  private readonly router = inject(Router);
  private readonly atajos = inject(AtajosService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly sector = inject(SectorService);
  private readonly notificaciones = inject(NotificacionesService);
  private readonly title = inject(Title);

  /** Avisos sin leer para el globo de la campana. */
  readonly avisosSinLeer = this.notificaciones.etiqueta;

  readonly version = ENTORNO.version;
  readonly usuario = this.sesion.usuario;
  readonly roles = computed(() => this.capacidades.etiquetasRoles());

  private readonly urlActual = toSignal(
    this.router.events.pipe(
      filter((evento): evento is NavigationEnd => evento instanceof NavigationEnd),
      map((evento) => evento.urlAfterRedirects),
      startWith(this.router.url),
    ),
    { initialValue: this.router.url },
  );

  /** Título de la ruta activa (para las migas de pan). */
  private readonly tituloActual = signal('');

  /** Migas de pan de la vista activa: Inicio > modo > subsección > detalle. */
  readonly migajas = computed(() => construirMigajas(this.urlActual(), this.tituloActual()));

  readonly puedeRegistrar = this.capacidades.puedeEditar;
  readonly registrarAbierto = signal(false);
  readonly importarAbierto = signal(false);
  /** `null` = cerrado; si no, qué variante de actor está en alta. */
  readonly altaActor = signal<AltaDesdeMenu | null>(null);
  readonly ambitoAbierto = signal(false);
  readonly sectoristas = this.sector.sectoristas;

  /** Servicio de importación; el panel lee su estado, el shell sólo lo abre. */
  readonly importacion = inject(ImportacionService);
  private readonly avisos = inject(AvisosService);

  /** Variante del alta que ofrece el menú «Nuevo»; el tipo sale del catálogo. */
  readonly tipoActorPublico = TIPO_ACTOR_PUBLICO;

  /** Tipos de importación agrupados por vista, para el menú «Importar». */
  readonly gruposImportacion = tiposPorGrupo();

  private readonly ambitoTrigger = viewChild<ElementRef<HTMLButtonElement>>('ambitoTrigger');
  private readonly ambitoPanel = viewChild<ElementRef<HTMLElement>>('ambitoPanel');

  readonly codigoCasoActual = computed(() => {
    const coincidencia = this.urlActual().match(/^\/(?:repositorios\/)?casos\/([^/?#]+)/);
    if (!coincidencia) return null;
    try {
      const codigo = decodeURIComponent(coincidencia[1]);
      return codigo === 'sin-caso' ? null : codigo;
    } catch {
      return null;
    }
  });

  /** `alcance` tal como llega en la URL; `null` = sin parámetro. */
  private readonly alcanceParam = computed(() => {
    const consulta = this.urlActual().split('?')[1] ?? '';
    return new URLSearchParams(consulta).get('alcance');
  });

  /** Nombre del sectorista seleccionado en el selector «Ámbito». */
  readonly sectorEtiqueta = computed(() => this.sector.activo()?.nombre ?? 'Todos');

  /** Id del sectorista seleccionado (o `null` = todos). */
  readonly sectorSeleccionado = computed(() => this.sector.seleccionado());

  readonly menuAbierto = signal(false);
  readonly perfilAbierto = signal(false);

  constructor() {
    this.destroyRef.onDestroy(this.atajos.instalar());
    void this.sector.cargar();
    this.actualizarTitulo();
    const suscripcion = this.router.events
      .pipe(filter((evento): evento is NavigationEnd => evento instanceof NavigationEnd))
      .subscribe(() => this.actualizarTitulo());
    this.destroyRef.onDestroy(() => suscripcion.unsubscribe());
  }

  /** Los cuatro modos del shell; cada uno abre su vista de aterrizaje. */
  readonly modos = MODOS;

  /** Accesos transversales visibles para el rol de la sesión. */
  readonly transversal = computed(() => {
    const grupos = TRANSVERSAL.map((grupo) => ({
      etiqueta: grupo.etiqueta,
      enlaces: grupo.enlaces.filter((enlace) => enlaceVisible(enlace, this.capacidades)),
    }));

    const nuevos = ENLACES_TRANSVERSALES_NUEVOS.filter((enlace) => {
      if (enlace.ruta === '/auditoria') return this.capacidades.puedeVerAuditoria();
      if (enlace.ruta === '/envios') return this.capacidades.puedeVerEnvios();
      return true;
    });

    if (nuevos.length > 0) {
      const administracion = grupos.find((grupo) => grupo.etiqueta === 'ADMINISTRACIÓN');
      if (administracion) administracion.enlaces = [...administracion.enlaces, ...nuevos];
      else grupos.push({ etiqueta: 'ADMINISTRACIÓN', enlaces: [...nuevos] });
    }

    // La búsqueda transversal se muestra como acceso directo bajo «Inicio»,
    // no como un grupo propio de la barra lateral.
    return grupos.filter(
      (grupo) => grupo.enlaces.length > 0 && grupo.etiqueta !== 'BÚSQUEDA',
    );
  });

  /** Título de pestaña a partir de `data.titulo` de la ruta activa. */
  private actualizarTitulo(): void {
    let ruta: ActivatedRouteSnapshot | null = this.router.routerState.snapshot.root;
    let titulo = '';
    while (ruta) {
      const dataTitulo = ruta.data?.['titulo'];
      if (typeof dataTitulo === 'string' && dataTitulo) titulo = dataTitulo;
      ruta = ruta.firstChild;
    }
    this.tituloActual.set(titulo);
    this.title.setTitle(titulo ? `${titulo} · AVISA` : 'AVISA');
  }

  /** La papelera sólo se muestra a quien puede anular y restaurar. */
  readonly puedeVerPapelera = this.capacidades.puedeEliminar;

  readonly iniciales = computed(() => {
    const nombre = this.usuario()?.nombre?.trim() ?? '';
    if (!nombre) return '··';
    const partes = nombre.split(/\s+/).filter(Boolean);
    const primera = partes[0]?.[0] ?? '';
    const segunda = partes.length > 1 ? (partes[1]?.[0] ?? '') : '';
    return `${primera}${segunda}`.toUpperCase();
  });

  readonly saludo = computed(() => {
    const nombre = this.usuario()?.nombre?.trim() ?? '';
    const primerNombre = nombre.split(/\s+/)[0] ?? '';
    return primerNombre ? `Buenos días, ${primerNombre}` : 'Buenos días';
  });

  alternarMenu(): void {
    this.menuAbierto.update((abierto) => !abierto);
  }

  alternarPerfil(): void {
    this.perfilAbierto.update((abierto) => !abierto);
  }

  /** Abre el menú «Nuevo» y cierra cualquier otro panel de la barra. */
  alternarRegistrar(): void {
    this.ambitoAbierto.set(false);
    this.importarAbierto.set(false);
    this.registrarAbierto.update((abierto) => !abierto);
  }

  /** Abre el menú «Importar»; es excluyente con «Nuevo» y con el ámbito. */
  alternarImportar(): void {
    this.ambitoAbierto.set(false);
    this.registrarAbierto.set(false);
    this.importarAbierto.update((abierto) => !abierto);
  }

  /** Abre el panel de importación con un tipo ya elegido. */
  abrirImportacion(tipo: TipoImportacionId): void {
    this.importarAbierto.set(false);
    this.registrarAbierto.set(false);
    this.perfilAbierto.set(false);
    if (!this.puedeRegistrar()) return;
    this.importacion.abrir(tipo);
  }

  /**
   * Alta de actor desde el menú: la misma ficha que ofrece el directorio, con la
   * naturaleza ya fijada. «Institución» no es otra naturaleza —la base sólo
   * conoce persona y organización—: es una organización pública, así que se
   * abre con el tipo y el nivel de gobierno preseleccionados.
   */
  abrirAltaActor(variante: AltaDesdeMenu): void {
    this.registrarAbierto.set(false);
    this.perfilAbierto.set(false);
    if (!this.puedeRegistrar()) return;
    this.altaActor.set(variante);
  }

  /** El panel de alta avisa del éxito: se cierra y se confirma con un aviso. */
  alCrearActorDesdeShell(): void {
    this.altaActor.set(null);
    this.avisos.exito('Actor creado', 'La ficha quedó guardada en el directorio.');
  }

  alternarAmbito(): void {
    this.registrarAbierto.set(false);
    const abrir = !this.ambitoAbierto();
    this.ambitoAbierto.set(abrir);
    if (abrir) {
      // El panel se pinta después del cambio de señal; el foco entra al siguiente turno.
      setTimeout(() => this.enfocarOpcionAmbito(), 0);
    }
  }

  /**
   * Teclado del menú de ámbito: flechas circulares, Inicio/Fin, Escape cierra
   * y devuelve el foco al disparador, y Tab cierra sin interferir con el foco.
   */
  navegarAmbito(evento: KeyboardEvent): void {
    const opciones = this.opcionesAmbito();
    if (opciones.length === 0) return;

    const actual = opciones.indexOf(document.activeElement as HTMLButtonElement);

    switch (evento.key) {
      case 'ArrowDown':
        evento.preventDefault();
        opciones[(actual + 1) % opciones.length]?.focus();
        break;
      case 'ArrowUp':
        evento.preventDefault();
        opciones[(actual <= 0 ? opciones.length : actual) - 1]?.focus();
        break;
      case 'Home':
        evento.preventDefault();
        opciones[0]?.focus();
        break;
      case 'End':
        evento.preventDefault();
        opciones[opciones.length - 1]?.focus();
        break;
      case 'Escape':
        evento.preventDefault();
        this.ambitoAbierto.set(false);
        this.enfocarDisparadorAmbito();
        break;
      case 'Tab':
        this.ambitoAbierto.set(false);
        break;
      default:
        break;
    }
  }

  private opcionesAmbito(): HTMLButtonElement[] {
    const panel = this.ambitoPanel()?.nativeElement;
    if (!panel) return [];
    return Array.from(panel.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]'));
  }

  /** Abre el menú con la opción marcada enfocada; si no hay, la primera. */
  private enfocarOpcionAmbito(): void {
    const opciones = this.opcionesAmbito();
    if (opciones.length === 0) return;
    const marcada = opciones.findIndex((opcion) => opcion.getAttribute('aria-checked') === 'true');
    opciones[marcada >= 0 ? marcada : 0]?.focus();
  }

  private enfocarDisparadorAmbito(): void {
    this.ambitoTrigger()?.nativeElement.focus();
  }

  /**
   * Fija el sectorista seleccionado. Las vistas reaccionan solas al cambio de
   * `SectorService.regiones()` y aplican sus regiones como filtro por defecto,
   * sin que el shell tenga que navegar ni tocar la URL de cada pantalla.
   */
  elegirSector(id: string | null): void {
    this.sector.fijar(id);
    this.ambitoAbierto.set(false);
  }

  abrirRegistro(tipo: 'caso' | 'alerta' | 'demanda' | 'compromiso' | 'clima' | 'documento'): void {
    this.registrarAbierto.set(false);
    this.perfilAbierto.set(false);
    if (!this.puedeRegistrar()) return;

    if (tipo === 'demanda') {
      const codigo = this.codigoCasoActual();
      if (!codigo) return;
      void this.router.navigate(['/repositorios/casos', codigo], {
        queryParams: { registrar: tipo },
      });
      return;
    }

    const rutas = {
      caso: '/repositorios/casos',
      alerta: '/productos/alertas',
      compromiso: '/entrada/compromisos',
      clima: '/productos/clima-social',
      documento: '/repositorios/documentos',
    } as const;

    // Clima social abre su modal de creación con `?crear=1`.
    if (tipo === 'clima') {
      void this.router.navigate([rutas.clima], { queryParams: { crear: 1 } });
      return;
    }

    void this.router.navigate([rutas[tipo]], { queryParams: { registrar: tipo } });
  }

  @HostListener('document:click')
  cerrarPanelesAlHacerClicFuera(): void {
    this.registrarAbierto.set(false);
    this.importarAbierto.set(false);
    this.ambitoAbierto.set(false);
  }

  @HostListener('document:keydown.escape', ['$event'])
  cerrarPanelesConEscape(evento: Event): void {
    if (!this.registrarAbierto() && !this.importarAbierto() && !this.ambitoAbierto()) return;
    evento.preventDefault();
    const cerrabaAmbito = this.ambitoAbierto();
    this.registrarAbierto.set(false);
    this.importarAbierto.set(false);
    this.ambitoAbierto.set(false);
    // Sólo Escape devuelve el foco; un clic fuera no debe robarlo.
    if (cerrabaAmbito) this.enfocarDisparadorAmbito();
  }

  cerrarSesion(): void {
    this.perfilAbierto.set(false);
    this.sesion.cerrarSesion();
    void this.router.navigateByUrl('/acceso');
  }
}
