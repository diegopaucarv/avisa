import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  OnInit,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map, timer, type Subscription } from 'rxjs';

import {
  formatearFecha,
  formatearFechaHora,
  hoyIso,
  primerDiaDelMes,
} from '../../core/fecha/zona-horaria';
import { aErrorApi, type ErrorApi } from '../../core/http/errores';
import { CapacidadesService } from '../../core/permisos/capacidades.service';
import { REGIONES_UBIGEO } from '../../core/territorio/ubigeo';
import { AvisosService } from '../../shared/ui/avisos.service';
import { AlertaPanelComponent, type BorradorAlertaInicial } from '../alertas/alerta-panel.component';
import type { AltaAlerta } from '../alertas/alerta.mapeo';
import { copiarAlPortapapeles } from '../alertas/portapapeles';
import { ClimaSocialCrearComponent } from '../clima-social/clima-social-crear.component';
import { RUTA_CREAR_ENTIDAD } from '../../shared/ui/entidad-emojis';
import { IconoComponent } from '../../shared/ui/icono.component';
import { PaginacionComponent } from '../../shared/ui/paginacion.component';
import {
  RangoFechasComponent,
  type RangoFechas,
} from '../../shared/ui/rango-fechas.component';
import { ModalPanelComponent } from '../../shared/ui/modal-panel.component';
import {
  CeldaTablaDirectiva,
  TablaComponent,
  type ClicFila,
  type ColumnaTabla,
  type FilaTabla,
} from '../../shared/ui/tabla.component';
import {
  FuenteBuscadorComponent,
  type FuenteBuscadorOpcion,
} from '../../shared/ui/fuente-buscador.component';
import { ExtractoresService } from './extractores.service';
import { ExtraccionConfigModalComponent } from './extraccion-config-modal.component';
import { ExtraccionImportarModalComponent } from './extraccion-importar-modal.component';
import { normalizarTermino } from './extraccion.palabras';
import { ExtraccionService } from './extraccion.service';
import type {
  AmbitoExtraccion,
  CategoriaFuenteWhatsapp,
  ClasificacionMensaje,
  Keyword,
  MensajeWhatsapp,
  ParserNormativa,
  PropuestaParsers,
  RespuestaClasificarWhatsapp,
  RespuestaConfig,
  ResultadoEjecucionNormativa,
} from './extraccion.tipos';
import {
  TIPOS_EXTRACCION,
  type CategoriaExtraccion,
  type CategoriasExtraccion,
  type ConfigAutomatica,
  type CuerpoConfigAutomatica,
  type CorridaEtl,
  type FuenteAutorizada,
  type GrupoAutomatico,
  type GrupoWhatsapp,
  type PalabrasClave,
  type ProgresoExtraccion,
  type PropuestaEtl,
  type RespuestaAplicar,
  type RespuestaSincronizar,
  type ResumenSincronizacion,
  type SincronizacionOmitida,
  type TipoExtraccion,
} from './extractores.tipos';

type ExtractorId = 'whatsapp' | 'normativas';
type EstadoWhatsapp = 'cargando' | 'configurado' | 'no_configurado' | 'error' | 'sin_permiso';

const ETIQUETAS_TIPO: Record<TipoExtraccion, string> = {
  alertas_tempranas: 'Alertas tempranas',
  climas_sociales: 'Climas sociales',
  compromisos: 'Compromisos',
  actas: 'Actas',
  listas_asistencia: 'Listas de asistencia',
  normativas: 'Normativas',
  reportes_rapidos: 'Reportes rápidos',
};

/** Sólo estas categorías se ofrecen en la UI de extracción. */
const TIPOS_VISIBLES: readonly TipoExtraccion[] = [
  'alertas_tempranas',
  'climas_sociales',
  'reportes_rapidos',
];

const TIPOS_OPCIONES: readonly { valor: TipoExtraccion; etiqueta: string }[] =
  TIPOS_VISIBLES.map((valor) => ({ valor, etiqueta: ETIQUETAS_TIPO[valor] }));

const TABLAS_DESTINO = [
  'core.alertas_tempranas',
  'core.documentos',
  'core.compromisos',
  'core.reuniones_dialogo',
  'core.actores',
] as const;

const CATEGORIAS_POR_DEFECTO: CategoriasExtraccion = {
  alertas_tempranas: {
    nombre: 'Alertas tempranas',
    tablaDestino: 'core.alertas_tempranas',
    traduccion: {
      titulo: 'titulo',
      resumen: 'situacionActual',
      hechos: 'hechosRecientes',
      riesgo: 'riesgo',
      prioridad: 'prioridad',
      alcance: 'alcance',
      region: 'region',
    },
  },
  climas_sociales: {
    nombre: 'Climas sociales',
    tablaDestino: 'core.documentos',
    traduccion: {
      titulo: 'titulo',
      fecha: 'fecha',
      resumen: 'resumen',
      region: 'region',
      ambito: 'ambito',
      riesgo: 'nivelRiesgo',
    },
  },
  compromisos: {
    nombre: 'Compromisos',
    tablaDestino: 'core.compromisos',
    traduccion: { resumen: 'accion' },
  },
  actas: {
    nombre: 'Actas',
    tablaDestino: 'core.reuniones_dialogo',
    traduccion: { titulo: 'titulo', fecha: 'fechaInicio' },
  },
  listas_asistencia: {
    nombre: 'Listas de asistencia',
    tablaDestino: 'core.actores',
    traduccion: { titulo: 'nombre' },
  },
  normativas: {
    nombre: 'Normativas',
    tablaDestino: 'core.documentos',
    traduccion: { titulo: 'titulo', fecha: 'fecha', resumen: 'resumen' },
  },
  reportes_rapidos: {
    nombre: 'Reportes rápidos',
    tablaDestino: 'core.documentos',
    traduccion: {
      titulo: 'titulo',
      fecha: 'fecha',
      resumen: 'resumen',
      region: 'region',
      hora: 'hora',
      lugar: 'lugar',
      participantes: 'participantes',
      desarrollo: 'desarrollo',
      conclusiones: 'conclusiones',
      seguimiento: 'seguimiento',
    },
  },
};



const PUNTOS_ETL = new Set([
  'cronologia',
  'riesgo',
  'documento',
  'alerta',
  'acta',
  'compromiso',
  'actor',
  'matriz',
  'fragmento',
  'plantilla',
]);

const RUTA_POR_TIPO: Record<TipoExtraccion, string> = {
  alertas_tempranas: '/repositorios/alertas?registrar=alerta',
  climas_sociales: '/productos/clima-social/nueva',
  compromisos: RUTA_CREAR_ENTIDAD.compromiso,
  actas: RUTA_CREAR_ENTIDAD.reunion,
  listas_asistencia: RUTA_CREAR_ENTIDAD.actor,
  normativas: RUTA_CREAR_ENTIDAD.documento,
  reportes_rapidos: '/productos/reporte-rapido',
};

/** Destinos nuevos de los puntos legados de «Procesar documentos». */
const RUTA_PUNTO_LEGADO: Record<string, string> = {
  cronologia: '/repositorios/casos',
  riesgo: '/repositorios/casos',
  documento: '/repositorios/documentos',
  alerta: '/repositorios/alertas',
  acta: '/repositorios/reuniones',
  compromiso: '/entrada/compromisos',
  actor: '/repositorios/reuniones',
  matriz: '/repositorios/casos?importar=matriz-prioridad',
  fragmento: '/repositorios/documentos',
  plantilla: '/productos/redaccion',
};

function esTipoExtraccion(valor: unknown): valor is TipoExtraccion {
  return (
    typeof valor === 'string' &&
    (TIPOS_EXTRACCION as readonly string[]).includes(valor)
  );
}

function etiquetaTipo(tipo: TipoExtraccion): string {
  return ETIQUETAS_TIPO[tipo] ?? tipo;
}

function esPropuestaMensaje(propuesta: PropuestaEtl): boolean {
  return propuesta.datosJson['tipoExtraccion'] === 'mensajes';
}

function tipoDePropuesta(propuesta: PropuestaEtl): TipoExtraccion | null {
  if (esTipoExtraccion(propuesta.punto)) return propuesta.punto;
  const tipoExtraccion = propuesta.datosJson['tipoExtraccion'];
  if (esTipoExtraccion(tipoExtraccion)) return tipoExtraccion;
  const tipo = propuesta.datosJson['tipo'];
  if (esTipoExtraccion(tipo)) return tipo;
  return null;
}

function etiquetaPuntoPropuesta(propuesta: PropuestaEtl): string {
  if (esPropuestaMensaje(propuesta)) return 'Mensajes';
  const tipo = tipoDePropuesta(propuesta);
  if (tipo) return etiquetaTipo(tipo);
  return propuesta.punto || '—';
}

function rutaRevisarPropuesta(propuesta: PropuestaEtl): string {
  if (esPropuestaMensaje(propuesta)) return RUTA_CREAR_ENTIDAD.documento;
  const tipo = tipoDePropuesta(propuesta);
  if (tipo) return RUTA_POR_TIPO[tipo];
  if (typeof propuesta.punto === 'string' && PUNTOS_ETL.has(propuesta.punto)) {
    return RUTA_PUNTO_LEGADO[propuesta.punto] ?? '/entrada/extractores';
  }
  return '/entrada/extractores';
}

/** Ajusta una región libre a un nombre conocido del catálogo. */
function regionConocida(valor: string): string {
  const limpio = valor.replace(/\([^)]*\)/g, '').trim();
  if (!limpio) return '';
  const nombres = REGIONES_UBIGEO.map((region) => region.nombre);
  const normalizar = (texto: string): string =>
    texto
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  const buscado = normalizar(limpio);
  const exacto = nombres.find((nombre) => normalizar(nombre) === buscado);
  if (exacto) return exacto;
  const prefijo = nombres.find((nombre) => buscado.startsWith(normalizar(nombre)));
  return prefijo ?? limpio;
}

function palabrasClaveVacias(): Record<TipoExtraccion, readonly string[]> {
  return {
    alertas_tempranas: [],
    climas_sociales: [],
    compromisos: [],
    actas: [],
    listas_asistencia: [],
    normativas: [],
    reportes_rapidos: [],
  };
}

function queryParamsRevisarPropuesta(propuesta: PropuestaEtl): Record<string, string> {
  return { propuesta: propuesta.id };
}

function resumenDatos(datos: Record<string, unknown>): string {
  const claves = [
    'titulo',
    'nombre',
    'descripcion',
    'texto',
    'situacionActual',
    'situacion_actual',
    'accion',
    'compromiso',
    'resumen',
    'asunto',
  ];
  for (const clave of claves) {
    const valor = datos[clave];
    if (typeof valor === 'string' && valor.trim()) {
      const texto = valor.trim();
      return texto.length > 120 ? `${texto.slice(0, 117)}…` : texto;
    }
  }
  try {
    const texto = JSON.stringify(datos);
    return texto.length > 120 ? `${texto.slice(0, 117)}…` : texto;
  } catch {
    return '—';
  }
}

export type ValidacionPropuesta = {
  ok: boolean;
  faltantes: string[];
  mensaje: string | null;
};

/**
 * Valida los atributos mínimos de la tabla destino antes de aplicar una
 * propuesta. Evita que el error aparezca recién al llamar a la API.
 */
