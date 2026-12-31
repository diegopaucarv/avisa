import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { urlApi } from '../../core/config/entorno';
import { urlConParametros } from '../../core/http/coleccion';
import { aErrorApi } from '../../core/http/errores';
import { esRegistro, leer, lista, texto, type DocumentoCaso } from '../../dominio/mapeo';
import { IconoComponent } from '../../shared/ui/icono.component';
import { ActorPanelAltaComponent } from '../directorio/actor-panel-alta.component';
import { POSICIONAMIENTOS_ACTOR, type ActorDirectorio } from '../directorio/directorio.mapeo';
import {
  mejorMatch,
  similitudNombre,
  normalizarNombre,
  type EstadoMatchNombre,
} from '../directorio/match-nombre';
import type { CampoFaltante, CampoNoParseado } from '../seguimiento/seguimiento.mapeo';
import { CamposFaltantesComponent } from '../seguimiento/campos-faltantes.component';
import { CamposNoParseadosComponent } from '../seguimiento/campos-no-parseados.component';
import { aOpciones, type ActorOpcion } from './vincular-actor.component';

export type TipoPropuesta = 'actores' | 'organizaciones' | 'compromisos' | 'hitos' | 'hechos';
export type ConfianzaPropuesta = 'alto' | 'medio' | 'bajo';
export type EstadoPropuesta = 'pendiente' | 'aceptado' | 'descartado' | 'aplicado' | 'error';

export type PropuestaExtraccion = {
  id: string;
  tipo: TipoPropuesta;
  titulo: string;
  confianza: ConfianzaPropuesta;
  fragmento: string;
  documentoId: string;
  documentoCodigo: string;
  documentoEnlace: string;
  fuente: string | null;
  datos: Record<string, unknown>;
  estado: EstadoPropuesta;
  resultado: string | null;
};

const TIPOS: readonly { clave: TipoPropuesta; etiqueta: string }[] = [
  { clave: 'actores', etiqueta: 'Actores' },
  { clave: 'organizaciones', etiqueta: 'Organizaciones' },
  { clave: 'compromisos', etiqueta: 'Compromisos' },
  { clave: 'hitos', etiqueta: 'Hitos' },
  { clave: 'hechos', etiqueta: 'Hechos' },
];

const CONFIANZAS: readonly ConfianzaPropuesta[] = ['alto', 'medio', 'bajo'];

/* ------------------------------------------------------------------ *
 * Procesador unificado de información de caso (POST /cases/ia/extraer)
 * ------------------------------------------------------------------ */

export type SeccionCaso =
  | 'cronologia'
  | 'riesgo'
  | 'documento'
  | 'actores'
  | 'demandas'
  | 'compromisos';

export const SECCIONES_CASO: readonly { clave: SeccionCaso; etiqueta: string }[] = [
  { clave: 'cronologia', etiqueta: 'Cronología' },
  { clave: 'riesgo', etiqueta: 'Riesgo y resumen' },
  { clave: 'documento', etiqueta: 'Documento' },
  { clave: 'actores', etiqueta: 'Actores' },
  { clave: 'demandas', etiqueta: 'Demandas' },
  { clave: 'compromisos', etiqueta: 'Compromisos' },
];

export type TipoDocumentoCaso =
  | 'informe'
  | 'oficio'
  | 'acta'
  | 'ayuda_memoria'
  | 'relatoria'
  | 'otro';

export const TIPOS_DOCUMENTO_CASO: readonly {
  clave: TipoDocumentoCaso;
  etiqueta: string;
}[] = [
  { clave: 'informe', etiqueta: 'Informe' },
  { clave: 'oficio', etiqueta: 'Oficio' },
  { clave: 'acta', etiqueta: 'Acta' },
  { clave: 'ayuda_memoria', etiqueta: 'Ayuda memoria' },
  { clave: 'relatoria', etiqueta: 'Relatoría' },
  { clave: 'otro', etiqueta: 'Otro' },
];

export type ConfianzaCaso = 'alta' | 'media' | 'baja';

export type DocumentoPropuesto = {
  titulo: string | null;
  tipoDocumento: string | null;
  fecha: string | null;
  lugar: string | null;
  organizacionesMencionadas: string[];
  autoridadesMencionadas: string[];
};

export type CronologiaPropuesta = {
  fecha: string | null;
  descripcion: string;
  tipo: string | null;
  cita: string | null;
  confianza: ConfianzaCaso;
};

export type RiesgoPropuesto = {
  resumen: string | null;
  nivel: string | null;
  descripcionRiesgo: string | null;
  factores: string[];
};

export type ActorPropuesto = {
  nombre: string;
  naturaleza: 'persona' | 'organizacion';
  rol: string | null;
  organizacion: string | null;
  cargo: string | null;
  cita: string | null;
  confianza: ConfianzaCaso;
};

export type DemandaPropuesta = {
  descripcion: string;
  tematica: string | null;
  cita: string | null;
  confianza: ConfianzaCaso;
};

export type CompromisoCasoPropuesto = {
  accion: string;
  fechaVencimiento: string | null;
  responsable: string | null;
  cita: string | null;
  confianza: ConfianzaCaso;
};

export type PropuestaCaso = {
  documento: DocumentoPropuesto;
  cronologia: CronologiaPropuesta[];
  riesgo: RiesgoPropuesto;
  actores: ActorPropuesto[];
  demandas: DemandaPropuesta[];
  compromisos: CompromisoCasoPropuesto[];
};

export type FuenteCaso = {
  texto: string;
  documentoId: string | null;
  fuente: string | null;
};

export type RespuestaExtraccionCaso = {
  propuesta: PropuestaCaso;
  faltantes: CampoFaltante[];
  camposInferidos: string[];
  camposNoParseados: CampoNoParseado[];
  advertencias: string[];
  confianza: ConfianzaCaso;
  fuentes: FuenteCaso[];
  modelo: string;
  generadoEn: string;
};

