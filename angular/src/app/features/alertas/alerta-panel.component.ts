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
  viewChild,
} from '@angular/core';

import { firstValueFrom } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { Router, RouterLink } from '@angular/router';

import { urlApi } from '../../core/config/entorno';
import { normalizarColeccion, urlConParametros } from '../../core/http/coleccion';
import { consulta } from '../../core/http/consulta';
import { aErrorApi, type ErrorApi } from '../../core/http/errores';
import {
  booleano,
  esRegistro,
  formatearFechaCorta,
  lista,
  numero,
  texto,
} from '../../dominio/mapeo';
import type { Riesgo } from '../../dominio/modelos';
import { AdjuntosPanelComponent } from '../../shared/ui/adjuntos-panel.component';
import { BotonAccionComponent } from '../../shared/ui/boton-accion.component';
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
import { EMOJI_SECCION, rutaCrearEntidad } from '../../shared/ui/entidad-emojis';
import { esDialogoSuperior, salirModal } from '../../shared/ui/modal-salida';
import type { OpcionTerritorio } from '../../shared/ui/territorio-buscador.component';
import { TerritorioMultipleComponent } from '../../shared/ui/territorio-multiple.component';
import { aOpciones } from '../casos/vincular-actor.component';
import type { ActorOpcion } from '../casos/vincular-actor.component';
import { ActorPanelAltaComponent } from '../directorio/actor-panel-alta.component';
import type { ActorDirectorio } from '../directorio/directorio.mapeo';

import {
  ALCANCES_ALERTA,
  REGIONES_PERU,
  RIESGOS_ESCALAMIENTO,
  aJsonLineas,
  aRespuestaExtraccionAlertaIa,
  claveRiesgo,
  etiquetaEstado,
  etiquetaTriaje,
  geografiaAlerta,
  hechosComoLineas,
  puedeDifundirAlerta,
  tituloLimpio,
  type Alerta,
  type AlcanceAlerta,
  type AltaAlerta,
  type EstadoTriaje,
  type HechoLinea,
  type PatchAlerta,
  type PrioridadAlerta,
  type RespuestaExtraccionAlertaIa,
  type TerritorioAlerta,
} from './alerta.mapeo';
import { CamposFaltantesComponent } from '../seguimiento/campos-faltantes.component';
import { CamposNoParseadosComponent } from '../seguimiento/campos-no-parseados.component';
import {
  aDuplicadosAlerta,
  etiquetaCriterioAlerta,
  type CandidatoDuplicadoAlerta,
  type CriterioDuplicadoAlerta,
} from './alerta-duplicados.mapeo';
import { aMesa } from '../mesas/mesa.mapeo';
import {
  casoVinculadoDesde,
  leerCasoVinculado,
  recordarCasoVinculado,
  type CasoVinculado,
} from './caso-vinculado';
import {
  PLANTILLA_ALERTA_TEMPRANA,
  alcanceDesdeAmbito,
  parsearPlantillaAlerta,
} from './alerta-plantilla';
import { copiarAlPortapapeles } from './portapapeles';

/** Opción del combobox de caso: código, título, subsector y región del caso. */
export type CasoOpcion = {
  codigo: string;
  titulo: string;
  subsector: string | null;
  region: string | null;
};

/** Actor del caso vinculado ya listo para la ficha. */
type ActorCasoVista = { nombre: string; detalle: string | null };

/** Demanda del caso vinculado ya lista para la ficha. */
type DemandaCasoVista = { descripcion: string; estado: string | null };

/** Modo con el que se abre el panel desde el listado. */
export type ModoPanelAlerta = 'ver' | 'editar';

/** Una fila editable de las listas del formulario. */
type Linea = { id: number; texto: string };

/** Campos del borrador que se editan como lista de filas con «＋». */
type CampoLinea =
  | 'situacionActual'
  | 'hechosRecientes'
  | 'descripcionRiesgo'
  | 'actoresClave'
  | 'accionesSugeridas';

/** Fila de «Demandas inmediatas»: organización solicitante + demanda. */
type DemandaBorrador = { id: number; organizacion: string; demanda: string };

/** Grado de coincidencia de una línea de actor con el Directorio. */
type EstadoMatchActor = 'buscando' | 'total' | 'parcial' | 'ninguno';

type MatchActor = {
  estado: EstadoMatchActor;
  actor: ActorOpcion | null;
  puntaje: number;
};

/** Campos del borrador que siguen siendo texto o selección simple. */
type CampoAlta = 'titulo' | 'region' | 'provincia';

type BorradorAlta = {
  titulo: string;
  riesgo: Riesgo | '';
  prioridad: PrioridadAlerta | '';
  alcance: AlcanceAlerta | '';
  region: string;
  provincia: string;
  territorios: TerritorioAlerta[];
  casoCode: string;
  descripcionRiesgo: Linea[];
  hechosRecientes: Linea[];
  situacionActual: Linea[];
  actoresClave: Linea[];
  demandasInmediatas: DemandaBorrador[];
  accionesSugeridas: Linea[];
};

/** Datos iniciales para prellenar el alta (p. ej. desde una propuesta ETL). */
export type BorradorAlertaInicial = {
  titulo?: string;
  fechaReporte?: string;
  riesgo?: string;
  prioridad?: string;
  alcance?: string;
  region?: string;
  provincia?: string;
  territorios?: readonly TerritorioAlerta[];
  casoCode?: string;
  situacionActual?: string;
  hechosRecientes?: string;
  descripcionRiesgo?: string;
  actoresClave?: readonly string[];
  demandasInmediatas?: readonly string[];
  accionesSugeridas?: readonly string[];
};

/**
 * Borrador vacío del alta.
 *
 * Es una fábrica y no una constante: las listas son mutables y compartir los
 * mismos arrays entre aperturas arrastraría las líneas de una alerta a la
 * siguiente.
 */
function borradorAltaVacio(): BorradorAlta {
  return {
    titulo: '',
    riesgo: '',
    prioridad: '',
    alcance: 'Nacional',
    region: '',
    provincia: '',
    territorios: [],
    casoCode: '',
    descripcionRiesgo: [],
    hechosRecientes: [],
    situacionActual: [],
    actoresClave: [],
    demandasInmediatas: [],
    accionesSugeridas: [],
  };
}

/** `undefined` = no cambió; `null` = se vació a propósito. */
function diferenciaTexto(valor: string, original: string | null): string | null | undefined {
  const limpio = valor.trim();
  if (limpio === (original ?? '').trim()) return undefined;
  return limpio ? limpio : null;
}

/**
 * Línea de «Actores clave» desde el Directorio:
 * «Nombre – Gremio/Institución, Cargo · Tel. 9xxxxxxxx», omitiendo lo que falta.
 */
function lineaActorDirectorio(actor: ActorOpcion): string {
  const organizacion = (actor.institucion ?? actor.tipo ?? '').trim();
  const cola = [organizacion, (actor.cargo ?? '').trim()].filter(Boolean).join(', ');
  const telefono = (actor.telefono ?? '').trim();
  const base = cola ? `${actor.nombre} – ${cola}` : actor.nombre;
  return telefono ? `${base} · Tel. ${telefono}` : base;
}

/** Nombre del actor al inicio de una línea libre («Nombre – Gremio, Cargo · Tel»). */
function nombreDeLineaActor(linea: string): string {
  const limpio = linea.trim();
  if (!limpio) return '';
  const corte = limpio.search(/(?:\s[–—-]\s*|[–—-]\s+)|·|,/);
  return (corte > 0 ? limpio.slice(0, corte) : limpio).trim();
}

/** Nombre normalizado, sin tildes y con las palabras ordenadas (orden-invariante). */
function normalizarNombreActor(valor: string): string {
  return valor
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .sort()
    .join(' ');
}

function bigramas(texto: string): Map<string, number> {
  const mapa = new Map<string, number>();
  for (let i = 0; i < texto.length - 1; i += 1) {
    const par = texto.slice(i, i + 2);
    mapa.set(par, (mapa.get(par) ?? 0) + 1);
  }
  return mapa;
}

/**
 * Similitud rápida entre dos nombres: Dice sobre bigramas de caracteres del
 * nombre normalizado y ordenado. Es la misma idea del dedup de OCR (n-gramas
 * de caracteres + coseno) sin depender de un servicio externo.
 */