export function validarPropuesta(
  tablaDestino: string,
  datos: Record<string, unknown>,
): ValidacionPropuesta {
  const texto = (clave: string): string => {
    const valor = datos[clave];
    return typeof valor === 'string' ? valor.trim() : '';
  };
  const faltantes: string[] = [];
  switch (tablaDestino) {
    case 'core.alertas_tempranas':
      if (!texto('titulo')) faltantes.push('titulo');
      break;
    case 'core.documentos':
      if (!texto('titulo')) faltantes.push('titulo');
      if (!texto('tipo')) faltantes.push('tipo');
      break;
    case 'core.compromisos':
      if (!texto('accion')) faltantes.push('accion');
      if (!texto('casoCode') && !texto('reunionId') && !texto('mesaId')) {
        faltantes.push('casoCode');
      }
      break;
    case 'core.actores':
      if (!texto('nombre')) faltantes.push('nombre');
      break;
  }
  if (faltantes.length === 0) return { ok: true, faltantes: [], mensaje: null };
  const etiquetas: Record<string, string> = {
    titulo: 'título',
    casoCode: 'caso',
    tipo: 'tipo',
    accion: 'acción',
    nombre: 'nombre',
  };
  const lista = faltantes.map((campo) => etiquetas[campo] ?? campo).join(', ');
  return {
    ok: false,
    faltantes,
    mensaje: `Falta ${lista} para aplicar la propuesta. Edítala o ábrela en Revisar.`,
  };
}

/** Línea de metadatos de la entidad parseada (riesgo, prioridad, región, fecha). */
function metaDatos(datos: Record<string, unknown>): string {
  const partes: string[] = [];
  const riesgo = datos['riesgo'];
  if (typeof riesgo === 'string' && riesgo) partes.push(`Riesgo: ${riesgo}`);
  const prioridad = datos['prioridad'];
  if (typeof prioridad === 'string' && prioridad) partes.push(`Prioridad: ${prioridad}`);
  const region = datos['region'];
  if (typeof region === 'string' && region) partes.push(`Región: ${region}`);
  const fecha = datos['fecha'];
  if (typeof fecha === 'string' && fecha) partes.push(`Fecha: ${fecha.slice(0, 10)}`);
  return partes.join(' · ');
}

/** Extracto del cuerpo parseado (situación actual o resumen). */
function detalleDatos(datos: Record<string, unknown>): string {
  const claves = ['situacionActual', 'resumen', 'accion', 'texto'];
  for (const clave of claves) {
    const valor = datos[clave];
    if (typeof valor === 'string' && valor.trim()) {
      const texto = valor.trim().replace(/\s+/g, ' ');
      return texto.length > 160 ? `${texto.slice(0, 157)}…` : texto;
    }
  }
  return '';
}

function etiquetaOrigen(origen: unknown): string {
  switch (origen) {
    case 'manual':
      return 'Manual';
    case 'cron':
      return 'Cron';
    default:
      return typeof origen === 'string' && origen ? origen : '—';
  }
}

function formatearConfianza(valor: unknown): string {
  if (typeof valor !== 'number' || !Number.isFinite(valor)) return '—';
  return `${Math.round(valor * 100)}%`;
}

/** UUID v4 para la corrida; el servidor lo valida como uuid. */
function nuevoCorridaId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Lee `payloadJson.progreso` de una corrida; `null` si aún no hay progreso. */
function leerProgreso(payload: Record<string, unknown>): ProgresoExtraccion | null {
  const raw = payload['progreso'];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const fase = obj['fase'];
  const actual = obj['actual'];
  const total = obj['total'];
  const mensaje = obj['mensaje'];
  if (
    typeof fase !== 'string' ||
    typeof actual !== 'number' ||
    typeof total !== 'number'
  ) {
    return null;
  }
  return {
    fase: fase as ProgresoExtraccion['fase'],
    actual,
    total,
    mensaje: typeof mensaje === 'string' ? mensaje : '',
  };
}

/**
 * Vista de extractores automáticos (`/entrada/extractores`).
 *
 * Reúne los dos extractores: WhatsApp (configuración del cron, ejecución
 * manual, historial y propuestas) y Normativas (FEN), cuyo runner sigue siendo
 * el script Python. La configuración y las propuestas se revisan en línea, sin
 * modales; las acciones de escritura se reservan a administración o a roles con
 * capacidad de edición según el endpoint.
 */