export type DecisionActorCaso = {
  decision: 'pendiente' | 'vinculado' | 'crear' | 'ignorar';
  actorId: string | null;
  actorNombre: string | null;
  candidatos: readonly ActorOpcion[];
  estado: EstadoMatchNombre | 'inactivo';
  puntaje: number;
  buscando: boolean;
  posicion: string;
};

export type ActorPropuestoAplicado = {
  actorId: string | null;
  nombre: string;
  naturaleza: 'persona' | 'organizacion';
  rol: string | null;
  organizacion: string | null;
  cargo: string | null;
  posicion: string;
  decision: DecisionActorCaso['decision'];
};

export type SeccionesCasoAplicadas = {
  secciones: SeccionCaso[];
  documento?: DocumentoPropuesto;
  riesgo?: RiesgoPropuesto;
  cronologia: CronologiaPropuesta[];
  actores: ActorPropuestoAplicado[];
  demandas: DemandaPropuesta[];
  compromisos: CompromisoCasoPropuesto[];
};

function aTipoPropuesta(valor: unknown): TipoPropuesta | null {
  return typeof valor === 'string' && TIPOS.some((item) => item.clave === valor)
    ? (valor as TipoPropuesta)
    : null;
}

function aConfianza(valor: unknown): ConfianzaPropuesta {
  return typeof valor === 'string' && (CONFIANZAS as readonly string[]).includes(valor)
    ? (valor as ConfianzaPropuesta)
    : 'bajo';
}

function aPropuesta(
  bruto: unknown,
  documento: DocumentoCaso,
  indice: number,
): PropuestaExtraccion | null {
  if (!esRegistro(bruto)) return null;
  const tipo = aTipoPropuesta(leer(bruto, ['tipo']));
  if (!tipo) return null;
  const titulo = texto(bruto, ['titulo']) ?? '';
  if (!titulo) return null;

  const documentoId = texto(bruto, ['documentoId', 'documento_id']) ?? documento.id;
  const documentoCodigo =
    texto(bruto, ['documentoCodigo', 'documento_codigo']) ??
    documento.codigo ??
    documento.titulo;
  const documentoEnlace =
    texto(bruto, ['documentoEnlace', 'documento_enlace']) ??
    `/documentos?q=${encodeURIComponent(documento.codigo ?? documento.titulo)}`;
  const datosCrudos = leer(bruto, ['datos']);

  return {
    id: texto(bruto, ['id']) ?? `${documentoId}-${tipo}-${indice}`,
    tipo,
    titulo,
    confianza: aConfianza(leer(bruto, ['confianza'])),
    fragmento: texto(bruto, ['fragmento']) ?? '',
    documentoId,
    documentoCodigo,
    documentoEnlace,
    fuente: texto(bruto, ['fuente']),
    datos: esRegistro(datosCrudos) ? datosCrudos : {},
    estado: 'pendiente',
    resultado: null,
  };
}

function aConfianzaCaso(valor: unknown): ConfianzaCaso {
  return valor === 'alta' || valor === 'baja' ? valor : 'media';
}

function aStringLista(valor: unknown): string[] {
  if (!Array.isArray(valor)) return [];
  return valor
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter((item) => item.length > 0);
}

function aFaltante(valor: unknown): CampoFaltante | null {
  if (!esRegistro(valor)) return null;
  const campo = texto(valor, ['campo']);
  if (!campo) return null;
  const nivelRaw = texto(valor, ['nivel']);
  const nivel =
    nivelRaw === 'bloqueante' || nivelRaw === 'recomendado' || nivelRaw === 'opcional'
      ? nivelRaw
      : 'opcional';
  return {
    campo,
    nivel,
    motivo: texto(valor, ['motivo']) ?? 'Sin motivo declarado',
    sugerencia: texto(valor, ['sugerencia']),
  };
}

function aNoParseado(valor: unknown): CampoNoParseado | null {
  if (!esRegistro(valor)) return null;
  const cita = texto(valor, ['texto']);
  if (!cita) return null;
  return {
    texto: cita,
    campo_sugerido: texto(valor, ['campo_sugerido', 'campoSugerido']),
    motivo: texto(valor, ['motivo']) ?? 'Sin motivo declarado',
  };
}