function similitudNombreActor(a: string, b: string): number {
  const na = normalizarNombreActor(a);
  const nb = normalizarNombreActor(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  const ba = bigramas(na);
  const bb = bigramas(nb);
  let interseccion = 0;
  let total = 0;
  for (const [par, cuenta] of ba) {
    total += cuenta;
    const otra = bb.get(par);
    if (otra) interseccion += Math.min(cuenta, otra);
  }
  for (const cuenta of bb.values()) total += cuenta;
  return total > 0 ? (2 * interseccion) / total : 0;
}

/** Etiqueta del solicitante de una demanda: organización y nombre del actor. */
function etiquetaSolicitante(actor: ActorOpcion): string {
  const organizacion = (actor.institucion ?? '').trim();
  return organizacion ? `${organizacion} – ${actor.nombre}` : actor.nombre;
}

/**
 * Territorio principal de la alerta: el más específico (distrito > provincia >
 * región). Alimenta las columnas simples `region_id`, `provincia_id` y
 * `distrito_id` para no romper listados ni filtros existentes.
 */
function territorioPrincipal(territorios: readonly TerritorioAlerta[]): {
  alcance: AlcanceAlerta;
  region: string;
  provincia: string;
  distrito: TerritorioAlerta | null;
} {
  if (territorios.length === 0) {
    return { alcance: 'Nacional', region: '', provincia: '', distrito: null };
  }
  const distrito = territorios.find((t) => t.nivel === 'distrito') ?? null;
  if (distrito) {
    return {
      alcance: 'Distrito',
      region: distrito.region ?? '',
      provincia: distrito.provincia ?? '',
      distrito,
    };
  }
  const provincia = territorios.find((t) => t.nivel === 'provincia');
  if (provincia) {
    return {
      alcance: 'Distrito',
      region: provincia.region ?? '',
      provincia: provincia.nombre,
      distrito: null,
    };
  }
  const region = territorios.find((t) => t.nivel === 'region');
  return {
    alcance: 'Región',
    region: region?.nombre ?? '',
    provincia: '',
    distrito: null,
  };
}

/** Territorios de una alerta guardada; sintetiza desde las columnas simples si falta el arreglo. */
function territoriosDeAlerta(alerta: Alerta): TerritorioAlerta[] {
  if (alerta.territorios.length > 0) return [...alerta.territorios];
  if (alerta.distritoId !== null && alerta.distrito) {
    return [
      {
        nivel: 'distrito',
        id: alerta.distritoId,
        nombre: alerta.distrito,
        provincia: alerta.provincia ?? undefined,
        region: alerta.region ?? undefined,
        ubigeo: null,
      },
    ];
  }
  if (alerta.provincia) {
    return [
      {
        nivel: 'provincia',
        id: 0,
        nombre: alerta.provincia,
        region: alerta.region ?? undefined,
      },
    ];
  }
  if (alerta.region) {
    return [{ nivel: 'region', id: 0, nombre: alerta.region }];
  }
  return [];
}

/** Territorios iniciales de una propuesta ETL (sin ids de catálogo). */
function territoriosDeInicial(inicial: BorradorAlertaInicial): TerritorioAlerta[] {
  if (inicial.territorios?.length) return [...inicial.territorios];
  if (inicial.provincia) {
    return [
      {
        nivel: 'provincia',
        id: 0,
        nombre: inicial.provincia,
        region: inicial.region ?? undefined,
      },
    ];
  }
  if (inicial.region) {
    return [{ nivel: 'region', id: 0, nombre: inicial.region }];
  }
  return [];
}

/** `Distrito · Provincia · Región` → provincia y región. */
function partesDeRuta(ruta: string | null | undefined): { provincia: string; region: string } {
  const partes = (ruta ?? '')
    .split('·')
    .map((parte) => parte.trim())
    .filter((parte) => parte.length > 0);
  return { provincia: partes[1] ?? '', region: partes[2] ?? '' };
}

/** Hecho tal como lo entrega `GET /v1/alerts/{id}/hechos`. */
type HechoApi = { id: string; fecha: string | null; descripcion: string };

/** Sobre de la lista de hechos con la marca de «ya inicializada». */
type HechosAlerta = { items: HechoApi[]; inicializada: boolean };

/** Hechos cargados, atados a la alerta concreta para no mezclar paneles. */
type HechosCargados = HechosAlerta & { alertaId: string };

/**
 * Fila editable de hechos. `id` es `null` mientras sólo existe en el borrador:
 * al guardar se crea con POST. Los valores «originales» permiten enviar sólo lo
 * que de verdad cambió.
 */
type HechoBorrador = {
  clave: number;
  id: string | null;
  fecha: string;
  descripcion: string;
  fechaOriginal: string;
  descripcionOriginal: string;
};

/** Motivo que viaja en la baja lógica de un hecho quitado desde el panel. */
const MOTIVO_QUITAR_HECHO = 'Hecho quitado desde el panel de la alerta.';

/** Una fila válida de la API; una sin id o sin descripción no se puede editar. */
function aHechoApi(bruto: unknown): HechoApi | null {
  if (!esRegistro(bruto)) return null;
  const id = texto(bruto, ['id']);
  const descripcion = texto(bruto, ['descripcion']);
  if (!id || !descripcion) return null;
  const fecha = texto(bruto, ['fecha']);
  return {
    id,
    fecha: fecha && fecha.length >= 10 ? fecha.slice(0, 10) : null,
    descripcion,
  };
}

function aHechosAlerta(bruto: unknown): HechosAlerta {
  const registro = esRegistro(bruto) ? bruto : {};
  const items: HechoApi[] = [];
  for (const crudo of lista(registro, ['items'])) {
    const hecho = aHechoApi(crudo);
    if (hecho) items.push(hecho);
  }
  return { items, inicializada: booleano(registro, ['inicializada']) };
}

/* --------------------- Subentidades de la alerta --------------------- */

type UsuarioDestinatario = { id: string; nombre: string };

type DestinatarioAlertaVista = {
  id: string;
  usuarioId: string | null;
  usuarioNombre: string | null;
  cargo: string | null;
  canal: string;
  motivo: string | null;
  notificadoEn: string | null;
  createdAt: string | null;
  updatedAt: string | null;
};

type DestinatariosAlertaRespuesta = {
  items: DestinatarioAlertaVista[];
  usuarios: UsuarioDestinatario[];
};

type RevisionAlertaVista = {
  id: string;
  usuarioId: string | null;
  usuarioNombre: string | null;
  accion: string | null;
  createdAt: string | null;
};

type RevisionesAlertaRespuesta = { items: RevisionAlertaVista[] };

type EspecieAlertaVista = {
  id: number;
  nombreComun: string;
  nombreCientifico: string | null;
  grupoBiologico: string | null;
  ambito: string | null;
};

type EspeciesAlertaRespuesta = {
  items: EspecieAlertaVista[];
  catalogo: EspecieAlertaVista[];
};

type DerivacionAlertaVista = {
  id: string;
  areaDestinoId: number;
  areaSiglas: string | null;
  areaNombre: string | null;
  fechaDerivacion: string | null;
  fechaLimite: string | null;
  fechaAtencion: string | null;
  estadoAtencion: string;
};

type OpcionSimple = { valor: string; etiqueta: string };

type AreaDerivacion = { id: number; siglas: string | null; nombre: string };

type DerivacionesAlertaRespuesta = {
  items: DerivacionAlertaVista[];
  areas: AreaDerivacion[];
  estados: OpcionSimple[];
};

function aDestinatarioVista(bruto: unknown): DestinatarioAlertaVista | null {
  if (!esRegistro(bruto)) return null;
  const id = texto(bruto, ['id']);
  if (!id) return null;
  return {
    id,
    usuarioId: texto(bruto, ['usuarioId', 'usuario_id']),
    usuarioNombre: texto(bruto, ['usuarioNombre', 'usuario_nombre']),
    cargo: texto(bruto, ['cargo']),
    canal: texto(bruto, ['canal']) ?? 'correo',
    motivo: texto(bruto, ['motivo']),
    notificadoEn: texto(bruto, ['notificadoEn', 'notificado_en']),
    createdAt: texto(bruto, ['createdAt', 'created_at']),
    updatedAt: texto(bruto, ['updatedAt', 'updated_at']),
  };
}

function aDestinatariosRespuesta(bruto: unknown): DestinatariosAlertaRespuesta {
  const registro = esRegistro(bruto) ? bruto : {};
  const items: DestinatarioAlertaVista[] = [];
  for (const crudo of lista(registro, ['items'])) {
    const item = aDestinatarioVista(crudo);
    if (item) items.push(item);
  }
  const usuarios: UsuarioDestinatario[] = [];
  for (const crudo of lista(registro, ['usuarios'])) {
    if (!esRegistro(crudo)) continue;
    const id = texto(crudo, ['id']);
    const nombre = texto(crudo, ['nombre']);
    if (id && nombre) usuarios.push({ id, nombre });
  }
  return { items, usuarios };
}

function aRevisionVista(bruto: unknown): RevisionAlertaVista | null {
  if (!esRegistro(bruto)) return null;
  const id = texto(bruto, ['id']);
  if (!id) return null;
  return {
    id,
    usuarioId: texto(bruto, ['usuarioId', 'usuario_id']),
    usuarioNombre: texto(bruto, ['usuarioNombre', 'usuario_nombre']),
    accion: texto(bruto, ['accion']),
    createdAt: texto(bruto, ['createdAt', 'created_at']),
  };
}

function aRevisionesRespuesta(bruto: unknown): RevisionesAlertaRespuesta {
  const registro = esRegistro(bruto) ? bruto : {};
  const items: RevisionAlertaVista[] = [];
  for (const crudo of lista(registro, ['items'])) {
    const item = aRevisionVista(crudo);
    if (item) items.push(item);
  }
  return { items };
}

function aEspecieVista(bruto: unknown): EspecieAlertaVista | null {
  if (!esRegistro(bruto)) return null;
  const id = numero(bruto, ['id']);
  if (id === null) return null;
  return {
    id,
    nombreComun: texto(bruto, ['nombreComun', 'nombre_comun']) ?? 'Especie',
    nombreCientifico: texto(bruto, ['nombreCientifico', 'nombre_cientifico']),
    grupoBiologico: texto(bruto, ['grupoBiologico', 'grupo_biologico']),
    ambito: texto(bruto, ['ambito']),
  };
}

function aEspeciesRespuesta(bruto: unknown): EspeciesAlertaRespuesta {
  const registro = esRegistro(bruto) ? bruto : {};
  const items: EspecieAlertaVista[] = [];
  const catalogo: EspecieAlertaVista[] = [];
  for (const crudo of lista(registro, ['items'])) {
    const item = aEspecieVista(crudo);
    if (item) items.push(item);
  }
  for (const crudo of lista(registro, ['catalogo'])) {
    const item = aEspecieVista(crudo);
    if (item) catalogo.push(item);
  }
  return { items, catalogo };
}

function aDerivacionVista(bruto: unknown): DerivacionAlertaVista | null {
  if (!esRegistro(bruto)) return null;
  const id = texto(bruto, ['id']);
  const areaDestinoId = numero(bruto, ['areaDestinoId', 'area_destino_id']);
  if (!id || areaDestinoId === null) return null;
  return {
    id,
    areaDestinoId,
    areaSiglas: texto(bruto, ['areaSiglas', 'area_siglas']),
    areaNombre: texto(bruto, ['areaNombre', 'area_nombre']),
    fechaDerivacion: texto(bruto, ['fechaDerivacion', 'fecha_derivacion']),
    fechaLimite: texto(bruto, ['fechaLimite', 'fecha_limite']),
    fechaAtencion: texto(bruto, ['fechaAtencion', 'fecha_atencion']),
    estadoAtencion: texto(bruto, ['estadoAtencion', 'estado_atencion']) ?? 'Pendiente',
  };
}

function aDerivacionesRespuesta(bruto: unknown): DerivacionesAlertaRespuesta {
  const registro = esRegistro(bruto) ? bruto : {};
  const items: DerivacionAlertaVista[] = [];
  for (const crudo of lista(registro, ['items'])) {
    const item = aDerivacionVista(crudo);
    if (item) items.push(item);
  }
  const areas: AreaDerivacion[] = [];
  for (const crudo of lista(registro, ['areas'])) {
    if (!esRegistro(crudo)) continue;
    const id = numero(crudo, ['id']);
    if (id === null) continue;
    areas.push({
      id,
      siglas: texto(crudo, ['siglas']),
      nombre: texto(crudo, ['nombre']) ?? '',
    });
  }
  const estados: OpcionSimple[] = [];
  for (const crudo of lista(registro, ['estados'])) {
    if (!esRegistro(crudo)) continue;
    const valor = texto(crudo, ['valor']);
    const etiqueta = texto(crudo, ['etiqueta']) ?? valor;
    if (valor && etiqueta) estados.push({ valor, etiqueta });
  }
  return { items, areas, estados };
}

function aIsoDeLocal(valor: string): string | null {
  const limpio = valor.trim();
  if (!limpio) return null;
  const fecha = new Date(limpio);
  return Number.isNaN(fecha.getTime()) ? null : fecha.toISOString();
}

function aLocalInput(valor: string | null): string {
  if (!valor) return '';
  const fecha = new Date(valor);
  if (Number.isNaN(fecha.getTime())) return '';
  const dos = (n: number) => String(n).padStart(2, '0');
  return `${fecha.getFullYear()}-${dos(fecha.getMonth() + 1)}-${dos(fecha.getDate())}T${dos(fecha.getHours())}:${dos(fecha.getMinutes())}`;
}

type DestinatarioBorrador = {
  usuarioId: string;
  cargo: string;
  canal: string;
  motivo: string;
  notificadoEn: string;
};

function destinatarioBorradorVacio(): DestinatarioBorrador {
  return { usuarioId: '', cargo: '', canal: 'correo', motivo: '', notificadoEn: '' };
}

type DerivacionBorrador = {
  areaDestinoId: string;
  estadoAtencion: string;
  fechaLimite: string;
  fechaAtencion: string;
};

function derivacionBorradorVacio(): DerivacionBorrador {
  return { areaDestinoId: '', estadoAtencion: 'Pendiente', fechaLimite: '', fechaAtencion: '' };
}

/**
 * Hash estable y positivo por nombre de provincia.
 *
 * El buscador de territorio sólo reaplica `inicial` cuando cambia su `id`; como
 * la provincia se guarda por nombre, se deriva un id reproducible para forzar
 * el repinte cuando cambia (al sembrar la alerta o al elegir un distrito).
 */
function claveProvincia(nombre: string): number {
  let hash = 0;
  for (let i = 0; i < nombre.length; i += 1) {
    hash = (hash * 31 + nombre.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) || 1;
}

/**
 * Panel lateral derecho de una alerta.
 *
 * Concentra la ficha y el registro. La ficha es de sólo lectura salvo por
 * «Modificar contenido», que abre el mismo formulario del alta ya prellenado.
 *
 * No conoce HTTP de escritura: emite el `PatchAlerta` ya calculado o el
 * `AltaAlerta`. Sólo lee el Directorio de actores (búsqueda) y el caso vinculado
 * (`GET /cases/{codigo}`), ambos para mostrar datos que no vienen en la alerta.
 */
@Component({
  selector: 'app-alerta-panel',
  imports: [
    IconoComponent,
    BotonAccionComponent,
    RouterLink,
    TerritorioMultipleComponent,
    AdjuntosPanelComponent,
    SeccionVinculosComponent,
    BuscadorEntidadComponent,
    ActorPanelAltaComponent,
    CamposFaltantesComponent,
    CamposNoParseadosComponent,
  ],
  templateUrl: './alerta-panel.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: contents;
    }

    .drawer {
      width: min(680px, 100%);
    }

    .alerta-cabecera {
      display: flex;
      flex-direction: column;
      gap: 6px;
      min-width: 0;
    }

    .panel-cabecera-acciones {
      display: flex;
      align-items: center;
      gap: 4px;
      margin-left: auto;
    }

    .alerta-codigo {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 4px 10px;
      margin: 0;
      color: #8a98a5;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }

    .alerta-modificacion {
      color: #8a98a5;
      font-size: 11px;
      font-weight: 600;
      letter-spacing: normal;
      text-transform: none;
    }

    .alerta-titulo {
      margin: 0;
      color: #17283a;
      font-size: 17px;
      font-weight: 700;
      line-height: 1.35;
      letter-spacing: -0.2px;
    }

    .alerta-insignias {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 6px;
      color: #64748b;
      font-size: 12.5px;
    }

    .alerta-priorizada {
      display: inline-block;
      padding: 1px 6px;
      border-radius: 999px;
      background: var(--red-pale);
      color: #ad4d46;
      font-size: 10.5px;
      font-weight: 700;
      letter-spacing: 0.03em;
      text-transform: uppercase;
    }

    .alerta-geografia {
      color: #64748b;
      font-weight: 400;
    }

    .alerta-fecha {
      color: #8b97a1;
    }

    /* Sólo color: el encabezado no pinta la píldora de \`status-badge\`. */
    .alerta-riesgo {
      background: transparent;
      font-weight: 700;
    }

    /* Doble selector para vencer la píldora de \`global.css\`. */
    .alerta-riesgo.risk-bajo {
      background: transparent;
      color: #1f5597;
    }

    .alerta-riesgo.risk-medio {
      background: transparent;
      color: #b8860b;
    }

    .alerta-riesgo.risk-alto {
      background: transparent;
      color: #d9661f;
    }

    .alerta-form {
      display: flex;
      flex-direction: column;
      gap: 10px;
      padding: 14px 15px;
      border: 1px solid #e8edf1;
      border-radius: 11px;
      background: var(--paper);
    }

    .vinculos-form {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .vinculos-buscador {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 10px 12px;
      border: 1px solid var(--line);
      border-radius: 10px;
      background: var(--paper);
    }

    .cadena-pertenencia {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px 10px;
      padding: 8px 12px;
      border: 1px dashed var(--line);
      border-radius: 10px;
      background: var(--canvas);
      font-size: 12px;
    }

    .cadena-etiqueta {
      color: var(--muted);
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }

    .cadena-pertenencia ol {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .cadena-pertenencia li {
      display: inline-flex;
      align-items: baseline;
      gap: 5px;
      padding: 3px 8px;
      border: 1px solid var(--line);
      border-radius: 999px;
      background: var(--paper);
    }

    .cadena-pertenencia li span {
      color: var(--muted);
      font-size: 10.5px;
      font-weight: 700;
      text-transform: uppercase;
    }

    .cadena-pertenencia li strong {
      color: var(--ink);
      font-size: 12px;
    }

    .cadena-pertenencia li em {
      color: var(--muted);
      font-size: 11px;
      font-style: normal;
      max-width: 220px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .caso-buscador {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 6px 10px;
      border: 1px solid var(--line);
      border-radius: 8px;
      background: var(--paper);
    }

    .caso-buscador input {
      flex: 1;
      min-width: 0;
      border: 0;
      background: transparent;
      color: var(--ink);
      font: inherit;
      outline: none;
    }

    .caso-resultados {
      margin: 4px 0 0;
      padding: 0;
      list-style: none;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .caso-resultado {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: 6px;
      width: 100%;
      padding: 6px 8px;
      border: 1px solid var(--line);
      border-radius: 8px;
      background: var(--paper);
      color: var(--ink);
      font: inherit;
      font-size: 12px;
      text-align: left;
      cursor: pointer;
    }

    .caso-resultado:hover {
      background: var(--canvas);
    }

    .alerta-form h3 {
      margin: 0;
      color: #1a2b3e;
      font-size: 12.5px;
      font-weight: 700;
      letter-spacing: 0.06em;
      text-transform: uppercase;
    }

    /* Seis secciones: el título va fuera de la caja. */
    .alerta-seccion {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .alerta-seccion-titulo {
      margin: 0;
      color: #1a2b3e;
      font-size: 12.5px;
      font-weight: 700;
      letter-spacing: 0.06em;
      text-transform: uppercase;
    }

    .alerta-seccion-cuerpo {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 14px 15px;
      border: 1px solid #e8edf1;
      border-radius: 11px;
      background: var(--paper);
    }

    .alerta-seccion p {
      margin: 0;
      color: #33475b;
      font-size: 13.5px;
      line-height: 1.6;
      white-space: pre-wrap;
    }

    .alerta-seccion ul {
      display: flex;
      flex-direction: column;
      gap: 6px;
      margin: 0;
      padding-left: 18px;
      color: #33475b;
      font-size: 13.5px;
      line-height: 1.55;
    }

    .alerta-vacio {
      color: #99a3aa;
      font-style: italic;
    }

    /*
      Hechos en sólo lectura: fecha a la izquierda y relato a la derecha, con
      sangría francesa. En grid el texto largo se queda en su columna y no
      vuelve a caer bajo la fecha.
    */
    .hechos-lista {
      display: flex;
      flex-direction: column;
      gap: 7px;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .hechos-lista li {
      display: grid;
      grid-template-columns: auto 1fr;
      column-gap: 6px;
      color: #33475b;
      font-size: 13.5px;
      line-height: 1.55;
    }

    /* Sin fecha el texto ocupa las dos columnas: si no, la rejilla lo comprime
       en la columna «auto» y el párrafo queda en una tira estrecha. */
    .hecho-texto:only-child {
      grid-column: 1 / -1;
    }

    .hecho-fecha {
      font-weight: 700;
      white-space: nowrap;
    }

    .hecho-texto {
      font-weight: 400;
    }

    /*
      Hechos editables: fecha, descripción y quitar en una rejilla. Las columnas
      usan minmax(0, …) para que un texto largo no ensanche la fila.
    */
    .hecho-fila {
      display: grid;
      grid-template-columns: minmax(0, 150px) minmax(0, 1fr) auto;
      gap: 6px;
      align-items: start;
    }

    .hecho-fila input,
    .hecho-fila textarea {
      min-width: 0;
    }

    .hecho-fila textarea {
      min-height: 38px;
      resize: vertical;
    }

    /* Subtítulos internos del bloque «Caso vinculado» (sólo lectura). */
    .caso-subtitulo {
      margin: 0;
      color: #1a2b3e;
      font-size: 11.5px;
      font-weight: 700;
      letter-spacing: 0.05em;
      text-transform: uppercase;
    }

    /* Código del caso como enlace al expediente; se subraya al pasar el puntero. */
    .caso-enlace {
      color: #1f5597;
      text-decoration: none;
    }

    .caso-enlace:hover,
    .caso-enlace:focus-visible {
      text-decoration: underline;
    }

    /* Última actividad del expediente bajo el código del caso. */
    .caso-actualizado {
      margin: 0;
      color: #64748b;
      font-size: 12px;
    }

    /* Sin fecha calculable: se avisa en gris y no se inventa un valor. */
    .caso-actualizado-vacio {
      color: #99a3aa;
    }

    /* Caso persistido que se está editando, junto al combobox del formulario. */
    .caso-edicion {
      margin: 4px 0 0;
    }

    /* Estado de la demanda heredada del caso, en gris y sin competir con el texto. */
    .demanda-estado {
      color: #99a3aa;
      font-size: 12px;
    }

    /* Listas con «＋» del formulario. */
    .bloque-lista {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 12px;
      border: 1px solid #e6ecf1;
      border-radius: 7px;
      background: var(--paper);
    }

    .bloque-lista > .form-label {
      text-align: center;
    }

    .linea-fila {
      display: flex;
      align-items: flex-start;
      gap: 6px;
    }

    .linea-fila textarea {
      flex: 1;
      min-width: 0;
      min-height: 38px;
      resize: vertical;
    }

    /* Campos de texto del formulario: respetan el tema claro/oscuro. */
    .form-field textarea,
    .form-field input,
    .linea-fila textarea,
    .actor-linea-input,
    .hecho-fila textarea,
    .hecho-fila input,
    .demanda-fila textarea,
    .demanda-fila input {
      background: var(--paper);
      color: var(--ink);
      border: 1px solid var(--line);
      border-radius: 6px;
      padding: 8px 10px;
      font: inherit;
    }

    /* Demandas: organización arriba, demanda debajo y quitar a la derecha. */
    .demanda-fila {
      display: grid;
      grid-template-columns: 1fr auto;
      gap: 6px;
      align-items: start;
    }

    .demanda-fila input,
    .demanda-fila textarea {
      grid-column: 1;
      min-width: 0;
    }

    .demanda-fila textarea {
      min-height: 38px;
      resize: vertical;
    }

    .demanda-fila .icon-button {
      grid-column: 2;
      grid-row: 1 / span 2;
    }

    .alerta-agregar {
      align-self: flex-start;
      padding: 5px 10px;
      border: 1px dashed #c8d6e4;
      border-radius: 7px;
      background: var(--paper);
      color: #1f5597;
      font: inherit;
      font-size: 12.5px;
      font-weight: 600;
      cursor: pointer;
    }

    .alerta-agregar:hover {
      border-color: #1f5597;
    }

    /* Reporte pegado: bloque plegable para no cargar el formulario. */
    .reporte-pegado {
      padding: 8px 10px;
      border: 1px dashed #c8d6e4;
      border-radius: 8px;
      background: var(--paper);
    }

    .reporte-pegado summary {
      cursor: pointer;
      color: #1f5597;
      font-size: 12.5px;
      font-weight: 600;
    }

    .reporte-pegado .form-field {
      margin-top: 8px;
    }

    .reporte-acciones {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-top: 8px;
    }

    .ia-propuesta {
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin: 10px 0 4px;
      padding: 12px;
      border: 1px solid var(--blue, #1f5597);
      border-radius: 11px;
      background: var(--blue-pale, #eef4fb);
    }

    .ia-propuesta-cabecera {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px 10px;
      font-size: 13px;
    }

    .ia-chip {
      display: inline-flex;
      align-items: center;
      padding: 2px 8px;
      border-radius: 999px;
      background: var(--paper);
      color: var(--ink-2);
      font-size: 11px;
      font-weight: 700;
      text-transform: capitalize;
    }

    .ia-chip--alta {
      background: var(--green-pale);
      color: #1f6b3a;
    }

    .ia-chip--media {
      background: var(--amber-pale);
      color: #8a5a00;
    }

    .ia-chip--baja {
      background: var(--red-pale);
      color: #a3402f;
    }

    .ia-fuentes {
      border: 1px solid var(--line);
      border-radius: 10px;
      background: var(--paper);
      padding: 8px 12px;
    }

    .ia-fuentes summary {
      cursor: pointer;
      font-size: 12px;
      font-weight: 700;
      color: var(--ink-2);
    }

    .ia-fuentes ul {
      margin: 8px 0 0;
      padding: 0;
      list-style: none;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .ia-fuentes li {
      display: flex;
      flex-direction: column;
      gap: 2px;
      font-size: 12px;
      line-height: 1.45;
    }

    .ia-fuentes q {
      color: var(--ink);
      font-style: italic;
    }

    .ia-fuente-meta {
      color: var(--muted);
      font-size: 11px;
    }

    .ia-acciones {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }

    .actor-acciones {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }

    .actor-linea {
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .actor-linea-campo {
      position: relative;
      flex: 1;
      min-width: 0;
    }

    .actor-linea-input {
      width: 100%;
      min-width: 0;
    }

    .actor-linea-lista,
    .demanda-actor-lista {
      position: absolute;
      top: calc(100% + 4px);
      left: 0;
      right: 0;
      z-index: 30;
      max-height: 220px;
      overflow-y: auto;
      padding: 4px;
      border: 1px solid var(--line);
      border-radius: 8px;
      background: var(--paper);
      box-shadow: 0 10px 24px color-mix(in srgb, var(--ink) 16%, transparent);
    }

    .actor-match {
      display: inline-grid;
      place-items: center;
      width: 24px;
      height: 24px;
      flex: none;
      border-radius: 50%;
      font-size: 12px;
      font-weight: 700;
    }

    .actor-match--total {
      background: #e6f4ea;
      color: #1e7e34;
    }

    .actor-match--parcial {
      background: #fff4e5;
      color: #b26a00;
    }

    .actor-match--ninguno {
      background: #fdecea;
      color: #c0392b;
    }

    .actor-match--buscando {
      background: var(--blue-pale);
      color: var(--blue);
    }

    .actor-crear-btn {
      padding: 4px 8px;
      font-size: 12px;
      white-space: nowrap;
    }

    .demanda-actor-campo {
      position: relative;
      grid-column: 1;
      min-width: 0;
    }

    .demanda-actor-campo input {
      width: 100%;
    }

    .actor-buscador {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 10px;
      border: 1px solid #e6ecf1;
      border-radius: 8px;
      background: var(--paper);
    }

    .actor-buscador-input {
      display: flex;
      align-items: center;
      gap: 8px;
      height: var(--search-alto);
      padding: 0 10px;
      border: 1px solid var(--line);
      border-radius: 6px;
      background: var(--paper);
      color: var(--muted);
    }

    .actor-buscador-input:focus-within {
      border-color: var(--blue);
      box-shadow: 0 0 0 3px color-mix(in srgb, var(--blue) 22%, transparent);
    }

    .actor-buscador-input input {
      flex: 1;
      min-width: 0;
      border: 0;
      background: transparent;
      color: var(--ink);
      font: inherit;
      font-size: 13px;
      outline: none;
    }

    .actor-resultados {
      display: flex;
      flex-direction: column;
      gap: 4px;
      max-height: 200px;
      overflow-y: auto;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .actor-opcion {
      display: flex;
      flex-direction: column;
      gap: 2px;
      width: 100%;
      padding: 7px 9px;
      border: 1px solid #e8edf1;
      border-radius: 7px;
      background: var(--paper);
      text-align: left;
      font: inherit;
      cursor: pointer;
    }

    .actor-opcion:hover {
      border-color: #1f5597;
    }

    .actor-nombre {
      color: #17283a;
      font-size: 13px;
      font-weight: 600;
    }

    .actor-meta {
      color: #8b97a1;
      font-size: 11.5px;
    }

    /* Trazabilidad: fila discreta al final del panel. */
    .alerta-traza {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 8px;
      padding: 8px 2px 0;
      border-top: 1px solid #eef2f6;
      color: #64748b;
      font-size: 12px;
    }

    .alerta-traza b {
      color: #33475b;
      font-weight: 700;
    }

    .alerta-traza-boton {
      margin-left: auto;
      padding: 0;
      border: 0;
      background: none;
      color: #1f5597;
      font: inherit;
      font-weight: 700;
      cursor: pointer;
    }

    .alerta-traza-boton:hover {
      text-decoration: underline;
    }

    /* Aviso de duplicados del alta: se lee antes de registrar, no lo bloquea. */
    .duplicados-aviso {
      margin: 4px 0 10px;
      padding: 11px 12px;
      border: 1px solid #e8d3a3;
      border-radius: 8px;
      background: var(--amber-pale);
    }

    .duplicados-aviso h3 {
      margin: 0 0 3px;
      color: #7a5a16;
      font: 700 13.5px var(--font-display, inherit);
    }

    .duplicados-aviso .form-hint {
      margin: 2px 0 0;
    }

    .duplicados-lista {
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin: 10px 0 0;
      padding: 0;
      list-style: none;
    }

    .duplicado-item {
      padding: 8px 9px;
      border: 1px solid #e6e0cd;
      border-radius: 6px;
      background: var(--paper);
    }

    .duplicado-cabecera {
      display: flex;
      align-items: baseline;
      gap: 7px;
    }

    .duplicado-codigo {
      color: #7a5a16;
      font: 700 12.5px var(--font-body, inherit);
    }

    .duplicado-titulo {
      color: #22303f;
      font-size: 13.5px;
      line-height: 1.35;
    }

    .duplicado-meta {
      margin: 3px 0 0;
      color: #647487;
      font-size: 12.5px;
    }

    .duplicado-criterios {
      display: flex;
      flex-wrap: wrap;
      gap: 5px;
      margin: 6px 0 0;
    }

    .duplicado-chip {
      padding: 1px 7px;
      border: 1px solid #e8d3a3;
      border-radius: 10px;
      background: var(--paper);
      color: #7a5a16;
      font-size: 11.5px;
      font-weight: 600;
    }

    /* Triaje en la ficha: sólo se pinta cuando hay fila de triaje. */
    .triaje-estado {
      display: inline-block;
      padding: 2px 9px;
      border-radius: 999px;
      background: #f1ede1;
      color: #7a5a16;
      font-size: 12px;
      font-weight: 700;
    }

    .triaje-estado.triaje-duplicada {
      background: var(--blue-pale);
      color: #4a6b93;
    }

    .rejilla-dos {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 10px;
    }

    .acciones-form {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: 8px;
    }

    @media (max-width: 620px) {
      .rejilla-dos {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class AlertaPanelComponent {
  readonly emoji = EMOJI_SECCION;
  readonly alerta = input<Alerta | null>(null);
  readonly cargando = input(false);
  readonly errorCarga = input<ErrorApi | null>(null);
  /** Permiso para registrar y para modificar el contenido de una alerta. */
  readonly puedeModificar = input(false);
  /**
   * Sólo lectura: la ficha se abre siempre en modo consulta (nunca el alta) y
   * esconde las acciones de escritura. La usa el expediente para ver la alerta
   * vinculada sin salir del caso.
   */
  readonly soloLectura = input(false);
  readonly guardando = input(false);
  readonly errorGuardado = input<string | null>(null);
  readonly aviso = input<string | null>(null);
  readonly modoInicial = input<ModoPanelAlerta>('ver');
  /** Prellena el alta con datos externos (propuesta ETL). */
  readonly borradorInicial = input<BorradorAlertaInicial | null>(null);
  /** Código del caso con el que se presiembra el alta. */
  readonly casoInicial = input('');
  /** Casos disponibles para el combobox «Caso vinculado». */
  readonly casos = input<readonly CasoOpcion[]>([]);

  readonly cerrar = output<void>();

  /** Cierra con la animación de salida y luego avisa al contenedor. */
  cerrarConSalida(): void {
    salirModal(this.panel()?.nativeElement, () => this.cerrar.emit());
  }

  readonly reintentar = output<void>();
  readonly guardar = output<PatchAlerta>();
  readonly registrar = output<AltaAlerta>();
  /** «Enviar por WhatsApp»: el contenedor abre la ventana de mensajería. */
  readonly whatsapp = output<Alerta>();

  readonly riesgos = RIESGOS_ESCALAMIENTO;
  readonly alcances = ALCANCES_ALERTA;
  readonly regiones = REGIONES_PERU;

  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly panel = viewChild<ElementRef<HTMLElement>>('panel');
  private readonly destruccion = inject(DestroyRef);

  /** Elemento que tenía el foco al abrir, para devolvérselo al cerrar. */
  private readonly focoPrevio =
    typeof document === 'undefined' ? null : (document.activeElement as HTMLElement | null);

  readonly editando = signal(false);
  readonly borradorAlta = signal<BorradorAlta>(borradorAltaVacio());
  readonly distritoAlta = signal<OpcionTerritorio | null>(null);
  readonly mensajeLocal = signal<string | null>(null);

  /** Aviso transitorio (4 s) cuando la región difiere de la del caso. */
  readonly avisoRegion = signal<string | null>(null);
  private timerRegion: ReturnType<typeof setTimeout> | null = null;
  /** `true` si el usuario editó la región a mano. */
  private readonly regionManual = signal(false);


  /** `true` si la alerta abierta puede difundirse (aprobación de Dirección). */
  readonly puedeDifundirActual = computed(() => {
    const alerta = this.alerta();
    return alerta ? puedeDifundirAlerta(alerta) : false;
  });

  /**
   * Aviso de alertas parecidas en el alta. Es advisory: informa y nunca bloquea
   * el registro. Se consulta con debounce mientras se escribe el título o se
   * elige el distrito.
   */
  readonly duplicadosAlta = signal<readonly CandidatoDuplicadoAlerta[]>([]);
  readonly verificandoDuplicados = signal(false);
  readonly errorDuplicados = signal<string | null>(null);
  private timerDuplicados: ReturnType<typeof setTimeout> | null = null;
  private turnoDuplicados = 0;

  /** Texto del botón de registro: con candidatos a la vista, confirma explícito. */
  readonly textoRegistrar = computed(() => {
    if (this.guardando()) return 'Registrando…';
    return this.duplicadosAlta().length > 0 ? 'Registrar igualmente' : 'Registrar alerta';
  });

  /** Texto del reporte pegado para repartirlo en el borrador. */
  readonly reportePegado = signal('');
  /** Aviso del bloque «Pegar reporte completo» (éxito o «no se reconoció»). */
  readonly reporteAviso = signal<string | null>(null);
  /** Propuesta de IA en curso y su resultado para revisión humana. */
  readonly procesandoIa = signal(false);
  readonly errorIa = signal<string | null>(null);
  readonly propuestaIa = signal<RespuestaExtraccionAlertaIa | null>(null);

  /**
   * «Situación actual» es un solo campo de texto: se muestra el borrador unido
   * por saltos de línea aunque por dentro siga siendo una lista de líneas.
   */
  readonly textoSituacion = computed(() =>
    this.borradorAlta()
      .situacionActual.map((linea) => linea.texto)
      .join('\n'),
  );

  /**
   * «Hechos recientes» del texto heredado, ya separados en fecha y descripción.
   *
   * Es el **respaldo** para alertas cuya tabla `core.alerta_hechos` aún no tiene
   * filas: el texto guardado puede traer la fecha pegada al relato (`13.06 – …`)
   * y el parser replica las migraciones 79 y 80, con la fecha de reporte como
   * contexto para resolver los `dd.mm` sin año. Cuando hay filas, manda la lista
   * del servidor.
   */
  readonly hechosLegibles = computed<readonly HechoLinea[]>(() => {
    const alerta = this.alerta();
    if (!alerta) return [];
    return hechosComoLineas(alerta.hechosRecientes, alerta.fechaReporte);
  });

  /**
   * Hechos de la ficha en sólo lectura. Con filas en la tabla mandan ellas; si la
   * alerta nunca se inicializó se usa el texto heredado; y si ya se inicializó y
   * se quitaron todos, no se muestra nada (no se resucita el texto viejo).
   */
  readonly hechosVisibles = computed<readonly HechoLinea[]>(() => {
    const alerta = this.alerta();
    if (!alerta) return [];
    const cargado = this.hechosDe(alerta);
    if (cargado) {
      if (cargado.items.length > 0) {
        return cargado.items.map((item) => ({ fecha: item.fecha, texto: item.descripcion }));
      }
      if (cargado.inicializada) return [];
    }
    return this.hechosLegibles();
  });

  /** Filas editables de hechos en el formulario de una alerta existente. */
  readonly hechosBorrador = signal<HechoBorrador[]>([]);
  readonly guardandoHechos = signal(false);
  readonly errorHechos = signal<string | null>(null);

  /** Hechos leídos para la alerta abierta; `null` hasta que responde la API. */
  private readonly hechosServidor = signal<HechosCargados | null>(null);
  /** Ids que la alerta tenía en la base al abrir la edición. */
  private readonly hechosOriginales = signal<readonly string[]>([]);
  /** `true` en cuanto el usuario agrega, edita o quita un hecho. */
  private readonly hechosTocados = signal(false);

  private secuenciaHecho = 0;
  private turnoHechos = 0;

  /** Grado de coincidencia de cada línea de actor con el Directorio. */
  readonly matchesActor = signal<ReadonlyMap<number, MatchActor>>(new Map());
  /** Candidatos del Directorio para el desplegable de cada línea de actor. */
  readonly sugerenciasActor = signal<ReadonlyMap<number, readonly ActorOpcion[]>>(new Map());
  /** Línea de actor cuyo desplegable está abierto. */
  readonly actorLineaActiva = signal<number | null>(null);
  /** Alta rápida de actor abierta desde una línea sin coincidencia. */
  readonly altaActorAbierta = signal(false);
  readonly actorParaAlta = signal<{ lineaId: number; nombre: string } | null>(null);
  /** Fila de demanda cuyo buscador de actores aceptados está abierto. */
  readonly demandaActorActiva = signal<number | null>(null);
  readonly demandaActorFiltro = signal<ReadonlyMap<number, string>>(new Map());

  /** `alerta === null` significa alta; en sólo lectura nunca se da de alta. */
  readonly esAlta = computed(() => !this.soloLectura() && this.alerta() === null);

  /** El formulario se muestra en el alta y también al modificar una alerta. */
  readonly esFormulario = computed(() => this.esAlta() || this.editando());

  /** Código del caso vinculado, sólo mientras la ficha está en modo lectura. */
  private readonly codigoCaso = computed(() => {
    if (this.esFormulario()) return null;
    const codigo = this.alerta()?.casoCodigo?.trim();
    return codigo ? codigo : null;
  });

  /** `true` si el detalle ya entregó datos del caso y no hace falta pedirlo. */
  private readonly casoEmbebido = computed(() => {
    const alerta = this.alerta();
    if (!alerta) return false;
    return !!alerta.casoResumen || alerta.casoActores.length > 0 || alerta.casoDemandas.length > 0;
  });

  /**
   * Datos de lectura del caso vinculado. El detalle de la alerta ya trae el
   * resumen, los actores y las demandas; `GET /cases/{codigo}` queda como
   * respaldo para respuestas antiguas que no los incluyan. Se recuerda en una
   * caché acotada para no repetir la lectura al reabrir la misma alerta.
   */
  private readonly casoVinculadoRecurso = consulta<CasoVinculado>({
    fuente: () => {
      const codigo = this.codigoCaso();
      if (!codigo || this.casoEmbebido() || leerCasoVinculado(codigo)) return null;
      return urlApi(`/v1/cases/${encodeURIComponent(codigo)}`);
    },
    esquema: casoVinculadoDesde,
  });

  /** Caso vinculado visible; `null` mientras carga, si falla o no hay caso. */
  readonly casoVinculado = computed(() => {
    const codigo = this.codigoCaso();
    if (!codigo) return null;
    const cargado = this.casoVinculadoRecurso.valor();
    if (cargado?.codigo === codigo) return cargado;
    return leerCasoVinculado(codigo);
  });
  readonly cargandoCaso = computed(() => this.casoVinculadoRecurso.estado() === 'cargando');
  readonly errorCaso = this.casoVinculadoRecurso.error;

  /** Título del caso: el heredado en la alerta o el del respaldo. */
  readonly casoTituloVisible = computed(
    () => this.alerta()?.casoTitulo ?? this.casoVinculado()?.titulo ?? null,
  );

  /** Resumen del caso: el heredado en la alerta o el del respaldo. */
  readonly casoResumenVisible = computed(
    () => this.alerta()?.casoResumen ?? this.casoVinculado()?.resumen ?? null,
  );

  /** Actores del caso, recortados a nombre + cargo/rol para la ficha. */
  readonly casoActoresVisibles = computed<readonly ActorCasoVista[]>(() => {
    const alerta = this.alerta();
    if (alerta?.casoActores.length) {
      return alerta.casoActores.map((actor) => ({
        nombre: actor.nombre,
        detalle:
          [actor.cargo, actor.rol].filter((valor): valor is string => !!valor).join(' · ') || null,
      }));
    }
    return (this.casoVinculado()?.actores ?? []).map((nombre) => ({ nombre, detalle: null }));
  });

  /** Demandas del caso, con su estado cuando el detalle lo trae. */
  readonly casoDemandasVisibles = computed<readonly DemandaCasoVista[]>(() => {
    const alerta = this.alerta();
    if (alerta?.casoDemandas.length) {
      return alerta.casoDemandas.map((demanda) => ({
        descripcion: demanda.descripcion,
        estado: demanda.estado,
      }));
    }
    return (this.casoVinculado()?.demandas ?? []).map((descripcion) => ({
      descripcion,
      estado: null,
    }));
  });

  /* ----------------------------- Vínculos ----------------------------- */

  /** Vínculo de caso listo para la sección «Vínculos». */
  readonly vinculoCaso = computed<VinculoEntidad | null>(() => {
    if (this.esFormulario()) {
      const codigo = this.borradorAlta().casoCode.trim();
      if (!codigo) return null;
      const opcion = this.casos().find((caso) => caso.codigo === codigo);
      return {
        tipo: 'caso',
        id: codigo,
        codigo,
        titulo: opcion?.titulo ?? this.alerta()?.casoTitulo ?? null,
      };
    }
    const codigo = this.alerta()?.casoCodigo?.trim();
    if (!codigo) return null;
    return { tipo: 'caso', id: codigo, codigo, titulo: this.casoTituloVisible() };
  });

  /** Mesa vinculada (estado local del panel; la API aún no la expone en el mapeo). */
  readonly mesaVinculada = signal<VinculoEntidad | null>(null);

  readonly vinculos = computed<readonly ItemVinculoSeccion[]>(() => [
    { tipo: 'caso', vinculo: this.vinculoCaso() },
    { tipo: 'mesa', vinculo: this.mesaVinculada() },
  ]);

  readonly editableVinculos = computed(() => this.esFormulario() && !this.soloLectura());

  readonly buscadorVinculo = signal<TipoEntidadVinculo | null>(null);

  readonly consultaCaso = signal('');
  readonly resultadosCaso = computed<readonly OpcionEntidadVinculo[]>(() => {
    const consulta = this.consultaCaso().trim().toLowerCase();
    const casos = this.casos().filter((caso) => {
      if (!consulta) return true;
      return `${caso.codigo} ${caso.titulo}`.toLowerCase().includes(consulta);
    });
    return casos.slice(0, 8).map((caso) => ({
      id: caso.codigo,
      codigo: caso.codigo,
      titulo: caso.titulo,
    }));
  });

  readonly resultadosMesa = signal<readonly OpcionEntidadVinculo[]>([]);
  readonly buscandoMesa = signal(false);
  readonly errorMesa = signal<string | null>(null);
  private timerMesa: ReturnType<typeof setTimeout> | null = null;
  private turnoMesa = 0;

  readonly inicialDistritoAlta = computed(() => {
    const distrito = this.distritoAlta();
    if (distrito?.tipo !== 'distrito') return null;
    return { id: distrito.id, nombre: distrito.nombre, ruta: distrito.ruta };
  });

  /**
   * Provincia del borrador para el buscador. `app-territorio-buscador` no tiene
   * un modo provincia propio: se busca un distrito y se guarda su provincia. El
   * id es un hash estable del nombre para que el componente reaplique la
   * etiqueta cuando el valor cambie (al sembrar o al elegir un distrito).
   */
  readonly inicialProvinciaAlta = computed(() => {
    const provincia = this.borradorAlta().provincia.trim();
    if (!provincia) return null;
    return { id: claveProvincia(provincia), nombre: provincia, ruta: provincia };
  });

  /* --------------------- Subentidades de la alerta --------------------- */

  /**
   * Las secciones hijas sólo se pintan en la ficha (no en el alta ni mientras
   * se edita el contenido principal). Así no compiten con el formulario.
   */
  readonly mostrarSecciones = computed(() => {
    const alerta = this.alerta();
    if (!alerta || this.esAlta()) return false;
    return !this.esFormulario();
  });

  /** Editable si hay sesión con escritura, la ficha no es de sólo lectura y
   * las secciones están visibles. */
  readonly editableSubsecciones = computed(
    () => this.mostrarSecciones() && !this.soloLectura() && this.puedeModificar(),
  );

  private readonly idAlertaSub = computed(() => {
    if (!this.mostrarSecciones()) return null;
    return this.alerta()?.id ?? null;
  });

  private urlSubrecurso(recurso: string): string | null {
    const id = this.idAlertaSub();
    return id ? urlApi(`/v1/alerts/${encodeURIComponent(id)}/${recurso}`) : null;
  }

  private readonly destinatariosRecurso = consulta<DestinatariosAlertaRespuesta>({
    fuente: () => this.urlSubrecurso('destinatarios'),
    esquema: aDestinatariosRespuesta,
  });

  readonly destinatarios = computed(() => this.destinatariosRecurso.valor()?.items ?? []);
  readonly usuariosDestinatario = computed(
    () => this.destinatariosRecurso.valor()?.usuarios ?? [],
  );
  readonly cargandoDestinatarios = computed(
    () => this.destinatariosRecurso.estado() === 'cargando',
  );
  readonly errorLecturaDestinatarios = computed(
    () => this.destinatariosRecurso.error()?.message ?? null,
  );

  private readonly revisionesRecurso = consulta<RevisionesAlertaRespuesta>({
    fuente: () => this.urlSubrecurso('revision'),
    esquema: aRevisionesRespuesta,
  });

  /** Revisiones de la tabla; si aún no responde, las del detalle de la alerta. */
  readonly revisiones = computed<RevisionAlertaVista[]>(() => {
    const cargado = this.revisionesRecurso.valor()?.items;
    if (cargado) return cargado;
    const alerta = this.alerta();
    if (!alerta) return [];
    return alerta.historial.map((item, indice) => ({
      id: `historial-${indice}`,
      usuarioId: null,
      usuarioNombre: item.autor,
      accion: item.accion,
      createdAt: item.fecha,
    }));
  });
  readonly cargandoRevisiones = computed(
    () => this.revisionesRecurso.estado() === 'cargando',
  );

  private readonly especiesRecurso = consulta<EspeciesAlertaRespuesta>({
    fuente: () => this.urlSubrecurso('especies'),
    esquema: aEspeciesRespuesta,
  });

  readonly especiesAlerta = computed(() => this.especiesRecurso.valor()?.items ?? []);
  readonly catalogoEspecies = computed(
    () => this.especiesRecurso.valor()?.catalogo ?? [],
  );
  readonly cargandoEspecies = computed(
    () => this.especiesRecurso.estado() === 'cargando',
  );

  private readonly derivacionesRecurso = consulta<DerivacionesAlertaRespuesta>({
    fuente: () => this.urlSubrecurso('derivaciones'),
    esquema: aDerivacionesRespuesta,
  });

  readonly derivaciones = computed(() => this.derivacionesRecurso.valor()?.items ?? []);
  readonly areasDerivacion = computed(
    () => this.derivacionesRecurso.valor()?.areas ?? [],
  );
  readonly estadosDerivacion = computed<readonly OpcionSimple[]>(
    () =>
      this.derivacionesRecurso.valor()?.estados ?? [
        { valor: 'Pendiente', etiqueta: 'Pendiente' },
        { valor: 'En_atencion', etiqueta: 'En atención' },
        { valor: 'Atendida', etiqueta: 'Atendida' },
      ],
  );
  readonly cargandoDerivaciones = computed(
    () => this.derivacionesRecurso.estado() === 'cargando',
  );

  readonly destinatarioEditandoId = signal<string | null>(null);
  readonly borradorDestinatario = signal<DestinatarioBorrador>(destinatarioBorradorVacio());
  readonly guardandoDestinatario = signal(false);
  readonly errorDestinatario = signal<string | null>(null);
  readonly avisoDestinatario = signal<string | null>(null);
  readonly destinatarioAQuitar = signal<string | null>(null);
  readonly quitandoDestinatario = signal(false);

  readonly borradorRevision = signal('');
  readonly guardandoRevision = signal(false);
  readonly errorRevision = signal<string | null>(null);
  readonly avisoRevision = signal<string | null>(null);

  readonly especieSeleccionada = signal('');
  readonly guardandoEspecie = signal(false);
  readonly errorEspecie = signal<string | null>(null);
  readonly avisoEspecie = signal<string | null>(null);
  readonly quitandoEspecie = signal<number | null>(null);

  readonly derivacionEditandoId = signal<string | null>(null);
  readonly borradorDerivacion = signal<DerivacionBorrador>(derivacionBorradorVacio());
  readonly guardandoDerivacion = signal(false);
  readonly errorDerivacion = signal<string | null>(null);
  readonly avisoDerivacion = signal<string | null>(null);
  readonly derivacionAQuitar = signal<string | null>(null);
  readonly quitandoDerivacion = signal(false);

  private secuenciaLinea = 0;
  private readonly timersActor = new Map<number, ReturnType<typeof setTimeout>>();
  private readonly turnosActor = new Map<number, number>();
  private readonly ultimoTextoActor = new Map<number, string>();

  constructor() {
    afterNextRender(() => this.panel()?.nativeElement.focus({ preventScroll: true }));

    // Escape cierra la ficha aunque el foco esté dentro de un campo de texto.
    // La guarda de pila evita cerrar la ficha cuando encima hay WhatsApp,
    // triaje, archivo o la anulación.
    const alEscape = (evento: KeyboardEvent): void => {
      if (evento.key !== 'Escape') return;
      if (!esDialogoSuperior(this.panel()?.nativeElement)) return;
      evento.preventDefault();
      this.cerrarConSalida();
    };
    document.addEventListener('keydown', alEscape);
    this.destruccion.onDestroy(() => document.removeEventListener('keydown', alEscape));

    this.destruccion.onDestroy(() => {
      this.focoPrevio?.focus?.();
      for (const timer of this.timersActor.values()) clearTimeout(timer);
      this.timersActor.clear();
      if (this.timerDuplicados) clearTimeout(this.timerDuplicados);
      if (this.timerRegion) clearTimeout(this.timerRegion);
      if (this.timerMesa) clearTimeout(this.timerMesa);
    });

    // Tras un guardado correcto se cierra el formulario para mostrar lo ya persistido.
    effect(() => {
      if (!this.aviso()) return;
      this.editando.set(false);
      this.limpiarBusquedaActores();
    });

    // El caso leído se recuerda para no volver a pedirlo al reabrir la alerta.
    effect(() => {
      const caso = this.casoVinculadoRecurso.valor();
      if (caso) recordarCasoVinculado(caso);
    });

    // Siembra por alerta y modo. La firma evita reescribir lo que el usuario está
    // editando mientras la misma alerta sigue abierta.
    let firma: string | null = null;
    effect(() => {
      const alerta = this.alerta();
      const modo = this.modoInicial();
      const actual = alerta ? `${alerta.id}:${modo}` : null;
      if (actual === firma) return;
      firma = actual;
      if (!alerta) {
        this.editando.set(false);
        return;
      }
      this.sembrar(alerta);
      // El modo «editar» sólo aplica si el perfil puede modificar el contenido
      // y la ficha no está abierta en sólo lectura.
      this.editando.set(!this.soloLectura() && modo === 'editar' && this.puedeModificar());
    });

    // El alta se siembra limpia y con el caso del contexto, si lo hay. Nunca
    // pisa el formulario de una alerta existente que se está modificando.
    effect(() => {
      if (!this.esAlta()) return;
      const inicial = this.borradorInicial();
      if (inicial) {
        const territorios = territoriosDeInicial(inicial);
        const principal = territorioPrincipal(territorios);
        this.borradorAlta.set({
          ...borradorAltaVacio(),
          titulo: inicial.titulo ?? '',
          riesgo: (inicial.riesgo as Riesgo) ?? '',
          prioridad: (inicial.prioridad as PrioridadAlerta) ?? '',
          alcance:
            territorios.length > 0
              ? principal.alcance
              : ((inicial.alcance as AlcanceAlerta) ?? 'Nacional'),
          region: principal.region || (inicial.region ?? ''),
          provincia: principal.provincia || (inicial.provincia ?? ''),
          territorios,
          casoCode: inicial.casoCode ?? this.casoInicial().trim(),
          situacionActual: this.lineasDesdeTexto(inicial.situacionActual ?? ''),
          hechosRecientes: this.lineasDesdeTexto(inicial.hechosRecientes ?? ''),
          descripcionRiesgo: this.lineasDesdeTexto(inicial.descripcionRiesgo ?? ''),
          actoresClave: this.lineasDesdeArray(inicial.actoresClave ?? []),
          demandasInmediatas: this.demandasDesdeArray(inicial.demandasInmediatas ?? []),
          accionesSugeridas: this.lineasDesdeArray(inicial.accionesSugeridas ?? []),
        });
        this.distritoAlta.set(
          principal.distrito
            ? {
                tipo: 'distrito',
                id: principal.distrito.id,
                nombre: principal.distrito.nombre,
                region: principal.distrito.region ?? '',
                ruta: principal.distrito.nombre,
              }
            : null,
        );
      } else {
        this.borradorAlta.set({ ...borradorAltaVacio(), casoCode: this.casoInicial().trim() });
        this.distritoAlta.set(null);
      }
      this.mensajeLocal.set(null);
      this.limpiarDuplicados();
      this.limpiarMatchesActor();
    });

    // Cada línea de actor se contrasta con el Directorio cuando cambia su texto.
    effect(() => {
      if (!this.esFormulario()) return;
      const lineas = this.borradorAlta().actoresClave;
      const ids = new Set(lineas.map((linea) => linea.id));
      for (const linea of lineas) {
        if (this.ultimoTextoActor.get(linea.id) === linea.texto) continue;
        this.ultimoTextoActor.set(linea.id, linea.texto);
        this.programarMatchActor(linea);
      }
      for (const id of [...this.ultimoTextoActor.keys()]) {
        if (ids.has(id)) continue;
        this.ultimoTextoActor.delete(id);
        this.limpiarMatchActor(id);
      }
    });

    // Cuando responden los hechos del servidor se reemplazan las filas del
    // borrador, siempre que el usuario aún no las haya tocado. Cubre el caso de
    // abrir en modo «editar» antes de que llegue la API: sin esto, guardar las
    // filas sembradas desde el texto crearía duplicados en la tabla.
    effect(() => {
      const cargado = this.hechosServidor();
      const alerta = this.alerta();
      if (!cargado || !alerta || cargado.alertaId !== alerta.id) return;
      if (!this.editando() || this.hechosTocados()) return;
      this.sembrarHechos(alerta);
    });
  }

  /**
   * Prellena el borrador del formulario con la alerta abierta. Sirve tanto para
   * abrir en modo «editar» como para «Modificar contenido».
   */
  private sembrar(alerta: Alerta): void {
    this.mesaVinculada.set(null);
    const caso = this.casos().find((opcion) => opcion.codigo === alerta.casoCodigo);
    this.regionManual.set(
      Boolean(alerta.region && caso?.region && alerta.region !== caso.region),
    );
    this.avisoRegion.set(null);
    const territorios = territoriosDeAlerta(alerta);
    const principal = territorioPrincipal(territorios);
    this.borradorAlta.set({
      titulo: alerta.titulo ?? '',
      riesgo: alerta.riesgo,
      prioridad: alerta.prioridad ?? '',
      alcance: principal.alcance,
      region: principal.region || (alerta.region ?? ''),
      provincia: principal.provincia || (alerta.provincia ?? ''),
      territorios,
      casoCode: alerta.casoCodigo ?? '',
      situacionActual: this.lineasDesdeTexto(alerta.situacionActual),
      hechosRecientes: this.lineasDesdeTexto(alerta.hechosRecientes),
      descripcionRiesgo: this.lineasDesdeTexto(alerta.descripcionRiesgo),
      actoresClave: this.lineasDesdeArray(alerta.actoresClave),
      demandasInmediatas: this.demandasDesdeArray(alerta.demandasInmediatas),
      accionesSugeridas: this.lineasDesdeArray(alerta.accionesSugeridas),
    });
    this.distritoAlta.set(
      principal.distrito
        ? {
            tipo: 'distrito',
            id: principal.distrito.id,
            nombre: principal.distrito.nombre,
            region: principal.distrito.region ?? '',
            ruta: principal.distrito.nombre,
          }
        : null,
    );
    this.sembrarHechos(alerta);
    this.limpiarBusquedaActores();
    this.limpiarMatchesActor();
    this.mensajeLocal.set(null);
  }

  /* ---------------------------------------------------------------------- *
   * Presentación
   * ---------------------------------------------------------------------- */

  tituloVisible(alerta: Alerta): string {
    // `tituloLimpio` ya quita el 🔔 del prefijo «🔔 REPORTE DE ALERTA TEMPRANA |»;
    // el `replace` cubre un 🔔 inicial suelto para que el emoji no se duplique.
    const base =
      tituloLimpio(alerta.titulo)
        .replace(/^🔔\s*/u, '')
        .trim() ||
      alerta.codigo ||
      'Alerta sin título';
    return `${EMOJI_SECCION.alerta} ${base}`;
  }

  geografia(alerta: Alerta): string {
    return geografiaAlerta(alerta);
  }

  /**
   * Rótulo del estado en la ficha. Sólo aquí «Pendiente de revisión» se lee
   * como «Pendiente de aprobación»: en la tabla del listado se mantiene el
   * rótulo corto de `etiquetaEstado`.
   */
  estadoVisible(alerta: Alerta): string {
    if (alerta.estado === 'Pendiente') return 'Pendiente de aprobación';
    return etiquetaEstado(alerta.estado);
  }

  /** «Alto», «Moderado» o «Bajo»; se usa en el encabezado. */
  etiquetaRiesgo(riesgo: Riesgo): string {
    switch (riesgo) {
      case 'Alto':
        return 'Alto';
      case 'Medio':
        return 'Moderado';
      default:
        return 'Bajo';
    }
  }

  /**
   * Clases del texto de riesgo del encabezado. Sin `status-badge`: aquí no se
   * pinta píldora, sólo color.
   */
  claseRiesgoTexto(riesgo: Riesgo): string {
    return `alerta-riesgo risk-${claveRiesgo(riesgo)}`;
  }

  fecha(valor: string | null): string {
    return formatearFechaCorta(valor);
  }

  /* ---------------------------------------------------------------------- *
   * Formulario: campos simples
   * ---------------------------------------------------------------------- */

  campoAlta(clave: CampoAlta, evento: Event): void {
    const objetivo = evento.target as HTMLInputElement | HTMLSelectElement;
    const valor = objetivo.value;
    this.borradorAlta.update((actual) => ({ ...actual, [clave]: valor }));
    if (clave === 'region') this.regionManual.set(true);
    this.mensajeLocal.set(null);
    if (clave === 'titulo') this.programarDuplicados();
  }

  cambiarRiesgoAlta(evento: Event): void {
    const valor = (evento.target as HTMLSelectElement).value as Riesgo;
    this.borradorAlta.update((actual) => ({ ...actual, riesgo: valor }));
    this.mensajeLocal.set(null);
  }

  /** Cambia los territorios declarados y deriva alcance/región/provincia/distrito. */
  alCambiarTerritorios(territorios: readonly TerritorioAlerta[]): void {
    const lista = [...territorios];
    const principal = territorioPrincipal(lista);
    this.borradorAlta.update((actual) => ({
      ...actual,
      territorios: lista,
      alcance: principal.alcance,
      region: principal.region,
      provincia: principal.provincia,
    }));
    this.distritoAlta.set(
      principal.distrito
        ? {
            tipo: 'distrito',
            id: principal.distrito.id,
            nombre: principal.distrito.nombre,
            region: principal.distrito.region ?? '',
            ruta: principal.distrito.nombre,
          }
        : null,
    );
    this.mensajeLocal.set(null);
    this.programarDuplicados();
  }

  cambiarAlcanceAlta(evento: Event): void {
    const valor = (evento.target as HTMLSelectElement).value as AlcanceAlerta;
    this.borradorAlta.update((actual) => ({ ...actual, alcance: valor }));
    if (valor !== 'Distrito') this.distritoAlta.set(null);
    if (valor === 'Nacional') {
      this.regionManual.set(false);
      this.borradorAlta.update((actual) => ({ ...actual, region: '', provincia: '' }));
    }
    this.mensajeLocal.set(null);
    this.programarDuplicados();
  }

  alElegirDistritoAlta(opcion: OpcionTerritorio | null): void {
    const distrito = opcion?.tipo === 'distrito' ? opcion : null;
    this.distritoAlta.set(distrito);
    if (distrito) {
      const partes = partesDeRuta(distrito.ruta);
      this.borradorAlta.update((actual) => ({
        ...actual,
        region: distrito.region || partes.region || actual.region,
        provincia: partes.provincia || actual.provincia,
      }));
    }
    this.mensajeLocal.set(null);
    this.programarDuplicados();
  }

  /**
   * El buscador de territorio no ofrece provincias sueltas: se elige un distrito
   * de la provincia buscada y se guarda su provincia. Sin selección se limpia.
   */
  alElegirProvinciaAlta(opcion: OpcionTerritorio | null): void {
    const distrito = opcion?.tipo === 'distrito' ? opcion : null;
    const provincia = distrito
      ? (distrito.provincia ?? '').trim() || partesDeRuta(distrito.ruta).provincia
      : '';
    this.borradorAlta.update((actual) => ({
      ...actual,
      provincia,
      region: distrito?.region || actual.region,
    }));
    this.mensajeLocal.set(null);
  }

  cambiarCasoAlta(codigo: string): void {
    const caso = this.casos().find((opcion) => opcion.codigo === codigo);
    const regionCaso = (caso?.region ?? '').trim();
    this.borradorAlta.update((actual) => ({
      ...actual,
      casoCode: codigo,
      region: this.regionManual() ? actual.region : regionCaso || actual.region,
    }));
    this.mensajeLocal.set(null);

    const regionActual = this.borradorAlta().region.trim();
    if (regionCaso && regionActual && regionActual !== regionCaso) {
      this.mostrarAvisoRegion(
        `La región de la alerta (${regionActual}) difiere de la del caso (${regionCaso}).`,
      );
    } else {
      this.avisoRegion.set(null);
    }
  }

  /* -------------------------- Vínculos UI --------------------------- */

  alVincular(tipo: TipoEntidadVinculo): void {
    if (tipo !== 'caso' && tipo !== 'mesa') return;
    this.buscadorVinculo.set(tipo);
    if (tipo === 'caso') {
      this.consultaCaso.set('');
      return;
    }
    this.errorMesa.set(null);
    this.resultadosMesa.set([]);
    this.buscarMesaTexto('');
  }

  alBuscarCasoVinculo(termino: string): void {
    this.consultaCaso.set(termino);
  }

  alEscribirCaso(evento: Event): void {
    this.alBuscarCasoVinculo((evento.target as HTMLInputElement).value);
  }

  elegirCasoVinculo(opcion: OpcionEntidadVinculo): void {
    this.cambiarCasoAlta(opcion.codigo ?? opcion.id);
    this.cerrarBuscadorVinculo();
  }

  alBuscarMesa(termino: string): void {
    if (this.timerMesa) clearTimeout(this.timerMesa);
    this.timerMesa = setTimeout(() => {
      this.timerMesa = null;
      this.buscarMesaTexto(termino);
    }, 250);
  }

  private buscarMesaTexto(termino: string): void {
    const turno = ++this.turnoMesa;
    this.buscandoMesa.set(true);
    this.errorMesa.set(null);
    const url = urlConParametros(urlApi('/v1/mesas'), {
      q: termino.trim() || undefined,
      tamano: 8,
      pageSize: 8,
      pagina: 1,
      page: 1,
    });
    this.http.get<unknown>(url).subscribe({
      next: (bruto) => {
        if (turno !== this.turnoMesa) return;
        this.buscandoMesa.set(false);
        this.resultadosMesa.set(
          normalizarColeccion<unknown>(bruto)
            .elementos.map(aMesa)
            .map((mesa) => ({
              id: mesa.id,
              codigo: mesa.codigo,
              titulo: mesa.titulo,
            })),
        );
      },
      error: (fallo: unknown) => {
        if (turno !== this.turnoMesa) return;
        this.buscandoMesa.set(false);
        this.resultadosMesa.set([]);
        this.errorMesa.set(aErrorApi(fallo, 'No se pudieron buscar mesas.').message);
      },
    });
  }

  elegirMesaVinculo(opcion: OpcionEntidadVinculo): void {
    this.mesaVinculada.set({
      tipo: 'mesa',
      id: opcion.id,
      codigo: opcion.codigo ?? null,
      titulo: opcion.titulo ?? null,
    });
    this.cerrarBuscadorVinculo();
  }

  alQuitarVinculo(item: ItemVinculoSeccion): void {
    if (item.tipo === 'caso') {
      this.cambiarCasoAlta('');
    } else if (item.tipo === 'mesa') {
      this.mesaVinculada.set(null);
    }
  }

  alAbrirVinculo(item: ItemVinculoSeccion): void {
    if (item.tipo === 'caso') {
      const codigo = item.vinculo?.codigo ?? item.vinculo?.id;
      if (codigo) void this.router.navigate(['/casos', codigo]);
    } else if (item.tipo === 'mesa') {
      void this.router.navigate(['/repositorios/mesas']);
    }
  }

  cerrarBuscadorVinculo(): void {
    this.buscadorVinculo.set(null);
    this.consultaCaso.set('');
    this.resultadosMesa.set([]);
    this.errorMesa.set(null);
  }

  crearEntidad(tipo: TipoEntidadVinculo): void {
    this.cerrarBuscadorVinculo();
    void this.router.navigateByUrl(rutaCrearEntidad(tipo));
  }

  /** Muestra un aviso informativo que desaparece solo a los 4 segundos. */
  private mostrarAvisoRegion(texto: string): void {
    if (this.timerRegion) clearTimeout(this.timerRegion);
    this.avisoRegion.set(texto);
    this.timerRegion = setTimeout(() => {
      this.timerRegion = null;
      this.avisoRegion.set(null);
    }, 4000);
  }

  /**
   * Programa (con debounce) la consulta de duplicados del alta. Correr la
   * comprobación en cada tecla castigaría a la API; 400 ms basta para no
   * consultar mientras se escribe.
   */
  private programarDuplicados(): void {
    if (!this.esAlta()) return;
    if (this.timerDuplicados) clearTimeout(this.timerDuplicados);
    this.timerDuplicados = setTimeout(() => {
      this.timerDuplicados = null;
      this.consultarDuplicados();
    }, 400);
  }

  /** Descarta la consulta en vuelo y el aviso visible (al cerrar o reiniciar el alta). */
  private limpiarDuplicados(): void {
    if (this.timerDuplicados) {
      clearTimeout(this.timerDuplicados);
      this.timerDuplicados = null;
    }
    this.turnoDuplicados += 1;
    this.duplicadosAlta.set([]);
    this.verificandoDuplicados.set(false);
    this.errorDuplicados.set(null);
  }

  /**
   * Consulta `GET /v1/alerts/duplicados` con el título y el distrito en curso.
   *
   * Se dispara con el título de 12 caracteres o más, o con un distrito elegido
   * (aunque el título sea corto). La API exige un título no vacío, así que sin
   * título no se consulta: sólo se limpia el aviso anterior.
   */
  private consultarDuplicados(): void {
    if (!this.esAlta()) return;

    const titulo = this.borradorAlta().titulo.trim();
    const distrito = this.distritoAlta();
    const distritoId = distrito?.tipo === 'distrito' ? distrito.id : null;

    if (!titulo || (titulo.length < 12 && distritoId === null)) {
      this.turnoDuplicados += 1;
      this.duplicadosAlta.set([]);
      this.verificandoDuplicados.set(false);
      this.errorDuplicados.set(null);
      return;
    }

    const turno = ++this.turnoDuplicados;
    this.verificandoDuplicados.set(true);
    this.errorDuplicados.set(null);

    const url = urlConParametros(urlApi('/v1/alerts/duplicados'), { titulo, distritoId });

    this.http.get<unknown>(url).subscribe({
      next: (bruto) => {
        if (turno !== this.turnoDuplicados) return;
        this.verificandoDuplicados.set(false);
        this.duplicadosAlta.set(aDuplicadosAlerta(bruto).candidatos);
      },
      error: () => {
        if (turno !== this.turnoDuplicados) return;
        // El aviso es advisory: un fallo no impide registrar la alerta.
        this.verificandoDuplicados.set(false);
        this.errorDuplicados.set('No se pudieron verificar alertas parecidas.');
      },
    });
  }

  /** Rótulo legible del estado de triaje (la ficha sólo lo usa en lectura). */
  triajeLegible(estado: EstadoTriaje | null): string {
    return estado ? etiquetaTriaje(estado) : '';
  }

  /** Rótulo del criterio de similitud de un candidato a duplicado. */
  etiquetaCriterio(criterio: CriterioDuplicadoAlerta): string {
    return etiquetaCriterioAlerta(criterio);
  }

  /* ---------------------------------------------------------------------- *
   * Formulario: listas con «＋»
   * ---------------------------------------------------------------------- */

  agregarLinea(campo: CampoLinea): void {
    this.actualizarLineas(campo, (lineas) => [...lineas, this.nuevaLinea('')]);
  }

  /**
   * Edita «Situación actual» como un único texto. Se guarda en una sola línea
   * del borrador (contrato interno `Linea[]`), reutilizando su id para no
   * forzar el repintado del textarea en cada pulsación.
   */
  editarSituacion(evento: Event): void {
    const valor = (evento.target as HTMLTextAreaElement).value;
    const actual = this.borradorAlta();
    const id = actual.situacionActual[0]?.id ?? this.nuevaLinea('').id;
    this.borradorAlta.set({ ...actual, situacionActual: [{ id, texto: valor }] });
    this.mensajeLocal.set(null);
  }

  quitarLinea(campo: CampoLinea, id: number): void {
    this.actualizarLineas(campo, (lineas) => lineas.filter((linea) => linea.id !== id));
  }

  /**
   * Une la línea con la anterior: concatena su texto con un salto de línea y
   * elimina la fila actual. La primera fila no se puede unir hacia arriba.
   */
  fusionarLinea(campo: CampoLinea, id: number): void {
    this.actualizarLineas(campo, (lineas) => {
      const indice = lineas.findIndex((linea) => linea.id === id);
      if (indice <= 0) return lineas;
      const anterior = lineas[indice - 1];
      const actual = lineas[indice];
      const texto = [anterior.texto.trim(), actual.texto.trim()]
        .filter((parte) => parte.length > 0)
        .join('\n');
      const siguiente = [...lineas];
      siguiente[indice - 1] = { ...anterior, texto };
      siguiente.splice(indice, 1);
      return siguiente;
    });
  }

  editarLinea(campo: CampoLinea, id: number, evento: Event): void {
    const texto = (evento.target as HTMLInputElement | HTMLTextAreaElement).value;
    this.actualizarLineas(campo, (lineas) =>
      lineas.map((linea) => (linea.id === id ? { ...linea, texto } : linea)),
    );
  }

  /* ------------------------------- Demandas ------------------------------ */

  agregarDemanda(): void {
    this.secuenciaLinea += 1;
    const nueva: DemandaBorrador = {
      id: this.secuenciaLinea,
      organizacion: '',
      demanda: '',
    };
    this.borradorAlta.update((actual) => ({
      ...actual,
      demandasInmediatas: [...actual.demandasInmediatas, nueva],
    }));
    this.mensajeLocal.set(null);
  }

  quitarDemanda(id: number): void {
    this.borradorAlta.update((actual) => ({
      ...actual,
      demandasInmediatas: actual.demandasInmediatas.filter((fila) => fila.id !== id),
    }));
    this.demandaActorFiltro.update((actual) => {
      const siguiente = new Map(actual);
      siguiente.delete(id);
      return siguiente;
    });
    this.mensajeLocal.set(null);
  }

  editarDemanda(id: number, campo: 'organizacion' | 'demanda', evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    this.borradorAlta.update((actual) => ({
      ...actual,
      demandasInmediatas: actual.demandasInmediatas.map((fila) =>
        fila.id === id ? { ...fila, [campo]: valor } : fila,
      ),
    }));
    this.mensajeLocal.set(null);
  }

  /* -------------------------------- Hechos ------------------------------- */

  agregarHecho(): void {
    this.secuenciaHecho += 1;
    this.hechosBorrador.update((filas) => [
      ...filas,
      {
        clave: this.secuenciaHecho,
        id: null,
        fecha: '',
        descripcion: '',
        fechaOriginal: '',
        descripcionOriginal: '',
      },
    ]);
    this.hechosTocados.set(true);
    this.mensajeLocal.set(null);
  }

  editarHecho(clave: number, campo: 'fecha' | 'descripcion', evento: Event): void {
    const valor = (evento.target as HTMLInputElement | HTMLTextAreaElement).value;
    this.hechosBorrador.update((filas) =>
      filas.map((fila) => (fila.clave === clave ? { ...fila, [campo]: valor } : fila)),
    );
    this.hechosTocados.set(true);
    this.mensajeLocal.set(null);
  }

  quitarHecho(clave: number): void {
    this.hechosBorrador.update((filas) => filas.filter((fila) => fila.clave !== clave));
    this.hechosTocados.set(true);
    this.mensajeLocal.set(null);
  }

  /* ---------------------------------------------------------------------- *
   * Reporte de alerta pegado
   * ---------------------------------------------------------------------- */

  editarReporte(evento: Event): void {
    this.reportePegado.set((evento.target as HTMLTextAreaElement).value);
    this.reporteAviso.set(null);
  }

  async copiarPlantillaAlerta(): Promise<void> {
    const copiado = await copiarAlPortapapeles(PLANTILLA_ALERTA_TEMPRANA);
    this.reporteAviso.set(
      copiado
        ? 'Plantilla copiada al portapapeles.'
        : 'No se pudo copiar la plantilla; copie el texto manualmente.',
    );
  }

  /**
   * Envía el reporte pegado a `POST /v1/alerts/ia/extraer` y muestra la
   * propuesta para revisión humana. Nunca guarda la alerta.
   */
  procesarConIa(): void {
    if (this.procesandoIa()) return;
    const texto = this.reportePegado().trim();
    if (!texto) {
      this.errorIa.set('Pegue el reporte de alerta antes de procesar con IA.');
      return;
    }
    this.procesandoIa.set(true);
    this.errorIa.set(null);
    this.reporteAviso.set(null);

    const cuerpo: { texto: string; alertaId?: string } = { texto };
    const alerta = this.alerta();
    if (alerta?.id) cuerpo.alertaId = alerta.id;

    this.http
      .post<unknown>(urlApi('/v1/alerts/ia/extraer'), cuerpo)
      .pipe(takeUntilDestroyed(this.destruccion))
      .subscribe({
        next: (bruto) => {
          this.procesandoIa.set(false);
          const respuesta = aRespuestaExtraccionAlertaIa(bruto);
          if (!respuesta) {
            this.errorIa.set(
              'La IA no devolvió una propuesta reconocible. Revise el reporte e intente de nuevo.',
            );
            return;
          }
          this.propuestaIa.set(respuesta);
          this.aplicarPropuestaIa(respuesta);
          this.reporteAviso.set(
            'Propuesta de IA aplicada al formulario. Revise y confirme antes de guardar.',
          );
        },
        error: (fallo: unknown) => {
          this.procesandoIa.set(false);
          this.errorIa.set(
            aErrorApi(fallo, 'No se pudo procesar el reporte con IA.').message,
          );
        },
      });
  }

  /** Reaplica la propuesta de IA al formulario (sin guardar). */
  aplicarPropuestaPendiente(): void {
    const propuesta = this.propuestaIa();
    if (!propuesta) return;
    this.aplicarPropuestaIa(propuesta);
    this.reporteAviso.set(
      'Propuesta de IA aplicada al formulario. Revise y confirme antes de guardar.',
    );
  }

  /** Oculta la propuesta; los campos prellenados quedan para revisión manual. */
  descartarPropuestaIa(): void {
    this.propuestaIa.set(null);
    this.errorIa.set(null);
    this.reporteAviso.set(
      'Propuesta de IA descartada. Revise los campos del formulario antes de guardar.',
    );
  }

  /**
   * Vuelca la propuesta de IA en el borrador. Es el mismo reparto que
   * `aplicarReporte`, pero con los campos que devuelve el LLM (riesgo,
   * prioridad, alcance, territorios, caso y listas). No guarda nada.
   */
  private aplicarPropuestaIa(respuesta: RespuestaExtraccionAlertaIa): void {
    const p = respuesta.propuesta;
    const enAlta = this.esAlta();
    const riesgo =
      p.riesgo === 'Bajo' || p.riesgo === 'Medio' || p.riesgo === 'Alto'
        ? p.riesgo
        : null;
    const prioridad =
      p.prioridad === 'Crítica inmediata' ||
      p.prioridad === 'Urgente' ||
      p.prioridad === 'Temprana' ||
      p.prioridad === 'Seguimiento'
        ? p.prioridad
        : null;
    const alcance =
      p.alcance === 'Distrito' || p.alcance === 'Región' || p.alcance === 'Nacional'
        ? p.alcance
        : null;

    const territorios: TerritorioAlerta[] = [];
    if (p.region) {
      territorios.push({ nivel: 'region', id: 0, nombre: p.region });
    }
    if (p.provincia) {
      territorios.push({
        nivel: 'provincia',
        id: 0,
        nombre: p.provincia,
        region: p.region ?? undefined,
      });
    }
    if (p.distrito) {
      territorios.push({
        nivel: 'distrito',
        id: 0,
        nombre: p.distrito,
        provincia: p.provincia ?? undefined,
        region: p.region ?? undefined,
        ubigeo: null,
      });
    }

    const principal = territorioPrincipal(territorios);
    const alcanceFinal =
      alcance ?? (territorios.length ? principal.alcance : null);

    this.borradorAlta.update((actual) => ({
      ...actual,
      titulo: p.titulo ?? actual.titulo,
      riesgo: riesgo ?? actual.riesgo,
      prioridad: prioridad ?? actual.prioridad,
      alcance: alcanceFinal ?? actual.alcance,
      region: p.region ?? (principal.region || actual.region),
      provincia: p.provincia ?? (principal.provincia || actual.provincia),
      territorios: territorios.length ? territorios : actual.territorios,
      casoCode: p.casoCode ?? actual.casoCode,
      situacionActual: p.situacionActual
        ? this.lineasDesdeTexto(p.situacionActual)
        : actual.situacionActual,
      hechosRecientes: enAlta
        ? p.hechosRecientes.length
          ? p.hechosRecientes.map((hecho) =>
              this.nuevaLinea(
                hecho.fecha
                  ? `${formatearFechaCorta(hecho.fecha)} — ${hecho.descripcion}`
                  : hecho.descripcion,
              ),
            )
          : actual.hechosRecientes
        : actual.hechosRecientes,
      descripcionRiesgo: p.descripcionRiesgo
        ? this.lineasDesdeTexto(p.descripcionRiesgo)
        : actual.descripcionRiesgo,
      actoresClave: p.actoresClave.length
        ? this.lineasDesdeArray(p.actoresClave)
        : actual.actoresClave,
      demandasInmediatas: p.demandasInmediatas.length
        ? p.demandasInmediatas.map((fila) => {
            this.secuenciaLinea += 1;
            return {
              id: this.secuenciaLinea,
              organizacion: fila.organizacion ?? '',
              demanda: fila.demanda,
            };
          })
        : actual.demandasInmediatas,
      accionesSugeridas: p.accionesSugeridas.length
        ? this.lineasDesdeArray(p.accionesSugeridas)
        : actual.accionesSugeridas,
    }));

    if (territorios.length) this.distritoAlta.set(null);

    if (!enAlta && p.hechosRecientes.length) {
      this.hechosBorrador.set(
        p.hechosRecientes.map((hecho) => {
          this.secuenciaHecho += 1;
          return {
            clave: this.secuenciaHecho,
            id: null,
            fecha: hecho.fecha ?? '',
            descripcion: hecho.descripcion,
            fechaOriginal: '',
            descripcionOriginal: '',
          };
        }),
      );
      this.hechosTocados.set(true);
    }

    this.mensajeLocal.set(null);
    this.programarDuplicados();
  }

  /** Etiqueta legible de un campo de la propuesta de alerta. */
  etiquetaCampoIa(campo: string | null): string {
    if (!campo) return 'General';
    const mapa: Record<string, string> = {
      titulo: 'Título',
      fechaReporte: 'Fecha de reporte',
      riesgo: 'Riesgo de escalamiento',
      prioridad: 'Prioridad',
      alcance: 'Alcance',
      region: 'Región',
      provincia: 'Provincia',
      distrito: 'Distrito',
      casoCode: 'Caso vinculado',
      situacionActual: 'Situación actual',
      hechosRecientes: 'Hechos recientes',
      descripcionRiesgo: 'Descripción del riesgo',
      actoresClave: 'Actores clave',
      demandasInmediatas: 'Demandas inmediatas',
      accionesSugeridas: 'Acciones sugeridas',
    };
    return mapa[campo] ?? campo;
  }

  /**
   * Reparte el reporte pegado en los campos del borrador.
   *
   * En el alta los hechos se guardan como texto (`hechosRecientes`), con la
   * fecha en formato compacto para que `partirHecho` la recupere al releer. En
   * la edición se vierten en la tabla de hechos y se marcan como tocados para
   * que se persistan al guardar.
   */
  aplicarReporte(): void {
    const datos = parsearPlantillaAlerta(this.reportePegado());
    if (!datos) {
      this.reporteAviso.set(
        'No se reconoció un reporte de alerta en el texto. Revise que incluya el título o las secciones.',
      );
      return;
    }

    const alcance = alcanceDesdeAmbito(datos.ambito);
    const enAlta = this.esAlta();

    this.borradorAlta.update((actual) => ({
      ...actual,
      titulo: datos.titulo ?? actual.titulo,
      alcance: alcance ?? actual.alcance,
      situacionActual: datos.situacionActual.map((linea) => this.nuevaLinea(linea)),
      descripcionRiesgo: datos.riesgos.map((linea) => this.nuevaLinea(linea)),
      actoresClave: datos.actores.map((linea) => this.nuevaLinea(linea)),
      demandasInmediatas: datos.demandas.map((fila) => {
        this.secuenciaLinea += 1;
        return { id: this.secuenciaLinea, organizacion: fila.organizacion, demanda: fila.demanda };
      }),
      accionesSugeridas: datos.acciones.map((linea) => this.nuevaLinea(linea)),
      hechosRecientes: enAlta
        ? datos.hechos.map((hecho) =>
            this.nuevaLinea(
              hecho.fecha ? `${formatearFechaCorta(hecho.fecha)} — ${hecho.texto}` : hecho.texto,
            ),
          )
        : actual.hechosRecientes,
    }));

    if (!enAlta) {
      this.hechosBorrador.set(
        datos.hechos.map((hecho) => {
          this.secuenciaHecho += 1;
          return {
            clave: this.secuenciaHecho,
            id: null,
            fecha: hecho.fecha ?? '',
            descripcion: hecho.texto,
            fechaOriginal: '',
            descripcionOriginal: '',
          };
        }),
      );
      this.hechosTocados.set(true);
    }

    this.reporteAviso.set(
      `Reporte aplicado: ${datos.situacionActual.length} de situación, ${datos.hechos.length} hechos, ` +
        `${datos.actores.length} actores, ${datos.demandas.length} demandas, ` +
        `${datos.riesgos.length} riesgos y ${datos.acciones.length} acciones.`,
    );
    this.mensajeLocal.set(null);
    this.programarDuplicados();
  }

  private actualizarLineas(campo: CampoLinea, transformar: (lineas: Linea[]) => Linea[]): void {
    const actual = this.borradorAlta();
    const lineas = transformar(actual[campo]);
    this.borradorAlta.set({
      ...actual,
      situacionActual: campo === 'situacionActual' ? lineas : actual.situacionActual,
      hechosRecientes: campo === 'hechosRecientes' ? lineas : actual.hechosRecientes,
      descripcionRiesgo: campo === 'descripcionRiesgo' ? lineas : actual.descripcionRiesgo,
      actoresClave: campo === 'actoresClave' ? lineas : actual.actoresClave,
      accionesSugeridas: campo === 'accionesSugeridas' ? lineas : actual.accionesSugeridas,
    });
    this.mensajeLocal.set(null);
  }

  private nuevaLinea(texto: string): Linea {
    this.secuenciaLinea += 1;
    return { id: this.secuenciaLinea, texto };
  }

  private lineasDesdeTexto(valor: string | null): Linea[] {
    return (valor ?? '')
      .split('\n')
      .map((linea) => linea.trim())
      .filter((linea) => linea.length > 0)
      .map((linea) => this.nuevaLinea(linea));
  }

  private lineasDesdeArray(valores: readonly string[]): Linea[] {
    return valores
      .map((valor) => valor.trim())
      .filter((valor) => valor.length > 0)
      .map((valor) => this.nuevaLinea(valor));
  }

  /**
   * «Organización: demanda» → dos campos. Sin dos puntos, todo el texto queda
   * como demanda y la organización vacía, para no inventar un solicitante.
   */
  private demandasDesdeArray(valores: readonly string[]): DemandaBorrador[] {
    return valores
      .map((valor) => valor.trim())
      .filter((valor) => valor.length > 0)
      .map((valor) => {
        this.secuenciaLinea += 1;
        const corte = valor.indexOf(':');
        if (corte > 0) {
          return {
            id: this.secuenciaLinea,
            organizacion: valor.slice(0, corte).trim(),
            demanda: valor.slice(corte + 1).trim(),
          };
        }
        return { id: this.secuenciaLinea, organizacion: '', demanda: valor };
      });
  }

  /**
   * Vuelve a «Organización: demanda» sólo con lo que haya. Antes de este cambio
   * el borrador guardaba líneas sueltas; el repositorio sigue recibiendo un
   * arreglo de textos, así que el contrato con la API no cambia.
   */
  private textoDesdeDemandas(demandas: readonly DemandaBorrador[]): string[] | null {
    const lineas = demandas
      .map((fila) => {
        const organizacion = fila.organizacion.trim();
        const demanda = fila.demanda.trim();
        if (organizacion && demanda) return `${organizacion}: ${demanda}`;
        return demanda || organizacion;
      })
      .filter((linea) => linea.length > 0);
    return lineas.length ? lineas : null;
  }

  private textoDesdeLineas(lineas: readonly Linea[]): string {
    return lineas
      .map((linea) => linea.texto.trim())
      .filter((texto) => texto.length > 0)
      .join('\n');
  }

  private jsonDesdeLineas(lineas: readonly Linea[]): string[] | null {
    return aJsonLineas(lineas.map((linea) => linea.texto));
  }

  /* ---------------------------------------------------------------------- *
   * Actores clave: búsqueda por fila y grado de coincidencia
   *
   * `core.alertas_tempranas.actores_clave` sigue siendo `jsonb` de texto libre;
   * el match con el Directorio es una ayuda visual y no un vínculo con FK.
   * ---------------------------------------------------------------------- */

  matchActor(lineaId: number): MatchActor | null {
    return this.matchesActor().get(lineaId) ?? null;
  }

  sugerenciasDeLinea(lineaId: number): readonly ActorOpcion[] {
    return this.sugerenciasActor().get(lineaId) ?? [];
  }

  activarLineaActor(lineaId: number): void {
    this.actorLineaActiva.set(lineaId);
  }

  cerrarSugerenciasActor(lineaId: number): void {
    setTimeout(() => {
      if (this.actorLineaActiva() === lineaId) this.actorLineaActiva.set(null);
    }, 150);
  }

  limpiarBusquedaActores(): void {
    this.actorLineaActiva.set(null);
    this.demandaActorActiva.set(null);
  }

  private programarMatchActor(linea: Linea): void {
    const nombre = nombreDeLineaActor(linea.texto);
    if (!nombre) {
      this.limpiarMatchActor(linea.id);
      return;
    }
    const timer = this.timersActor.get(linea.id);
    if (timer) clearTimeout(timer);
    this.timersActor.set(
      linea.id,
      setTimeout(() => {
        this.timersActor.delete(linea.id);
        this.buscarMatchActor(linea.id, nombre);
      }, 300),
    );
  }

  private buscarMatchActor(lineaId: number, nombre: string): void {
    const turno = (this.turnosActor.get(lineaId) ?? 0) + 1;
    this.turnosActor.set(lineaId, turno);
    this.actualizarMatchActor(lineaId, { estado: 'buscando', actor: null, puntaje: 0 });

    const url = urlConParametros(urlApi('/v1/actors'), { q: nombre, pageSize: '10' });
    this.http
      .get<unknown>(url)
      .pipe(takeUntilDestroyed(this.destruccion))
      .subscribe({
      next: (bruto) => {
        if (this.turnosActor.get(lineaId) !== turno) return;
        const candidatos = aOpciones(bruto);
        let mejor: ActorOpcion | null = null;
        let mejorPuntaje = 0;
        for (const candidato of candidatos) {
          const puntaje = similitudNombreActor(nombre, candidato.nombre);
          if (puntaje > mejorPuntaje) {
            mejorPuntaje = puntaje;
            mejor = candidato;
          }
        }
        const estado: EstadoMatchActor =
          mejor && mejorPuntaje >= 0.9
            ? 'total'
            : mejor && mejorPuntaje >= 0.65
              ? 'parcial'
              : 'ninguno';
        this.actualizarMatchActor(lineaId, { estado, actor: mejor, puntaje: mejorPuntaje });
        this.actualizarSugerenciasActor(lineaId, candidatos);
      },
      error: () => {
        if (this.turnosActor.get(lineaId) !== turno) return;
        this.actualizarMatchActor(lineaId, { estado: 'ninguno', actor: null, puntaje: 0 });
        this.actualizarSugerenciasActor(lineaId, []);
      },
    });
  }

  private actualizarMatchActor(lineaId: number, match: MatchActor): void {
    this.matchesActor.update((actual) => {
      const siguiente = new Map(actual);
      siguiente.set(lineaId, match);
      return siguiente;
    });
  }

  private actualizarSugerenciasActor(lineaId: number, candidatos: readonly ActorOpcion[]): void {
    this.sugerenciasActor.update((actual) => {
      const siguiente = new Map(actual);
      siguiente.set(lineaId, candidatos);
      return siguiente;
    });
  }

  private limpiarMatchActor(lineaId: number): void {
    const timer = this.timersActor.get(lineaId);
    if (timer) clearTimeout(timer);
    this.timersActor.delete(lineaId);
    this.turnosActor.set(lineaId, (this.turnosActor.get(lineaId) ?? 0) + 1);
    this.matchesActor.update((actual) => {
      const siguiente = new Map(actual);
      siguiente.delete(lineaId);
      return siguiente;
    });
    this.sugerenciasActor.update((actual) => {
      const siguiente = new Map(actual);
      siguiente.delete(lineaId);
      return siguiente;
    });
  }

  private limpiarMatchesActor(): void {
    for (const timer of this.timersActor.values()) clearTimeout(timer);
    this.timersActor.clear();
    this.turnosActor.clear();
    this.ultimoTextoActor.clear();
    this.matchesActor.set(new Map());
    this.sugerenciasActor.set(new Map());
    this.actorLineaActiva.set(null);
  }

  /** Selecciona un actor del Directorio para una línea concreta. */
  elegirActorLinea(lineaId: number, actor: ActorOpcion): void {
    const texto = lineaActorDirectorio(actor);
    this.ultimoTextoActor.set(lineaId, texto);
    this.actualizarLineas('actoresClave', (lineas) =>
      lineas.map((linea) => (linea.id === lineaId ? { ...linea, texto } : linea)),
    );
    this.actualizarMatchActor(lineaId, { estado: 'total', actor, puntaje: 1 });
    this.actualizarSugerenciasActor(lineaId, []);
    this.actorLineaActiva.set(null);
  }

  abrirAltaActorParaLinea(linea: Linea): void {
    this.actorParaAlta.set({ lineaId: linea.id, nombre: nombreDeLineaActor(linea.texto) });
    this.altaActorAbierta.set(true);
  }

  cerrarAltaActor(): void {
    this.altaActorAbierta.set(false);
    this.actorParaAlta.set(null);
  }

  /** El alta rápida ya guardó el actor: la línea queda con match total. */
  alCrearActor(actor: ActorDirectorio): void {
    const pendiente = this.actorParaAlta();
    this.altaActorAbierta.set(false);
    this.actorParaAlta.set(null);
    if (!pendiente) return;
    const opcion: ActorOpcion = {
      id: actor.id,
      nombre: actor.nombre,
      tipo: actor.tipo,
      institucion: actor.organizacionAncla ?? actor.distrito ?? null,
      cargo: actor.cargo,
      telefono: actor.telefono ?? null,
    };
    this.elegirActorLinea(pendiente.lineaId, opcion);
  }

  /** Actores de «Actores clave» con coincidencia total, para las demandas. */
  readonly actoresAceptados = computed<readonly ActorOpcion[]>(() => {
    const matches = this.matchesActor();
    const actores: ActorOpcion[] = [];
    const vistos = new Set<string>();
    for (const linea of this.borradorAlta().actoresClave) {
      const match = matches.get(linea.id);
      if (!match?.actor || match.estado !== 'total') continue;
      if (vistos.has(match.actor.id)) continue;
      vistos.add(match.actor.id);
      actores.push(match.actor);
    }
    return actores;
  });

  activarDemandaActor(id: number): void {
    this.demandaActorActiva.set(id);
  }

  cerrarDemandaActor(id: number): void {
    setTimeout(() => {
      if (this.demandaActorActiva() === id) this.demandaActorActiva.set(null);
    }, 150);
  }

  alEscribirOrganizacionDemanda(id: number, evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    this.demandaActorFiltro.update((actual) => {
      const siguiente = new Map(actual);
      siguiente.set(id, valor);
      return siguiente;
    });
    this.editarDemanda(id, 'organizacion', evento);
  }

  sugerenciasDemanda(id: number): readonly ActorOpcion[] {
    const filtro = (this.demandaActorFiltro().get(id) ?? '').trim();
    const actores = this.actoresAceptados();
    if (!filtro) return actores.slice(0, 8);
    const norm = normalizarNombreActor(filtro);
    return actores
      .filter((actor) =>
        normalizarNombreActor(`${actor.nombre} ${actor.institucion ?? ''}`).includes(norm),
      )
      .slice(0, 8);
  }

  elegirActorDemanda(id: number, actor: ActorOpcion): void {
    const texto = etiquetaSolicitante(actor);
    this.borradorAlta.update((actual) => ({
      ...actual,
      demandasInmediatas: actual.demandasInmediatas.map((fila) =>
        fila.id === id ? { ...fila, organizacion: texto } : fila,
      ),
    }));
    this.demandaActorFiltro.update((actual) => {
      const siguiente = new Map(actual);
      siguiente.delete(id);
      return siguiente;
    });
    this.demandaActorActiva.set(null);
    this.mensajeLocal.set(null);
  }

  /* ---------------------------------------------------------------------- *
   * Guardado
   * ---------------------------------------------------------------------- */

  alEnviarAlta(evento: Event): void {
    evento.preventDefault();
    void this.guardarAlta();
  }

  async guardarAlta(): Promise<void> {
    if (!this.puedeModificar() || this.guardando() || this.guardandoHechos()) return;

    const borrador = this.borradorAlta();
    const titulo = borrador.titulo.trim();
    if (!titulo) {
      this.mensajeLocal.set('El título es obligatorio para registrar la alerta.');
      return;
    }

    if (!borrador.riesgo) {
      this.mensajeLocal.set('El nivel de riesgo es obligatorio.');
      return;
    }

    if (!borrador.alcance) {
      this.mensajeLocal.set('El alcance geográfico es obligatorio.');
      return;
    }

    if (this.esAlta()) {
      const cuerpo: AltaAlerta = {
        titulo,
        riesgo: borrador.riesgo,
        alcance: borrador.alcance,
        territorios: borrador.territorios,
      };

      const fechaReporte = this.borradorInicial()?.fechaReporte?.trim();
      if (fechaReporte) cuerpo.fechaReporte = fechaReporte;


      const distrito = this.distritoAlta();
      if (distrito?.tipo === 'distrito') cuerpo.distritoId = distrito.id;

      const caso = borrador.casoCode.trim();
      if (caso) cuerpo.casoCode = caso;

      const region = borrador.region.trim();
      if (region) cuerpo.region = region;

      const provincia = borrador.provincia.trim();
      if (provincia) cuerpo.provincia = provincia;

      const descripcion = this.textoDesdeLineas(borrador.descripcionRiesgo);
      if (descripcion) cuerpo.descripcionRiesgo = descripcion;

      const hechos = this.textoDesdeLineas(borrador.hechosRecientes);
      if (hechos) cuerpo.hechosRecientes = hechos;

      const situacion = this.textoDesdeLineas(borrador.situacionActual);
      if (situacion) cuerpo.situacionActual = situacion;

      const actores = this.jsonDesdeLineas(borrador.actoresClave);
      if (actores) cuerpo.actoresClave = actores;

      const demandas = this.textoDesdeDemandas(borrador.demandasInmediatas);
      if (demandas) cuerpo.demandasInmediatas = demandas;

      const sugeridas = this.jsonDesdeLineas(borrador.accionesSugeridas);
      if (sugeridas) cuerpo.accionesSugeridas = sugeridas;

      this.mensajeLocal.set(null);
      this.registrar.emit(cuerpo);
      return;
    }

    const alerta = this.alerta();
    if (!alerta) return;

    const patch = this.patchDesdeBorrador(alerta, borrador, titulo);
    const hayHechos = this.hayCambiosHechos();

    if (Object.keys(patch).length === 0 && !hayHechos) {
      this.mensajeLocal.set('No hay cambios que guardar.');
      return;
    }

    this.mensajeLocal.set(null);

    // Los hechos se escriben uno a uno; si alguno falla no se emite el PATCH para
    // no dejar la ficha a medias entre dos estados.
    if (hayHechos) {
      try {
        await this.persistirHechos(alerta.id);
      } catch (fallo) {
        this.errorHechos.set(aErrorApi(fallo).message);
        return;
      }
    }

    if (Object.keys(patch).length > 0) {
      this.guardar.emit(patch);
      return;
    }

    // Sólo se guardaron hechos: no hay PATCH que emitir, pero sí que cerrar el
    // formulario para mostrar la ficha ya persistida.
    this.editando.set(false);
    this.mensajeLocal.set('Hechos guardados.');
  }

  /** `PatchAlerta` con sólo las claves cuyo valor difiere de la alerta abierta. */
  private patchDesdeBorrador(alerta: Alerta, borrador: BorradorAlta, titulo: string): PatchAlerta {
    const patch: PatchAlerta = {};

    const tituloCambio = diferenciaTexto(titulo, alerta.titulo);
    if (tituloCambio !== undefined) patch.titulo = tituloCambio;

    if (borrador.riesgo && borrador.riesgo !== alerta.riesgo) patch.riesgo = borrador.riesgo;
    if (borrador.alcance && borrador.alcance !== alerta.alcance) {
      patch.alcance = borrador.alcance;
    }

    const region = diferenciaTexto(borrador.region, alerta.region);
    if (region !== undefined) patch.region = region;

    const provincia = diferenciaTexto(borrador.provincia, alerta.provincia);
    if (provincia !== undefined) patch.provincia = provincia;

    const caso = diferenciaTexto(borrador.casoCode, alerta.casoCodigo);
    if (caso !== undefined) patch.casoCode = caso;

    const distrito = this.distritoAlta();
    const distritoId = distrito?.tipo === 'distrito' ? distrito.id : null;
    if (distritoId !== alerta.distritoId) patch.distritoId = distritoId;

    if (JSON.stringify(borrador.territorios) !== JSON.stringify(alerta.territorios)) {
      patch.territorios = borrador.territorios;
    }

    const situacion = diferenciaTexto(
      this.textoDesdeLineas(borrador.situacionActual),
      alerta.situacionActual,
    );
    if (situacion !== undefined) patch.situacionActual = situacion;

    const descripcion = diferenciaTexto(
      this.textoDesdeLineas(borrador.descripcionRiesgo),
      alerta.descripcionRiesgo,
    );
    if (descripcion !== undefined) patch.descripcionRiesgo = descripcion;

    const actores = this.jsonDesdeLineas(borrador.actoresClave);
    if ((actores ?? []).join('\n') !== alerta.actoresClave.join('\n')) {
      patch.actoresClave = actores;
    }

    const demandas = this.textoDesdeDemandas(borrador.demandasInmediatas);
    if ((demandas ?? []).join('\n') !== alerta.demandasInmediatas.join('\n')) {
      patch.demandasInmediatas = demandas;
    }

    const sugeridas = this.jsonDesdeLineas(borrador.accionesSugeridas);
    if ((sugeridas ?? []).join('\n') !== alerta.accionesSugeridas.join('\n')) {
      patch.accionesSugeridas = sugeridas;
    }

    return patch;
  }

  /* ---------------------------------------------------------------------- *
   * Hechos: lectura y persistencia
   * ---------------------------------------------------------------------- */

  /** Hechos cargados, sólo si pertenecen a la alerta indicada. */
  private hechosDe(alerta: Alerta): HechosCargados | null {
    const cargado = this.hechosServidor();
    return cargado && cargado.alertaId === alerta.id ? cargado : null;
  }

  private hechoDesdeApi(hecho: HechoApi): HechoBorrador {
    this.secuenciaHecho += 1;
    const fecha = hecho.fecha ?? '';
    return {
      clave: this.secuenciaHecho,
      id: hecho.id,
      fecha,
      descripcion: hecho.descripcion,
      fechaOriginal: fecha,
      descripcionOriginal: hecho.descripcion,
    };
  }

  /**
   * Siembra el borrador de hechos. Con filas del servidor manda la tabla; si la
   * alerta nunca se inicializó se parte del texto heredado (se migra en el
   * primer guardado de hechos); si ya se inicializó y está vacía, no se inventa
   * nada. En todos los casos se pide/refresca la lista propia.
   */
  private sembrarHechos(alerta: Alerta): void {
    const cargado = this.hechosDe(alerta);
    const filas =
      cargado && cargado.items.length > 0
        ? cargado.items.map((hecho) => this.hechoDesdeApi(hecho))
        : cargado?.inicializada
          ? []
          : this.hechosDesdeTexto(alerta);

    this.hechosBorrador.set(filas);
    this.hechosOriginales.set(
      filas.filter((fila) => fila.id !== null).map((fila) => fila.id as string),
    );
    this.hechosTocados.set(false);
    this.errorHechos.set(null);
    this.cargarHechos(alerta.id);
  }

  /** Relato heredado → filas sin id, que se crearán al guardar. */
  private hechosDesdeTexto(alerta: Alerta): HechoBorrador[] {
    return hechosComoLineas(alerta.hechosRecientes, alerta.fechaReporte).map((hecho) => {
      this.secuenciaHecho += 1;
      const fecha = hecho.fecha ?? '';
      return {
        clave: this.secuenciaHecho,
        id: null,
        fecha,
        descripcion: hecho.texto,
        fechaOriginal: '',
        descripcionOriginal: '',
      };
    });
  }

  /** `true` si el usuario tocó hechos y el resultado difiere de lo persistido. */
  private hayCambiosHechos(): boolean {
    if (!this.hechosTocados()) return false;

    const conservados = new Set(
      this.hechosBorrador()
        .map((fila) => fila.id)
        .filter((id): id is string => id !== null),
    );
    if (this.hechosOriginales().some((id) => !conservados.has(id))) return true;

    return this.hechosBorrador().some((fila) =>
      fila.id === null
        ? fila.descripcion.trim().length > 0
        : fila.descripcion.trim() !== fila.descripcionOriginal ||
          (fila.fecha || '') !== fila.fechaOriginal,
    );
  }

  /**
   * Aplica los cambios de hechos contra la API: baja lógica de los quitados,
   * alta de los nuevos y edición de los que cambiaron. Cada petición recompone
   * `hechos_recientes` en el servidor; al terminar se recarga la lista propia.
   */
  private async persistirHechos(alertaId: string): Promise<void> {
    this.guardandoHechos.set(true);
    this.errorHechos.set(null);

    const lista = urlApi(`/v1/alerts/${encodeURIComponent(alertaId)}/hechos`);
    const urlHecho = (hechoId: string) =>
      urlApi(`/v1/alerts/${encodeURIComponent(alertaId)}/hechos/${encodeURIComponent(hechoId)}`);

    try {
      const filas = this.hechosBorrador();

      const vacia = filas.find((fila) => fila.id !== null && !fila.descripcion.trim());
      if (vacia) {
        throw new Error('La descripción de un hecho no puede quedar vacía.');
      }

      const conservados = new Set(
        filas.map((fila) => fila.id).filter((id): id is string => id !== null),
      );
      const quitados = this.hechosOriginales().filter((id) => !conservados.has(id));

      for (const id of quitados) {
        try {
          await firstValueFrom(
            this.http.delete(urlHecho(id), { body: { motivo: MOTIVO_QUITAR_HECHO } }),
          );
        } catch (fallo) {
          // Un 404 significa que ya no estaba (p. ej. reintento tras un fallo
          // parcial): la baja ya está aplicada y no debe bloquear el resto.
          if (aErrorApi(fallo).estado !== 404) throw fallo;
        }
      }

      const resultantes: HechoBorrador[] = [];
      for (const fila of filas) {
        const descripcion = fila.descripcion.trim();

        if (fila.id === null) {
          // Una fila recién agregada y vacía se descarta: no es un hecho.
          if (!descripcion) continue;
          const creado = aHechoApi(
            await firstValueFrom(
              this.http.post<unknown>(lista, { fecha: fila.fecha || null, descripcion }),
            ),
          );
          const aplicada = this.filaActualizada(fila, creado, descripcion);
          resultantes.push(aplicada);
          // Se refleja en el borrador al instante: si una escritura posterior
          // falla, el reintento no vuelve a crear la misma fila.
          this.reemplazarFila(aplicada);
          continue;
        }

        const cambia =
          descripcion !== fila.descripcionOriginal || (fila.fecha || '') !== fila.fechaOriginal;
        if (!cambia) {
          resultantes.push(fila);
          continue;
        }

        const guardado = aHechoApi(
          await firstValueFrom(
            this.http.patch<unknown>(urlHecho(fila.id), {
              fecha: fila.fecha || null,
              descripcion,
            }),
          ),
        );
        const aplicada = this.filaActualizada(fila, guardado, descripcion);
        resultantes.push(aplicada);
        this.reemplazarFila(aplicada);
      }

      this.hechosBorrador.set(resultantes);
      this.hechosOriginales.set(
        resultantes.filter((fila) => fila.id !== null).map((fila) => fila.id as string),
      );
      this.hechosTocados.set(false);
      this.cargarHechos(alertaId, true);
    } finally {
      this.guardandoHechos.set(false);
    }
  }

  /** Refleja en el borrador lo que devolvió la API y fija los valores «originales». */
  private filaActualizada(
    fila: HechoBorrador,
    guardado: HechoApi | null,
    descripcion: string,
  ): HechoBorrador {
    const fecha = guardado?.fecha ?? (fila.fecha || null);
    return {
      ...fila,
      id: guardado?.id ?? fila.id,
      fecha: fecha ?? '',
      descripcion: guardado?.descripcion ?? descripcion,
      fechaOriginal: fecha ?? '',
      descripcionOriginal: guardado?.descripcion ?? descripcion,
    };
  }

  private reemplazarFila(actualizada: HechoBorrador): void {
    this.hechosBorrador.update((filas) =>
      filas.map((fila) => (fila.clave === actualizada.clave ? actualizada : fila)),
    );
  }

  /**
   * Lectura de hechos. `forzar` se usa tras una escritura: la lista del panel
   * debe reflejar lo que quedó en la base aunque el id no haya cambiado.
   */
  private cargarHechos(alertaId: string, forzar = false): void {
    if (!forzar && this.hechosServidor()?.alertaId === alertaId) return;

    const turno = ++this.turnoHechos;
    const url = urlApi(`/v1/alerts/${encodeURIComponent(alertaId)}/hechos`);

    this.http.get<unknown>(url).subscribe({
      next: (bruto) => {
        if (turno !== this.turnoHechos) return;
        this.hechosServidor.set({ ...aHechosAlerta(bruto), alertaId });
      },
      error: () => {
        if (turno !== this.turnoHechos) return;
        // Sin lista se conserva el texto heredado como respaldo.
        this.hechosServidor.set(null);
      },
    });
  }

  /* ---------------------------------------------------------------------- *
   * Subentidades de la alerta: destinatarios, revisión, especies y derivaciones
   * ---------------------------------------------------------------------- */

  nombreDestinatario(item: DestinatarioAlertaVista): string {
    if (item.usuarioNombre) return item.usuarioNombre;
    if (item.usuarioId) return 'Usuario del sistema';
    return item.cargo ?? '—';
  }

  etiquetaCanal(canal: string): string {
    if (!canal) return '—';
    return canal.charAt(0).toUpperCase() + canal.slice(1);
  }

  etiquetaEstadoDerivacion(valor: string): string {
    if (valor === 'En_atencion') return 'En atención';
    return valor.replace(/_/g, ' ');
  }

  etiquetaEspecie(item: EspecieAlertaVista): string {
    return item.nombreCientifico
      ? `${item.nombreComun} · ${item.nombreCientifico}`
      : item.nombreComun;
  }

  especieYaVinculada(especieId: number): boolean {
    return this.especiesAlerta().some((item) => item.id === especieId);
  }

  alCambiarDestinatario(campo: keyof DestinatarioBorrador, evento: Event): void {
    const valor = (
      evento.target as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
    ).value;
    this.borradorDestinatario.update((actual) => ({ ...actual, [campo]: valor }));
    this.errorDestinatario.set(null);
  }

  nuevoDestinatario(): void {
    this.destinatarioEditandoId.set(null);
    this.borradorDestinatario.set(destinatarioBorradorVacio());
    this.errorDestinatario.set(null);
    this.avisoDestinatario.set(null);
  }

  editarDestinatario(item: DestinatarioAlertaVista): void {
    this.destinatarioEditandoId.set(item.id);
    this.borradorDestinatario.set({
      usuarioId: item.usuarioId ?? '',
      cargo: item.cargo ?? '',
      canal: item.canal || 'correo',
      motivo: item.motivo ?? '',
      notificadoEn: aLocalInput(item.notificadoEn),
    });
    this.errorDestinatario.set(null);
    this.avisoDestinatario.set(null);
  }

  async guardarDestinatario(): Promise<void> {
    const base = this.urlSubrecurso('destinatarios');
    if (!base || this.guardandoDestinatario()) return;
    const borrador = this.borradorDestinatario();
    const usuarioId = borrador.usuarioId.trim();
    const cargo = borrador.cargo.trim();
    if (!usuarioId && !cargo) {
      this.errorDestinatario.set('Indique un usuario o un cargo institucional.');
      return;
    }
    if (usuarioId && cargo) {
      this.errorDestinatario.set('Indique un usuario o un cargo, no ambos.');
      return;
    }
    const canal = borrador.canal.trim() || 'correo';
    const cuerpo: Record<string, unknown> = {
      usuarioId: usuarioId || null,
      cargo: cargo || null,
      canal,
      motivo: borrador.motivo.trim() || null,
      notificadoEn: aIsoDeLocal(borrador.notificadoEn),
    };
    const editandoId = this.destinatarioEditandoId();
    if (editandoId) cuerpo['id'] = editandoId;

    this.guardandoDestinatario.set(true);
    this.errorDestinatario.set(null);
    this.avisoDestinatario.set(null);
    try {
      await firstValueFrom(
        editandoId
          ? this.http.patch<unknown>(base, cuerpo)
          : this.http.post<unknown>(base, cuerpo),
      );
      this.guardandoDestinatario.set(false);
      this.nuevoDestinatario();
      this.destinatariosRecurso.recargar();
      this.avisoDestinatario.set('Destinatario guardado.');
    } catch (fallo: unknown) {
      this.guardandoDestinatario.set(false);
      this.errorDestinatario.set(aErrorApi(fallo).message);
    }
  }

  pedirQuitarDestinatario(id: string): void {
    this.destinatarioAQuitar.set(id);
    this.errorDestinatario.set(null);
  }

  cancelarQuitarDestinatario(): void {
    this.destinatarioAQuitar.set(null);
  }

  async confirmarQuitarDestinatario(): Promise<void> {
    const id = this.destinatarioAQuitar();
    const base = this.urlSubrecurso('destinatarios');
    if (!id || !base || this.quitandoDestinatario()) return;
    this.quitandoDestinatario.set(true);
    this.errorDestinatario.set(null);
    try {
      await firstValueFrom(this.http.delete<unknown>(base, { body: { id } }));
      this.quitandoDestinatario.set(false);
      this.destinatarioAQuitar.set(null);
      if (this.destinatarioEditandoId() === id) this.nuevoDestinatario();
      this.destinatariosRecurso.recargar();
      this.avisoDestinatario.set('Destinatario eliminado.');
    } catch (fallo: unknown) {
      this.quitandoDestinatario.set(false);
      this.errorDestinatario.set(aErrorApi(fallo).message);
    }
  }

  alEscribirRevision(evento: Event): void {
    this.borradorRevision.set((evento.target as HTMLTextAreaElement).value);
    this.errorRevision.set(null);
  }

  async guardarRevision(): Promise<void> {
    const base = this.urlSubrecurso('revision');
    const accion = this.borradorRevision().trim();
    if (!base || this.guardandoRevision()) return;
    if (!accion) {
      this.errorRevision.set('Escriba la acción de revisión.');
      return;
    }
    this.guardandoRevision.set(true);
    this.errorRevision.set(null);
    this.avisoRevision.set(null);
    try {
      await firstValueFrom(this.http.post<unknown>(base, { accion }));
      this.guardandoRevision.set(false);
      this.borradorRevision.set('');
      this.revisionesRecurso.recargar();
      this.avisoRevision.set('Revisión registrada.');
    } catch (fallo: unknown) {
      this.guardandoRevision.set(false);
      this.errorRevision.set(aErrorApi(fallo).message);
    }
  }

  alCambiarEspecie(evento: Event): void {
    this.especieSeleccionada.set((evento.target as HTMLSelectElement).value);
    this.errorEspecie.set(null);
  }

  async agregarEspecie(): Promise<void> {
    const base = this.urlSubrecurso('especies');
    const valor = this.especieSeleccionada();
    if (!base || this.guardandoEspecie()) return;
    if (!valor) {
      this.errorEspecie.set('Seleccione una especie.');
      return;
    }
    this.guardandoEspecie.set(true);
    this.errorEspecie.set(null);
    this.avisoEspecie.set(null);
    try {
      await firstValueFrom(this.http.post<unknown>(base, { especieId: Number(valor) }));
      this.guardandoEspecie.set(false);
      this.especieSeleccionada.set('');
      this.especiesRecurso.recargar();
      this.avisoEspecie.set('Especie vinculada.');
    } catch (fallo: unknown) {
      this.guardandoEspecie.set(false);
      this.errorEspecie.set(aErrorApi(fallo).message);
    }
  }

  async quitarEspecie(especieId: number): Promise<void> {
    const base = this.urlSubrecurso('especies');
    if (!base || this.quitandoEspecie() !== null) return;
    this.quitandoEspecie.set(especieId);
    this.errorEspecie.set(null);
    this.avisoEspecie.set(null);
    try {
      await firstValueFrom(
        this.http.delete<unknown>(base, { body: { especieId } }),
      );
      this.quitandoEspecie.set(null);
      this.especiesRecurso.recargar();
      this.avisoEspecie.set('Especie desvinculada.');
    } catch (fallo: unknown) {
      this.quitandoEspecie.set(null);
      this.errorEspecie.set(aErrorApi(fallo).message);
    }
  }

  alCambiarDerivacion(campo: keyof DerivacionBorrador, evento: Event): void {
    const valor = (
      evento.target as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
    ).value;
    this.borradorDerivacion.update((actual) => ({ ...actual, [campo]: valor }));
    this.errorDerivacion.set(null);
  }

  nuevaDerivacion(): void {
    this.derivacionEditandoId.set(null);
    this.borradorDerivacion.set(derivacionBorradorVacio());
    this.errorDerivacion.set(null);
    this.avisoDerivacion.set(null);
  }

  editarDerivacion(item: DerivacionAlertaVista): void {
    this.derivacionEditandoId.set(item.id);
    this.borradorDerivacion.set({
      areaDestinoId: String(item.areaDestinoId),
      estadoAtencion: item.estadoAtencion || 'Pendiente',
      fechaLimite: aLocalInput(item.fechaLimite),
      fechaAtencion: aLocalInput(item.fechaAtencion),
    });
    this.errorDerivacion.set(null);
    this.avisoDerivacion.set(null);
  }

  async guardarDerivacion(): Promise<void> {
    const base = this.urlSubrecurso('derivaciones');
    if (!base || this.guardandoDerivacion()) return;
    const borrador = this.borradorDerivacion();
    const areaId = Number(borrador.areaDestinoId);
    if (!borrador.areaDestinoId || !Number.isInteger(areaId) || areaId <= 0) {
      this.errorDerivacion.set('Seleccione el área de destino.');
      return;
    }
    const cuerpo: Record<string, unknown> = {
      areaDestinoId: areaId,
      estadoAtencion: borrador.estadoAtencion || 'Pendiente',
      fechaLimite: aIsoDeLocal(borrador.fechaLimite),
      fechaAtencion: aIsoDeLocal(borrador.fechaAtencion),
    };
    const editandoId = this.derivacionEditandoId();
    if (editandoId) cuerpo['id'] = editandoId;

    this.guardandoDerivacion.set(true);
    this.errorDerivacion.set(null);
    this.avisoDerivacion.set(null);
    try {
      await firstValueFrom(
        editandoId
          ? this.http.patch<unknown>(base, cuerpo)
          : this.http.post<unknown>(base, cuerpo),
      );
      this.guardandoDerivacion.set(false);
      this.nuevaDerivacion();
      this.derivacionesRecurso.recargar();
      this.avisoDerivacion.set('Derivación guardada.');
    } catch (fallo: unknown) {
      this.guardandoDerivacion.set(false);
      this.errorDerivacion.set(aErrorApi(fallo).message);
    }
  }

  pedirQuitarDerivacion(id: string): void {
    this.derivacionAQuitar.set(id);
    this.errorDerivacion.set(null);
  }

  cancelarQuitarDerivacion(): void {
    this.derivacionAQuitar.set(null);
  }

  async confirmarQuitarDerivacion(): Promise<void> {
    const id = this.derivacionAQuitar();
    const base = this.urlSubrecurso('derivaciones');
    if (!id || !base || this.quitandoDerivacion()) return;
    this.quitandoDerivacion.set(true);
    this.errorDerivacion.set(null);
    try {
      await firstValueFrom(this.http.delete<unknown>(base, { body: { id } }));
      this.quitandoDerivacion.set(false);
      this.derivacionAQuitar.set(null);
      if (this.derivacionEditandoId() === id) this.nuevaDerivacion();
      this.derivacionesRecurso.recargar();
      this.avisoDerivacion.set('Derivación eliminada.');
    } catch (fallo: unknown) {
      this.quitandoDerivacion.set(false);
      this.errorDerivacion.set(aErrorApi(fallo).message);
    }
  }

  /* ---------------------------------------------------------------------- *
   * Contenido narrativo
   * ---------------------------------------------------------------------- */

  /** «Modificar contenido» reutiliza el formulario del alta ya prellenado. */
  iniciarEdicion(): void {
    const alerta = this.alerta();
    if (!alerta || this.soloLectura() || !this.puedeModificar()) return;

    this.sembrar(alerta);
    this.editando.set(true);
  }

  cancelarEdicion(): void {
    this.editando.set(false);
    this.limpiarBusquedaActores();
    this.errorHechos.set(null);
    this.mensajeLocal.set(null);
  }

  /** El panel no arma el mensaje: sólo pide a la página que abra la ventana. */
  enviarWhatsapp(): void {
    const alerta = this.alerta();
    if (alerta && puedeDifundirAlerta(alerta)) this.whatsapp.emit(alerta);
  }

  /* ---------------------------------------------------------------------- *
   * Diálogo
   * ---------------------------------------------------------------------- */

  alTecla(evento: KeyboardEvent): void {
    if (evento.key === 'Tab') this.atraparFoco(evento);
  }

  /** El clic fuera cierra; arrastrar dentro del contenido no. */
  alFondo(evento: MouseEvent): void {
    if (evento.target === evento.currentTarget) this.cerrarConSalida();
  }

  /** El panel es modal: Tab y Shift+Tab ciclan dentro de él. */
  private atraparFoco(evento: KeyboardEvent): void {
    const panel = this.panel()?.nativeElement;
    if (!panel) return;

    const enfocables = Array.from(
      panel.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
      ),
    );

    const primero = enfocables[0];
    const ultimo = enfocables[enfocables.length - 1];
    if (!primero || !ultimo) return;

    const activo = document.activeElement;

    if (!evento.shiftKey && activo === ultimo) {
      evento.preventDefault();
      primero.focus();
      return;
    }

    if (evento.shiftKey && (activo === primero || !panel.contains(activo))) {
      evento.preventDefault();
      ultimo.focus();
    }
  }
}
