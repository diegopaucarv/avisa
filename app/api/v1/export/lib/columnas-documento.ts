/**
 * Catálogo de columnas del PDF de exportación.
 *
 * Las claves de `ORDEN_PREFERIDO` deben coincidir **exactamente** con las que
 * devuelven los mapeos de `lib/db/repos/*`; el PDF no reetiqueta los datos, así
 * que una clave inventada imprime la columna en inglés al final de la tabla.
 * Este módulo aísla las tablas para poder probarlas sin levantar la ruta de
 * Next (`route.ts` no admite exports adicionales).
 */

/**
 * Campos que no se imprimen: identificadores internos, enlaces, objetos
 * anidados y textos largos. El JSON y el Excel los conservan; el PDF es una
 * pieza para leer en papel.
 */
export const CAMPOS_OCULTOS_PDF: ReadonlySet<string> = new Set([
  "id",
  "anulacionId",
  "anuladoPor",
  "anuladoPorNombre",
  "aprobadaPor",
  "validadaPor",
  "enlaceAnalisis",
  "fuenteUrl",
  "plantillaWhatsapp",
  "hechosRecientes",
  "situacionActual",
  "accionesOaipcs",
  "descripcionLarga",
  "observacionesInternas",
  "hashSha256",
  "riskSource",
  "riskDerived",
  "updatedAt",
  "historial",
  "casoActores",
  "casoDemandas",
  "geografia",
  "sectoristaUsuarioId",
  "distritoId",
  "distritoRuta",
  "casoDistritoId",
  "casoDistritoRuta",
  "responsables",
  "hitos",
  "proximoHito",
  "criteriosSmart",
  "puntoFocalUsuarioId",
  "demandaId",
  "mesaId",
  "documentoOrigenId",
  "alertaId",
  "reunionId",
  "responsableUsuarioId",
  "organizacionAnclaUid",
  "tipoId",
  "tematicaId",
]);

/**
 * Orden de columnas por entidad; el resto se añade detrás en orden natural.
 * Las claves posteriores a la novena sólo entran si alguna anterior viene
 * vacía en todas las filas.
 */
export const ORDEN_PREFERIDO: Record<string, readonly string[]> = {
  casos: [
    "code",
    "title",
    "estado",
    "risk",
    "prioridad",
    "nivelConflicto",
    "stage",
    "region",
    "fechaInicio",
    "updated",
    "sectorista",
    "demandas",
  ],
  alertas: [
    "codigo",
    "titulo",
    "estado",
    "riesgo",
    "region",
    "provincia",
    "distrito",
    "fechaReporte",
    "casoCode",
    "ultimoRevisor",
  ],
  actores: [
    "nombre",
    "cargo",
    "organizacionAncla",
    "tipo",
    "naturaleza",
    "funcion",
    "posicionamiento",
    "region",
    "activo",
    "abreviatura",
  ],
  organizaciones: [
    "nombre",
    "abreviatura",
    "tipo",
    "region",
    "ruc",
    "representante",
    "numeroIntegrantes",
    "activo",
  ],
  compromisos: [
    "codigo",
    "accion",
    "casoCode",
    "casoTitulo",
    "tipo",
    "estado",
    "fechaInicio",
    "fechaVencimiento",
    "institucionSiglas",
    "unidad",
    "puntoFocal",
  ],
  demandas: [
    "descripcion",
    "casoCode",
    "casoTitulo",
    "estado",
    "origen",
    "fechaRegistro",
    "tematica",
    "pedido",
    "propuesta",
  ],
  documentos: [
    "codigo",
    "titulo",
    "tipoNombre",
    "fecha",
    "casoCode",
    "casoTitulo",
    "estado",
  ],
  locales: [
    "nombre",
    "region",
    "provincia",
    "distrito",
    "direccion",
    "aforo",
    "responsable",
    "telefono",
  ],
  notificaciones: [
    "tipo",
    "entidadTipo",
    "entidadCodigo",
    "estado",
    "venceEn",
    "createdAt",
  ],
  reportes: [
    "codigoReporte",
    "tipo",
    "codigoCaso",
    "titulo",
    "responsable",
    "fecha",
    "region",
    "ubicacion",
  ],
};