/** Normaliza la respuesta de `POST /api/v1/cases/ia/extraer`. */
export function aRespuestaCaso(bruto: unknown): RespuestaExtraccionCaso {
  const reg = esRegistro(bruto) ? bruto : {};
  const propRawCrudo = leer(reg, ['propuesta']);
  const propRaw = esRegistro(propRawCrudo) ? propRawCrudo : {};
  const docRawCrudo = leer(propRaw, ['documento']);
  const docRaw = esRegistro(docRawCrudo) ? docRawCrudo : {};
  const riesgoRawCrudo = leer(propRaw, ['riesgo']);
  const riesgoRaw = esRegistro(riesgoRawCrudo) ? riesgoRawCrudo : {};

  const documento: DocumentoPropuesto = {
    titulo: texto(docRaw, ['titulo']),
    tipoDocumento: texto(docRaw, ['tipoDocumento', 'tipo_documento']),
    fecha: texto(docRaw, ['fecha']),
    lugar: texto(docRaw, ['lugar']),
    organizacionesMencionadas: aStringLista(
      leer(docRaw, ['organizacionesMencionadas', 'organizaciones_mencionadas']),
    ),
    autoridadesMencionadas: aStringLista(
      leer(docRaw, ['autoridadesMencionadas', 'autoridades_mencionadas']),
    ),
  };

  const cronologia: CronologiaPropuesta[] = [];
  for (const item of lista(propRaw, ['cronologia'])) {
    if (!esRegistro(item)) continue;
    const descripcion = texto(item, ['descripcion']);
    if (!descripcion) continue;
    cronologia.push({
      fecha: texto(item, ['fecha']),
      descripcion,
      tipo: texto(item, ['tipo']),
      cita: texto(item, ['cita']),
      confianza: aConfianzaCaso(leer(item, ['confianza'])),
    });
  }

  const riesgo: RiesgoPropuesto = {
    resumen: texto(riesgoRaw, ['resumen']),
    nivel: texto(riesgoRaw, ['nivel']),
    descripcionRiesgo: texto(riesgoRaw, ['descripcionRiesgo', 'descripcion_riesgo']),
    factores: aStringLista(leer(riesgoRaw, ['factores'])),
  };

  const actores: ActorPropuesto[] = [];
  const vistosActores = new Set<string>();
  for (const item of lista(propRaw, ['actores'])) {
    if (!esRegistro(item)) continue;
    const nombre = texto(item, ['nombre']);
    if (!nombre) continue;
    const clave = normalizarNombre(nombre);
    if (vistosActores.has(clave)) continue;
    vistosActores.add(clave);
    actores.push({
      nombre,
      naturaleza: texto(item, ['naturaleza']) === 'organizacion' ? 'organizacion' : 'persona',
      rol: texto(item, ['rol']),
      organizacion: texto(item, ['organizacion']),
      cargo: texto(item, ['cargo']),
      cita: texto(item, ['cita']),
      confianza: aConfianzaCaso(leer(item, ['confianza'])),
    });
  }

  const demandas: DemandaPropuesta[] = [];
  for (const item of lista(propRaw, ['demandas'])) {
    if (!esRegistro(item)) continue;
    const descripcion = texto(item, ['descripcion']);
    if (!descripcion) continue;
    demandas.push({
      descripcion,
      tematica: texto(item, ['tematica']),
      cita: texto(item, ['cita']),
      confianza: aConfianzaCaso(leer(item, ['confianza'])),
    });
  }

  const compromisos: CompromisoCasoPropuesto[] = [];
  for (const item of lista(propRaw, ['compromisos'])) {
    if (!esRegistro(item)) continue;
    const accion = texto(item, ['accion']);
    if (!accion) continue;
    compromisos.push({
      accion,
      fechaVencimiento: texto(item, ['fechaVencimiento', 'fecha_vencimiento']),
      responsable: texto(item, ['responsable']),
      cita: texto(item, ['cita']),
      confianza: aConfianzaCaso(leer(item, ['confianza'])),
    });
  }

  const fuentes: FuenteCaso[] = [];
  for (const item of lista(reg, ['fuentes'])) {
    if (!esRegistro(item)) continue;
    const cita = texto(item, ['texto']);
    if (!cita) continue;
    fuentes.push({
      texto: cita,
      documentoId: texto(item, ['documentoId', 'documento_id']),
      fuente: texto(item, ['fuente']),
    });
  }

  return {
    propuesta: { documento, cronologia, riesgo, actores, demandas, compromisos },
    faltantes: lista(reg, ['faltantes'])
      .map(aFaltante)
      .filter((item): item is CampoFaltante => item !== null),
    camposInferidos: aStringLista(leer(reg, ['camposInferidos', 'campos_inferidos'])),
    camposNoParseados: lista(reg, ['camposNoParseados', 'campos_no_parseados'])
      .map(aNoParseado)
      .filter((item): item is CampoNoParseado => item !== null),
    advertencias: aStringLista(leer(reg, ['advertencias'])),
    confianza: aConfianzaCaso(leer(reg, ['confianza'])),
    fuentes,
    modelo: texto(reg, ['modelo']) ?? 'modelo desconocido',
    generadoEn: texto(reg, ['generadoEn', 'generado_en']) ?? '',
  };
}

function idDeActorCreado(bruto: unknown): string | null {
  const reg = esRegistro(bruto) ? bruto : {};
  const actor = leer(reg, ['actor', 'item', 'data']);
  const fila = esRegistro(actor) ? actor : reg;
  return texto(fila, ['id', 'actorUid', 'actor_uid']);
}

function decisionVacia(): DecisionActorCaso {
  return {
    decision: 'pendiente',
    actorId: null,
    actorNombre: null,
    candidatos: [],
    estado: 'inactivo',
    puntaje: 0,
    buscando: false,
    posicion: 'Dialogante',
  };
}

/**
 * Extracción asistida con IA (RF-03).
 *
 * Dos modos en la misma ventana:
 *   1. **Procesar documento con IA** (unificado): llama a
 *      `POST /api/v1/cases/ia/extraer`, muestra cronología, riesgo/resumen,
 *      documento, actores (con match contra el Directorio), demandas y
 *      compromisos con HITL, y aplica sólo las secciones marcadas tras la
 *      confirmación del usuario. Nunca guarda sin acción explícita.
 *   2. **Extracción determinista** (legacy): llama a
 *      `POST /api/v1/documents/:id/extraccion-propuestas` y aplica propuestas
 *      a los endpoints canónicos del expediente.
 */
