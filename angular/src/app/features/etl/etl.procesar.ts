/**
 * Metadatos de los diez puntos de «Procesar documentos».
 *
 * El inventario (entrada, destino, tablas y estado) vive en `etl.mapeo.ts` y no
 * se duplica aquí. Este archivo sólo añade lo que necesita la vista de
 * procesamiento: título, subtítulo, icono, contexto y notas de lo que falta.
 * Ningún punto simula un motor: las notas declaran el endpoint o la tabla que
 * todavía no existe.
 */

import { DESTINOS, type FilaDestino } from './etl.mapeo';

export type PuntoProcesar =
  | 'cronologia'
  | 'riesgo'
  | 'documento'
  | 'alerta'
  | 'acta'
  | 'compromiso'
  | 'actor'
  | 'matriz'
  | 'fragmento'
  | 'plantilla';

/** Contexto que hereda el formulario desde la vista de entidad o el modal. */
export type ContextoProcesar = {
  caso?: string;
  reunion?: string;
  documento?: string;
  actor?: string;
};

export type ContextoPunto = 'caso' | 'reunion' | 'documento' | 'ninguno';

export type MetaPunto = {
  clave: PuntoProcesar;
  titulo: string;
  subtitulo: string;
  icono: string;
  contexto: ContextoPunto;
  bloqueado?: boolean;
  notas: readonly string[];
};

/** Propuesta de un campo; el motor aún no existe, pero el contrato queda listo. */
export type PropuestaEtl = {
  id: string;
  campo: string;
  valor: string;
};

export const PUNTOS_PROCESAR: readonly MetaPunto[] = [
  {
    clave: 'cronologia',
    titulo: 'Narración cronológica',
    subtitulo: 'Convertir una narración en hechos fechados para el caso.',
    icono: 'reloj',
    contexto: 'caso',
    notas: [
      'El motor de extracción no está conectado: no hay endpoint que convierta la narración en filas de core.caso_cronologia.',
      'La tabla destino existe; el alta manual de hechos sigue disponible en la ficha del caso.',
    ],
  },
  {
    clave: 'riesgo',
    titulo: 'Riesgo y resumen',
    subtitulo: 'Extraer riesgo, factores y resumen del caso.',
    icono: 'alertas',
    contexto: 'caso',
    notas: [
      'No hay endpoint que proponga descripcion_riesgo, resumen_ejecutivo ni factores en core.caso_factores.',
      'core.caso_factores está vacía en la base; el caso y su resumen se editan en la ficha del caso.',
    ],
  },
  {
    clave: 'documento',
    titulo: 'Informe u oficio PDF',
    subtitulo: 'Procesar un PDF y sus registros derivados.',
    icono: 'documentos',
    contexto: 'caso',
    notas: [
      'No hay endpoint que lea el PDF ni proponga core.documentos.',
      'El alta manual del documento sigue disponible en /entrada/documentos.',
    ],
  },
  {
    clave: 'alerta',
    titulo: 'Reporte rápido / alerta',
    subtitulo: 'Convertir un reporte en una alerta temprana.',
    icono: 'alertas',
    contexto: 'caso',
    notas: [
      'No hay endpoint que convierta el reporte en core.alertas_tempranas.',
      'La plantilla de alerta se puede pegar y revisar, pero el análisis no está conectado.',
    ],
  },
  {
    clave: 'acta',
    titulo: 'Acta / ayuda memoria',
    subtitulo: 'Procesar un acta, ayuda memoria o relatoría.',
    icono: 'compromisos',
    contexto: 'reunion',
    notas: [
      'No hay endpoint que extraiga reunión, participantes y compromisos del acta.',
      'El registro manual de la reunión sigue disponible en /entrada/reuniones.',
    ],
  },
  {
    clave: 'compromiso',
    titulo: 'Compromiso en prosa',
    subtitulo: 'Convertir un compromiso redactado en hitos.',
    icono: 'compromisos',
    contexto: 'caso',
    notas: [
      'No hay endpoint que proponga core.compromisos ni core.hitos_compromiso.',
      'El alta manual del compromiso sigue disponible en /entrada/compromisos.',
    ],
  },
  {
    clave: 'actor',
    titulo: 'Lista de asistencia',
    subtitulo: 'Convertir una lista o padrón en actores.',
    icono: 'actores',
    contexto: 'ninguno',
    notas: [
      'No hay endpoint que convierta la lista o padrón en core.actores.',
      'La importación por CSV sigue disponible en el panel de importación.',
    ],
  },
  {
    clave: 'matriz',
    titulo: 'Matriz del equipo',
    subtitulo: 'Procesar la matriz de acciones e hitos en Excel.',
    icono: 'cuadricula',
    contexto: 'ninguno',
    notas: [
      'No hay endpoint que lea la matriz Excel y proponga compromisos e hitos.',
      'La matriz se consulta en /repositorios/matriz-conflictividad; el importador de matriz sigue disponible en el panel de importación.',
    ],
  },
  {
    clave: 'fragmento',
    titulo: 'Documento largo',
    subtitulo: 'Trocear un documento largo en fragmentos.',
    icono: 'documentos',
    contexto: 'documento',
    bloqueado: true,
    notas: [
      'Bloqueado: core.documento_fragmento no existe en la base.',
      'El troceado con página y offset depende de esa tabla y de un endpoint de fragmentación.',
    ],
  },
  {
    clave: 'plantilla',
    titulo: 'Plantillas de redacción',
    subtitulo: 'Gestionar plantillas de redacción institucional.',
    icono: 'documentos',
    contexto: 'ninguno',
    notas: [
      'legacy.dim_redaccion tiene 51 filas y no está cargada en core.',
      'El catálogo de plantillas se gestiona en Administración.',
    ],
  },
];

const META_POR_CLAVE: Record<PuntoProcesar, MetaPunto> = PUNTOS_PROCESAR.reduce(
  (mapa, meta) => {
    mapa[meta.clave] = meta;
    return mapa;
  },
  {} as Record<PuntoProcesar, MetaPunto>,
);

export function esPuntoProcesar(valor: string | null | undefined): valor is PuntoProcesar {
  return typeof valor === 'string' && valor in META_POR_CLAVE;
}

export function metaPunto(clave: PuntoProcesar): MetaPunto {
  return META_POR_CLAVE[clave];
}

export function metaDeClave(clave: string): MetaPunto | null {
  return esPuntoProcesar(clave) ? META_POR_CLAVE[clave] : null;
}

/** Fila del inventario compartido (`etl.mapeo.ts`) para un punto concreto. */
export function filaDestino(clave: PuntoProcesar): FilaDestino | null {
  return DESTINOS.find((fila) => fila.clave === clave) ?? null;
}