/** Etiquetas completas donde el troceado por palabras no basta. */
export const ETIQUETAS: Record<string, string> = {
  code: "Código",
  title: "Título",
  summary: "Resumen",
  risk: "Riesgo",
  stage: "Etapa",
  progress: "Avance",
  updated: "Actualizado",
  fechaInicio: "Inicio",
  demandas: "Demandas",
  prioridad: "Prioridad",
  priorizado: "Priorizado",
  nivelConflicto: "Nivel de conflictividad",
  codigo: "Código",
  codigoCaso: "Caso",
  codigoAlerta: "Alerta",
  casoCodigo: "Caso",
  casoCode: "Caso",
  casoTitulo: "Título del caso",
  casoResumen: "Resumen del caso",
  casoId: "Caso",
  enlaceAnalisis: "Enlace de análisis",
  distritoUbigeo: "Ubigeo del distrito",
  nivelRiesgo: "Nivel de riesgo",
  unidadResponsable: "Unidad responsable",
  anuladoEn: "Anulado el",
  motivoAnulacion: "Motivo de anulación",
  fechaReporte: "Fecha de reporte",
  fechaValidacion: "Fecha de validación",
  fechaAprobacion: "Fecha de aprobación",
  fechaHecho: "Fecha del hecho",
  fechaRegistro: "Fecha de registro",
  ultimoRevisor: "Último revisor",
  ultimaModificacion: "Última modificación",
  modificadoPor: "Modificado por",
  fechaUltimaActualizacion: "Última actualización",
  sectorista: "Sectorista",
  sectoristaNombre: "Sectorista",
  organizacionAncla: "Organización",
  organizacionNombre: "Organización",
  fechaCompromiso: "Fecha del compromiso",
  fechaVencimiento: "Fecha de vencimiento",
  dni: "DNI",
  ruc: "RUC",
  accion: "Acción / compromiso",
  descripcion: "Descripción",
  titulo: "Título",
  codigoReporte: "Código de reporte",
  tipo: "Tipo",
  tipoNombre: "Tipo",
  nivelGobierno: "Nivel de gobierno",
  estadoCategoria: "Categoría del estado",
  institucionSiglas: "Institución",
  institucionNombre: "Institución",
  unidad: "Unidad",
  tematica: "Temática",
  alcance: "Alcance",
  naturaleza: "Naturaleza",
  funcion: "Función",
  posicionamiento: "Posicionamiento",
  representante: "Representante",
  numeroIntegrantes: "Integrantes",
  aforo: "Aforo",
  responsable: "Responsable",
  createdAt: "Creada el",
  entidadCodigo: "Código de la entidad",
  entidadTipo: "Tipo de entidad",
  venceEn: "Vence el",
  leidoEn: "Leída el",
  resumenEjecutivo: "Resumen ejecutivo",
  ubicacion: "Ubicación",
  activo: "Activo",
  origen: "Origen",
  confianza: "Confianza",
  validado: "Validado",
  afectaMujeres: "Afecta a mujeres",
  observacion: "Observación",
};

/** Acentos que el troceado automático no puede adivinar. */
export const PALABRAS: Record<string, string> = {
  codigo: "código",
  region: "región",
  ultima: "última",
  ultimo: "último",
  actualizacion: "actualización",
  descripcion: "descripción",
  informacion: "información",
  revision: "revisión",
  geografia: "geografía",
  ambito: "ámbito",
  numero: "número",
  anio: "año",
  telefono: "teléfono",
  direccion: "dirección",
  organizacion: "organización",
  institucion: "institución",
  ubicacion: "ubicación",
  validacion: "validación",
  aprobacion: "aprobación",
  anulacion: "anulación",
  modificacion: "modificación",
  clasificacion: "clasificación",
  identificacion: "identificación",
  participacion: "participación",
  convocatoria: "convocatoria",
  accion: "acción",
  categoria: "categoría",
  funcion: "función",
  tematica: "temática",
  titulo: "título",
};

/** Columnas de código: se imprimen con menos ancho porque no llevan prosa. */
const ANCHO_CODIGO = new Set([
  "codigo",
  "code",
  "casoCodigo",
  "casoCode",
  "codigoCaso",
  "codigoReporte",
]);

export function anchoDeColumna(columna: string): number | undefined {
  return ANCHO_CODIGO.has(columna) ? 1.2 : undefined;
}

export function etiquetaDeCampo(clave: string): string {
  const directa = ETIQUETAS[clave];
  if (directa) return directa;

  const palabras = clave
    .replace(/[_-]+/g, " ")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .split(" ")
    .filter(Boolean)
    .map((palabra) => PALABRAS[palabra] ?? palabra);

  const texto = palabras.join(" ");
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/**
 * Aplica el orden preferido y descarta los campos ocultos. `candidatas` son
 * las claves presentes en las filas; el llamador ya descartó las que vienen
 * vacías en todas ellas.
 */
export function ordenarColumnas(
  candidatas: readonly string[],
  claveEntidad: string,
): string[] {
  const visibles = candidatas.filter((campo) => !CAMPOS_OCULTOS_PDF.has(campo));
  const preferidas = ORDEN_PREFERIDO[claveEntidad] ?? [];
  return [
    ...preferidas.filter((campo) => visibles.includes(campo)),
    ...visibles.filter((campo) => !preferidas.includes(campo)),
  ];
}