@Component({
  selector: 'app-extraccion-ia',
  imports: [
    IconoComponent,
    CamposFaltantesComponent,
    CamposNoParseadosComponent,
    ActorPanelAltaComponent,
  ],
  templateUrl: './extraccion-ia.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'cerrarPanel()',
  },
  styles: `
    :host {
      display: contents;
    }

    .extraccion-aviso {
      margin: 0 0 12px;
      padding: 9px 11px;
      border: 1px dashed #d9a441;
      border-radius: 8px;
      background: var(--amber-pale);
      color: #7a5410;
      font-size: 12.5px;
      line-height: 1.5;
    }

    .extraccion-aviso.ok {
      border-color: #9ccfae;
      background: var(--green-pale, #e6f4ea);
      color: #1f6b3a;
    }

    .extraccion-bloque {
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin-bottom: 16px;
    }

    .extraccion-bloque h3 {
      margin: 0;
      font-size: 13px;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: var(--muted);
    }

    .extraccion-lista {
      display: flex;
      flex-direction: column;
      gap: 6px;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .extraccion-opcion {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      padding: 8px 10px;
      border: 1px solid var(--line);
      border-radius: 8px;
      background: var(--paper);
      font-size: 13px;
      cursor: pointer;
    }

    .extraccion-opcion small {
      display: block;
      color: var(--muted);
      font-size: 12px;
    }

    .extraccion-acciones {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-top: 12px;
    }

    .extraccion-grupo {
      margin-bottom: 16px;
    }

    .extraccion-grupo h3 {
      margin: 0 0 6px;
      font-size: 13px;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: var(--muted);
    }

    .extraccion-tabla {
      width: 100%;
      border-collapse: collapse;
      font-size: 12.5px;
    }

    .extraccion-tabla th,
    .extraccion-tabla td {
      padding: 7px 6px;
      border-bottom: 1px solid var(--line);
      text-align: left;
      vertical-align: top;
    }

    .extraccion-tabla input {
      width: 100%;
      min-width: 140px;
      padding: 5px 7px;
      border: 1px solid var(--line);
      border-radius: 6px;
      font: inherit;
    }

    .extraccion-confianza {
      display: inline-block;
      padding: 2px 7px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
    }

    .extraccion-confianza.alto,
    .extraccion-confianza.alta {
      background: #e6f4ea;
      color: #1e6b3a;
    }

    .extraccion-confianza.medio,
    .extraccion-confianza.media {
      background: var(--amber-pale);
      color: #7a5410;
    }

    .extraccion-confianza.bajo,
    .extraccion-confianza.baja {
      background: var(--red-pale);
      color: #8a1f1f;
    }

    .extraccion-fila-acciones {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
    }

    .extraccion-fila-acciones button {
      padding: 4px 7px;
      font-size: 11.5px;
    }

    .extraccion-vacio {
      color: var(--muted);
      font-size: 12.5px;
    }

    .extraccion-tabs {
      display: flex;
      gap: 6px;
      margin-bottom: 12px;
    }

    .extraccion-tabs button {
      padding: 6px 11px;
      border: 1px solid var(--line);
      border-radius: 999px;
      background: var(--paper);
      color: var(--ink-2);
      font-size: 12.5px;
      cursor: pointer;
    }

    .extraccion-tabs button.activo {
      border-color: var(--blue);
      color: var(--blue);
      font-weight: 700;
    }

    .campo-form {
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: 12.5px;
      color: var(--ink-2);
    }

    .campo-form select,
    .campo-form textarea {
      padding: 7px 9px;
      border: 1px solid var(--line);
      border-radius: 8px;
      background: var(--paper);
      font: inherit;
    }

    .seccion-checks {
      display: flex;
      flex-wrap: wrap;
      gap: 6px 12px;
    }

    .seccion-checks label {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      font-size: 12.5px;
    }

    .propuesta-card {
      padding: 9px 11px;
      border: 1px solid var(--line);
      border-radius: 8px;
      background: var(--paper);
      font-size: 12.5px;
      line-height: 1.45;
    }

    .propuesta-card h4 {
      margin: 0 0 3px;
      font-size: 12.5px;
      color: var(--ink);
    }

    .propuesta-card cite {
      display: block;
      margin-top: 4px;
      padding-left: 7px;
      border-left: 3px solid var(--blue);
      color: var(--muted);
      font-style: normal;
      font-size: 11.5px;
    }

    .propuesta-lista {
      display: flex;
      flex-direction: column;
      gap: 6px;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .actor-match {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 1px 7px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 700;
    }

    .actor-match--total {
      background: var(--green-pale, #e6f4ea);
      color: #1f6b3a;
    }

    .actor-match--parcial {
      background: var(--amber-pale);
      color: #7a5410;
    }

    .actor-match--ninguno,
    .actor-match--inactivo {
      background: var(--canvas);
      color: var(--muted);
    }

    .actor-match--buscando {
      background: var(--blue-pale);
      color: #1f5597;
    }

    .actor-resultados {
      display: flex;
      flex-direction: column;
      gap: 4px;
      margin: 6px 0 0;
      padding: 0;
      list-style: none;
    }

    .actor-opcion {
      display: flex;
      flex-direction: column;
      gap: 2px;
      width: 100%;
      padding: 6px 9px;
      border: 1px solid var(--line);
      border-radius: 8px;
      background: var(--canvas);
      text-align: left;
      font: inherit;
      cursor: pointer;
    }

    .actor-opcion small {
      color: var(--muted);
      font-size: 11.5px;
    }

    .confirmar-aplicar {
      display: flex;
      align-items: flex-start;
      gap: 7px;
      padding: 9px 11px;
      border: 1px solid var(--line);
      border-radius: 8px;
      background: var(--canvas);
      font-size: 12.5px;
    }

    .modelo-meta {
      color: var(--muted);
      font-size: 11.5px;
    }
  `,
})
export class ExtraccionIaComponent {
  private readonly http = inject(HttpClient);

  readonly documentos = input<readonly DocumentoCaso[]>([]);
  readonly codigoCaso = input('');
  readonly regionCaso = input('');
  readonly cerrar = output<void>();
  /** Secciones revisadas que el contenedor aplica al borrador. */
  readonly aplicarSecciones = output<SeccionesCasoAplicadas>();

  readonly tipos = TIPOS;
  readonly seccionesCaso = SECCIONES_CASO;
  readonly tiposDocumento = TIPOS_DOCUMENTO_CASO;
  readonly posiciones = POSICIONAMIENTOS_ACTOR;

  /* --- Procesador unificado --- */
  readonly vista = signal<'ia' | 'determinista'>('ia');
  readonly tipoDocumento = signal<TipoDocumentoCaso>('informe');
  readonly documentoElegido = signal('');
  readonly textoPegado = signal('');
  readonly seccionesMarcadas = signal<ReadonlySet<SeccionCaso>>(
    new Set(SECCIONES_CASO.map((item) => item.clave)),
  );
  readonly procesandoIa = signal(false);
  readonly resultadoIa = signal<RespuestaExtraccionCaso | null>(null);
  readonly avisoIa = signal<string | null>(null);
  readonly avisoIaOk = signal(false);
  readonly confirmadoIa = signal(false);
  readonly aplicandoSecciones = signal(false);
  readonly decisionesActor = signal<Record<number, DecisionActorCaso>>({});
  readonly altaActorIndice = signal<number | null>(null);

  private readonly turnosActor = new Map<number, number>();

  readonly puedeDeterminista = computed(
    () => this.codigoCaso().trim().length > 0 && this.documentos().length > 0,
  );

