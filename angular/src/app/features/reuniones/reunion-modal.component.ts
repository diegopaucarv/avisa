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
  untracked,
  viewChild,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { urlApi } from '../../core/config/entorno';
import { MAX_ADJUNTO_BYTES, AdjuntosService, type Adjunto } from '../../core/http/adjuntos.service';
import {
  normalizarColeccion,
  paramsDePagina,
  urlConParametros,
} from '../../core/http/coleccion';
import { aErrorApi } from '../../core/http/errores';
import { CapacidadesService } from '../../core/permisos/capacidades.service';
import { diaIso, hoyIso } from '../../core/fecha/zona-horaria';
import type { Caso } from '../../dominio/modelos';
import { formatearFecha } from '../../shared/formato-fecha';
import {
  BuscadorEntidadComponent,
  type OpcionEntidadVinculo,
} from '../../shared/ui/buscador-entidad.component';
import { IconoComponent } from '../../shared/ui/icono.component';
import {
  SeccionVinculosComponent,
  type ItemVinculoSeccion,
} from '../../shared/ui/seccion-vinculos.component';
import type {
  TipoEntidadVinculo,
  VinculoEntidad,
} from '../../shared/ui/vinculo-entidad.component';
import { rutaCrearEntidad } from '../../shared/ui/entidad-emojis';
import {
  MensajePanelComponent,
  type DestinatarioMensaje,
} from '../../shared/ui/mensaje-panel.component';
import { esDialogoSuperior, salirModal } from '../../shared/ui/modal-salida';
import {
  ActorPanelAltaComponent,
  type NaturalezaAlta,
} from '../directorio/actor-panel-alta.component';
import {
  CompromisoPanelComponent,
  type ReunionOpcion,
} from '../compromisos/compromiso-panel.component';
import { aCompromiso, type Compromiso } from '../compromisos/compromiso.mapeo';

import type { ActorDirectorio } from '../directorio/directorio.mapeo';
import type { LocalDirectorio } from '../directorio/local.mapeo';
import {
  mejorMatch,
  similitudNombre,
  type EstadoMatchNombre,
  type MatchNombre,
} from '../directorio/match-nombre';
import {
  type ActorOpcion,
  type AsistentePropuesto,
  type Extraccion,
  type ParticipanteReunion,
  type ReunionDetalle,
  type ReunionResumen,
} from '../resultados/resultados.mapeo';
import {
  ResultadosService,
  type AsistenteEnvio,
  type ReunionEnvio,
} from '../resultados/resultados.service';
import {
  ProgramarReunionComponent,
  type ProgramacionReunion,
} from './programar-reunion.component';
import {
  ReunionesBorradorService,
  type ArchivoListaCache,
  type ParticipanteBorrador,
} from './reuniones-borrador.service';

type OrigenParticipante = 'existente' | 'directorio' | 'extraido' | 'manual';
type DecisionActor = 'sin_verificar' | 'existente' | 'nuevo' | 'duplicado';

type SesionAsistencia = {
  etiqueta: string;
  fecha: string | null;
  asistio: boolean;
};

type FilaParticipante = ParticipanteBorrador & {
  sesiones?: SesionAsistencia[];
  estadoMatch?: EstadoMatchNombre | null;
  puntajeMatch?: number | null;
};

type AsistentePropuestoExt = AsistentePropuesto & {
  organizacion?: string | null;
  dni?: string | null;
  telefono?: string | null;
  correo?: string | null;
  asistencia?: boolean;
  sesiones?: SesionAsistencia[];
};

type ExtraccionExt = Omit<Extraccion, 'asistentes'> & {
  asistentes: AsistentePropuestoExt[];
  sesiones?: { etiqueta: string; fecha: string | null }[];
};

type PropuestaCampoActa = {
  campo: string;
  etiqueta: string;
  valorPropuesto: string | null;
  nivel: 'bloqueante' | 'recomendado' | 'opcional';
  confianza: 'alta' | 'media' | 'baja';
  citas: { texto: string; fuente: string; documentoId: string | null; offset: number | null }[];
  inferido: boolean;
};

type PropuestaFaltante = {
  campo: string;
  nivel: 'bloqueante' | 'recomendado' | 'opcional';
  motivo: string;
  sugerencia: string | null;
};

type PropuestaReunionActa = {
  titulo: string | null;
  fecha: string | null;
  lugar: string | null;
  region: string | null;
  casoCodigo: string | null;
  tipoReunion: string | null;
  objetivo: string | null;
  campos: PropuestaCampoActa[];
  faltantes: PropuestaFaltante[];
  camposInferidos: string[];
  confianza: 'alta' | 'media' | 'baja';
  citas: { texto: string; fuente: string; documentoId: string | null; offset: number | null }[];
};

type PropuestaParticipanteActa = {
  nombre: string;
  cargo: string | null;
  organizacion: string | null;
  dni: string | null;
  telefono: string | null;
  correo: string | null;
  asistencia: boolean;
  sesiones: SesionAsistencia[];
  campos: PropuestaCampoActa[];
  faltantes: PropuestaFaltante[];
  camposInferidos: string[];
  confianza: 'alta' | 'media' | 'baja';
  citas: { texto: string; fuente: string; documentoId: string | null; offset: number | null }[];
};

type PropuestaCompromisoActa = {
  orden: number;
  compromiso: Record<string, unknown>;
  faltantes: PropuestaFaltante[];
  camposInferidos: string[];
  camposNoParseados: { texto: string; campo_sugerido: string | null; motivo: string }[];
  advertencias: string[];
  confianza: 'alta' | 'media' | 'baja';
  origen: string;
  citas: { texto: string; fuente: string; documentoId: string | null; offset: number | null }[];
};

type PropuestaActa = {
  reunionId: string | null;
  documento: {
    documentoId: string | null;
    titulo: string | null;
    fecha_reunion: string | null;
    tipo_documento: string | null;
    lugar: string | null;
    organizaciones_mencionadas: string[];
    autoridades_mencionadas: string[];
  };
  reunion: PropuestaReunionActa;
  participantes: PropuestaParticipanteActa[];
  compromisos: PropuestaCompromisoActa[];
  camposNoParseados: { texto: string; campo_sugerido: string | null; motivo: string }[];
  advertencias: string[];
  modelo: string;
  versionModelo: string | null;
  proveedor: string | null;
  extraccionId?: string | null;
};

type ParticipanteEnvioExt = {
  actorId?: string | null;
  nombre: string;
  cargo?: string | null;
  institucionUid?: string | null;
  asistencia?: boolean;
  sesiones?: SesionAsistencia[];
};

type AsistenteEnvioExt = AsistenteEnvio & {
  sesiones?: SesionAsistencia[];
};

type SnapshotFicha = {
  localId: string;
  localNombre: string;
  region: string;
  fechaInicio: string;
  casoCodigo: string;
  titulo: string;
};

/** Término mínimo para buscar a quién añadir a la reunión. */
const MIN_BUSQUEDA = 2;
/** Tope de candidatos que se listan al buscar participantes. */
const TAMANO_BUSQUEDA = 8;
/** Tope de propuestas que se contrastan con el directorio al extraer. */
const MAX_VERIFICACION = 30;