@Component({
  selector: 'app-extractores-page',
  imports: [
    RouterLink,
    IconoComponent,
    PaginacionComponent,
    RangoFechasComponent,
    TablaComponent,
    CeldaTablaDirectiva,
    ModalPanelComponent,
    AlertaPanelComponent,
    ClimaSocialCrearComponent,
    FuenteBuscadorComponent,
    ExtraccionConfigModalComponent,
    ExtraccionImportarModalComponent,
  ],
  templateUrl: './extractores.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }

    .extractor-tabs {
      align-self: flex-start;
    }

    .extractor-merge-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 14px;
    }

    .extractor-subcard {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 12px;
      border: 1px solid var(--line);
      border-radius: 10px;
      background: var(--canvas);
    }

    .extractor-chips {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }

    .extractor-chip {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 4px 9px;
      border: 1px solid var(--line);
      border-radius: 999px;
      background: var(--paper);
      color: var(--ink-2);
      font-size: 12px;
    }

    .extractor-chip-quitar {
      border: 0;
      background: none;
      color: inherit;
      cursor: pointer;
      font-size: 14px;
      line-height: 1;
      padding: 0 2px;
    }

    .extractor-parser {
      display: flex;
      flex-direction: column;
      gap: 6px;
      padding: 8px 0;
      border-bottom: 1px solid var(--line);
    }

    .extractor-parser:last-child {
      border-bottom: 0;
    }

    @media (max-width: 860px) {
      .extractor-merge-grid {
        grid-template-columns: 1fr;
      }
    }

    .extractor-panel {
      display: flex;
      flex-direction: column;
      gap: 14px;
    }

    .extractor-card {
      display: flex;
      flex-direction: column;
      gap: 14px;
      padding: 16px 18px 18px;
    }

    .extractor-card-head {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      justify-content: space-between;
      gap: 10px 14px;
    }

    .extractor-card-title {
      display: flex;
      align-items: center;
      gap: 8px;
      margin: 0;
      color: var(--ink);
      font: 700 15px var(--font-display);
      letter-spacing: -0.15px;
    }

    .extractor-card-title app-icono {
      color: var(--blue);
    }

    .extractor-card-sub {
      max-width: 760px;
      margin: 5px 0 0;
      color: var(--muted);
      font-size: 12.5px;
      line-height: 1.55;
    }

    .extractor-dato {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
      max-width: 420px;
    }

    /* Límites de columna y ajuste de texto en la tabla de resultados. */
    :host ::ng-deep .extractor-propuestas-tabla .tabla {
      table-layout: auto;
      width: 100%;
    }

    :host ::ng-deep .extractor-propuestas-tabla .tabla thead th,
    :host ::ng-deep .extractor-propuestas-tabla .tabla tbody td {
      border-right: 1px solid var(--line) !important;
      white-space: normal !important;
      overflow-wrap: anywhere !important;
      vertical-align: top !important;
    }

    :host ::ng-deep .extractor-propuestas-tabla .tabla tbody td.celda-principal {
      min-width: 0 !important;
    }

    :host ::ng-deep .extractor-propuestas-tabla .tabla thead th:last-child,
    :host ::ng-deep .extractor-propuestas-tabla .tabla tbody td:last-child {
      border-right: 0 !important;
      white-space: nowrap !important;
    }

    .extractor-dato strong,
    .extractor-dato-meta,
    .extractor-dato-detalle,
    .extractor-dato-aviso {
      min-width: 0;
      overflow-wrap: anywhere;
    }

    .extractor-dato strong {
      font-size: 0.88rem;
      line-height: 1.25;
    }

    .extractor-dato-meta {
      font-size: 0.78rem;
      color: var(--muted);
    }

    .extractor-dato-detalle {
      font-size: 0.78rem;
      color: var(--muted);
      line-height: 1.3;
    }

    .extractor-dato-aviso {
      font-size: 0.78rem;
      color: var(--amber);
      font-weight: 600;
      line-height: 1.3;
    }

    .extractor-card-sub code,
    .extractor-codigo,
    .extractor-grupo-copy code {
      padding: 1px 4px;
      border-radius: 4px;
      background: var(--canvas);
      color: var(--ink-2);
      font:
        500 11px ui-monospace,
        SFMono-Regular,
        Menlo,
        monospace;
      overflow-wrap: anywhere;
    }

    .extractor-badge {
      display: inline-flex;
      align-items: center;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.02em;
      text-transform: uppercase;
      white-space: nowrap;
    }

    .extractor-badge.ok {
      background: var(--green-pale);
      color: var(--green);
    }

    .extractor-badge.bad {
      background: var(--red-pale);
      color: var(--red);
    }

    .extractor-badge.warn {
      background: var(--amber-pale);
      color: var(--amber);
    }

    .extractor-badge.nodata {
      background: var(--canvas);
      color: var(--muted);
    }

    .extractor-datos {
      display: grid;
      grid-template-columns: auto 1fr;
      gap: 4px 10px;
      margin: 0;
      font-size: 12.5px;
    }

    .extractor-datos dt {
      color: var(--muted);
      font-weight: 600;
    }

    .extractor-datos dd {
      margin: 0;
      color: var(--ink-2);
      overflow-wrap: anywhere;
    }

    .extractor-nota {
      display: flex;
      flex-direction: column;
      gap: 4px;
      padding: 10px 12px;
      border: 1px solid var(--line);
      border-left: 3px solid var(--blue);
      border-radius: 0 7px 7px 0;
      background: var(--canvas);
      color: var(--ink-2);
      font-size: 12.5px;
      line-height: 1.5;
    }

    .extractor-nota strong {
      color: var(--ink);
    }

    .extractor-nota p {
      margin: 0;
    }

    .extractor-nota a {
      color: var(--blue);
      font-weight: 600;
    }

    .extractor-nota-warn {
      border-left-color: var(--amber);
      background: var(--amber-pale);
    }

    .extractor-nota-error {
      border-left-color: var(--red);
      background: var(--red-pale);
    }

    .extractor-form {
      display: flex;
      flex-direction: column;
      gap: 14px;
    }

    .extractor-form-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px;
      align-items: end;
    }

    .extractor-check {
      display: inline-flex;
      align-items: flex-start;
      gap: 8px;
      color: var(--ink-2);
      font-size: 12.5px;
      line-height: 1.45;
      cursor: pointer;
    }

    .extractor-check input {
      margin: 2px 0 0;
      accent-color: var(--blue);
    }

    .extractor-fieldset {
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin: 0;
      padding: 0;
      border: 0;
      min-width: 0;
    }

    .extractor-fieldset legend {
      padding: 0;
    }

    .extractor-grupos {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 8px;
      max-height: 240px;
      overflow-y: auto;
      padding: 2px;
    }

    .extractor-grupo {
      padding: 8px 10px;
      border: 1px solid var(--line);
      border-radius: 7px;
      background: var(--paper);
    }

    .extractor-grupo-copy {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
    }

    .extractor-grupo-copy strong {
      color: var(--ink);
      font-size: 12.5px;
      font-weight: 600;
      overflow-wrap: anywhere;
    }

    .extractor-tipos {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }

    .extractor-tipo {
      padding: 6px 10px;
      border: 1px solid var(--line);
      border-radius: 999px;
      background: var(--paper);
    }

    .extractor-categorias {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .extractor-categoria {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .extractor-categoria-fila {
      display: grid;
      grid-template-columns: minmax(170px, 220px) minmax(0, 1fr) auto auto;
      align-items: center;
      gap: 8px;
    }

    .extractor-categoria-fila .extractor-tipo {
      justify-self: start;
    }

    .extractor-palabras {
      width: 100%;
      padding: 6px 10px;
      border: 1px solid var(--line);
      border-radius: 8px;
      background: var(--paper);
      color: var(--ink);
      font: inherit;
      font-size: 0.85rem;
    }

    .extractor-categoria-avanzado {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
      gap: 8px;
      padding: 10px 12px;
      border: 1px solid var(--line);
      border-radius: 10px;
      background: var(--canvas);
    }

    .extractor-avanzado-campo {
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: 0.8rem;
      color: var(--muted);
    }

    .extractor-avanzado-campo input,
    .extractor-avanzado-campo select,
    .extractor-avanzado-campo textarea {
      padding: 6px 8px;
      border: 1px solid var(--line);
      border-radius: 8px;
      background: var(--paper);
      color: var(--ink);
      font: inherit;
      font-size: 0.85rem;
    }

    .extractor-avanzado-json {
      grid-column: 1 / -1;
    }

    .extractor-avanzado-json textarea {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 0.78rem;
      resize: vertical;
    }

    .extractor-acciones {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }

    .extractor-acciones a.button-secondary {
      text-decoration: none;
    }

    .extractor-progreso {
      display: flex;
      flex-direction: column;
      gap: 6px;
      padding: 10px 12px;
      border: 1px solid var(--line);
      border-radius: 10px;
      background: var(--paper);
    }

    .extractor-progreso-head {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      justify-content: space-between;
      gap: 8px;
      font-size: 0.9rem;
    }

    .extractor-progreso-barra {
      height: 8px;
      border-radius: 999px;
      background: var(--line);
      overflow: hidden;
    }

    .extractor-progreso-barra span {
      display: block;
      height: 100%;
      border-radius: inherit;
      background: var(--blue);
      transition: width 0.3s ease;
    }

    .extractor-resultado {
      display: flex;
      flex-direction: column;
      gap: 4px;
      padding: 10px 12px;
      border: 1px solid var(--line);
      border-left: 3px solid var(--green);
      border-radius: 0 7px 7px 0;
      background: var(--green-pale);
      color: var(--ink-2);
      font-size: 12.5px;
      line-height: 1.5;
    }

    .extractor-resultado strong {
      color: var(--ink);
    }

    .extractor-resultado p {
      margin: 0;
    }

    .extractor-errores {
      margin: 4px 0 0;
      padding-left: 18px;
      color: var(--red);
    }

    .extractor-tabla {
      display: flex;
      flex-direction: column;
      gap: 12px;
      padding: 16px 18px 18px;
    }

    .extractor-tabla-head {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      justify-content: space-between;
      gap: 10px 14px;
    }

    .extractor-tabla-head h2 {
      margin: 0;
      color: var(--ink);
      font: 700 14.5px var(--font-display);
      letter-spacing: -0.15px;
    }

    .extractor-tabla-head p {
      max-width: 720px;
      margin: 5px 0 0;
      color: var(--muted);
      font-size: 12.5px;
      line-height: 1.55;
    }

    .extractor-subtitle {
      margin: 0 0 8px;
      color: var(--ink);
      font: 700 12.5px var(--font-sans);
    }

    .extractor-fuentes {
      padding-top: 12px;
      border-top: 1px solid var(--line);
    }

    .extractor-fuentes-lista {
      display: flex;
      flex-direction: column;
      gap: 6px;
      margin: 0;
      padding: 0;
      list-style: none;
      font-size: 12.5px;
    }

    .extractor-fuentes-lista li {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      color: var(--ink-2);
    }

    .extractor-vacio {
      margin: 0;
      color: var(--muted);
      font-size: 12.5px;
      line-height: 1.5;
    }

    .extractor-mini {
      min-height: 28px;
      padding: 0 8px;
      font-size: 12px;
      text-decoration: none;
    }

    .extractor-acciones-fila {
      display: flex;
      flex-wrap: nowrap;
      align-items: center;
      gap: 6px;
    }

    @media (max-width: 860px) {
      .extractor-form-grid,
      .extractor-grupos {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class ExtractoresPage implements OnInit, OnDestroy {
  private readonly ruta = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly servicio = inject(ExtractoresService);
  private readonly extraccionServicio = inject(ExtraccionService);
  private readonly avisos = inject(AvisosService);
  readonly capacidades = inject(CapacidadesService);

  readonly esAdmin = this.capacidades.esAdmin;
  readonly puedeEditar = this.capacidades.puedeEditar;
  readonly puedeExtraer = this.capacidades.puedeExtraer;

  /* ── Extracción de mensajes (correo/WhatsApp) ─────────────────────────── */

  readonly mensajesAbierto = signal(false);
  readonly extraccionConfig = signal<RespuestaConfig | null>(null);
  readonly cargandoExtraccionConfig = signal(false);
  readonly errorExtraccionConfig = signal<string | null>(null);
  readonly keywordsWhatsapp = signal<readonly Keyword[]>([]);
  readonly keywordsCorreo = signal<readonly Keyword[]>([]);
  readonly cargandoKeywords = signal(false);
  readonly errorKeywords = signal<string | null>(null);
  readonly nuevoTerminoWhatsapp = signal('');
  readonly nuevoTerminoCorreo = signal('');
  readonly agregandoWhatsapp = signal(false);
  readonly agregandoCorreo = signal(false);
  readonly eliminandoKeywordId = signal<string | null>(null);
  readonly modalExtraccion = signal<'whatsapp' | 'correo' | 'config' | null>(null);
  private extraccionCargada = false;

  readonly whatsappConfiguradoExtraccion = computed(
    () => this.extraccionConfig()?.whatsapp.configurado ?? false,
  );
  readonly correoConfiguradoExtraccion = computed(
    () => this.extraccionConfig()?.correo.configurado ?? false,
  );
  readonly origenWhatsappExtraccion = computed(() =>
    this.etiquetaOrigenConfig(this.extraccionConfig()?.whatsapp.origen),
  );
  readonly origenCorreoExtraccion = computed(() =>
    this.etiquetaOrigenConfig(this.extraccionConfig()?.correo.origen),
  );
  readonly faltantesWhatsappExtraccion = computed(() => {
    const faltantes = this.extraccionConfig()?.whatsapp.faltantes;
    if (!faltantes) return '—';
    return faltantes.length ? faltantes.join(', ') : 'Ninguno';
  });
  readonly faltantesCorreoExtraccion = computed(() => {
    const faltantes = this.extraccionConfig()?.correo.faltantes;
    if (!faltantes) return '—';
    return faltantes.length ? faltantes.join(', ') : 'Ninguno';
  });
  readonly ambitoModalExtraccion = computed<'whatsapp' | 'correo' | null>(() => {
    const actual = this.modalExtraccion();
    return actual === 'whatsapp' || actual === 'correo' ? actual : null;
  });
  readonly puedeAgregarWhatsapp = computed(
    () =>
      this.terminoValido(this.nuevoTerminoWhatsapp()) && !this.agregandoWhatsapp(),
  );
  readonly puedeAgregarCorreo = computed(
    () => this.terminoValido(this.nuevoTerminoCorreo()) && !this.agregandoCorreo(),
  );

  /* ── Clasificación de mensajes de WhatsApp en fuentes ──────────────────── */

  readonly clasificacionAbierta = signal(false);
  readonly grupoClasificar = signal('');
  readonly mensajesGrupo = signal<readonly MensajeWhatsapp[]>([]);
  readonly cargandoMensajesGrupo = signal(false);
  readonly clasificando = signal(false);
  readonly errorClasificar = signal<string | null>(null);
  readonly resultadoClasificar = signal<RespuestaClasificarWhatsapp | null>(null);
  readonly categoriasRegistrar = signal<readonly CategoriaFuenteWhatsapp[]>([]);
  readonly registrandoFuentes = signal(false);
  readonly categoriasWhatsapp: readonly {
    valor: CategoriaFuenteWhatsapp;
    etiqueta: string;
  }[] = [
    { valor: 'noticias', etiqueta: 'Noticias' },
    { valor: 'enlaces', etiqueta: 'Enlaces' },
    { valor: 'alertas', etiqueta: 'Alertas' },
    { valor: 'convocatorias', etiqueta: 'Convocatorias' },
    { valor: 'otro', etiqueta: 'Otro' },
  ];
  readonly clasificacionesPorId = computed<ReadonlyMap<string, ClasificacionMensaje>>(
    () =>
      new Map(
        (this.resultadoClasificar()?.clasificaciones ?? []).map(
          (item) => [item.id, item] as const,
        ),
      ),
  );
  readonly conteoPorCategoria = computed<Readonly<Record<CategoriaFuenteWhatsapp, number>>>(() => {
    const grupos = this.resultadoClasificar()?.grupos;
    return {
      noticias: grupos?.noticias?.length ?? 0,
      enlaces: grupos?.enlaces?.length ?? 0,
      alertas: grupos?.alertas?.length ?? 0,
      convocatorias: grupos?.convocatorias?.length ?? 0,
      otro: grupos?.otro?.length ?? 0,
    };
  });

  /* ── Normativas: propuesta y ejecución de parsers ──────────────────────── */

  readonly parserUrl = signal('');
  readonly htmlPrueba = signal('');
  readonly proponiendoParsers = signal(false);
  readonly errorParsers = signal<string | null>(null);
  readonly propuestaParsers = signal<PropuestaParsers | null>(null);
  readonly parserEjecutandoId = signal<string | null>(null);
  readonly errorEjecutarParser = signal<string | null>(null);
  readonly resultadoEjecutarParser = signal<ResultadoEjecucionNormativa | null>(null);
  readonly fuenteBuscadorNormativas = signal<FuenteAutorizada | null>(null);

  readonly hoy = hoyIso();
  private readonly desdeDefecto = primerDiaDelMes(this.hoy);
  private readonly hastaDefecto = this.hoy;

  private readonly extractorParam = toSignal(
    this.ruta.queryParamMap.pipe(map((params) => params.get('extractor') ?? '')),
    { initialValue: '' },
  );

  private readonly tipoParam = toSignal(
    this.ruta.queryParamMap.pipe(map((params) => params.get('tipo') ?? '')),
    { initialValue: '' },
  );

  readonly extractor = linkedSignal<ExtractorId>(() =>
    this.extractorParam() === 'normativas' ? 'normativas' : 'whatsapp',
  );

  readonly tiposOpciones = TIPOS_OPCIONES;
  readonly regionesClima = REGIONES_UBIGEO.map((region) => region.nombre);
  readonly formatearFecha = formatearFecha;
  readonly formatearFechaHora = formatearFechaHora;
  readonly resumenDatos = resumenDatos;
  readonly metaDatos = metaDatos;
  readonly detalleDatos = detalleDatos;
  readonly validarPropuesta = validarPropuesta;
  readonly tipoDePropuesta = tipoDePropuesta;

  /* ── Configuración de WhatsApp ─────────────────────────────────────────── */

  readonly config = signal<ConfigAutomatica | null>(null);
  readonly cargandoConfig = signal(true);
  readonly errorConfig = signal<ErrorApi | null>(null);
  readonly sinPermisoConfig = signal(false);

  readonly gruposWaha = signal<readonly GrupoWhatsapp[]>([]);
  readonly cargandoGrupos = signal(true);
  readonly errorGrupos = signal<ErrorApi | null>(null);

  readonly activo = signal(false);
  readonly cadaHoras = signal(24);
  readonly gruposSeleccionados = signal<readonly string[]>([]);
  readonly tiposSeleccionados = signal<readonly TipoExtraccion[]>([]);
  readonly palabrasClave = signal<Record<TipoExtraccion, readonly string[]>>(
    palabrasClaveVacias(),
  );
  readonly emojis = signal<Record<TipoExtraccion, readonly string[]>>(
    palabrasClaveVacias(),
  );
  readonly categorias = signal<CategoriasExtraccion>(CATEGORIAS_POR_DEFECTO);
  readonly avanzado = signal<ReadonlySet<TipoExtraccion>>(new Set());
  readonly tablasDestino = TABLAS_DESTINO;
  readonly desde = signal<string | null>(this.desdeDefecto);
  readonly hasta = signal<string | null>(this.hastaDefecto);

  readonly guardando = signal(false);
  readonly extrayendo = signal(false);
  /** Indica que el formulario se está guardando solo. */
  readonly guardandoAutomatico = signal(false);
  readonly estadoGuardado = signal<
    'inicial' | 'guardando' | 'guardado' | 'error'
  >('inicial');
  private autoguardadoPendiente = false;
  /** Cuenta ediciones locales para no pisar lo escrito durante un guardado. */
  private edicionVersion = 0;
  /** Invalida respuestas viejas cuando un guardado posterior sale antes. */
  private secuenciaGuardado = 0;
  /** Suscripción de la extracción en curso; «Detener extracción» la cancela. */
  private extraccionSub: Subscription | null = null;
  /** Suscripción del polling de progreso de la corrida en curso. */
  private progresoSub: Subscription | null = null;
  /** Corrida que se está ejecutando desde esta pantalla. */
  readonly corridaEnCursoId = signal<string | null>(null);
  /** Último progreso recibido del servidor (`payloadJson.progreso`). */
  readonly progreso = signal<ProgresoExtraccion | null>(null);
  readonly errorExtraccion = signal<string | null>(null);
  readonly resultadoExtraccion = signal<RespuestaSincronizar | null>(null);

  readonly porcentajeProgreso = computed(() => {
    const actual = this.progreso();
    if (!actual || actual.total <= 0) return 0;
    return Math.min(100, Math.round((actual.actual / actual.total) * 100));
  });

  /* ── Corridas y propuestas del extractor activo ────────────────────────── */

  readonly corridas = signal<readonly CorridaEtl[]>([]);
  readonly totalCorridas = signal(0);
  readonly paginaCorridas = signal(1);
  readonly tamanoCorridas = signal(25);
  readonly cargandoCorridas = signal(false);
  readonly errorCorridas = signal<ErrorApi | null>(null);

  readonly propuestas = signal<readonly PropuestaEtl[]>([]);
  readonly totalPropuestas = signal(0);
  readonly paginaPropuestas = signal(1);
  readonly tamanoPropuestas = signal(25);
  readonly cargandoPropuestas = signal(false);
  readonly errorPropuestas = signal<ErrorApi | null>(null);
  readonly propuestaEnCurso = signal<string | null>(null);
  readonly aplicando = signal(false);
  readonly errorPropuestasAccion = signal<string | null>(null);
  readonly resultadoAplicacion = signal<RespuestaAplicar | null>(null);
  /** Propuestas marcadas en la tabla para aplicar/descartar en lote. */
  readonly propuestasSeleccionadas = signal<readonly string[]>([]);
  /** Corrida seleccionada en el historial; filtra las propuestas. */
  readonly corridaSeleccionada = signal<CorridaEtl | null>(null);
  /** Corrida pendiente de confirmar eliminación (confirmación en línea). */
  readonly corridaAEliminar = signal<string | null>(null);
  /** Propuesta abierta en el panel lateral de revisión. */
  readonly propuestaRevisando = signal<PropuestaEtl | null>(null);
  readonly guardandoRevision = signal(false);
  readonly errorRevision = signal<string | null>(null);
  readonly avisoRevision = signal<string | null>(null);

  /** Borrador de alerta derivado de la propuesta en revisión. */
  readonly borradorRevision = computed<BorradorAlertaInicial | null>(() => {
    const propuesta = this.propuestaRevisando();
    if (!propuesta) return null;
    const datos = propuesta.datosJson;
    const texto = (clave: string): string => {
      const valor = datos[clave];
      return typeof valor === 'string' ? valor : '';
    };
    const lista = (clave: string): string[] => {
      const valor = datos[clave];
      return Array.isArray(valor)
        ? valor.filter((item): item is string => typeof item === 'string')
        : [];
    };
    return {
      titulo: texto('titulo'),
      fechaReporte: texto('fechaReporte'),
      riesgo: texto('riesgo'),
      prioridad: texto('prioridad'),
      alcance: texto('alcance'),
      region: regionConocida(texto('region')),
      provincia: texto('provincia'),
      casoCode: texto('casoCode'),
      situacionActual: texto('situacionActual'),
      hechosRecientes: texto('hechosRecientes'),
      descripcionRiesgo: texto('descripcionRiesgo'),
      actoresClave: lista('actoresClave'),
      demandasInmediatas: lista('demandasInmediatas'),
      accionesSugeridas: lista('accionesSugeridas'),
    };
  });

  /** Contenido inicial del reporte de clima social derivado de la propuesta. */
  readonly contenidoRevision = computed<Record<string, unknown> | null>(() => {
    const propuesta = this.propuestaRevisando();
    if (!propuesta) return null;
    const datos = propuesta.datosJson;
    const texto = (clave: string): string => {
      const valor = datos[clave];
      return typeof valor === 'string' ? valor : '';
    };
    return {
      titulo: texto('titulo'),
      fecha: texto('fecha'),
      resumen: texto('resumen'),
      region: regionConocida(texto('region')),
      ambito: texto('ambito'),
      nivelRiesgo: texto('nivelRiesgo').toLowerCase(),
    };
  });

  /** Propuesta en edición y su JSON en texto. */
  readonly propuestaEditando = signal<PropuestaEtl | null>(null);
  readonly datosEditando = signal('');
  readonly guardandoEdicion = signal(false);
  readonly errorEdicion = signal<string | null>(null);

  /* ── Fuentes autorizadas (normativas) ──────────────────────────────────── */

  readonly fuentes = signal<readonly FuenteAutorizada[]>([]);
  readonly cargandoFuentes = signal(false);
  readonly errorFuentes = signal<ErrorApi | null>(null);

  private readonly extractorCargado = signal<ExtractorId | null>(null);
  private fuentesSolicitadas = false;
  private turnoCorridas = 0;
  private turnoPropuestas = 0;

  readonly estadoWhatsapp = computed<EstadoWhatsapp>(() => {
    if (this.sinPermisoConfig()) return 'sin_permiso';
    if (this.cargandoGrupos()) return 'cargando';
    const error = this.errorGrupos();
    if (!error) return 'configurado';
    if (error.estado === 503 || error.codigo === 'EXTRACCION_NO_CONFIGURADA') {
      return 'no_configurado';
    }
    return 'error';
  });

  readonly whatsappConfigurado = computed(() => this.estadoWhatsapp() === 'configurado');

  readonly claseEstadoWhatsapp = computed(() => {
    switch (this.estadoWhatsapp()) {
      case 'configurado':
        return 'ok';
      case 'no_configurado':
      case 'error':
        return 'bad';
      default:
        return 'nodata';
    }
  });

  readonly etiquetaEstadoWhatsapp = computed(() => {
    switch (this.estadoWhatsapp()) {
      case 'configurado':
        return 'Configurado';
      case 'no_configurado':
        return 'No configurado';
      case 'error':
        return 'Error';
      case 'sin_permiso':
        return 'Sin permiso';
      default:
        return 'Cargando…';
    }
  });

  readonly gruposDisponibles = computed<readonly GrupoAutomatico[]>(() => {
    const mapa = new Map<string, GrupoAutomatico>();
    for (const grupo of this.gruposWaha()) {
      mapa.set(grupo.id, { id: grupo.id, nombre: grupo.nombre });
    }
    for (const grupo of this.config()?.grupos ?? []) {
      if (!mapa.has(grupo.id)) mapa.set(grupo.id, grupo);
    }
    return [...mapa.values()];
  });


  readonly ultimaEjecucion = computed(() => this.config()?.ultimaEjecucion ?? null);
  readonly proximaEjecucion = computed(() => this.config()?.proximaEjecucion ?? null);

  readonly textoEstadoGuardado = computed(() => {
    switch (this.estadoGuardado()) {
      case 'guardando':
        return 'Guardando cambios…';
      case 'guardado':
        return 'Cambios guardados automáticamente.';
      case 'error':
        return 'No se pudieron guardar los cambios.';
      default:
        return '';
    }
  });

  readonly puedeGuardar = computed(
    () =>
      this.puedeEditar() &&
      !this.guardando() &&
      !this.cargandoConfig() &&
      this.config() !== null,
  );

  readonly tituloGuardar = computed(() => {
    if (!this.puedeEditar()) return 'Su rol no permite guardar la configuración.';
    if (this.guardando()) return 'Guardando…';
    if (this.cargandoConfig()) return 'Cargando la configuración…';
    if (!this.config()) return 'No se pudo cargar la configuración.';
    return null;
  });

  readonly puedeExtraerAhora = computed(() => {
    if (!this.esAdmin()) return false;
    if (!this.whatsappConfigurado()) return false;
    if (this.extrayendo()) return false;
    return (this.config()?.grupos.length ?? 0) > 0;
  });

  readonly tituloExtraer = computed(() => {
    if (!this.esAdmin()) return 'Sólo administración puede ejecutar la extracción.';
    if (!this.whatsappConfigurado()) return 'El acceso a WhatsApp no está configurado.';
    if (this.extrayendo()) return 'Extrayendo…';
    if ((this.config()?.grupos.length ?? 0) === 0) {
      return 'Guarde la configuración con al menos un grupo antes de extraer.';
    }
    return null;
  });

  readonly resultadoOmitido = computed<SincronizacionOmitida | null>(() => {
    const resultado = this.resultadoExtraccion();
    return resultado && 'omitido' in resultado && resultado.omitido ? resultado : null;
  });

  readonly resultadoResumen = computed<ResumenSincronizacion | null>(() => {
    const resultado = this.resultadoExtraccion();
    return resultado && !('omitido' in resultado && resultado.omitido)
      ? (resultado as ResumenSincronizacion)
      : null;
  });

  readonly etiquetaExtractor = computed(() =>
    this.extractor() === 'whatsapp' ? 'WhatsApp' : 'Normativas (FEN)',
  );

  readonly ultimaCorridaNormativas = computed(() =>
    this.extractor() === 'normativas' ? (this.corridas()[0] ?? null) : null,
  );

  readonly idsSeleccionadas = computed(() => [...this.propuestasSeleccionadas()]);

  readonly puedeAplicar = computed(() => {
    if (!this.puedeEditar() || this.aplicando()) return false;
    const ids = this.idsSeleccionadas();
    if (ids.length === 0) return false;
    return this.propuestas()
      .filter((propuesta) => ids.includes(propuesta.id))
      .every(
        (propuesta) =>
          validarPropuesta(propuesta.tablaDestino, propuesta.datosJson).ok,
      );
  });

  readonly tituloAplicar = computed(() => {
    if (!this.puedeEditar()) return 'Su rol no permite aplicar propuestas.';
    if (this.aplicando()) return 'Aplicando…';
    const ids = this.idsSeleccionadas();
    if (ids.length === 0) {
      return 'Seleccione al menos una propuesta para aplicar.';
    }
    const invalida = this.propuestas().find(
      (propuesta) =>
        ids.includes(propuesta.id) &&
        !validarPropuesta(propuesta.tablaDestino, propuesta.datosJson).ok,
    );
    if (invalida) {
      return (
        validarPropuesta(invalida.tablaDestino, invalida.datosJson).mensaje ??
        'Hay propuestas incompletas.'
      );
    }
    return null;
  });

  readonly columnasCorridas: readonly ColumnaTabla[] = [
    {
      clave: 'inicio',
      titulo: 'Inicio',
      formato: (valor) => formatearFechaHora(valor as string | null),
    },
    {
      clave: 'origen',
      titulo: 'Origen',
      formato: (valor) => etiquetaOrigen(valor),
    },
    { clave: 'estado', titulo: 'Estado' },
    { clave: 'propuestas', titulo: 'Propuestas', alineacion: 'derecha' },
    { clave: 'aceptadas', titulo: 'Aceptadas', alineacion: 'derecha' },
    { clave: 'descartadas', titulo: 'Descartadas', alineacion: 'derecha' },
    { clave: 'acciones', titulo: 'Acciones' },
  ];

  readonly columnasPropuestas: readonly ColumnaTabla[] = [
    {
      clave: 'punto',
      titulo: 'Tipo',
      ancho: '140px',
      formato: (_valor, fila) =>
        etiquetaPuntoPropuesta(fila as unknown as PropuestaEtl),
    },
    {
      clave: 'datos',
      titulo: 'Datos',
      // Ocupa el ancho restante de la tabla; el contenido se ajusta en varias líneas.
      ancho: 'auto',
      formato: (_valor, fila) =>
        resumenDatos((fila as unknown as PropuestaEtl).datosJson),
    },
    { clave: 'estado', titulo: 'Estado', ancho: '110px' },
    { clave: 'acciones', titulo: 'Acciones', ancho: 'fit-content' },
  ];

  constructor() {
    effect(() => {
      const actual = this.extractor();
      if (this.extractorCargado() === actual) return;
      this.extractorCargado.set(actual);
      this.paginaCorridas.set(1);
      this.paginaPropuestas.set(1);
      this.resultadoExtraccion.set(null);
      this.resultadoAplicacion.set(null);
      this.errorExtraccion.set(null);
      this.errorPropuestasAccion.set(null);
      void this.cargarDatosExtractor();
      if (actual === 'normativas' && !this.fuentesSolicitadas) {
        this.fuentesSolicitadas = true;
        void this.cargarFuentes();
      }
    });
  }

  ngOnInit(): void {
    if (this.puedeEditar()) {
      void Promise.all([this.cargarConfig(), this.cargarGrupos()]);
    } else {
      this.sinPermisoConfig.set(true);
      this.cargandoConfig.set(false);
      this.cargandoGrupos.set(false);
    }
  }

  seleccionarExtractor(valor: ExtractorId): void {
    this.extractor.set(valor);
  }

  /* ── Carga ─────────────────────────────────────────────────────────────── */

  async cargarConfig(): Promise<void> {
    this.cargandoConfig.set(true);
    this.errorConfig.set(null);
    try {
      const config = await this.servicio.obtenerConfigAutomatica();
      this.aplicarConfig(config);
    } catch (error) {
      const api = aErrorApi(error);
      this.errorConfig.set(api);
      if (api.estado === 403) {
        this.sinPermisoConfig.set(true);
      } else {
        this.avisos.error(
          'No se pudo cargar la configuración automática',
          api.message,
          api.codigo,
        );
      }
    } finally {
      this.cargandoConfig.set(false);
    }
  }

  async cargarGrupos(): Promise<void> {
    this.cargandoGrupos.set(true);
    this.errorGrupos.set(null);
    try {
      const respuesta = await this.servicio.listarGruposWhatsapp();
      this.gruposWaha.set(respuesta.grupos);
    } catch (error) {
      const api = aErrorApi(error);
      this.errorGrupos.set(api);
      if (api.estado !== 503 && api.codigo !== 'EXTRACCION_NO_CONFIGURADA') {
        this.avisos.error(
          'No se pudieron listar los grupos de WhatsApp',
          api.message,
          api.codigo,
        );
      }
    } finally {
      this.cargandoGrupos.set(false);
    }
  }

  async cargarDatosExtractor(): Promise<void> {
    await Promise.all([this.cargarCorridas(), this.cargarPropuestas()]);
  }

  async cargarCorridas(): Promise<void> {
    const turno = ++this.turnoCorridas;
    const extractor = this.extractor();
    this.cargandoCorridas.set(true);
    this.errorCorridas.set(null);
    try {
      const params = {
        pagina: this.paginaCorridas(),
        tamano: this.tamanoCorridas(),
      };
      const respuesta =
        extractor === 'whatsapp'
          ? await this.servicio.listarCorridasWhatsapp(params)
          : await this.servicio.listarCorridasNormativas(params);
      if (turno !== this.turnoCorridas) return;
      this.corridas.set(respuesta.items);
      this.totalCorridas.set(respuesta.total);
    } catch (error) {
      if (turno !== this.turnoCorridas) return;
      const api = aErrorApi(error);
      this.errorCorridas.set(api);
      this.avisos.error(
        'No se pudo cargar el historial de corridas',
        api.message,
        api.codigo,
      );
    } finally {
      if (turno === this.turnoCorridas) this.cargandoCorridas.set(false);
    }
  }

  async cargarPropuestas(): Promise<void> {
    const turno = ++this.turnoPropuestas;
    const extractor = this.extractor();
    this.cargandoPropuestas.set(true);
    this.errorPropuestas.set(null);
    try {
      const respuesta = await this.servicio.listarPropuestas({
        estado: 'pendiente',
        corridaPunto: extractor,
        corridaId: this.corridaSeleccionada()?.id,
        pagina: this.paginaPropuestas(),
        tamano: this.tamanoPropuestas(),
      });
      if (turno !== this.turnoPropuestas) return;
      this.propuestas.set(respuesta.items);
      this.totalPropuestas.set(respuesta.total);
    } catch (error) {
      if (turno !== this.turnoPropuestas) return;
      const api = aErrorApi(error);
      this.errorPropuestas.set(api);
      this.avisos.error(
        'No se pudieron cargar las propuestas',
        api.message,
        api.codigo,
      );
    } finally {
      if (turno === this.turnoPropuestas) this.cargandoPropuestas.set(false);
    }
  }

  async cargarFuentes(): Promise<void> {
    this.cargandoFuentes.set(true);
    this.errorFuentes.set(null);
    try {
      const respuesta = await this.servicio.listarFuentes('rss');
      this.fuentes.set(respuesta.items);
    } catch (error) {
      this.errorFuentes.set(aErrorApi(error));
    } finally {
      this.cargandoFuentes.set(false);
    }
  }

  private aplicarConfig(config: ConfigAutomatica): void {
    this.config.set(config);
    this.activo.set(config.activo);
    this.cadaHoras.set(config.cadaHoras);
    this.gruposSeleccionados.set(config.grupos.map((grupo) => grupo.id));
    this.tiposSeleccionados.set(
      config.tipos.filter((tipo) => TIPOS_VISIBLES.includes(tipo)),
    );
    const tipoParam = this.tipoParam();
    if (esTipoExtraccion(tipoParam)) {
      this.tiposSeleccionados.set([tipoParam]);
    }
    this.palabrasClave.set({ ...palabrasClaveVacias(), ...config.palabrasClave });
    this.emojis.set({ ...palabrasClaveVacias(), ...config.emojis });
    this.categorias.set({ ...CATEGORIAS_POR_DEFECTO, ...config.categorias });
    this.desde.set(config.desde ?? this.desdeDefecto);
    this.hasta.set(config.hasta ?? this.hastaDefecto);
  }

  /* ── Formulario ────────────────────────────────────────────────────────── */


  estaGrupoSeleccionado(id: string): boolean {
    return this.gruposSeleccionados().includes(id);
  }

  alternarGrupo(id: string, evento: Event): void {
    const marcado = (evento.target as HTMLInputElement).checked;
    this.gruposSeleccionados.update((lista) =>
      marcado
        ? lista.includes(id)
          ? lista
          : [...lista, id]
        : lista.filter((item) => item !== id),
    );
    this.marcarEdicion();
  }

  estaTipoSeleccionado(tipo: TipoExtraccion): boolean {
    return this.tiposSeleccionados().includes(tipo);
  }

  alternarTipo(tipo: TipoExtraccion, evento: Event): void {
    const marcado = (evento.target as HTMLInputElement).checked;
    this.tiposSeleccionados.update((lista) =>
      marcado
        ? lista.includes(tipo)
          ? lista
          : [...lista, tipo]
        : lista.filter((item) => item !== tipo),
    );
    this.marcarEdicion();
  }

  palabrasDeTipo(tipo: TipoExtraccion): string {
    return [
      ...(this.palabrasClave()[tipo] ?? []),
      ...(this.emojis()[tipo] ?? []),
    ].join(', ');
  }

  alCambiarPalabras(tipo: TipoExtraccion, evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    const vistos = new Set<string>();
    const palabras: string[] = [];
    const emojis: string[] = [];
    for (const parte of valor.split(/\r?\n|,/)) {
      const limpia = parte.trim();
      if (!limpia) continue;
      const clave = limpia
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
      if (vistos.has(clave)) continue;
      vistos.add(clave);
      // Un emoji (sin letras ni dígitos) se guarda como marcador AND.
      if (!/[a-z0-9]/.test(clave)) emojis.push(limpia);
      else palabras.push(limpia);
    }
    this.palabrasClave.update((mapa) => ({ ...mapa, [tipo]: palabras }));
    this.emojis.update((mapa) => ({ ...mapa, [tipo]: emojis }));
    this.marcarEdicion();
  }

  /** Marca un cambio local del formulario y programa su autoguardado. */
  private marcarEdicion(): void {
    this.edicionVersion += 1;
    void this.autoguardarConfiguracion();
  }

  /** Cuerpo de PATCH de la configuración; el autoguardado omite `activo` y
   *  `cadaHoras` (no editables en pantalla) para no tocar lo que no cambió. */
  private cuerpoConfigAutomatica(incluirCron: boolean): CuerpoConfigAutomatica {
    const nombres = new Map(
      this.gruposDisponibles().map((grupo) => [grupo.id, grupo.nombre]),
    );
    const grupos = this.gruposSeleccionados().map((id) => ({
      id,
      nombre: nombres.get(id) ?? id,
    }));
    const cuerpo: CuerpoConfigAutomatica = {
      grupos,
      tipos: this.tiposSeleccionados().filter((tipo) => TIPOS_VISIBLES.includes(tipo)),
      palabrasClave: this.palabrasClave(),
      emojis: this.emojis(),
      categorias: this.categorias(),
      desde: this.desde(),
      hasta: this.hasta(),
    };
    if (incluirCron) {
      // El cron está desactivado por ahora: la ejecución es manual.
      cuerpo.activo = false;
      cuerpo.cadaHoras = this.cadaHoras();
    }
    return cuerpo;
  }

  /**
   * Persiste el formulario en cuanto se edita cualquiera de sus campos. Si ya
   * hay un guardado en vuelo (manual o automático), se encola otro con el
   * último estado local.
   */
  private async autoguardarConfiguracion(): Promise<void> {
    if (!this.puedeEditar()) return;
    if (this.cargandoConfig() || this.config() === null) return;
    if (this.guardando() || this.guardandoAutomatico()) {
      this.autoguardadoPendiente = true;
      return;
    }
    const version = this.edicionVersion;
    const secuencia = ++this.secuenciaGuardado;
    this.guardandoAutomatico.set(true);
    this.estadoGuardado.set('guardando');
    try {
      const config = await this.servicio.guardarConfigAutomatica(
        this.cuerpoConfigAutomatica(false),
      );
      if (secuencia === this.secuenciaGuardado) {
        this.config.set(config);
        if (version === this.edicionVersion) {
          this.estadoGuardado.set('guardado');
        }
      }
    } catch (error) {
      const api = aErrorApi(error, 'No se pudieron guardar los cambios.');
      this.errorExtraccion.set(api.message);
      this.estadoGuardado.set('error');
      this.avisos.error(
        'No se pudieron guardar los cambios',
        api.message,
        api.codigo,
      );
    } finally {
      this.guardandoAutomatico.set(false);
      if (this.autoguardadoPendiente) {
        this.autoguardadoPendiente = false;
        void this.autoguardarConfiguracion();
      }
    }
  }

  /** Borra las palabras clave de la categoría y las persiste vacías en BD. */
  async eliminarPalabrasCategoria(tipo: TipoExtraccion): Promise<void> {
    this.palabrasClave.update((mapa) => ({ ...mapa, [tipo]: [] }));
    this.emojis.update((mapa) => ({ ...mapa, [tipo]: [] }));
    await this.guardarConfiguracion();
  }

  nombreCategoria(tipo: TipoExtraccion): string {
    return this.categorias()[tipo]?.nombre ?? tipo;
  }

  tablaDeTipo(tipo: TipoExtraccion): string {
    return this.categorias()[tipo]?.tablaDestino ?? '';
  }

  traduccionDeTipo(tipo: TipoExtraccion): string {
    return JSON.stringify(this.categorias()[tipo]?.traduccion ?? {}, null, 2);
  }

  esAvanzado(tipo: TipoExtraccion): boolean {
    return this.avanzado().has(tipo);
  }

  alternarAvanzado(tipo: TipoExtraccion): void {
    this.avanzado.update((actual) => {
      const siguiente = new Set(actual);
      if (siguiente.has(tipo)) siguiente.delete(tipo);
      else siguiente.add(tipo);
      return siguiente;
    });
  }

  alCambiarNombre(tipo: TipoExtraccion, evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value.trim();
    if (!valor) return;
    this.categorias.update((mapa) => ({
      ...mapa,
      [tipo]: { ...mapa[tipo], nombre: valor },
    }));
    this.marcarEdicion();
  }

  alCambiarTabla(tipo: TipoExtraccion, evento: Event): void {
    const valor = (evento.target as HTMLSelectElement).value;
    this.categorias.update((mapa) => ({
      ...mapa,
      [tipo]: { ...mapa[tipo], tablaDestino: valor },
    }));
    this.marcarEdicion();
  }

  alCambiarTraduccion(tipo: TipoExtraccion, evento: Event): void {
    const valor = (evento.target as HTMLTextAreaElement).value;
    try {
      const parsed = JSON.parse(valor) as unknown;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return;
      const traduccion: Record<string, string> = {};
      for (const [origen, destino] of Object.entries(parsed)) {
        if (typeof destino === 'string' && destino.trim()) {
          traduccion[origen] = destino.trim();
        }
      }
      this.categorias.update((mapa) => ({
        ...mapa,
        [tipo]: { ...mapa[tipo], traduccion },
      }));
      this.marcarEdicion();
    } catch {
      // JSON inválido: se conserva la traducción anterior.
    }
  }



  cambiarRango(rango: RangoFechas): void {
    this.desde.set(rango.desde);
    this.hasta.set(rango.hasta);
    this.marcarEdicion();
  }

  alEnviarConfig(evento: Event): void {
    evento.preventDefault();
    void this.guardarConfiguracion();
  }

  async guardarConfiguracion(): Promise<void> {
    if (!this.puedeGuardar()) return;
    const version = this.edicionVersion;
    const secuencia = ++this.secuenciaGuardado;
    this.guardando.set(true);
    this.errorExtraccion.set(null);
    try {
      const config = await this.servicio.guardarConfigAutomatica(
        this.cuerpoConfigAutomatica(true),
      );
      if (secuencia === this.secuenciaGuardado) {
        this.config.set(config);
        // Si hubo ediciones mientras el PATCH estaba en vuelo, se conservan
        // las señales locales y el autoguardado encolado las envía después.
        if (version === this.edicionVersion) {
          this.aplicarConfig(config);
          this.estadoGuardado.set('inicial');
        }
      }
      this.avisos.exito(
        'Configuración guardada',
        'La extracción automática de WhatsApp se actualizó.',
      );
    } catch (error) {
      const api = aErrorApi(error);
      this.errorExtraccion.set(api.message);
      this.avisos.error(
        'No se pudo guardar la configuración',
        api.message,
        api.codigo,
      );
    } finally {
      this.guardando.set(false);
      if (this.autoguardadoPendiente) {
        this.autoguardadoPendiente = false;
        void this.autoguardarConfiguracion();
      }
    }
  }

  extraerAhora(): void {
    if (!this.puedeExtraerAhora()) return;
    const corridaId = nuevoCorridaId();
    this.extrayendo.set(true);
    this.errorExtraccion.set(null);
    this.resultadoExtraccion.set(null);
    this.progreso.set(null);
    this.corridaEnCursoId.set(corridaId);
    this.iniciarPollingProgreso(corridaId);
    this.extraccionSub = this.servicio.sincronizarWhatsapp$(corridaId).subscribe({
      next: (resultado) => {
        this.resultadoExtraccion.set(resultado);
        if ('omitido' in resultado && resultado.omitido) {
          this.avisos.info('Extracción omitida', resultado.motivo);
        } else {
          const resumen = resultado as ResumenSincronizacion;
          this.avisos.exito(
            'Extracción completada',
            `${resumen.propuestas} propuestas · ${resumen.duplicados} duplicados · ${resumen.errores.length} error(es).`,
          );
        }
        void Promise.all([
          this.cargarConfig(),
          this.cargarCorridas(),
          this.cargarPropuestas(),
        ]).finally(() => {
          this.finalizarExtraccion();
        });
      },
      error: (error: unknown) => {
        const api = aErrorApi(error);
        this.errorExtraccion.set(api.message);
        this.avisos.error(
          'No se pudo ejecutar la extracción',
          api.message,
          api.codigo,
        );
        this.finalizarExtraccion();
      },
    });
  }

  /**
   * Cancela la corrida en el servidor y deja de esperar la respuesta. El
   * servidor consulta el estado entre grupos y lotes y se detiene solo.
   */
  detenerExtraccion(): void {
    if (!this.extrayendo()) return;
    const corridaId = this.corridaEnCursoId();
    this.extraccionSub?.unsubscribe();
    this.extraccionSub = null;
    this.finalizarExtraccion();
    if (corridaId) {
      void this.servicio.cancelarCorrida(corridaId).catch(() => {
        // La cancelación es best-effort: la corrida puede haber terminado ya.
      });
    }
    this.avisos.info(
      'Extracción detenida',
      'Se solicitó cancelar la corrida en el servidor.',
    );
  }

  private iniciarPollingProgreso(corridaId: string): void {
    this.detenerPollingProgreso();
    this.progresoSub = timer(0, 1000).subscribe(() => {
      void this.servicio
        .obtenerCorrida(corridaId)
        .then(({ corrida }) => {
          if (this.corridaEnCursoId() !== corridaId) return;
          const progreso = leerProgreso(corrida.payloadJson);
          if (progreso) this.progreso.set(progreso);
        })
        .catch(() => {
          // El polling es best-effort: no debe interrumpir la extracción.
        });
    });
  }

  private detenerPollingProgreso(): void {
    this.progresoSub?.unsubscribe();
    this.progresoSub = null;
  }

  private finalizarExtraccion(): void {
    this.detenerPollingProgreso();
    this.extrayendo.set(false);
    this.corridaEnCursoId.set(null);
    this.progreso.set(null);
    this.extraccionSub = null;
  }

  ngOnDestroy(): void {
    this.extraccionSub?.unsubscribe();
    this.extraccionSub = null;
    this.detenerPollingProgreso();
  }

  /* ── Paginación ────────────────────────────────────────────────────────── */

  cambiarPaginaCorridas(pagina: number): void {
    this.paginaCorridas.set(pagina);
    void this.cargarCorridas();
  }

  cambiarTamanoCorridas(tamano: number): void {
    this.tamanoCorridas.set(tamano);
    this.paginaCorridas.set(1);
    void this.cargarCorridas();
  }

  cambiarPaginaPropuestas(pagina: number): void {
    this.paginaPropuestas.set(pagina);
    void this.cargarPropuestas();
  }

  cambiarTamanoPropuestas(tamano: number): void {
    this.tamanoPropuestas.set(tamano);
    this.paginaPropuestas.set(1);
    void this.cargarPropuestas();
  }

  /* ── Propuestas ────────────────────────────────────────────────────────── */

  validacionDeFila(fila: FilaTabla): ValidacionPropuesta {
    const propuesta = fila as unknown as PropuestaEtl;
    return validarPropuesta(propuesta.tablaDestino, propuesta.datosJson);
  }

  async copiarTextoPropuesta(fila: FilaTabla): Promise<void> {
    const propuesta = fila as unknown as PropuestaEtl;
    const datos = propuesta.datosJson;
    const texto =
      (typeof datos['texto'] === 'string' && datos['texto']) ||
      (typeof datos['situacionActual'] === 'string' && datos['situacionActual']) ||
      (typeof datos['resumen'] === 'string' && datos['resumen']) ||
      '';
    if (!texto) {
      this.avisos.info('Sin texto', 'La propuesta no tiene texto para copiar.');
      return;
    }
    const ok = await copiarAlPortapapeles(texto);
    if (ok) {
      this.avisos.exito('Texto copiado', 'El texto de la propuesta se copió al portapapeles.');
    } else {
      this.avisos.error('No se pudo copiar', 'Seleccione el texto y use Ctrl + C.');
    }
  }

  tituloAplicarFila(fila: FilaTabla): string | null {
    if (!this.puedeEditar()) return 'Su rol no permite aplicar propuestas.';
    const validacion = this.validacionDeFila(fila);
    return validacion.ok ? null : validacion.mensaje;
  }

  async aplicarPropuesta(fila: FilaTabla): Promise<void> {
    if (!this.puedeEditar()) return;
    const propuesta = fila as unknown as PropuestaEtl;
    if (this.propuestaEnCurso()) return;
    const validacion = validarPropuesta(propuesta.tablaDestino, propuesta.datosJson);
    if (!validacion.ok) {
      this.errorPropuestasAccion.set(validacion.mensaje);
      return;
    }
    this.propuestaEnCurso.set(propuesta.id);
    this.errorPropuestasAccion.set(null);
    this.resultadoAplicacion.set(null);
    try {
      const resultado = await this.servicio.aplicarPropuestas({
        ids: [propuesta.id],
      });
      this.resultadoAplicacion.set(resultado);
      if (resultado.errores > 0) {
        this.avisos.error(
          'Aplicación con errores',
          resultado.resultados[0]?.resultado ?? 'No se pudo aplicar la propuesta.',
        );
      } else {
        this.avisos.exito(
          'Propuesta aplicada',
          resultado.resultados[0]?.resultado ?? 'Propuesta aplicada.',
        );
      }
      await Promise.all([this.cargarPropuestas(), this.cargarCorridas()]);
    } catch (error) {
      const api = aErrorApi(error);
      this.errorPropuestasAccion.set(api.message);
      this.avisos.error(
        'No se pudo aplicar la propuesta',
        api.message,
        api.codigo,
      );
    } finally {
      this.propuestaEnCurso.set(null);
    }
  }

  async descartarPropuesta(fila: FilaTabla): Promise<void> {
    await this.cambiarEstadoPropuesta(fila, 'descartada');
  }

  private async cambiarEstadoPropuesta(
    fila: FilaTabla,
    estado: 'aceptada' | 'descartada',
  ): Promise<void> {
    if (!this.puedeEditar()) return;
    const propuesta = fila as unknown as PropuestaEtl;
    if (this.propuestaEnCurso()) return;
    this.propuestaEnCurso.set(propuesta.id);
    this.errorPropuestasAccion.set(null);
    try {
      const { propuesta: actualizada } = await this.servicio.actualizarPropuesta(
        propuesta.id,
        { estado },
      );
      if (estado === 'descartada') {
        this.propuestas.update((lista) =>
          lista.filter((item) => item.id !== propuesta.id),
        );
        this.totalPropuestas.update((total) => Math.max(0, total - 1));
      } else {
        this.propuestas.update((lista) =>
          lista.map((item) => (item.id === propuesta.id ? actualizada : item)),
        );
      }
      this.avisos.exito(
        estado === 'aceptada' ? 'Propuesta aceptada' : 'Propuesta descartada',
        estado === 'aceptada'
          ? 'La propuesta quedó lista para aplicar.'
          : 'La propuesta se descartó.',
      );
      void this.cargarCorridas();
    } catch (error) {
      const api = aErrorApi(error);
      this.errorPropuestasAccion.set(api.message);
      this.avisos.error(
        'No se pudo actualizar la propuesta',
        api.message,
        api.codigo,
      );
    } finally {
      this.propuestaEnCurso.set(null);
    }
  }

  async aplicarSeleccionadas(): Promise<void> {
    if (!this.puedeAplicar()) return;
    const ids = this.idsSeleccionadas();
    this.aplicando.set(true);
    this.errorPropuestasAccion.set(null);
    this.resultadoAplicacion.set(null);
    try {
      const resultado = await this.servicio.aplicarPropuestas({ ids });
      this.resultadoAplicacion.set(resultado);
      this.propuestasSeleccionadas.set([]);
      if (resultado.errores > 0) {
        this.avisos.error(
          'Aplicación con errores',
          `${resultado.aplicadas} aplicada(s) y ${resultado.errores} con error.`,
        );
      } else {
        this.avisos.exito(
          'Propuestas aplicadas',
          `${resultado.aplicadas} propuesta(s) aplicada(s).`,
        );
      }
      await Promise.all([this.cargarPropuestas(), this.cargarCorridas()]);
    } catch (error) {
      const api = aErrorApi(error);
      this.errorPropuestasAccion.set(api.message);
      this.avisos.error(
        'No se pudieron aplicar las propuestas',
        api.message,
        api.codigo,
      );
    } finally {
      this.aplicando.set(false);
    }
  }

  async descartarSeleccionadas(): Promise<void> {
    const ids = this.idsSeleccionadas();
    if (!this.puedeEditar() || ids.length === 0) return;
    this.errorPropuestasAccion.set(null);
    try {
      for (const id of ids) {
        await this.servicio.actualizarPropuesta(id, { estado: 'descartada' });
      }
      this.propuestasSeleccionadas.set([]);
      this.avisos.exito(
        'Propuestas descartadas',
        `${ids.length} propuesta(s) descartada(s).`,
      );
      await Promise.all([this.cargarPropuestas(), this.cargarCorridas()]);
    } catch (error) {
      const api = aErrorApi(error);
      this.errorPropuestasAccion.set(api.message);
      this.avisos.error(
        'No se pudieron descartar las propuestas',
        api.message,
        api.codigo,
      );
    }
  }


  seleccionarCorrida(evento: ClicFila): void {
    const corrida = evento.fila as unknown as CorridaEtl;
    this.corridaSeleccionada.set(corrida);
    this.paginaPropuestas.set(1);
    this.propuestasSeleccionadas.set([]);
    void this.cargarPropuestas();
  }

  limpiarCorridaSeleccionada(): void {
    this.corridaSeleccionada.set(null);
    this.paginaPropuestas.set(1);
    this.propuestasSeleccionadas.set([]);
    void this.cargarPropuestas();
  }

  pedirEliminarCorrida(fila: FilaTabla): void {
    this.corridaAEliminar.set(this.idDeFila(fila));
  }

  cancelarEliminarCorrida(): void {
    this.corridaAEliminar.set(null);
  }

  async confirmarEliminarCorrida(fila: FilaTabla): Promise<void> {
    if (!this.puedeEditar()) return;
    const id = this.idDeFila(fila);
    this.corridaAEliminar.set(null);
    try {
      await this.servicio.eliminarCorrida(id);
      if (this.corridaSeleccionada()?.id === id) this.corridaSeleccionada.set(null);
      this.avisos.exito('Corrida eliminada', 'La corrida y sus propuestas se eliminaron.');
      await Promise.all([this.cargarCorridas(), this.cargarPropuestas()]);
    } catch (error) {
      const api = aErrorApi(error);
      this.errorCorridas.set(api);
      this.avisos.error(
        'No se pudo eliminar la corrida',
        api.message,
        api.codigo,
      );
    }
  }

  abrirEdicionPropuesta(fila: FilaTabla): void {
    if (!this.puedeEditar()) return;
    const propuesta = fila as unknown as PropuestaEtl;
    this.propuestaEditando.set(propuesta);
    this.datosEditando.set(JSON.stringify(propuesta.datosJson, null, 2));
    this.errorEdicion.set(null);
  }

  cerrarEdicionPropuesta(): void {
    if (this.guardandoEdicion()) return;
    this.propuestaEditando.set(null);
    this.errorEdicion.set(null);
  }

  alEditarDatos(evento: Event): void {
    this.datosEditando.set((evento.target as HTMLTextAreaElement).value);
  }

  async guardarEdicionPropuesta(): Promise<void> {
    const propuesta = this.propuestaEditando();
    if (!propuesta || this.guardandoEdicion()) return;
    let datos: Record<string, unknown>;
    try {
      const parsed: unknown = JSON.parse(this.datosEditando());
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        this.errorEdicion.set('Los datos deben ser un objeto JSON.');
        return;
      }
      datos = parsed as Record<string, unknown>;
    } catch {
      this.errorEdicion.set('El JSON no es válido.');
      return;
    }
    this.guardandoEdicion.set(true);
    this.errorEdicion.set(null);
    try {
      await this.servicio.actualizarPropuesta(propuesta.id, { datosJson: datos });
      this.propuestaEditando.set(null);
      this.avisos.exito('Propuesta actualizada', 'Los datos de la propuesta se guardaron.');
      await this.cargarPropuestas();
    } catch (error) {
      const api = aErrorApi(error);
      this.errorEdicion.set(api.message);
    } finally {
      this.guardandoEdicion.set(false);
    }
  }

  /* ── Ayudas de plantilla ───────────────────────────────────────────────── */

  rutaRevisar(fila: FilaTabla): string {
    return rutaRevisarPropuesta(fila as unknown as PropuestaEtl);
  }

  queryParamsRevisar(fila: FilaTabla): Record<string, string> {
    return queryParamsRevisarPropuesta(fila as unknown as PropuestaEtl);
  }

  /**
   * Abre la propuesta en el panel lateral (drawer) sin cambiar la vista de
   * fondo. Alertas y clima social usan su panel; el resto navega a su vista.
   */
  revisarPropuesta(fila: FilaTabla): void {
    const propuesta = fila as unknown as PropuestaEtl;
    const tipo = tipoDePropuesta(propuesta);
    if (tipo === 'alertas_tempranas' || tipo === 'climas_sociales') {
      this.errorRevision.set(null);
      this.avisoRevision.set(null);
      this.propuestaRevisando.set(propuesta);
      return;
    }
    void this.router.navigate([rutaRevisarPropuesta(propuesta)], {
      queryParams: queryParamsRevisarPropuesta(propuesta),
    });
  }

  cerrarRevision(): void {
    this.propuestaRevisando.set(null);
    this.errorRevision.set(null);
    this.avisoRevision.set(null);
  }

  async registrarAlertaDesdePropuesta(cuerpo: AltaAlerta): Promise<void> {
    if (this.guardandoRevision()) return;
    this.guardandoRevision.set(true);
    this.errorRevision.set(null);
    this.avisoRevision.set(null);
    try {
      await this.servicio.registrarAlerta(cuerpo);
      this.cerrarRevision();
      this.avisos.exito('Alerta registrada', 'La alerta se creó desde la propuesta.');
      await Promise.all([this.cargarPropuestas(), this.cargarCorridas()]);
    } catch (error) {
      const api = aErrorApi(error);
      this.errorRevision.set(api.message);
      this.avisos.error('No se pudo registrar la alerta', api.message, api.codigo);
    } finally {
      this.guardandoRevision.set(false);
    }
  }

  idDeFila(fila: FilaTabla): string {
    return String(fila['id'] ?? '');
  }

  estadoDeFila(fila: FilaTabla): string {
    return String(fila['estado'] ?? '');
  }

  claseEstadoCorrida(valor: unknown): string {
    switch (valor) {
      case 'completada':
        return 'ok';
      case 'fallida':
        return 'bad';
      case 'en_curso':
        return 'warn';
      default:
        return 'nodata';
    }
  }

  etiquetaEstadoCorrida(valor: unknown): string {
    switch (valor) {
      case 'completada':
        return 'Completada';
      case 'fallida':
        return 'Fallida';
      case 'en_curso':
        return 'En curso';
      case 'cancelada':
        return 'Cancelada';
      default:
        return 'Sin dato';
    }
  }

  claseEstadoPropuesta(valor: unknown): string {
    switch (valor) {
      case 'aceptada':
      case 'aplicada':
        return 'ok';
      case 'pendiente':
        return 'warn';
      case 'error':
        return 'bad';
      default:
        return 'nodata';
    }
  }

  etiquetaEstadoPropuesta(valor: unknown): string {
    switch (valor) {
      case 'pendiente':
        return 'Pendiente';
      case 'aceptada':
        return 'Aceptada';
      case 'aplicada':
        return 'Aplicada';
      case 'descartada':
        return 'Descartada';
      case 'error':
        return 'Error';
      default:
        return 'Sin dato';
    }
  }

  /* ── Extracción de mensajes (correo/WhatsApp) y PDFs ───────────────────── */

  private etiquetaOrigenConfig(origen: unknown): string {
    switch (origen) {
      case 'bd':
        return 'BD';
      case 'entorno':
        return 'Entorno';
      case 'mixto':
        return 'Mixto';
      case 'ninguno':
        return 'Ninguno';
      default:
        return 'Sin dato';
    }
  }

  private terminoValido(valor: string): boolean {
    const termino = valor.trim();
    return (
      termino.length > 0 && termino.length <= 80 && normalizarTermino(termino).length > 0
    );
  }

  alternarMensajes(): void {
    this.mensajesAbierto.update((valor) => !valor);
    if (this.mensajesAbierto() && !this.extraccionCargada && this.puedeExtraer()) {
      this.extraccionCargada = true;
      void this.cargarExtraccion();
    }
  }

  async cargarExtraccion(): Promise<void> {
    await Promise.all([this.cargarConfigExtraccion(), this.cargarKeywordsExtraccion()]);
  }

  async cargarConfigExtraccion(): Promise<void> {
    this.cargandoExtraccionConfig.set(true);
    this.errorExtraccionConfig.set(null);
    try {
      this.extraccionConfig.set(await this.extraccionServicio.obtenerConfig());
    } catch (error) {
      const api = aErrorApi(error, 'No se pudo cargar la configuración de extracción.');
      this.errorExtraccionConfig.set(api.message);
    } finally {
      this.cargandoExtraccionConfig.set(false);
    }
  }

  async cargarKeywordsExtraccion(): Promise<void> {
    this.cargandoKeywords.set(true);
    this.errorKeywords.set(null);
    try {
      const respuesta = await this.extraccionServicio.listarKeywords();
      this.keywordsWhatsapp.set(
        respuesta.keywords.filter((keyword) => keyword.ambito === 'whatsapp'),
      );
      this.keywordsCorreo.set(
        respuesta.keywords.filter((keyword) => keyword.ambito === 'correo'),
      );
    } catch (error) {
      const api = aErrorApi(error, 'No se pudieron cargar las keywords.');
      this.errorKeywords.set(api.message);
    } finally {
      this.cargandoKeywords.set(false);
    }
  }

  abrirImportarExtraccion(ambito: AmbitoExtraccion): void {
    this.modalExtraccion.set(ambito);
  }

  abrirConfigExtraccion(): void {
    this.modalExtraccion.set('config');
  }

  cerrarModalExtraccion(): void {
    const actual = this.modalExtraccion();
    this.modalExtraccion.set(null);
    if (actual === 'whatsapp' || actual === 'correo') void this.cargarKeywordsExtraccion();
  }

  alGuardarConfigExtraccion(config: RespuestaConfig): void {
    this.extraccionConfig.set(config);
  }

  alPedirConfigDesdeImportar(): void {
    this.modalExtraccion.set('config');
  }

  alEscribirTerminoExtraccion(ambito: AmbitoExtraccion, evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    if (ambito === 'whatsapp') this.nuevoTerminoWhatsapp.set(valor);
    else this.nuevoTerminoCorreo.set(valor);
  }

  alEnviarKeywordExtraccion(ambito: AmbitoExtraccion, evento: Event): void {
    evento.preventDefault();
    void this.agregarKeywordExtraccion(ambito);
  }

  async agregarKeywordExtraccion(ambito: AmbitoExtraccion): Promise<void> {
    const termino = (
      ambito === 'whatsapp' ? this.nuevoTerminoWhatsapp() : this.nuevoTerminoCorreo()
    ).trim();
    if (!termino) return;
    if (termino.length > 80) {
      this.avisos.error('Término demasiado largo', 'El término debe tener entre 1 y 80 caracteres.');
      return;
    }
    if (!normalizarTermino(termino)) {
      this.avisos.error('Término inválido', 'El término debe contener al menos una letra o número.');
      return;
    }
    if (ambito === 'whatsapp') this.agregandoWhatsapp.set(true);
    else this.agregandoCorreo.set(true);
    try {
      const { keyword } = await this.extraccionServicio.agregarKeyword(ambito, termino);
      if (ambito === 'whatsapp') {
        this.keywordsWhatsapp.update((lista) => [...lista, keyword]);
        this.nuevoTerminoWhatsapp.set('');
      } else {
        this.keywordsCorreo.update((lista) => [...lista, keyword]);
        this.nuevoTerminoCorreo.set('');
      }
    } catch (error) {
      const api = aErrorApi(error, 'No se pudo agregar la keyword.');
      this.avisos.error('No se pudo agregar la keyword', api.message, api.codigo);
    } finally {
      if (ambito === 'whatsapp') this.agregandoWhatsapp.set(false);
      else this.agregandoCorreo.set(false);
    }
  }

  async eliminarKeywordExtraccion(ambito: AmbitoExtraccion, keyword: Keyword): Promise<void> {
    if (this.eliminandoKeywordId()) return;
    this.eliminandoKeywordId.set(keyword.id);
    try {
      await this.extraccionServicio.eliminarKeyword(keyword.id);
      if (ambito === 'whatsapp') {
        this.keywordsWhatsapp.update((lista) => lista.filter((item) => item.id !== keyword.id));
      } else {
        this.keywordsCorreo.update((lista) => lista.filter((item) => item.id !== keyword.id));
      }
    } catch (error) {
      const api = aErrorApi(error, 'No se pudo eliminar la keyword.');
      this.avisos.error('No se pudo eliminar la keyword', api.message, api.codigo);
    } finally {
      this.eliminandoKeywordId.set(null);
    }
  }

  /* ── Clasificación de mensajes de WhatsApp ─────────────────────────────── */

  alternarClasificacion(): void {
    this.clasificacionAbierta.update((valor) => !valor);
  }

  alCambiarGrupoClasificar(evento: Event): void {
    this.grupoClasificar.set((evento.target as HTMLSelectElement).value);
    this.resultadoClasificar.set(null);
    this.mensajesGrupo.set([]);
  }

  async cargarMensajesGrupo(): Promise<void> {
    const grupoId = this.grupoClasificar();
    if (!grupoId) return;
    this.cargandoMensajesGrupo.set(true);
    this.errorClasificar.set(null);
    try {
      const respuesta = await this.extraccionServicio.listarMensajesWhatsapp({
        grupoId,
        limite: 100,
        orden: 'desc',
      });
      this.mensajesGrupo.set(respuesta.mensajes);
      this.resultadoClasificar.set(null);
    } catch (error) {
      const api = aErrorApi(error, 'No se pudieron cargar los mensajes del grupo.');
      this.errorClasificar.set(api.message);
    } finally {
      this.cargandoMensajesGrupo.set(false);
    }
  }

  async clasificarGrupo(): Promise<void> {
    const mensajes = this.mensajesGrupo();
    if (mensajes.length === 0 || this.clasificando()) return;
    this.clasificando.set(true);
    this.errorClasificar.set(null);
    try {
      const grupo = this.gruposDisponibles().find((g) => g.id === this.grupoClasificar());
      const resultado = await this.extraccionServicio.clasificarMensajesWhatsapp({
        grupo: { id: this.grupoClasificar(), nombre: grupo?.nombre ?? 'WhatsApp' },
        mensajes: mensajes.map((mensaje) => ({
          id: mensaje.id,
          fecha: mensaje.fecha,
          autor: mensaje.autor,
          texto: mensaje.texto,
        })),
      });
      this.resultadoClasificar.set(resultado);
      this.categoriasRegistrar.set([]);
    } catch (error) {
      const api = aErrorApi(error, 'No se pudieron clasificar los mensajes.');
      this.errorClasificar.set(api.message);
    } finally {
      this.clasificando.set(false);
    }
  }

  estaCategoriaSeleccionada(categoria: CategoriaFuenteWhatsapp): boolean {
    return this.categoriasRegistrar().includes(categoria);
  }

  alternarCategoriaRegistrar(categoria: CategoriaFuenteWhatsapp, evento: Event): void {
    const marcado = (evento.target as HTMLInputElement).checked;
    this.categoriasRegistrar.update((lista) =>
      marcado
        ? lista.includes(categoria)
          ? lista
          : [...lista, categoria]
        : lista.filter((item) => item !== categoria),
    );
  }

  async registrarCategoriasWhatsapp(): Promise<void> {
    const categorias = this.categoriasRegistrar();
    const mensajes = this.mensajesGrupo();
    if (categorias.length === 0 || mensajes.length === 0 || this.registrandoFuentes()) return;
    this.registrandoFuentes.set(true);
    this.errorClasificar.set(null);
    try {
      const grupo = this.gruposDisponibles().find((g) => g.id === this.grupoClasificar());
      const resultado = await this.extraccionServicio.clasificarMensajesWhatsapp({
        grupo: { id: this.grupoClasificar(), nombre: grupo?.nombre ?? 'WhatsApp' },
        mensajes: mensajes.map((mensaje) => ({
          id: mensaje.id,
          fecha: mensaje.fecha,
          autor: mensaje.autor,
          texto: mensaje.texto,
        })),
        registrarCategorias: categorias,
      });
      this.resultadoClasificar.set(resultado);
      this.categoriasRegistrar.set([]);
      const registradas = resultado.fuentesRegistradas.length;
      const existentes = resultado.fuentesExistentes.length;
      this.avisos.exito(
        'Fuentes de WhatsApp registradas',
        `${registradas} fuente(s) nueva(s)${existentes ? `, ${existentes} ya existente(s)` : ''}.`,
      );
    } catch (error) {
      const api = aErrorApi(error, 'No se pudieron registrar las fuentes de WhatsApp.');
      this.errorClasificar.set(api.message);
    } finally {
      this.registrandoFuentes.set(false);
    }
  }

  /* ── Normativas: propuesta y ejecución de parsers ──────────────────────── */

  alEscribirParserUrl(evento: Event): void {
    this.parserUrl.set((evento.target as HTMLInputElement).value);
  }

  alEscribirHtmlPrueba(evento: Event): void {
    this.htmlPrueba.set((evento.target as HTMLTextAreaElement).value);
  }

  alElegirFuenteNormativa(opcion: FuenteBuscadorOpcion): void {
    const fuente = this.fuentes().find((item) => item.id === opcion.id) ?? null;
    this.fuenteBuscadorNormativas.set(fuente);
    if (/^https?:\/\//i.test(opcion.origen)) {
      this.parserUrl.set(opcion.origen);
    }
  }

  alQuitarFuenteNormativa(): void {
    this.fuenteBuscadorNormativas.set(null);
  }

  porcentajeConfianza(valor: number): string {
    return `${Math.round(valor * 100)}%`;
  }

  recortarTexto(valor: string | null | undefined, maximo: number): string {
    const texto = (valor ?? '').trim();
    return texto.length > maximo ? `${texto.slice(0, maximo)}…` : texto;
  }

  async proponerParsers(): Promise<void> {
    const url = this.parserUrl().trim();
    if (!url) {
      this.errorParsers.set('Indique la URL de la fuente para proponer parsers.');
      return;
    }
    if (this.proponiendoParsers()) return;
    this.proponiendoParsers.set(true);
    this.errorParsers.set(null);
    try {
      const { propuesta } = await this.extraccionServicio.proponerParsersNormativas(url, true);
      this.propuestaParsers.set(propuesta);
    } catch (error) {
      const api = aErrorApi(error, 'No se pudieron proponer los parsers.');
      this.errorParsers.set(api.message);
    } finally {
      this.proponiendoParsers.set(false);
    }
  }

  async ejecutarParser(parser: ParserNormativa): Promise<void> {
    if (!this.esAdmin()) {
      this.avisos.error('Sin permiso', 'Sólo administración puede ejecutar los parsers.');
      return;
    }
    if (this.parserEjecutandoId()) return;
    this.parserEjecutandoId.set(parser.id);
    this.errorEjecutarParser.set(null);
    try {
      const resultado = await this.extraccionServicio.ejecutarParserNormativas({
        fuenteId: this.fuenteBuscadorNormativas()?.id ?? null,
        url: parser.url || this.parserUrl().trim(),
        parser: { id: parser.id, estrategia: parser.estrategia },
        html: this.htmlPrueba().trim() || undefined,
      });
      this.resultadoEjecutarParser.set(resultado);
      this.avisos.exito('Parser ejecutado', resultado.resultado.mensaje);
      void this.cargarDatosExtractor();
      void this.cargarFuentes();
    } catch (error) {
      const api = aErrorApi(error, 'No se pudo ejecutar el parser.');
      this.errorEjecutarParser.set(api.message);
    } finally {
      this.parserEjecutandoId.set(null);
    }
  }

  async registrarParserComoFuente(parser: ParserNormativa): Promise<void> {
    if (!this.esAdmin()) {
      this.avisos.error('Sin permiso', 'Sólo administración puede registrar fuentes.');
      return;
    }
    const url = (parser.url || this.parserUrl().trim()).trim();
    if (!url) {
      this.errorEjecutarParser.set('Indique la URL de la fuente.');
      return;
    }
    try {
      const { fuente } = await this.servicio.crearFuente({
        origen: url,
        tipo: 'repositorio',
        formatos: parser.estrategia === 'pdf' ? ['pdf'] : ['html', 'pdf'],
        estado: 'activa',
      });
      this.fuentes.update((lista) => [...lista, fuente]);
      this.avisos.exito('Fuente registrada', `${fuente.origen} · ${parser.nombre}`);
    } catch (error) {
      const api = aErrorApi(error, 'No se pudo registrar la fuente.');
      this.errorEjecutarParser.set(api.message);
    }
  }
}