  readonly actorParaAlta = computed(() => {
    const indice = this.altaActorIndice();
    if (indice === null) return null;
    return this.resultadoIa()?.propuesta.actores[indice] ?? null;
  });

  readonly totalPropuestas = computed(() => {
    const propuesta = this.resultadoIa()?.propuesta;
    if (!propuesta) return 0;
    return (
      propuesta.cronologia.length +
      propuesta.actores.length +
      propuesta.demandas.length +
      propuesta.compromisos.length +
      (propuesta.documento.titulo || propuesta.documento.fecha ? 1 : 0) +
      (propuesta.riesgo.resumen || propuesta.riesgo.descripcionRiesgo ? 1 : 0)
    );
  });

  /* --- Extracción determinista (legacy) --- */
  readonly paso = signal<1 | 2>(1);
  readonly seleccionados = signal<ReadonlySet<string>>(new Set());
  readonly tiposSeleccionados = signal<ReadonlySet<TipoPropuesta>>(new Set());
  readonly propuestas = signal<readonly PropuestaExtraccion[]>([]);
  readonly aviso = signal<string | null>(null);
  readonly cargando = signal(false);
  readonly aplicando = signal(false);
  readonly notaExtraccion = signal<string | null>(null);

  readonly puedeContinuar = computed(
    () => this.seleccionados().size > 0 && this.tiposSeleccionados().size > 0,
  );

  readonly propuestasAgrupadas = computed(() => {
    const grupos = new Map<TipoPropuesta, PropuestaExtraccion[]>();
    for (const propuesta of this.propuestas()) {
      const lista = grupos.get(propuesta.tipo) ?? [];
      lista.push(propuesta);
      grupos.set(propuesta.tipo, lista);
    }
    return [...grupos.entries()].map(([tipo, items]) => ({
      tipo,
      etiqueta: this.etiquetaTipo(tipo),
      items,
    }));
  });

  readonly aceptadas = computed(
    () => this.propuestas().filter((propuesta) => propuesta.estado === 'aceptado').length,
  );

  cerrarPanel(): void {
    this.cerrar.emit();
  }

  /* --- Procesador unificado --- */

  cambiarVista(vista: 'ia' | 'determinista'): void {
    this.vista.set(vista);
  }

  alCambiarTipoDocumento(evento: Event): void {
    this.tipoDocumento.set((evento.target as HTMLSelectElement).value as TipoDocumentoCaso);
  }

  alCambiarDocumento(evento: Event): void {
    this.documentoElegido.set((evento.target as HTMLSelectElement).value);
  }

  alEscribirTexto(evento: Event): void {
    this.textoPegado.set((evento.target as HTMLTextAreaElement).value);
  }

  estaSeccionMarcada(clave: SeccionCaso): boolean {
    return this.seccionesMarcadas().has(clave);
  }

  alternarSeccion(clave: SeccionCaso): void {
    this.seccionesMarcadas.update((actual) => {
      const siguiente = new Set(actual);
      if (siguiente.has(clave)) siguiente.delete(clave);
      else siguiente.add(clave);
      return siguiente;
    });
  }

  alCambiarConfirmacion(evento: Event): void {
    this.confirmadoIa.set((evento.target as HTMLInputElement).checked);
  }

  etiquetaTipoDocumento(clave: string | null): string {
    return TIPOS_DOCUMENTO_CASO.find((item) => item.clave === clave)?.etiqueta ?? clave ?? 'Sin tipo';
  }

  confianzaCasoTexto(confianza: ConfianzaCaso): string {
    return confianza === 'alta' ? 'Alta' : confianza === 'media' ? 'Media' : 'Baja';
  }

  async procesarDocumento(): Promise<void> {
    if (this.procesandoIa()) return;
    const documentoId = this.documentoElegido().trim();
    const texto = this.textoPegado().trim();
    if (!documentoId && !texto) {
      this.avisoIaOk.set(false);
      this.avisoIa.set('Elija un documento del expediente o pegue el texto del documento.');
      return;
    }

    this.procesandoIa.set(true);
    this.avisoIa.set(null);
    this.avisoIaOk.set(false);
    this.resultadoIa.set(null);
    this.confirmadoIa.set(false);
    this.decisionesActor.set({});

    try {
      const cuerpo: Record<string, unknown> = {
        tiposDocumento: [this.tipoDocumento()],
        secciones: [...this.seccionesMarcadas()],
      };
      if (documentoId) cuerpo['documentoId'] = documentoId;
      if (texto) cuerpo['texto'] = texto;

      const bruto = await firstValueFrom(
        this.http.post<unknown>(urlApi('/v1/cases/ia/extraer'), cuerpo),
      );
      const resultado = aRespuestaCaso(bruto);
      this.resultadoIa.set(resultado);
      void this.cargarMatchesActores(resultado.propuesta.actores);
    } catch (fallo) {
      this.avisoIa.set(
        aErrorApi(fallo, 'No se pudo procesar el documento con IA.').message,
      );
    } finally {
      this.procesandoIa.set(false);
    }
  }

  decisionActor(indice: number): DecisionActorCaso {
    return this.decisionesActor()[indice] ?? decisionVacia();
  }

  private actualizarDecision(indice: number, parcial: Partial<DecisionActorCaso>): void {
    this.decisionesActor.update((actual) => ({
      ...actual,
      [indice]: { ...(actual[indice] ?? decisionVacia()), ...parcial },
    }));
  }