function normalizarTexto(valor: string): string {
  return valor
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function formatearTamano(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function leerDataUrl(archivo: File): Promise<string> {
  return new Promise((resolver, rechazar) => {
    const lector = new FileReader();
    lector.onerror = () => rechazar(new Error('No se pudo leer el archivo.'));
    lector.onload = () => {
      const resultado = lector.result;
      if (typeof resultado !== 'string') {
        rechazar(new Error('No se pudo leer el archivo.'));
        return;
      }
      resolver(resultado);
    };
    lector.readAsDataURL(archivo);
  });
}

function archivoDesdeCache(cache: ArchivoListaCache): File {
  const coma = cache.dataUrl.indexOf(',');
  const base64 = coma >= 0 ? cache.dataUrl.slice(coma + 1) : cache.dataUrl;
  const binario = atob(base64);
  const bytes = new Uint8Array(binario.length);
  for (let i = 0; i < binario.length; i += 1) bytes[i] = binario.charCodeAt(i);
  return new File([bytes], cache.nombre, { type: cache.mime || 'application/octet-stream' });
}

function textoDe(valor: unknown): string | null {
  if (typeof valor !== 'string') return null;
  const limpio = valor.trim();
  return limpio ? limpio : null;
}

function sesionesDe(valor: unknown): SesionAsistencia[] {
  if (!Array.isArray(valor)) return [];
  const sesiones: SesionAsistencia[] = [];
  for (const item of valor) {
    if (typeof item === 'string') {
      const etiqueta = item.trim();
      if (etiqueta) sesiones.push({ etiqueta, fecha: null, asistio: true });
      continue;
    }
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const registro = item as Record<string, unknown>;
    const etiqueta =
      textoDe(registro['etiqueta']) ??
      textoDe(registro['nombre']) ??
      textoDe(registro['sesion']) ??
      textoDe(registro['dia']) ??
      'Sesión';
    sesiones.push({
      etiqueta,
      fecha: textoDe(registro['fecha']),
      asistio:
        registro['asistio'] === true ||
        registro['asistencia'] === true ||
        registro['presente'] === true,
    });
  }
  return sesiones;
}

function aPropuestaActa(bruto: unknown): PropuestaActa | null {
  if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return null;
  const r = bruto as Record<string, unknown>;
  const reunionRaw =
    r['reunion'] && typeof r['reunion'] === 'object' && !Array.isArray(r['reunion'])
      ? (r['reunion'] as Record<string, unknown>)
      : {};
  const confianza = (valor: unknown): 'alta' | 'media' | 'baja' =>
    valor === 'alta' || valor === 'baja' ? valor : 'media';
  const citas = (valor: unknown): PropuestaCampoActa['citas'] =>
    Array.isArray(valor) ? (valor as PropuestaCampoActa['citas']) : [];
  const reunion: PropuestaReunionActa = {
    titulo: textoDe(reunionRaw['titulo']),
    fecha: textoDe(reunionRaw['fecha']),
    lugar: textoDe(reunionRaw['lugar']),
    region: textoDe(reunionRaw['region']),
    casoCodigo: textoDe(reunionRaw['caso_codigo'] ?? reunionRaw['casoCodigo']),
    tipoReunion: textoDe(reunionRaw['tipo_reunion'] ?? reunionRaw['tipoReunion']),
    objetivo: textoDe(reunionRaw['objetivo']),
    campos: Array.isArray(reunionRaw['campos'])
      ? (reunionRaw['campos'] as PropuestaCampoActa[])
      : [],
    faltantes: Array.isArray(reunionRaw['faltantes'])
      ? (reunionRaw['faltantes'] as PropuestaFaltante[])
      : [],
    camposInferidos: Array.isArray(reunionRaw['camposInferidos'])
      ? (reunionRaw['camposInferidos'] as string[])
      : [],
    confianza: confianza(reunionRaw['confianza']),
    citas: citas(reunionRaw['citas']),
  };
  const participantes: PropuestaParticipanteActa[] = Array.isArray(r['participantes'])
    ? (r['participantes'] as unknown[])
        .filter(
          (item): item is Record<string, unknown> =>
            !!item && typeof item === 'object' && !Array.isArray(item),
        )
        .map((item) => ({
        nombre: textoDe(item['nombre']) ?? '',
        cargo: textoDe(item['cargo']),
        organizacion: textoDe(item['organizacion']),
        dni: textoDe(item['dni']),
        telefono: textoDe(item['telefono']),
        correo: textoDe(item['correo']),
        asistencia: item['asistencia'] === true,
        sesiones: sesionesDe(item['sesiones']),
        campos: Array.isArray(item['campos']) ? (item['campos'] as PropuestaCampoActa[]) : [],
        faltantes: Array.isArray(item['faltantes'])
          ? (item['faltantes'] as PropuestaFaltante[])
          : [],
        camposInferidos: Array.isArray(item['camposInferidos'])
          ? (item['camposInferidos'] as string[])
          : [],
        confianza: confianza(item['confianza']),
        citas: citas(item['citas']),
      }))
    : [];
  const compromisos: PropuestaCompromisoActa[] = Array.isArray(r['compromisos'])
    ? (r['compromisos'] as unknown[])
        .filter(
          (item): item is Record<string, unknown> =>
            !!item && typeof item === 'object' && !Array.isArray(item),
        )
        .map((item, indice) => ({
        orden: typeof item['orden'] === 'number' ? item['orden'] : indice + 1,
        compromiso:
          item['compromiso'] && typeof item['compromiso'] === 'object'
            ? (item['compromiso'] as Record<string, unknown>)
            : {},
        faltantes: Array.isArray(item['faltantes'])
          ? (item['faltantes'] as PropuestaFaltante[])
          : [],
        camposInferidos: Array.isArray(item['camposInferidos'])
          ? (item['camposInferidos'] as string[])
          : [],
        camposNoParseados: Array.isArray(item['camposNoParseados'])
          ? (item['camposNoParseados'] as PropuestaCompromisoActa['camposNoParseados'])
          : [],
        advertencias: Array.isArray(item['advertencias'])
          ? (item['advertencias'] as string[])
          : [],
        confianza: confianza(item['confianza']),
        origen: textoDe(item['origen']) ?? 'otro',
        citas: citas(item['citas']),
      }))
    : [];
  return {
    reunionId: textoDe(r['reunionId']),
    documento: {
      documentoId: null,
      titulo: null,
      fecha_reunion: null,
      tipo_documento: null,
      lugar: null,
      organizaciones_mencionadas: [],
      autoridades_mencionadas: [],
    },
    reunion,
    participantes,
    compromisos,
    camposNoParseados: Array.isArray(r['camposNoParseados'])
      ? (r['camposNoParseados'] as PropuestaActa['camposNoParseados'])
      : [],
    advertencias: Array.isArray(r['advertencias']) ? (r['advertencias'] as string[]) : [],
    modelo: textoDe(r['modelo']) ?? '—',
    versionModelo: textoDe(r['versionModelo']),
    proveedor: textoDe(r['proveedor']),
    extraccionId: textoDe(r['extraccionId']),
  };
}

function aExtraccionExt(bruto: unknown): ExtraccionExt {
  const registro =
    bruto && typeof bruto === 'object' && !Array.isArray(bruto)
      ? (bruto as Record<string, unknown>)
      : {};
  const lista = Array.isArray(registro['asistentes']) ? registro['asistentes'] : [];
  const asistentes: AsistentePropuestoExt[] = [];
  for (const fila of lista) {
    if (!fila || typeof fila !== 'object' || Array.isArray(fila)) continue;
    const item = fila as Record<string, unknown>;
    const nombre = textoDe(item['nombre']);
    if (!nombre) continue;
    const sesiones = sesionesDe(
      item['sesiones'] ??
        item['presencias'] ??
        item['dias'] ??
        (Array.isArray(item['asistencia']) ? item['asistencia'] : undefined),
    );
    const asistencia =
      typeof item['asistencia'] === 'boolean'
        ? item['asistencia']
        : typeof item['asistio'] === 'boolean'
          ? item['asistio']
          : sesiones.length > 0
            ? sesiones.some((sesion) => sesion.asistio)
            : true;
    asistentes.push({
      nombre,
      cargo: textoDe(item['cargo']),
      organizacion: textoDe(item['organizacion']),
      dni: textoDe(item['dni']),
      telefono: textoDe(item['telefono'] ?? item['celular']),
      correo: textoDe(item['correo'] ?? item['email']),
      asistencia,
      sesiones,
    });
  }
  const cabeceraBruta = registro['cabecera'] ?? registro['reunion'] ?? registro['datos'];
  let cabecera: Extraccion['cabecera'] = null;
  if (cabeceraBruta && typeof cabeceraBruta === 'object' && !Array.isArray(cabeceraBruta)) {
    const item = cabeceraBruta as Record<string, unknown>;
    const valores = {
      titulo: textoDe(item['titulo']),
      fecha: textoDe(item['fecha']),
      lugar: textoDe(item['lugar']),
      region: textoDe(item['region'] ?? item['regionTexto']),
      casoCodigo: textoDe(item['casoCodigo'] ?? item['caso']),
    };
    if (Object.values(valores).some((valor) => valor !== null)) cabecera = valores;
  }
  const sesionesCabecera = sesionesDe(registro['sesiones']).map((sesion) => ({
    etiqueta: sesion.etiqueta,
    fecha: sesion.fecha,
  }));
  return {
    disponible: registro['disponible'] === true,
    motor: textoDe(registro['motor']),
    asistentes,
    nota: textoDe(registro['nota']),
    cabecera,
    sesiones: sesionesCabecera,
  };
}

/**
 * Modal único de reunión de diálogo (crear, ver y editar).
 *
 * Orden de la ficha:
 * 1. Carga y vista previa de la lista de asistencia (sólo PDF o imagen). El
 *    archivo se cachea en `ReunionesBorradorService`; si la reunión ya existe se
 *    sube como adjunto y se pide la extracción al pipeline. El preview rellena
 *    los campos editables y advierte actores nuevos o duplicados.
 * 2. Local, región deducida del local, fecha de inicio y caso relacionado.
 * 3. Participantes: buscador, tabla editable y una sola fila con «Programar
 *    reunión» e «Iniciar reunión ahora».
 *
 * El alta de actor/autoridad reutiliza `app-actor-panel-alta` encima de este
 * modal; al volver se conservan los datos y el archivo en caché.
 *
 * Backend: `/v1/reuniones` (alta, ficha, programar, iniciar, participantes),
 * `/v1/resultados/extraccion`, `/v1/adjuntos`, `/v1/actors`, `/v1/locales`,
 * `/v1/cases` y `/v1/mensajes/correo`.
 */
@Component({
  selector: 'app-reunion-modal',
  imports: [
    RouterLink,
    IconoComponent,
    ActorPanelAltaComponent,
    CompromisoPanelComponent,
    MensajePanelComponent,
    ProgramarReunionComponent,
    SeccionVinculosComponent,
    BuscadorEntidadComponent,
  ],
  templateUrl: './reunion-modal.component.html',
  styleUrl: './reunion-modal.component.css',
  styles: `
    .reunion-sesiones {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .reunion-fila-edicion td {
      background: var(--canvas, #f5f7f8);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'alEscape()',
  },
})
export class ReunionModalComponent {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly servicio = inject(ResultadosService);
  private readonly adjuntos = inject(AdjuntosService);
  private readonly borradorServicio = inject(ReunionesBorradorService);
  private readonly destruir = inject(DestroyRef);
  private readonly capacidades = inject(CapacidadesService);

  readonly puedeEditar = this.capacidades.puedeEditar;

  /** Reunión preseleccionada; si falta y no hay id, el modal crea una nueva. */
  readonly reunion = input<ReunionResumen | null>(null);
  /** Alternativa a `reunion`: id de la reunión a cargar. */
  readonly reunionId = input<string | null>(null);
  /** Regiones del ámbito vigente (se conserva por compatibilidad). */
  readonly regiones = input<readonly string[]>([]);
  /** Código de caso con el que abrir una reunión nueva (desde Mesas). */
  readonly casoInicial = input<string | null>(null);
  /** Nombre de local sugerido al abrir una reunión nueva. */
  readonly localInicial = input<string | null>(null);
  /** Título con el que se abre el alta desde el buscador «buscar o crear». */
  readonly tituloInicial = input('');

  readonly cerrado = output<void>();
  readonly actualizado = output<void>();

  private readonly panel = viewChild<ElementRef<HTMLElement>>('panel');
  private readonly archivoInput = viewChild<ElementRef<HTMLInputElement>>('archivoInput');

  readonly reunionActual = signal<ReunionDetalle | null>(null);
  readonly participantes = signal<FilaParticipante[]>([]);
  readonly cargando = signal(false);
  readonly error = signal<string | null>(null);

  readonly busquedaActor = signal('');
  readonly resultadosActor = signal<ActorOpcion[]>([]);
  readonly buscandoActor = signal(false);
  readonly errorBusquedaActor = signal<string | null>(null);
  readonly matchActor = signal<MatchNombre<ActorOpcion> | null>(null);
  readonly mensajeParticipantes = signal<string | null>(null);

  /* Sesiones / días de la lista de asistencia (multi-día). */
  readonly sesionesReunion = signal<string[]>([]);

  /* Edición inline de un actor existente. */
  readonly actorEditando = signal<number | null>(null);
  readonly actorEditForm = signal<{
    nombre: string;
    cargo: string;
    organizacion: string;
    telefono: string;
    correo: string;
  } | null>(null);
  readonly guardandoActor = signal(false);
  readonly errorActor = signal<string | null>(null);

  /* Exportación de listas de asistencia. */
  readonly descargandoLista = signal<'pdf' | 'xlsx' | null>(null);
  readonly errorDescarga = signal<string | null>(null);

  /* Propuestas de acta extraídas con IA (nunca se guardan solas). */
  readonly procesandoActa = signal(false);
  readonly propuestaActa = signal<PropuestaActa | null>(null);
  readonly errorActa = signal<string | null>(null);

  readonly guardando = signal(false);
  readonly hayCambios = signal(false);
  readonly aviso = signal<string | null>(null);
  readonly avisoTipo = signal<'ok' | 'info' | 'error'>('ok');
  readonly errorGuardado = signal<string | null>(null);

  readonly confirmandoInicio = signal(false);
  readonly iniciando = signal(false);
  readonly enlaceMeet = signal<string | null>(null);

  readonly mostrandoAltaActor = signal(false);
  readonly actorFilaObjetivo = signal<number | null>(null);
  readonly naturalezaAlta = signal<NaturalezaAlta>('persona');
  readonly nombreInicialAlta = signal('');
  readonly cargoInicialAlta = signal('');

  readonly mostrandoProgramar = signal(false);
  readonly programando = signal(false);
  readonly programacion = signal<ProgramacionReunion | null>(null);

  readonly mensajeAbierto = signal(false);
  readonly destinatariosMensaje = signal<DestinatarioMensaje[]>([]);

  /* Compromisos asociados a la reunión (relación N:1). */
  readonly compromisos = signal<readonly Compromiso[]>([]);
  readonly cargandoCompromisos = signal(false);
  readonly errorCompromisos = signal<string | null>(null);
  readonly compromisoAbierto = signal(false);

  /* ----------------------------- Ficha ----------------------------- */

  readonly localId = signal('');
  readonly localNombre = signal('');
  readonly region = signal('');
  readonly fechaInicio = signal(hoyIso());
  readonly casoCodigo = signal('');
  readonly casoTitulo = signal('');
  readonly titulo = signal('');

  readonly locales = signal<LocalDirectorio[]>([]);
  readonly cargandoLocales = signal(false);

  readonly busquedaCaso = signal('');
  readonly casosEncontrados = signal<Caso[]>([]);
  readonly buscandoCaso = signal(false);
  readonly errorCaso = signal<string | null>(null);

  readonly localSeleccionado = computed(
    () => this.locales().find((local) => local.id === this.localId()) ?? null,
  );
  readonly regionVisible = computed(() => this.localSeleccionado()?.region ?? this.region());

  /* ----------------------------- Vínculos ----------------------------- */

  readonly buscadorVinculo = signal<TipoEntidadVinculo | null>(null);
  readonly consultaLocal = signal('');

  readonly vinculoCaso = computed<VinculoEntidad | null>(() => {
    const codigo = this.casoCodigo().trim();
    if (!codigo) return null;
    return { tipo: 'caso', id: codigo, codigo, titulo: this.casoTitulo() || null };
  });

  readonly vinculoLocal = computed<VinculoEntidad | null>(() => {
    const id = this.localId().trim();
    const nombre = this.localNombre().trim();
    if (!id && !nombre) return null;
    const local = this.localSeleccionado();
    return {
      tipo: 'local',
      id: id || null,
      codigo: local?.codigo ?? null,
      titulo: local?.nombre ?? nombre,
    };
  });

  readonly vinculos = computed<readonly ItemVinculoSeccion[]>(() => [
    { tipo: 'caso', vinculo: this.vinculoCaso() },
    { tipo: 'local', vinculo: this.vinculoLocal() },
  ]);

  readonly resultadosCasoVinculo = computed<readonly OpcionEntidadVinculo[]>(() =>
    this.casosEncontrados().map((caso) => ({
      id: caso.codigo,
      codigo: caso.codigo,
      titulo: caso.titulo,
    })),
  );

  readonly resultadosLocalVinculo = computed<readonly OpcionEntidadVinculo[]>(() => {
    const consulta = normalizarTexto(this.consultaLocal());
    const locales = this.locales().filter((local) => {
      if (!consulta) return true;
      return normalizarTexto(
        `${local.codigo} ${local.nombre} ${local.distrito ?? ''}`,
      ).includes(consulta);
    });
    return locales.slice(0, 8).map((local) => ({
      id: local.id,
      codigo: local.codigo,
      titulo: local.nombre,
    }));
  });

  private readonly fichaOriginal = signal<SnapshotFicha | null>(null);

  readonly hayCambiosFicha = computed(() => {
    const original = this.fichaOriginal();
    if (!original) return false;
    return (
      original.localId !== this.localId() ||
      original.localNombre !== this.localNombre() ||
      original.region !== this.regionVisible() ||
      original.fechaInicio !== this.fechaInicio() ||
      original.casoCodigo !== this.casoCodigo() ||
      original.titulo !== this.titulo()
    );
  });

  /* --------------------------- Archivo ----------------------------- */

  readonly archivoLista = signal<ArchivoListaCache | null>(null);
  readonly archivoAdjunto = signal<Adjunto | null>(null);
  readonly subiendoArchivo = signal(false);
  readonly extrayendo = signal(false);
  readonly errorArchivo = signal<string | null>(null);
  readonly avisoArchivo = signal<string | null>(null);
  readonly extraccion = signal<Extraccion | null>(null);

  readonly previewImagen = computed(() => {
    const archivo = this.archivoLista();
    return archivo?.esImagen ? archivo.dataUrl : null;
  });

  readonly formatearFecha = formatearFecha;
  readonly formatearTamano = formatearTamano;

  readonly conteoParticipantes = computed(
    () => this.participantes().filter((participante) => !participante.omitido).length,
  );

  readonly conteoAsistentes = computed(
    () =>
      this.participantes().filter(
        (participante) => !participante.omitido && participante.asistencia,
      ).length,
  );

  readonly participantesNuevos = computed(() =>
    this.participantes().filter(
      (participante) =>
        !participante.omitido && !participante.actorId && participante.decision === 'nuevo',
    ),
  );

  readonly participantesDuplicados = computed(() =>
    this.participantes().filter(
      (participante) =>
        !participante.omitido && !participante.actorId && participante.decision === 'duplicado',
    ),
  );

  readonly puedeGuardar = computed(() => {
    if (this.guardando() || this.cargando()) return false;
    if (!this.esEdicion()) return true;
    return this.hayCambios() || this.hayCambiosFicha();
  });

  /** Reunión como contexto para el alta canónica de compromiso. */
  readonly reunionParaCompromiso = computed<ReunionOpcion | null>(() => {
    const reunion = this.reunionActual();
    if (!reunion) return null;
    return {
      id: reunion.id,
      codigo: reunion.codigo,
      titulo: reunion.titulo,
      fecha: reunion.fecha,
      casoId: null,
      casoCodigo: reunion.casoCodigo,
      casoTitulo: reunion.casoNombre,
    };
  });

  readonly contextoMensaje = computed(() => {
    const reunion = this.reunionActual();
    if (!reunion) return this.titulo() || 'Reunión';
    const titulo = reunion.titulo ?? 'Reunión';
    return reunion.codigo ? `${reunion.codigo} · ${titulo}` : titulo;
  });

  private readonly modo = computed<'crear' | 'editar'>(() =>
    this.reunionId() || this.reunion()?.id || this.reunionActual()?.id
      ? 'editar'
      : 'crear',
  );

  readonly esEdicion = computed(() => this.modo() === 'editar');

  private secuencia = 0;
  private ultimaCarga: string | null = null;
  private timerActor: ReturnType<typeof setTimeout> | null = null;
  private timerCaso: ReturnType<typeof setTimeout> | null = null;
  private tokenBusqueda = 0;
  private tokenVerificacion = 0;


  constructor() {
    afterNextRender(() => this.panel()?.nativeElement.focus({ preventScroll: true }));

    effect(() => {
      const resumen = this.reunion();
      const id = this.reunionId() ?? resumen?.id ?? null;
      if (id) {
        if (this.ultimaCarga !== id) {
          this.ultimaCarga = id;
          untracked(() => this.cargarReunion(id, resumen));
        }
      } else if (this.ultimaCarga !== '') {
        this.ultimaCarga = '';
        untracked(() => this.iniciarNueva());
      }
    });

    effect(() => {
      const inicial = this.tituloInicial().trim();
      if (!inicial) return;
      untracked(() => {
        if (!this.titulo()) this.titulo.set(inicial);
      });
    });

    this.cargarLocales();
    this.resolverCasoInicial();

    this.destruir.onDestroy(() => {
      if (this.timerActor) clearTimeout(this.timerActor);
      if (this.timerCaso) clearTimeout(this.timerCaso);
    });
  }

  /* ----------------------------- Reunión ----------------------------- */

  private cargarLocales(): void {
    this.cargandoLocales.set(true);
    this.servicio.listarLocales('', 100).subscribe({
      next: (locales) => {
        this.locales.set(locales);
        this.cargandoLocales.set(false);
        this.resolverLocalInicial();
      },
      error: () => {
        this.cargandoLocales.set(false);
      },
    });
  }

  private resolverLocalInicial(): void {
    const id = this.localId();
    const nombre = this.localNombre() || this.reunionActual()?.lugar || this.localInicial() || '';
    const lista = this.locales();
    if (!lista.length) return;

    const porId = id ? lista.find((local) => local.id === id) : null;
    const porNombre = nombre
      ? lista.find((local) => normalizarTexto(local.nombre) === normalizarTexto(nombre))
      : null;
    const encontrado = porId ?? porNombre;
    if (!encontrado) return;

    this.localId.set(encontrado.id);
    this.localNombre.set(encontrado.nombre);
    this.region.set(encontrado.region ?? '');
    if (!this.esEdicion()) this.fijarFichaOriginal();
  }

  private resolverCasoInicial(): void {
    const codigo = this.casoInicial();
    if (!codigo) return;
    if (!this.casoCodigo()) this.casoCodigo.set(codigo);
    this.buscarCasoTexto(codigo);
  }

  private iniciarNueva(): void {
    this.reunionActual.set(null);
    this.participantes.set([]);
    this.compromisos.set([]);
    this.errorCompromisos.set(null);
    this.compromisoAbierto.set(false);
    this.hayCambios.set(false);
    this.aviso.set(null);
    this.errorGuardado.set(null);
    this.mensajeParticipantes.set(null);
    this.enlaceMeet.set(null);
    this.archivoAdjunto.set(null);
    this.extraccion.set(null);
    this.sesionesReunion.set([]);
    this.propuestaActa.set(null);
    this.errorActa.set(null);
    this.actorEditando.set(null);
    this.actorEditForm.set(null);

    const borrador = this.borradorServicio.leer();
    if (borrador && borrador.actualizadoEn > 0) {
      this.localId.set(borrador.localId);
      this.localNombre.set(borrador.localNombre);
      this.region.set(borrador.region);
      this.fechaInicio.set(borrador.fechaInicio || hoyIso());
      this.casoCodigo.set(borrador.casoCodigo);
      this.casoTitulo.set(borrador.casoTitulo);
      this.titulo.set(borrador.titulo);
      this.participantes.set(borrador.participantes.map((p) => ({ ...p })));
      this.archivoLista.set(borrador.archivo);
      this.extraccion.set(borrador.extraccion);
      this.programacion.set(borrador.programacion);
    } else {
      this.localId.set('');
      this.localNombre.set(this.localInicial() ?? '');
      this.region.set('');
      this.fechaInicio.set(hoyIso());
      this.casoCodigo.set(this.casoInicial() ?? '');
      this.casoTitulo.set('');
      this.titulo.set('');
      this.participantes.set([]);
      this.archivoLista.set(null);
      this.programacion.set(null);
    }

    this.fijarFichaOriginal();
    this.resolverLocalInicial();
    this.resolverCasoInicial();
  }

  private cargarReunion(id: string, resumen: ReunionResumen | null): void {
    this.cargando.set(true);
    this.error.set(null);
    this.reunionActual.set(resumen ? { ...resumen, programada: null } : null);
    this.participantes.set([]);
    this.hayCambios.set(false);
    this.aviso.set(null);
    this.errorGuardado.set(null);
    this.mensajeParticipantes.set(null);
    this.enlaceMeet.set(null);
    this.archivoAdjunto.set(null);
    this.extraccion.set(null);
    this.archivoLista.set(null);
    this.sesionesReunion.set([]);
    this.propuestaActa.set(null);
    this.errorActa.set(null);
    this.actorEditando.set(null);
    this.actorEditForm.set(null);

    if (resumen) this.aplicarFichaResumen(resumen);
    void this.cargarCompromisos(id);

    this.servicio.listarParticipantes(id).subscribe({
      next: ({ items, reunion }) => {
        this.cargando.set(false);
        if (reunion) {
          this.reunionActual.set(reunion);
          this.aplicarFichaResumen(reunion);
        } else if (resumen) {
          this.reunionActual.set({ ...resumen, programada: null });
        }
        this.participantes.set(items.map((participante) => this.aFila(participante)));
        this.hayCambios.set(false);
        this.fijarFichaOriginal();
        this.resolverLocalInicial();
      },
      error: (fallo: unknown) => {
        this.cargando.set(false);
        this.error.set(
          aErrorApi(fallo, 'No se pudieron cargar los participantes de la reunión.').message,
        );
      },
    });
  }

  private async cargarCompromisos(reunionId: string): Promise<void> {
    this.cargandoCompromisos.set(true);
    this.errorCompromisos.set(null);
    try {
      const bruto = await firstValueFrom(
        this.http.get<unknown>(
          urlConParametros(urlApi('/v1/commitments'), {
            reunionId,
            ...paramsDePagina({ pagina: 1, tamano: 50 }),
          }),
        ),
      );
      const coleccion = normalizarColeccion<unknown>(bruto);
      this.compromisos.set(coleccion.elementos.map(aCompromiso));
    } catch (fallo) {
      this.errorCompromisos.set(
        aErrorApi(fallo, 'No se pudieron cargar los compromisos de la reunión.').message,
      );
    } finally {
      this.cargandoCompromisos.set(false);
    }
  }

  abrirCompromisoNuevo(): void {
    this.compromisoAbierto.set(true);
  }

  cerrarCompromiso(): void {
    this.compromisoAbierto.set(false);
  }

  alCrearCompromiso(): void {
    this.compromisoAbierto.set(false);
    const reunion = this.reunionActual();
    if (reunion) void this.cargarCompromisos(reunion.id);
    this.actualizado.emit();
  }

  private aplicarFichaResumen(reunion: ReunionDetalle | ReunionResumen): void {
    this.titulo.set(reunion.titulo ?? '');
    this.localNombre.set(reunion.localNombre ?? reunion.lugar ?? '');
    this.localId.set(reunion.localId ?? '');
    this.region.set(reunion.region ?? '');
    this.fechaInicio.set(diaIso(reunion.fecha) ?? hoyIso());
    this.casoCodigo.set(reunion.casoCodigo ?? '');
    this.casoTitulo.set(reunion.casoNombre ?? '');
  }

  private fijarFichaOriginal(): void {
    this.fichaOriginal.set({
      localId: this.localId(),
      localNombre: this.localNombre(),
      region: this.regionVisible(),
      fechaInicio: this.fechaInicio(),
      casoCodigo: this.casoCodigo(),
      titulo: this.titulo(),
    });
  }

  private recargarParticipantes(): void {
    const reunion = this.reunionActual();
    if (!reunion) return;
    this.servicio.listarParticipantes(reunion.id).subscribe({
      next: ({ items, reunion: detalle }) => {
        if (detalle) this.reunionActual.set(detalle);
        this.participantes.set(items.map((participante) => this.aFila(participante)));
        this.hayCambios.set(false);
      },
      error: () => {
        // La recarga es silenciosa: si falla, se conserva la lista local.
      },
    });
  }

  private aFila(participante: ParticipanteReunion): FilaParticipante {
    this.secuencia += 1;
    return {
      id: this.secuencia,
      actorId: participante.actorId,
      nombre: participante.nombre,
      cargo: participante.cargo ?? '',
      organizacion: participante.organizacion,
      institucionUid: participante.institucionUid ?? null,
      asistencia: participante.asistencia,
      tieneTelefono: participante.tieneTelefono,
      omitido: false,
      origen: 'existente',
      decision: 'existente',
      coincidencias: [],
      correo: participante.correo ?? null,
      sesiones: [],
      estadoMatch: null,
      puntajeMatch: null,
    };
  }

  private crearFila(datos: {
    actorId?: string | null;
    nombre: string;
    cargo?: string;
    organizacion?: string | null;
    institucionUid?: string | null;
    asistencia?: boolean;
    tieneTelefono?: boolean;
    origen?: OrigenParticipante;
    decision?: DecisionActor;
    coincidencias?: ActorOpcion[];
    correo?: string | null;
    sesiones?: SesionAsistencia[];
    estadoMatch?: EstadoMatchNombre | null;
    puntajeMatch?: number | null;
  }): FilaParticipante {
    this.secuencia += 1;
    const sesiones = datos.sesiones ?? [];
    const asistencia =
      datos.asistencia ??
      (sesiones.length > 0 ? sesiones.some((sesion) => sesion.asistio) : true);
    return {
      id: this.secuencia,
      actorId: datos.actorId ?? null,
      nombre: datos.nombre,
      cargo: datos.cargo ?? '',
      organizacion: datos.organizacion ?? null,
      institucionUid: datos.institucionUid ?? null,
      asistencia,
      tieneTelefono: datos.tieneTelefono ?? false,
      omitido: false,
      origen: datos.origen ?? 'manual',
      decision: datos.decision ?? (datos.actorId ? 'existente' : 'sin_verificar'),
      coincidencias: datos.coincidencias ?? [],
      correo: datos.correo ?? null,
      sesiones,
      estadoMatch: datos.estadoMatch ?? null,
      puntajeMatch: datos.puntajeMatch ?? null,
    };
  }

  /* ----------------------------- Ficha UI ---------------------------- */

  private fijarLocal(local: LocalDirectorio | null): void {
    this.localId.set(local?.id ?? '');
    this.localNombre.set(local?.nombre ?? '');
    this.region.set(local?.region ?? '');
    this.guardarBorrador();
  }

  seleccionarLocal(evento: Event): void {
    const id = (evento.target as HTMLSelectElement).value;
    this.fijarLocal(this.locales().find((item) => item.id === id) ?? null);
  }

  /* -------------------------- Vínculos UI --------------------------- */

  alVincular(tipo: TipoEntidadVinculo): void {
    if (tipo !== 'caso' && tipo !== 'local') return;
    this.buscadorVinculo.set(tipo);
    if (tipo === 'caso') {
      this.casosEncontrados.set([]);
      this.errorCaso.set(null);
      this.buscarCasoTexto('');
      return;
    }
    this.consultaLocal.set('');
  }

  alBuscarCasoVinculo(termino: string): void {
    this.busquedaCaso.set(termino);
    if (this.timerCaso) clearTimeout(this.timerCaso);
    this.timerCaso = setTimeout(() => {
      this.timerCaso = null;
      this.buscarCasoTexto(termino);
    }, 250);
  }

  elegirCasoVinculo(opcion: OpcionEntidadVinculo): void {
    const codigo = opcion.codigo ?? opcion.id;
    const caso = this.casosEncontrados().find((item) => item.codigo === codigo);
    if (caso) {
      this.elegirCaso(caso);
    } else {
      this.casoCodigo.set(codigo);
      this.casoTitulo.set(opcion.titulo ?? '');
      this.guardarBorrador();
    }
    this.cerrarBuscadorVinculo();
  }

  alBuscarLocalVinculo(termino: string): void {
    this.consultaLocal.set(termino);
  }

  elegirLocalVinculo(opcion: OpcionEntidadVinculo): void {
    const local = this.locales().find((item) => item.id === opcion.id) ?? null;
    if (local) {
      this.fijarLocal(local);
    } else {
      this.localId.set(opcion.id);
      this.localNombre.set(opcion.titulo ?? opcion.etiqueta ?? '');
      this.region.set('');
      this.guardarBorrador();
    }
    this.cerrarBuscadorVinculo();
  }

  alQuitarVinculo(item: ItemVinculoSeccion): void {
    if (item.tipo === 'caso') {
      this.quitarCaso();
    } else if (item.tipo === 'local') {
      this.fijarLocal(null);
    }
  }

  alAbrirVinculo(item: ItemVinculoSeccion): void {
    if (item.tipo === 'caso') {
      const codigo = item.vinculo?.codigo ?? item.vinculo?.id;
      if (codigo) void this.router.navigate(['/casos', codigo]);
    } else if (item.tipo === 'local') {
      void this.router.navigate(['/repositorios/directorio/locales']);
    }
  }

  cerrarBuscadorVinculo(): void {
    this.buscadorVinculo.set(null);
    this.consultaLocal.set('');
    this.casosEncontrados.set([]);
    this.errorCaso.set(null);
  }

  crearEntidad(tipo: TipoEntidadVinculo): void {
    this.cerrarBuscadorVinculo();
    void this.router.navigateByUrl(rutaCrearEntidad(tipo));
  }

  actualizarFechaInicio(evento: Event): void {
    this.fechaInicio.set((evento.target as HTMLInputElement).value);
    this.guardarBorrador();
  }

  buscarCaso(evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    this.busquedaCaso.set(valor);
    if (this.timerCaso) clearTimeout(this.timerCaso);
    this.timerCaso = setTimeout(() => {
      this.timerCaso = null;
      this.buscarCasoTexto(valor);
    }, 250);
  }

  private buscarCasoTexto(termino: string): void {
    this.errorCaso.set(null);
    this.buscandoCaso.set(true);
    this.servicio.buscarCasos(termino.trim(), 6).subscribe({
      next: (casos) => {
        this.buscandoCaso.set(false);
        this.casosEncontrados.set(casos);
        if (!this.casoTitulo() && this.casoCodigo()) {
          const exacto = casos.find((caso) => caso.codigo === this.casoCodigo());
          if (exacto) this.casoTitulo.set(exacto.titulo);
        }
      },
      error: (fallo: unknown) => {
        this.buscandoCaso.set(false);
        this.casosEncontrados.set([]);
        this.errorCaso.set(aErrorApi(fallo, 'No se pudieron buscar casos.').message);
      },
    });
  }

  elegirCaso(caso: Caso): void {
    this.casoCodigo.set(caso.codigo);
    this.casoTitulo.set(caso.titulo);
    this.busquedaCaso.set('');
    this.casosEncontrados.set([]);
    if (!this.titulo()) this.titulo.set(caso.titulo);
    this.guardarBorrador();
  }

  quitarCaso(): void {
    this.casoCodigo.set('');
    this.casoTitulo.set('');
    this.guardarBorrador();
  }

  /* -------------------------- Archivo / lista ------------------------ */

  abrirSelectorArchivo(): void {
    const input = this.archivoInput()?.nativeElement;
    if (!input) return;
    input.value = '';
    input.click();
  }

  async alElegirArchivo(evento: Event): Promise<void> {
    const entrada = evento.target as HTMLInputElement;
    const archivo = entrada.files?.[0] ?? null;
    if (!archivo) return;

    const esImagen = archivo.type.startsWith('image/');
    const esPdf = archivo.type === 'application/pdf' || /\.pdf$/i.test(archivo.name);
    if (!esImagen && !esPdf) {
      this.errorArchivo.set('La lista debe ser un PDF o una imagen (JPG, PNG o WEBP).');
      entrada.value = '';
      return;
    }
    if (archivo.size > MAX_ADJUNTO_BYTES) {
      this.errorArchivo.set('El archivo supera el máximo de 20 MB.');
      entrada.value = '';
      return;
    }
    if (archivo.size === 0) {
      this.errorArchivo.set('El archivo está vacío.');
      entrada.value = '';
      return;
    }

    this.errorArchivo.set(null);
    this.avisoArchivo.set(null);
    this.extraccion.set(null);
    this.archivoAdjunto.set(null);

    try {
      const dataUrl = await leerDataUrl(archivo);
      const cache: ArchivoListaCache = {
        nombre: archivo.name,
        mime: archivo.type || (esPdf ? 'application/pdf' : 'image/*'),
        tamano: archivo.size,
        dataUrl,
        esImagen,
      };
      this.archivoLista.set(cache);
      this.guardarBorrador();
      this.procesarArchivo();
    } catch (fallo) {
      this.errorArchivo.set(aErrorApi(fallo, 'No se pudo leer el archivo.').message);
    }
  }

  private procesarArchivo(): void {
    const archivo = this.archivoLista();
    if (!archivo) return;
    const reunion = this.reunionActual();
    if (!reunion?.id) {
      // Borrador: se pide la extracción sin reunión; el archivo sigue en caché
      // y se subirá como adjunto cuando la reunión se cree.
      this.extrayendo.set(true);
      this.avisoArchivo.set(null);
      this.http
        .post<unknown>(urlApi('/v1/resultados/extraccion'), {
          contenidoBase64: archivo.dataUrl,
          mime: archivo.mime,
          nombre: archivo.nombre,
        })
        .subscribe({
          next: (bruto) => {
            this.extrayendo.set(false);
            this.aplicarExtraccion(aExtraccionExt(bruto));
          },
          error: (fallo: unknown) => {
            this.extrayendo.set(false);
            this.extraccion.set({
              disponible: false,
              motor: null,
              asistentes: [],
              nota: aErrorApi(fallo, 'No se pudo leer la lista de asistencia.').message,
            });
          },
        });
      return;
    }

    this.subiendoArchivo.set(true);
    this.avisoArchivo.set(null);
    this.adjuntos
      .subir('reunion', reunion.id, archivoDesdeCache(archivo), 'Listas de asistencia')
      .subscribe({
        next: (adjunto) => {
          this.subiendoArchivo.set(false);
          this.archivoAdjunto.set(adjunto);
          this.registrarDocumentoLista(reunion.id, archivo);
          this.extraerArchivo(reunion.id, adjunto.id);
        },
        error: (fallo: unknown) => {
          this.subiendoArchivo.set(false);
          this.errorArchivo.set(
            aErrorApi(fallo, 'No se pudo guardar la lista como adjunto.').message,
          );
        },
      });
  }

  /** Registra el archivo en `core.documentos` (tipo `lista_asistencia`, nivel 2). */
  private registrarDocumentoLista(reunionId: string, archivo: ArchivoListaCache): void {
    this.servicio.crearDocumentoLista(reunionId, archivo).subscribe({
      // El documento es un registro adicional: si falla, la lista y la
      // extracción siguen funcionando y el aviso queda para el usuario.
      error: () => {
        this.avisoArchivo.set(
          'La lista se guardó como adjunto, pero no se pudo registrar en documentos.',
        );
      },
    });
  }

  private extraerArchivo(reunionId: string, adjuntoId: string): void {
    this.extrayendo.set(true);
    this.http
      .post<unknown>(urlApi('/v1/resultados/extraccion'), { reunionId, adjuntoId })
      .subscribe({
        next: (bruto) => {
          this.extrayendo.set(false);
          this.aplicarExtraccion(aExtraccionExt(bruto));
        },
        error: (fallo: unknown) => {
          this.extrayendo.set(false);
          this.extraccion.set({
            disponible: false,
            motor: null,
            asistentes: [],
            nota: aErrorApi(fallo, 'No se pudo leer la lista de asistencia.').message,
          });
        },
      });
  }

  private aplicarExtraccion(extraccion: ExtraccionExt): void {
    this.extraccion.set(extraccion);

    const cabecera = extraccion.cabecera;
    if (cabecera) {
      if (cabecera.titulo) this.titulo.set(cabecera.titulo);
      if (cabecera.fecha) this.fechaInicio.set(diaIso(cabecera.fecha) ?? cabecera.fecha);
      if (cabecera.lugar) {
        this.localNombre.set(cabecera.lugar);
        const local = this.locales().find(
          (item) => normalizarTexto(item.nombre) === normalizarTexto(cabecera.lugar ?? ''),
        );
        if (local) {
          this.localId.set(local.id);
          this.localNombre.set(local.nombre);
          this.region.set(local.region ?? '');
        }
      }
      if (cabecera.region) this.region.set(cabecera.region);
      if (cabecera.casoCodigo) this.casoCodigo.set(cabecera.casoCodigo);
    }

    const etiquetas = new Set<string>(this.sesionesReunion());
    for (const sesion of extraccion.sesiones ?? []) {
      if (sesion.etiqueta.trim()) etiquetas.add(sesion.etiqueta.trim());
    }
    for (const propuesto of extraccion.asistentes) {
      for (const sesion of propuesto.sesiones ?? []) {
        if (sesion.etiqueta.trim()) etiquetas.add(sesion.etiqueta.trim());
      }
    }
    if (etiquetas.size > 0) this.sesionesReunion.set([...etiquetas]);

    if (extraccion.asistentes.length > 0) {
      const actuales = [...this.participantes()];
      for (const propuesto of extraccion.asistentes) {
        const clave = normalizarTexto(propuesto.nombre);
        const existente = actuales.find((fila) => normalizarTexto(fila.nombre) === clave);
        if (existente) {
          if (!existente.cargo && propuesto.cargo) existente.cargo = propuesto.cargo;
          if (!existente.organizacion && propuesto.organizacion) {
            existente.organizacion = propuesto.organizacion;
          }
          if (!existente.correo && propuesto.correo) existente.correo = propuesto.correo;
          if ((propuesto.sesiones?.length ?? 0) > 0) {
            existente.sesiones = propuesto.sesiones;
            existente.asistencia = propuesto.sesiones!.some((sesion) => sesion.asistio);
          }
          continue;
        }
        actuales.push(
          this.crearFila({
            nombre: propuesto.nombre,
            cargo: propuesto.cargo ?? '',
            organizacion: propuesto.organizacion ?? null,
            correo: propuesto.correo ?? null,
            asistencia: propuesto.asistencia,
            sesiones: propuesto.sesiones ?? [],
            origen: 'extraido',
            decision: 'sin_verificar',
          }),
        );
      }
      this.participantes.set(actuales);
      this.hayCambios.set(true);
      void this.verificarPropuestas();
    }

    this.guardarBorrador();
  }

  private async verificarPropuestas(): Promise<void> {
    const token = ++this.tokenVerificacion;
    const pendientes = this.participantes()
      .filter(
        (fila) =>
          !fila.omitido &&
          !fila.actorId &&
          fila.origen === 'extraido' &&
          fila.decision === 'sin_verificar',
      )
      .slice(0, MAX_VERIFICACION);

    for (const fila of pendientes) {
      if (token !== this.tokenVerificacion) return;
      const termino = fila.nombre.trim();
      if (termino.length < MIN_BUSQUEDA) continue;
      try {
        const candidatos = await firstValueFrom(this.servicio.buscarActores(termino, 5));
        if (token !== this.tokenVerificacion) return;
        const mejor = mejorMatch(termino, candidatos, (actor) => actor.nombre);
        const ordenados = [...candidatos].sort(
          (a, b) =>
            similitudNombre(termino, b.nombre) - similitudNombre(termino, a.nombre),
        );
        const decision: DecisionActor =
          mejor.estado === 'total'
            ? 'existente'
            : mejor.estado === 'parcial'
              ? 'duplicado'
              : 'nuevo';
        this.parchearFila(fila.id, {
          decision,
          estadoMatch: mejor.estado,
          puntajeMatch: mejor.puntaje,
          coincidencias:
            mejor.estado === 'total'
              ? [mejor.candidato].filter((actor): actor is ActorOpcion => actor !== null)
              : ordenados.slice(0, 3),
        });
      } catch {
        if (token !== this.tokenVerificacion) return;
        this.parchearFila(fila.id, {
          decision: 'sin_verificar',
          estadoMatch: null,
          puntajeMatch: null,
        });
      }
    }
  }

  quitarArchivo(): void {
    this.archivoLista.set(null);
    this.archivoAdjunto.set(null);
    this.extraccion.set(null);
    this.errorArchivo.set(null);
    this.avisoArchivo.set(null);
    this.guardarBorrador();
  }

  /* --------------------------- Participantes -------------------------- */

  private parchearFila(id: number, cambios: Partial<FilaParticipante>): void {
    this.participantes.update((lista) =>
      lista.map((fila) => (fila.id === id ? { ...fila, ...cambios } : fila)),
    );
  }

  actualizarNombre(id: number, evento: Event): void {
    this.parchearFila(id, { nombre: (evento.target as HTMLInputElement).value });
    this.hayCambios.set(true);
  }

  actualizarCargo(id: number, evento: Event): void {
    this.parchearFila(id, { cargo: (evento.target as HTMLInputElement).value });
    this.hayCambios.set(true);
  }

  alternarAsistencia(id: number, evento: Event): void {
    const asistencia = (evento.target as HTMLInputElement).checked;
    const fila = this.participantes().find((item) => item.id === id);
    const sesiones = (fila?.sesiones ?? []).map((sesion) => ({
      ...sesion,
      asistio: asistencia,
    }));
    this.parchearFila(id, { asistencia, sesiones });
    this.hayCambios.set(true);
  }

  alternarSesion(id: number, etiqueta: string, evento: Event): void {
    const asistio = (evento.target as HTMLInputElement).checked;
    const fila = this.participantes().find((item) => item.id === id);
    if (!fila) return;
    const sesiones = (fila.sesiones ?? []).map((sesion) =>
      sesion.etiqueta === etiqueta ? { ...sesion, asistio } : sesion,
    );
    this.parchearFila(id, {
      sesiones,
      asistencia: sesiones.some((sesion) => sesion.asistio),
    });
    this.hayCambios.set(true);
  }

  actualizarSesionesReunion(evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    const etiquetas = valor
      .split(',')
      .map((etiqueta) => etiqueta.trim())
      .filter(Boolean);
    this.sesionesReunion.set(etiquetas);
    this.participantes.update((lista) =>
      lista.map((fila) => {
        const previas = fila.sesiones ?? [];
        const sesiones = etiquetas.map((etiqueta) => {
          const existente = previas.find((sesion) => sesion.etiqueta === etiqueta);
          return (
            existente ?? {
              etiqueta,
              fecha: null,
              asistio: fila.asistencia,
            }
          );
        });
        return {
          ...fila,
          sesiones,
          asistencia:
            sesiones.length > 0
              ? sesiones.some((sesion) => sesion.asistio)
              : fila.asistencia,
        };
      }),
    );
    this.hayCambios.set(true);
  }

  /* ---------------------- Edición de actor existente ------------------ */

  abrirEdicionActor(filaId: number): void {
    const fila = this.participantes().find((item) => item.id === filaId);
    if (!fila?.actorId) return;
    this.errorActor.set(null);
    this.actorEditando.set(filaId);
    this.actorEditForm.set({
      nombre: fila.nombre,
      cargo: fila.cargo,
      organizacion: fila.organizacion ?? '',
      telefono: '',
      correo: fila.correo ?? '',
    });
  }

  actualizarCampoActor(
    campo: 'nombre' | 'cargo' | 'organizacion' | 'telefono' | 'correo',
    evento: Event,
  ): void {
    const valor = (evento.target as HTMLInputElement).value;
    this.actorEditForm.update((form) => (form ? { ...form, [campo]: valor } : form));
  }

  cancelarEdicionActor(): void {
    this.actorEditando.set(null);
    this.actorEditForm.set(null);
    this.errorActor.set(null);
  }

  guardarEdicionActor(filaId: number): void {
    const fila = this.participantes().find((item) => item.id === filaId);
    const form = this.actorEditForm();
    if (!fila?.actorId || !form || this.guardandoActor()) return;
    const payload: Record<string, unknown> = {
      nombre: form.nombre.trim(),
      cargo: form.cargo.trim() || null,
    };
    if (form.organizacion.trim()) payload['organizacion'] = form.organizacion.trim();
    if (form.telefono.trim()) payload['telefono'] = form.telefono.trim();
    if (form.correo.trim()) payload['email'] = form.correo.trim();
    this.guardandoActor.set(true);
    this.errorActor.set(null);
    this.http
      .patch<unknown>(urlApi(`/v1/actors/${encodeURIComponent(fila.actorId)}`), payload)
      .subscribe({
        next: () => {
          this.guardandoActor.set(false);
          this.parchearFila(filaId, {
            nombre: form.nombre.trim(),
            cargo: form.cargo.trim(),
            organizacion: form.organizacion.trim() || null,
            correo: form.correo.trim() || null,
          });
          this.hayCambios.set(true);
          this.cancelarEdicionActor();
          this.avisoTipo.set('ok');
          this.aviso.set('Actor actualizado en el directorio.');
          this.guardarBorrador();
        },
        error: (fallo: unknown) => {
          this.guardandoActor.set(false);
          this.errorActor.set(
            aErrorApi(fallo, 'No se pudo actualizar el actor.').message,
          );
        },
      });
  }

  quitarParticipante(id: number): void {
    this.participantes.update((lista) => lista.filter((participante) => participante.id !== id));
    this.hayCambios.set(true);
    this.aviso.set(null);
    this.guardarBorrador();
  }

  alBuscarActor(evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    this.busquedaActor.set(valor);
    if (this.timerActor) clearTimeout(this.timerActor);
    this.timerActor = setTimeout(() => {
      this.timerActor = null;
      this.buscarActor(valor.trim());
    }, 250);
  }

  private buscarActor(termino: string): void {
    this.tokenBusqueda += 1;
    const token = this.tokenBusqueda;
    this.errorBusquedaActor.set(null);

    if (termino.length < MIN_BUSQUEDA) {
      this.resultadosActor.set([]);
      this.buscandoActor.set(false);
      this.matchActor.set(null);
      return;
    }

    this.buscandoActor.set(true);
    this.matchActor.set({ estado: 'buscando', candidato: null, puntaje: 0 });
    this.servicio.buscarActores(termino, TAMANO_BUSQUEDA).subscribe({
      next: (actores) => {
        if (token !== this.tokenBusqueda) return;
        this.resultadosActor.set(actores);
        this.buscandoActor.set(false);
        this.matchActor.set(
          actores.length > 0
            ? mejorMatch(termino, actores, (actor) => actor.nombre)
            : { estado: 'ninguno', candidato: null, puntaje: 0 },
        );
      },
      error: (fallo: unknown) => {
        if (token !== this.tokenBusqueda) return;
        this.resultadosActor.set([]);
        this.buscandoActor.set(false);
        this.matchActor.set(null);
        this.errorBusquedaActor.set(aErrorApi(fallo, 'No se pudo buscar participantes.').message);
      },
    });
  }

  agregarParticipante(candidato: ActorOpcion): void {
    if (this.participantes().some((p) => p.actorId === candidato.id && !p.omitido)) {
      this.mensajeParticipantes.set(`${candidato.nombre} ya está en la lista.`);
      return;
    }

    this.participantes.update((lista) => [
      ...lista,
      this.crearFila({
        actorId: candidato.id,
        nombre: candidato.nombre,
        cargo: candidato.cargo ?? '',
        organizacion: candidato.institucion,
        origen: 'directorio',
        decision: 'existente',
        sesiones: this.sesionesReunion().map((etiqueta) => ({
          etiqueta,
          fecha: null,
          asistio: true,
        })),
      }),
    ]);
    this.hayCambios.set(true);
    this.busquedaActor.set('');
    this.resultadosActor.set([]);
    this.mensajeParticipantes.set(
      `${candidato.nombre} se añadió a la lista. Guarda los cambios para vincularlo.`,
    );
    this.guardarBorrador();
  }

  agregarFilaManual(): void {
    this.participantes.update((lista) => [
      ...lista,
      this.crearFila({ nombre: '', origen: 'manual', decision: 'sin_verificar' }),
    ]);
    this.hayCambios.set(true);
    this.guardarBorrador();
  }

  vincularCandidato(filaId: number, actor: ActorOpcion): void {
    this.parchearFila(filaId, {
      actorId: actor.id,
      nombre: actor.nombre,
      cargo: actor.cargo ?? '',
      organizacion: actor.institucion,
      decision: 'existente',
      coincidencias: [],
      origen: 'directorio',
      estadoMatch: 'total',
      puntajeMatch: 1,
    });
    this.hayCambios.set(true);
    this.guardarBorrador();
  }

  /* --------------------------- Alta de actor ------------------------- */

  abrirAltaActor(filaId?: number): void {
    this.actorFilaObjetivo.set(filaId ?? null);
    this.naturalezaAlta.set('persona');
    const fila =
      filaId !== undefined
        ? this.participantes().find((item) => item.id === filaId)
        : undefined;
    this.nombreInicialAlta.set(fila?.nombre ?? this.busquedaActor().trim());
    this.cargoInicialAlta.set(fila?.cargo ?? '');
    this.guardarBorrador();
    this.mostrandoAltaActor.set(true);
  }

  cerrarAltaActor(): void {
    this.mostrandoAltaActor.set(false);
    this.actorFilaObjetivo.set(null);
  }

  alCrearActor(actor: ActorDirectorio): void {
    const objetivo = this.actorFilaObjetivo();
    if (objetivo !== null) {
      this.parchearFila(objetivo, {
        actorId: actor.id,
        nombre: actor.nombre,
        cargo: actor.cargo ?? '',
        organizacion: actor.organizacionAncla,
        decision: 'existente',
        coincidencias: [],
        origen: 'directorio',
        correo: actor.email ?? null,
        estadoMatch: 'total',
        puntajeMatch: 1,
      });
    } else {
      this.participantes.update((lista) => [
        ...lista,
        this.crearFila({
          actorId: actor.id,
          nombre: actor.nombre,
          cargo: actor.cargo ?? '',
          organizacion: actor.organizacionAncla,
          origen: 'directorio',
          decision: 'existente',
          correo: actor.email ?? null,
          estadoMatch: 'total',
          puntajeMatch: 1,
        }),
      ]);
    }
    this.hayCambios.set(true);
    this.cerrarAltaActor();
    this.avisoTipo.set('ok');
    this.aviso.set(`${actor.nombre} se creó en el directorio y quedó vinculado a la reunión.`);
    this.guardarBorrador();
  }

  /* ---------------------- Exportar listas de asistencia -------------- */

  descargarLista(formato: 'pdf' | 'xlsx'): void {
    const reunion = this.reunionActual();
    if (!reunion?.id || this.descargandoLista()) return;
    this.descargandoLista.set(formato);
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
          const pii = respuesta.headers.get('X-Avisa-Pii');
          if (pii === 'omitida') {
            this.avisoArchivo.set(
              'La lista se descargó sin DNI ni contacto: tu rol no tiene permiso PII.',
            );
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

  /* ---------------------- Acta con IA (propuestas) -------------------- */

  procesarActaConIa(): void {
    const reunion = this.reunionActual();
    if (!reunion?.id) {
      this.errorActa.set('Guarda la reunión antes de procesar el acta con IA.');
      return;
    }
    if (this.procesandoActa()) return;
    this.procesandoActa.set(true);
    this.errorActa.set(null);
    this.http
      .post<unknown>(urlApi('/v1/reuniones/ia/extraer-acta'), {
        reunionId: reunion.id,
      })
      .subscribe({
        next: (bruto) => {
          this.procesandoActa.set(false);
          const propuesta = aPropuestaActa(bruto);
          if (!propuesta) {
            this.errorActa.set('La API no devolvió una propuesta de acta válida.');
            return;
          }
          this.propuestaActa.set(propuesta);
          this.aplicarPropuestaActa();
          this.avisoTipo.set('info');
          this.aviso.set(
            'Propuesta de acta lista para revisar. Nada se guardó: confirma la ficha, participantes y compromisos.',
          );
        },
        error: (fallo: unknown) => {
          this.procesandoActa.set(false);
          this.errorActa.set(
            aErrorApi(fallo, 'No se pudo procesar el acta con IA.').message,
          );
        },
      });
  }

  aplicarPropuestaActa(): void {
    const propuesta = this.propuestaActa();
    if (!propuesta) return;
    const reunion = propuesta.reunion;
    if (reunion.titulo) this.titulo.set(reunion.titulo);
    if (reunion.fecha) this.fechaInicio.set(diaIso(reunion.fecha) ?? reunion.fecha);
    if (reunion.lugar) {
      this.localNombre.set(reunion.lugar);
      const local = this.locales().find(
        (item) => normalizarTexto(item.nombre) === normalizarTexto(reunion.lugar ?? ''),
      );
      if (local) {
        this.localId.set(local.id);
        this.localNombre.set(local.nombre);
        this.region.set(local.region ?? '');
      }
    }
    if (reunion.region) this.region.set(reunion.region);
    if (reunion.casoCodigo) this.casoCodigo.set(reunion.casoCodigo);

    const etiquetas = new Set<string>(this.sesionesReunion());
    for (const participante of propuesta.participantes) {
      for (const sesion of participante.sesiones) {
        if (sesion.etiqueta.trim()) etiquetas.add(sesion.etiqueta.trim());
      }
    }
    if (etiquetas.size > 0) this.sesionesReunion.set([...etiquetas]);

    if (propuesta.participantes.length > 0) {
      const actuales = [...this.participantes()];
      for (const propuesto of propuesta.participantes) {
        const clave = normalizarTexto(propuesto.nombre);
        const existente = actuales.find((fila) => normalizarTexto(fila.nombre) === clave);
        if (existente) {
          if (!existente.cargo && propuesto.cargo) existente.cargo = propuesto.cargo;
          if (!existente.organizacion && propuesto.organizacion) {
            existente.organizacion = propuesto.organizacion;
          }
          if (!existente.correo && propuesto.correo) existente.correo = propuesto.correo;
          if (propuesto.sesiones.length > 0) {
            existente.sesiones = propuesto.sesiones;
            existente.asistencia = propuesto.sesiones.some((sesion) => sesion.asistio);
          }
          continue;
        }
        actuales.push(
          this.crearFila({
            nombre: propuesto.nombre,
            cargo: propuesto.cargo ?? '',
            organizacion: propuesto.organizacion,
            correo: propuesto.correo,
            asistencia: propuesto.asistencia,
            sesiones: propuesto.sesiones,
            origen: 'extraido',
            decision: 'sin_verificar',
          }),
        );
      }
      this.participantes.set(actuales);
      this.hayCambios.set(true);
      void this.verificarPropuestas();
    }
    this.guardarBorrador();
  }

  cerrarPropuestaActa(): void {
    this.propuestaActa.set(null);
    this.errorActa.set(null);
  }

  abrirCompromisoDesdePropuesta(): void {
    this.abrirCompromisoNuevo();
  }

  textoCompromisoPropuesto(compromiso: Record<string, unknown>, campo: string): string {
    const valor = compromiso[campo];
    return typeof valor === 'string' && valor.trim() ? valor : '—';
  }

  /* ------------------------------ Guardar ---------------------------- */

  private payloadFicha(): ReunionEnvio {
    const activos = this.participantes().filter((participante) => !participante.omitido);
    return {
      titulo: this.titulo() || this.casoTitulo() || 'Reunión de diálogo',
      localId: this.localId() || null,
      localNombre: this.localNombre() || null,
      region: this.regionVisible() || null,
      fechaInicio: this.fechaInicio() || null,
      casoCodigo: this.casoCodigo() || null,
      origenDato: this.archivoLista() ? 'WORKFLOW' : 'MANUAL',
      participantes: activos.map((participante) => {
        const fila: ParticipanteEnvioExt = {
          actorId: participante.actorId,
          nombre: participante.nombre.trim() || '(sin nombre)',
          cargo: participante.cargo.trim() || null,
          institucionUid: participante.institucionUid ?? null,
          asistencia: participante.asistencia,
          sesiones: participante.sesiones ?? [],
        };
        return fila;
      }),
    };
  }

  guardar(): void {
    if (this.guardando()) return;
    if (!this.esEdicion()) {
      void this.guardarNueva();
      return;
    }
    void this.guardarEdicion();
  }

  private async guardarNueva(): Promise<void> {
    this.guardando.set(true);
    this.errorGuardado.set(null);
    this.aviso.set(null);
    this.guardarBorrador();
    try {
      const detalle = await firstValueFrom(this.servicio.crearReunion(this.payloadFicha()));
      this.reunionActual.set(detalle);
      this.titulo.set(detalle.titulo ?? this.titulo());
      this.fijarFichaOriginal();
      void this.cargarCompromisos(detalle.id);
      this.avisoTipo.set('ok');
      this.aviso.set('Reunión creada.');
      this.actualizado.emit();
      await this.subirArchivoPendiente(detalle.id);
    } catch (fallo) {
      const error = aErrorApi(fallo, 'No se pudo crear la reunión.');
      this.avisoTipo.set('info');
      this.aviso.set(`Borrador guardado en caché. ${error.message}`);
    } finally {
      this.guardando.set(false);
    }
  }

  private async subirArchivoPendiente(reunionId: string): Promise<void> {
    const archivo = this.archivoLista();
    if (!archivo) return;
    this.subiendoArchivo.set(true);
    try {
      const adjunto = await firstValueFrom(
        this.adjuntos.subir('reunion', reunionId, archivoDesdeCache(archivo), 'Listas de asistencia'),
      );
      this.archivoAdjunto.set(adjunto);
      this.registrarDocumentoLista(reunionId, archivo);
      this.extraerArchivo(reunionId, adjunto.id);
    } catch (fallo) {
      this.errorArchivo.set(aErrorApi(fallo, 'No se pudo guardar la lista.').message);
    } finally {
      this.subiendoArchivo.set(false);
    }
  }

  private async guardarEdicion(): Promise<void> {
    const reunion = this.reunionActual();
    if (!reunion) return;

    this.guardando.set(true);
    this.errorGuardado.set(null);
    this.aviso.set(null);
    let notaFicha = '';

    if (this.hayCambiosFicha()) {
      try {
        const actualizada = await firstValueFrom(
          this.servicio.actualizarReunion(reunion.id, this.payloadFicha()),
        );
        if (actualizada) this.reunionActual.set(actualizada);
        this.fijarFichaOriginal();
      } catch (fallo) {
        const error = aErrorApi(fallo, 'No se pudo actualizar la ficha de la reunión.');
        if (error.codigo === 'NO_IMPLEMENTADO') {
          notaFicha = error.message;
        } else {
          this.guardando.set(false);
          this.errorGuardado.set(error.message);
          return;
        }
      }
    }

    if (!this.hayCambios()) {
      this.guardando.set(false);
      if (notaFicha) {
        this.avisoTipo.set('info');
        this.aviso.set(`Cambios de ficha en borrador local. ${notaFicha}`);
      } else {
        this.avisoTipo.set('ok');
        this.aviso.set('Sin cambios en participantes.');
      }
      return;
    }

    const activos = this.participantes().filter((participante) => !participante.omitido);
    if (activos.length === 0) {
      this.guardando.set(false);
      this.errorGuardado.set('La lista está vacía. Añade al menos un participante.');
      return;
    }
    if (!activos.some((participante) => participante.actorId)) {
      this.guardando.set(false);
      this.errorGuardado.set('Vincula o crea al menos un participante del directorio.');
      return;
    }
    const sinVincular = activos.filter((participante) => !participante.actorId);
    if (sinVincular.length > 0) {
      this.guardando.set(false);
      this.errorGuardado.set(
        `Hay ${sinVincular.length} participante(s) sin vincular. Búscalos en el directorio o crea el actor antes de guardar.`,
      );
      return;
    }

    const envio: AsistenteEnvioExt[] = activos.map((participante) => ({
      nombre: participante.nombre.trim() || '(sin nombre)',
      cargo: participante.cargo.trim() || null,
      actorId: participante.actorId,
      institucionUid: participante.institucionUid ?? null,
      asistio: participante.asistencia,
      omitido: false,
      sesiones: participante.sesiones ?? [],
    }));

    try {
      // El reemplazo masivo persiste altas, cambios y bajas. Si el rol no puede
      // eliminar (sólo sectorista/administrador), se cae al UPSERT simple para
      // no perder los cambios y se avisa de que las bajas quedaron pendientes.
      let resultado;
      let notaBajas = '';
      try {
        resultado = await firstValueFrom(
          this.servicio.reemplazarParticipantes(reunion.id, envio),
        );
      } catch (fallo) {
        const error = aErrorApi(fallo, 'No se pudo guardar la lista de asistentes.');
        if (!error.esProhibido) throw fallo;
        resultado = await firstValueFrom(this.servicio.vincular(reunion.id, envio));
        notaBajas = ' Las bajas requieren un rol con permiso de eliminación (sectorista).';
      }
      this.hayCambios.set(false);
      const errores = resultado.resumen.errores
        ? ` · ${resultado.resumen.errores} con error`
        : '';
      const resumen = `Lista guardada: ${resultado.resumen.vinculados} vinculados · ${resultado.resumen.omitidos} omitidos${errores}.${notaBajas}`;
      this.avisoTipo.set(notaFicha ? 'info' : 'ok');
      this.aviso.set(notaFicha ? `${resumen} ${notaFicha}` : resumen);
      this.actualizado.emit();
      this.recargarParticipantes();
    } catch (fallo) {
      this.errorGuardado.set(
        aErrorApi(fallo, 'No se pudo guardar la lista de asistentes.').message,
      );
    } finally {
      this.guardando.set(false);
    }
  }

  /* ------------------------------ Programar -------------------------- */

  abrirProgramar(): void {
    this.guardarBorrador();
    this.mostrandoProgramar.set(true);
  }

  volverDeProgramar(): void {
    this.mostrandoProgramar.set(false);
  }

  alProgramar(evento: ProgramacionReunion): void {
    this.mostrandoProgramar.set(false);
    this.programacion.set(evento);
    this.guardarBorrador();

    const reunion = this.reunionActual();
    if (!reunion) {
      // Si la reunión aún no existe, se crea primero con la ficha actual y
      // luego se programa. Así «Programar reunión» funciona desde el alta.
      this.programando.set(true);
      this.errorGuardado.set(null);
      void (async () => {
        try {
          const detalle = await firstValueFrom(
            this.servicio.crearReunion(this.payloadFicha()),
          );
          this.reunionActual.set(detalle);
          this.titulo.set(detalle.titulo ?? this.titulo());
          this.fijarFichaOriginal();
          this.actualizado.emit();
          await this.subirArchivoPendiente(detalle.id);
          const actualizada = await firstValueFrom(
            this.servicio.programarReunion(detalle.id, evento),
          );
          if (actualizada) this.reunionActual.set(actualizada);
          this.avisoTipo.set('ok');
          this.aviso.set('Reunión creada y programada.');
          this.actualizado.emit();
          if (evento.notificar) void this.enviarAvisoProgramacion(evento);
        } catch (fallo) {
          const error = aErrorApi(fallo, 'No se pudo programar la reunión.');
          this.avisoTipo.set('info');
          this.aviso.set(`Programación guardada en el borrador local. ${error.message}`);
          if (evento.notificar) void this.enviarAvisoProgramacion(evento);
        } finally {
          this.programando.set(false);
        }
      })();
      return;
    }

    this.programando.set(true);
    this.errorGuardado.set(null);
    this.servicio.programarReunion(reunion.id, evento).subscribe({
      next: (actualizada) => {
        this.programando.set(false);
        if (actualizada) this.reunionActual.set(actualizada);
        this.avisoTipo.set('ok');
        this.aviso.set('Reunión programada.');
        this.actualizado.emit();
        if (evento.notificar) void this.enviarAvisoProgramacion(evento);
      },
      error: (fallo: unknown) => {
        this.programando.set(false);
        const error = aErrorApi(fallo, 'No se pudo programar la reunión.');
        this.avisoTipo.set('info');
        this.aviso.set(`Programación guardada en el borrador local. ${error.message}`);
        if (evento.notificar) void this.enviarAvisoProgramacion(evento);
      },
    });
  }

  private async enviarAvisoProgramacion(evento: ProgramacionReunion): Promise<void> {
    const destinatarios = this.destinatariosActivos();
    if (destinatarios.length === 0) {
      this.avisoTipo.set('info');
      this.aviso.set('No hay participantes vinculados a los que avisar.');
      return;
    }
    if (evento.canal === 'whatsapp') {
      this.destinatariosMensaje.set(destinatarios);
      this.mensajeAbierto.set(true);
      return;
    }
    const resumen = await this.enviarCorreos(destinatarios, evento.asunto, evento.mensaje);
    this.avisoTipo.set(resumen.errores > 0 ? 'info' : 'ok');
    this.aviso.set(resumen.texto);
  }

  /* ------------------------------ Inicio ----------------------------- */

  pedirInicio(): void {
    if (!this.reunionActual()?.id) return;
    this.confirmandoInicio.set(true);
    this.aviso.set(null);
    this.errorGuardado.set(null);
  }

  cancelarInicio(): void {
    this.confirmandoInicio.set(false);
  }

  iniciar(): void {
    const reunion = this.reunionActual();
    if (!reunion || this.iniciando()) return;

    this.iniciando.set(true);
    this.errorGuardado.set(null);
    this.aviso.set(null);

    this.servicio.iniciarReunion(reunion.id).subscribe({
      next: (actualizada) => {
        this.iniciando.set(false);
        this.confirmandoInicio.set(false);
        if (actualizada) this.reunionActual.set(actualizada);
        const enlace = actualizada?.enlaceMeet ?? 'https://meet.google.com/new';
        this.enlaceMeet.set(enlace);
        this.avisoTipo.set('ok');
        this.aviso.set('La reunión se marcó como iniciada. Enlace de Google Meet listo.');
        this.actualizado.emit();
        this.recargarParticipantes();
        void this.enviarCorreoInicio(enlace);
      },
      error: (fallo: unknown) => {
        this.iniciando.set(false);
        this.errorGuardado.set(aErrorApi(fallo, 'No se pudo iniciar la reunión.').message);
      },
    });
  }

  abrirMeet(): void {
    const enlace = this.enlaceMeet();
    if (!enlace) return;
    window.open(enlace, '_blank', 'noopener');
  }

  private async enviarCorreoInicio(enlace: string): Promise<void> {
    const destinatarios = this.destinatariosActivos();
    if (destinatarios.length === 0) return;
    const asunto = 'Reunión iniciada · Google Meet';
    const cuerpo = [
      `La reunión «${this.reunionActual()?.titulo ?? this.titulo() ?? 'Reunión de diálogo'}» ha iniciado.`,
      `Puedes incorporarte con este enlace de Google Meet: ${enlace}`,
    ].join('\n\n');
    const resumen = await this.enviarCorreos(destinatarios, asunto, cuerpo);
    if (resumen.errores > 0 || resumen.sinCorreo > 0) {
      this.avisoTipo.set('info');
      this.aviso.set(`Reunión iniciada. ${resumen.texto}`);
    }
  }

  destinatariosActivos(): DestinatarioMensaje[] {
    return this.participantes()
      .filter((participante) => !participante.omitido && participante.actorId)
      .map((participante) => ({
        actorId: participante.actorId,
        nombre: participante.nombre,
        correo: participante.correo,
      }));
  }

  private async enviarCorreos(
    destinatarios: readonly DestinatarioMensaje[],
    asunto: string,
    cuerpo: string,
  ): Promise<{ texto: string; errores: number; sinCorreo: number }> {
    let enviados = 0;
    let sinCorreo = 0;
    let errores = 0;

    for (const destinatario of destinatarios.slice(0, 30)) {
      let correo = destinatario.correo ?? null;
      if (!correo && destinatario.actorId) {
        try {
          correo = await firstValueFrom(this.servicio.obtenerCorreoActor(destinatario.actorId));
        } catch {
          correo = null;
        }
      }
      if (!correo) {
        sinCorreo += 1;
        continue;
      }
      try {
        await firstValueFrom(this.servicio.enviarCorreoInstitucional(correo, asunto, cuerpo));
        enviados += 1;
      } catch {
        errores += 1;
      }
    }

    const partes = [`Correos enviados: ${enviados}`];
    if (sinCorreo > 0) partes.push(`${sinCorreo} sin correo disponible`);
    if (errores > 0) partes.push(`${errores} con error`);
    return { texto: `${partes.join(' · ')}.`, errores, sinCorreo };
  }

  /* ------------------------------ Mensaje ---------------------------- */

  cerrarMensaje(): void {
    this.mensajeAbierto.set(false);
  }

  alCambiarDestinatarios(lista: DestinatarioMensaje[]): void {
    this.destinatariosMensaje.set(lista);
  }

  /* ------------------------------ Caché ------------------------------ */

  private guardarBorrador(): void {
    if (this.esEdicion()) return;
    this.borradorServicio.guardar({
      localId: this.localId(),
      localNombre: this.localNombre(),
      region: this.regionVisible(),
      fechaInicio: this.fechaInicio(),
      casoCodigo: this.casoCodigo(),
      casoTitulo: this.casoTitulo(),
      titulo: this.titulo(),
      participantes: this.participantes(),
      archivo: this.archivoLista(),
      extraccion: this.extraccion(),
      programacion: this.programacion(),
    });
  }

  /* ----------------------------- Ventana ----------------------------- */

  alFondo(evento: MouseEvent): void {
    if (evento.target !== evento.currentTarget) return;
    if (this.mostrandoAltaActor() || this.mostrandoProgramar() || this.mensajeAbierto()) return;
    this.cerrar();
  }

  alEscape(): void {
    if (this.mostrandoAltaActor() || this.mostrandoProgramar() || this.mensajeAbierto()) return;
    if (!esDialogoSuperior(this.panel()?.nativeElement)) return;
    this.cerrar();
  }

  cerrar(): void {
    salirModal(this.panel()?.nativeElement, () => this.cerrado.emit());
  }

}