  private async cargarMatchesActores(actores: readonly ActorPropuesto[]): Promise<void> {
    for (let indice = 0; indice < actores.length; indice += 1) {
      this.actualizarDecision(indice, decisionVacia());
      const nombre = actores[indice].nombre.trim();
      if (nombre.length < 2) {
        this.actualizarDecision(indice, { estado: 'inactivo', buscando: false });
        continue;
      }
      const turno = (this.turnosActor.get(indice) ?? 0) + 1;
      this.turnosActor.set(indice, turno);
      this.actualizarDecision(indice, { buscando: true, estado: 'buscando' });
      const url = urlConParametros(urlApi('/v1/actors'), {
        q: nombre,
        pageSize: '6',
      });
      this.http.get<unknown>(url).subscribe({
        next: (bruto) => {
          if ((this.turnosActor.get(indice) ?? 0) !== turno) return;
          const opciones = aOpciones(bruto);
          const mejor = mejorMatch(nombre, opciones, (opcion) => opcion.nombre);
          const ordenadas = [...opciones]
            .sort(
              (a, b) => similitudNombre(nombre, b.nombre) - similitudNombre(nombre, a.nombre),
            )
            .slice(0, 4);
          this.actualizarDecision(indice, {
            estado: mejor.estado,
            puntaje: mejor.puntaje,
            candidatos: ordenadas,
            buscando: false,
          });
        },
        error: () => {
          if ((this.turnosActor.get(indice) ?? 0) !== turno) return;
          this.actualizarDecision(indice, {
            estado: 'ninguno',
            puntaje: 0,
            candidatos: [],
            buscando: false,
          });
        },
      });
    }
  }

  vincularActor(indice: number, opcion: ActorOpcion): void {
    this.actualizarDecision(indice, {
      decision: 'vinculado',
      actorId: opcion.id,
      actorNombre: opcion.nombre,
      estado: 'total',
      puntaje: 1,
    });
  }

  marcarCrearActor(indice: number): void {
    const actor = this.resultadoIa()?.propuesta.actores[indice];
    if (!actor) return;
    this.actualizarDecision(indice, {
      decision: 'crear',
      actorId: null,
      actorNombre: actor.nombre,
    });
  }

  ignorarActor(indice: number): void {
    this.actualizarDecision(indice, { decision: 'ignorar', actorId: null, actorNombre: null });
  }

  cambiarPosicionActor(indice: number, evento: Event): void {
    this.actualizarDecision(indice, {
      posicion: (evento.target as HTMLSelectElement).value,
    });
  }

  abrirAltaActor(indice: number): void {
    this.altaActorIndice.set(indice);
  }

  cerrarAltaActor(): void {
    this.altaActorIndice.set(null);
  }

  alCrearActor(actor: ActorDirectorio): void {
    const indice = this.altaActorIndice();
    this.altaActorIndice.set(null);
    if (indice === null) return;
    this.actualizarDecision(indice, {
      decision: 'vinculado',
      actorId: actor.id,
      actorNombre: actor.nombre,
      estado: 'total',
      puntaje: 1,
    });
  }

  estadoMatchTexto(estado: DecisionActorCaso['estado']): string {
    switch (estado) {
      case 'total':
        return 'Coincidencia fuerte';
      case 'parcial':
        return 'Posible coincidencia';
      case 'ninguno':
        return 'Sin coincidencia';
      case 'buscando':
        return 'Buscando…';
      default:
        return 'Sin búsqueda';
    }
  }

  async aplicarSeleccion(): Promise<void> {
    const resultado = this.resultadoIa();
    if (!resultado) return;
    if (!this.confirmadoIa()) {
      this.avisoIaOk.set(false);
      this.avisoIa.set('Confirme que revisó las propuestas antes de aplicar.');
      return;
    }
    if (this.aplicandoSecciones()) return;

    const secciones = new Set(this.seccionesMarcadas());
    if (secciones.size === 0) {
      this.avisoIaOk.set(false);
      this.avisoIa.set('Marque al menos una sección para aplicar.');
      return;
    }

    this.aplicandoSecciones.set(true);
    this.avisoIa.set(null);
    this.avisoIaOk.set(false);

    try {
      const actores = await this.resolverActores(resultado.propuesta.actores, secciones.has('actores'));
      if (actores === null) {
        this.aplicandoSecciones.set(false);
        return;
      }

      const carga: SeccionesCasoAplicadas = {
        secciones: [...secciones],
        documento: secciones.has('documento') ? resultado.propuesta.documento : undefined,
        riesgo: secciones.has('riesgo') ? resultado.propuesta.riesgo : undefined,
        cronologia: secciones.has('cronologia') ? resultado.propuesta.cronologia : [],
        actores,
        demandas: secciones.has('demandas') ? resultado.propuesta.demandas : [],
        compromisos: secciones.has('compromisos') ? resultado.propuesta.compromisos : [],
      };

      this.aplicarSecciones.emit(carga);
      this.avisoIaOk.set(true);
      this.avisoIa.set('Secciones aplicadas al borrador. Revise el formulario y guarde cuando corresponda.');
    } catch (fallo) {
      this.avisoIaOk.set(false);
      this.avisoIa.set(aErrorApi(fallo, 'No se pudo aplicar la propuesta.').message);
    } finally {
      this.aplicandoSecciones.set(false);
    }
  }

  private async resolverActores(
    propuestos: readonly ActorPropuesto[],
    incluir: boolean,
  ): Promise<ActorPropuestoAplicado[] | null> {
    if (!incluir) return [];

    for (let indice = 0; indice < propuestos.length; indice += 1) {
      if (this.decisionActor(indice).decision === 'pendiente') {
        this.avisoIaOk.set(false);
        this.avisoIa.set(
          'Decida vincular, crear o ignorar cada actor propuesto antes de aplicar.',
        );
        return null;
      }
    }

    const salida: ActorPropuestoAplicado[] = [];
    const vistosIds = new Set<string>();
    const vistosNombres = new Set<string>();

    for (let indice = 0; indice < propuestos.length; indice += 1) {
      const actor = propuestos[indice];
      const decision = this.decisionActor(indice);
      if (decision.decision === 'ignorar') continue;
      const clave = normalizarNombre(actor.nombre);
      if (vistosNombres.has(clave)) continue;

      if (decision.decision === 'vinculado' && decision.actorId) {
        if (vistosIds.has(decision.actorId)) continue;
        vistosIds.add(decision.actorId);
        vistosNombres.add(clave);
        salida.push({
          actorId: decision.actorId,
          nombre: decision.actorNombre ?? actor.nombre,
          naturaleza: actor.naturaleza,
          rol: actor.rol,
          organizacion: actor.organizacion,
          cargo: actor.cargo,
          posicion: decision.posicion,
          decision: 'vinculado',
        });
        continue;
      }

      if (decision.decision === 'crear') {
        const cuerpo: Record<string, unknown> = {
          naturaleza: actor.naturaleza,
          nombre: actor.nombre,
        };
        if (actor.cargo) cuerpo['cargo'] = actor.cargo;
        const bruto = await firstValueFrom(
          this.http.post<unknown>(urlApi('/v1/actors'), cuerpo),
        );
        const actorId = idDeActorCreado(bruto);
        if (actorId) vistosIds.add(actorId);
        vistosNombres.add(clave);
        salida.push({
          actorId,
          nombre: actor.nombre,
          naturaleza: actor.naturaleza,
          rol: actor.rol,
          organizacion: actor.organizacion,
          cargo: actor.cargo,
          posicion: decision.posicion,
          decision: 'crear',
        });
      }
    }

    const codigo = this.codigoCaso().trim();
    if (codigo) {
      for (const actor of salida) {
        if (!actor.actorId) continue;
        try {
          await firstValueFrom(
            this.http.post<unknown>(
              urlApi(`/v1/cases/${encodeURIComponent(codigo)}/actores`),
              { actorId: actor.actorId, posicion: actor.posicion },
            ),
          );
        } catch (fallo) {
          const mensaje = aErrorApi(fallo).message;
          this.avisoIa.set(
            `Se creó/seleccionó el actor «${actor.nombre}», pero no se vinculó al caso: ${mensaje}`,
          );
        }
      }
    }

    return salida;
  }

  /* --- Extracción determinista (legacy) --- */

  etiquetaTipo(tipo: TipoPropuesta): string {
    return TIPOS.find((item) => item.clave === tipo)?.etiqueta ?? tipo;
  }

  confianzaTexto(confianza: ConfianzaPropuesta): string {
    return confianza === 'alto' ? 'Alta' : confianza === 'medio' ? 'Media' : 'Baja';
  }

  estaSeleccionado(id: string): boolean {
    return this.seleccionados().has(id);
  }

  alternarDocumento(id: string): void {
    this.seleccionados.update((actual) => {
      const siguiente = new Set(actual);
      if (siguiente.has(id)) siguiente.delete(id);
      else siguiente.add(id);
      return siguiente;
    });
  }

  estaTipoSeleccionado(tipo: TipoPropuesta): boolean {
    return this.tiposSeleccionados().has(tipo);
  }

  alternarTipo(tipo: TipoPropuesta): void {
    this.tiposSeleccionados.update((actual) => {
      const siguiente = new Set(actual);
      if (siguiente.has(tipo)) siguiente.delete(tipo);
      else siguiente.add(tipo);
      return siguiente;
    });
  }

  async continuar(): Promise<void> {
    if (!this.puedeContinuar() || this.cargando()) return;

    const documentos = this.documentos().filter((doc) => this.seleccionados().has(doc.id));
    const tipos = [...this.tiposSeleccionados()];

    this.cargando.set(true);
    this.aviso.set(null);
    this.notaExtraccion.set(null);

    try {
      const respuestas = await Promise.all(
        documentos.map(async (documento) => {
          const url = urlApi(
            `/v1/documents/${encodeURIComponent(documento.id)}/extraccion-propuestas`,
          );
          const bruto = await firstValueFrom(this.http.post<unknown>(url, { tipos }));
          return { documento, bruto };
        }),
      );

      const propuestas: PropuestaExtraccion[] = [];
      const notas: string[] = [];
      let indice = 0;

      for (const { documento, bruto } of respuestas) {
        const registro = esRegistro(bruto) ? bruto : {};
        for (const item of lista(registro, ['items'])) {
          const propuesta = aPropuesta(item, documento, indice);
          indice += 1;
          if (propuesta) propuestas.push(propuesta);
        }
        const nota = texto(registro, ['nota']);
        if (nota) notas.push(`${documento.titulo}: ${nota}`);
      }

      this.propuestas.set(propuestas);
      this.notaExtraccion.set(notas.length > 0 ? notas.join(' ') : null);
      this.paso.set(2);
    } catch (fallo) {
      this.aviso.set(aErrorApi(fallo, 'No se pudo ejecutar la extracción.').message);
    } finally {
      this.cargando.set(false);
    }
  }

  volver(): void {
    this.paso.set(1);
    this.aviso.set(null);
    this.notaExtraccion.set(null);
  }

  editarTitulo(id: string, evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    this.propuestas.update((actual) =>
      actual.map((propuesta) =>
        propuesta.id === id ? { ...propuesta, titulo: valor } : propuesta,
      ),
    );
  }

  cambiarEstado(id: string, estado: 'aceptado' | 'descartado'): void {
    this.propuestas.update((actual) =>
      actual.map((propuesta) =>
        propuesta.id === id && propuesta.estado !== 'aplicado'
          ? { ...propuesta, estado, resultado: null }
          : propuesta,
      ),
    );
  }

  aceptarTodos(): void {
    this.propuestas.update((actual) =>
      actual.map((propuesta) =>
        propuesta.estado === 'aplicado'
          ? propuesta
          : { ...propuesta, estado: 'aceptado' as const, resultado: null },
      ),
    );
  }

  descartarTodos(): void {
    this.propuestas.update((actual) =>
      actual.map((propuesta) =>
        propuesta.estado === 'aplicado'
          ? propuesta
          : { ...propuesta, estado: 'descartado' as const, resultado: null },
      ),
    );
  }

  async aplicar(): Promise<void> {
    const aceptadas = this.propuestas().filter((propuesta) => propuesta.estado === 'aceptado');
    if (aceptadas.length === 0) {
      this.aviso.set('Seleccione al menos una propuesta aceptada para aplicar.');
      return;
    }
    if (this.aplicando()) return;

    this.aplicando.set(true);
    this.aviso.set(null);

    let creadas = 0;
    let fallidas = 0;
    let limitacion: string | null = null;
    const compromisosCreados: string[] = [];

    for (const propuesta of aceptadas) {
      try {
        const resultado = await this.aplicarPropuesta(propuesta, compromisosCreados);
        if (resultado.ok) {
          creadas += 1;
          this.marcarEstado(propuesta.id, 'aplicado', resultado.mensaje ?? 'Aplicada');
        } else {
          fallidas += 1;
          this.marcarEstado(propuesta.id, 'error', resultado.mensaje ?? 'No aplicable');
          if (resultado.limitacion && !limitacion) {
            limitacion = resultado.mensaje ?? null;
          }
        }
      } catch (fallo) {
        fallidas += 1;
        const mensaje = aErrorApi(fallo, 'No se pudo aplicar la propuesta.').message;
        this.marcarEstado(propuesta.id, 'error', mensaje);
      }
    }

    this.aplicando.set(false);
    const partes: string[] = [`${creadas} propuesta(s) aplicada(s).`];
    if (fallidas > 0) partes.push(`${fallidas} no se pudieron aplicar.`);
    if (limitacion) partes.push(limitacion);
    this.aviso.set(partes.join(' '));
  }

  private marcarEstado(id: string, estado: EstadoPropuesta, resultado: string | null): void {
    this.propuestas.update((actual) =>
      actual.map((propuesta) =>
        propuesta.id === id ? { ...propuesta, estado, resultado } : propuesta,
      ),
    );
  }

  private async aplicarPropuesta(
    propuesta: PropuestaExtraccion,
    compromisosCreados: string[],
  ): Promise<{ ok: boolean; mensaje?: string; limitacion?: boolean }> {
    const datos = propuesta.datos;

    switch (propuesta.tipo) {
      case 'actores': {
        const nombre = texto(datos, ['nombre']) ?? propuesta.titulo;
        const cuerpo: Record<string, unknown> = { naturaleza: 'persona', nombre };
        const cargo = texto(datos, ['cargo']);
        if (cargo) cuerpo['cargo'] = cargo;
        await firstValueFrom(this.http.post<unknown>(urlApi('/v1/actors'), cuerpo));
        return { ok: true, mensaje: 'Actor creado.' };
      }

      case 'organizaciones': {
        const nombre = texto(datos, ['nombre']) ?? propuesta.titulo;
        const cuerpo: Record<string, unknown> = { naturaleza: 'organizacion', nombre };
        const tipo = texto(datos, ['tipo']);
        if (tipo && ['Actor público', 'Actor social', 'Actor privado'].includes(tipo)) {
          cuerpo['tipo'] = tipo;
        }
        await firstValueFrom(this.http.post<unknown>(urlApi('/v1/actors'), cuerpo));
        return { ok: true, mensaje: 'Organización creada.' };
      }

      case 'compromisos': {
        const accion = texto(datos, ['accion']) ?? propuesta.titulo;
        const cuerpo: Record<string, unknown> = {
          casoCode: this.codigoCaso(),
          accion,
          tipo: texto(datos, ['tipo']) ?? 'Actividad',
        };
        const fecha = texto(datos, ['fechaVencimiento']);
        if (fecha) cuerpo['fechaVencimiento'] = fecha;
        const documentoOrigenId = texto(datos, ['documentoOrigenId']);
        if (documentoOrigenId) cuerpo['documentoOrigenId'] = documentoOrigenId;

        const respuesta = await firstValueFrom(
          this.http.post<unknown>(urlApi('/v1/commitments'), cuerpo),
        );
        const registro = esRegistro(respuesta) ? respuesta : {};
        const crudo = leer(registro, ['commitment', 'compromiso']);
        const compromiso = esRegistro(crudo) ? crudo : {};
        const codigo = texto(compromiso, ['codigo', 'codigoCompromiso', 'codigo_compromiso']);
        if (codigo) compromisosCreados.push(codigo);
        return {
          ok: true,
          mensaje: codigo ? `Compromiso ${codigo} creado.` : 'Compromiso creado.',
        };
      }

      case 'hitos': {
        const descripcion = texto(datos, ['descripcion']) ?? propuesta.titulo;
        const codigo =
          texto(datos, ['compromisoCodigo', 'compromiso_codigo']) ??
          (compromisosCreados.length === 1 ? compromisosCreados[0] : null);
        if (!codigo) {
          return {
            ok: false,
            limitacion: true,
            mensaje:
              'Los hitos requieren un compromiso. El documento no identifica uno; aplíquelo desde la ficha del compromiso.',
          };
        }
        const cuerpo: Record<string, unknown> = { descripcion };
        const responsable = texto(datos, ['responsable']);
        if (responsable) cuerpo['responsableTexto'] = responsable;
        await firstValueFrom(
          this.http.post<unknown>(
            urlApi(`/v1/commitments/${encodeURIComponent(codigo)}/hitos`),
            cuerpo,
          ),
        );
        return { ok: true, mensaje: `Hito creado en ${codigo}.` };
      }

      case 'hechos': {
        const descripcion = texto(datos, ['descripcion']) ?? propuesta.titulo;
        const cuerpo: Record<string, unknown> = { descripcion };
        const fecha = texto(datos, ['fecha']);
        if (fecha) cuerpo['fecha'] = fecha;
        const tipoHecho = texto(datos, ['tipoHecho']);
        if (tipoHecho) cuerpo['tipoHecho'] = tipoHecho;
        const evidencia = texto(datos, ['evidencia']);
        if (evidencia) cuerpo['evidencia'] = evidencia;

        const url = urlApi(`/v1/cases/${encodeURIComponent(this.codigoCaso())}/events`);
        try {
          await firstValueFrom(this.http.post<unknown>(url, cuerpo));
        } catch (fallo) {
          const error = aErrorApi(fallo);
          if (tipoHecho && error.estado === 422) {
            const sinTipo = { ...cuerpo };
            delete sinTipo['tipoHecho'];
            await firstValueFrom(this.http.post<unknown>(url, sinTipo));
          } else {
            throw fallo;
          }
        }
        return { ok: true, mensaje: 'Hecho registrado en la cronología.' };
      }
    }
  }
}
