/**
 * Lógica pura de la extracción automática de WhatsApp.
 *
 * No importa `next/server` ni la base de datos: se prueba con
 * `node --experimental-strip-types --test`. El repositorio
 * `lib/db/repos/extraccion-automatica.ts` la usa y traduce
 * `ConfigAutomaticaError` a `ApiError`.
 */

import {
  esFechaValida,
  fechaEnLima,
  normalizarJid,
  validarGrupoId,
  type MensajeWaha,
} from "./waha.ts";

export class ConfigAutomaticaError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, message: string, code: string) {
    super(message);
    this.name = "ConfigAutomaticaError";
    this.status = status;
    this.code = code;
  }
}

export const TIPOS_EXTRACCION = [
  "alertas_tempranas",
  "climas_sociales",
  "compromisos",
  "actas",
  "listas_asistencia",
  "normativas",
  "reportes_rapidos",
] as const;
export type TipoExtraccion = (typeof TIPOS_EXTRACCION)[number];

export type GrupoAutomatico = {
  id: string;
  nombre: string;
};

export type CategoriaExtraccion = {
  /** Nombre visible de la categoría en la UI. */
  nombre: string;
  /** Tabla destino de las propuestas de esta categoría. */
  tablaDestino: string;
  /** Mapa `campo del reporte -> atributo de la tabla destino`. */
  traduccion: Record<string, string>;
};

export type ConfigAutomatica = {
  activo: boolean;
  cadaHoras: number;
  grupos: GrupoAutomatico[];
  tipos: TipoExtraccion[];
  /** Palabras clave por tipo; si falta un tipo se usan las de por defecto. */
  palabrasClave: Record<TipoExtraccion, string[]>;
  /** Emojis marcadores por tipo (AND con las palabras clave). */
  emojis: Record<TipoExtraccion, string[]>;
  /** Nombre, tabla destino y traducción por tipo. */
  categorias: Record<TipoExtraccion, CategoriaExtraccion>;
  desde: string | null;
  hasta: string | null;
  ultimaEjecucion: string | null;
  actualizadoPor: string | null;
  actualizadoEn: string | null;
  proximaEjecucion: string | null;
};

export type ConfigAutomaticaInput = {
  activo: boolean;
  cadaHoras: number;
  grupos: GrupoAutomatico[];
  tipos: TipoExtraccion[];
  palabrasClave: Record<TipoExtraccion, string[]>;
  emojis: Record<TipoExtraccion, string[]>;
  categorias: Record<TipoExtraccion, CategoriaExtraccion>;
  desde: string | null;
  hasta: string | null;
};

export type MensajeImportar = {
  id: string;
  fecha: string;
  autor: string | null;
  texto: string;
  tieneAdjuntos: boolean;
  payload: Record<string, unknown>;
};

const MAX_GRUPOS = 100;
const MAX_TIPOS = 20;

function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return valor !== null && typeof valor === "object" && !Array.isArray(valor);
}

function invalido(mensaje: string): never {
  throw new ConfigAutomaticaError(422, mensaje, "CAMPO_INVALIDO");
}

function leerFechaOpcional(valor: unknown, etiqueta: string): string | null {
  if (valor === undefined || valor === null || valor === "") return null;
  if (typeof valor !== "string") {
    invalido(`${etiqueta} debe tener el formato YYYY-MM-DD.`);
  }
  const limpio = valor.trim();
  if (!esFechaValida(limpio)) {
    invalido(`${etiqueta} debe ser una fecha válida (YYYY-MM-DD).`);
  }
  return limpio;
}

export function configAutomaticaPorDefecto(): ConfigAutomatica {
  return {
    activo: false,
    cadaHoras: 24,
    grupos: [],
    tipos: [],
    palabrasClave: clonarPalabrasClave(PALABRAS_CLAVE_POR_DEFECTO),
    emojis: clonarPalabrasClave(EMOJIS_POR_DEFECTO),
    categorias: clonarCategorias(CATEGORIAS_POR_DEFECTO),
    desde: null,
    hasta: null,
    ultimaEjecucion: null,
    actualizadoPor: null,
    actualizadoEn: null,
    proximaEjecucion: null,
  };
}

export function normalizarGrupos(raw: unknown): GrupoAutomatico[] {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw)) {
    invalido("Los grupos deben ser una lista.");
  }
  if (raw.length > MAX_GRUPOS) {
    invalido(`No se pueden configurar más de ${MAX_GRUPOS} grupos.`);
  }

  const vistos = new Set<string>();
  const grupos: GrupoAutomatico[] = [];
  for (const item of raw) {
    let idCrudo = "";
    let nombre = "";
    if (typeof item === "string") {
      idCrudo = item.trim();
      nombre = idCrudo;
    } else if (esObjeto(item)) {
      idCrudo = typeof item.id === "string" ? item.id.trim() : "";
      nombre = typeof item.nombre === "string" ? item.nombre.trim() : "";
    } else {
      invalido("Cada grupo debe ser un texto o un objeto { id, nombre }.");
    }
    if (!idCrudo || !validarGrupoId(idCrudo)) {
      invalido(`El grupo «${idCrudo || "(vacío)"}» no es un JID válido.`);
    }
    const id = normalizarJid(idCrudo);
    if (vistos.has(id)) continue;
    if (nombre.length > 200) {
      invalido("El nombre del grupo no puede superar 200 caracteres.");
    }
    vistos.add(id);
    grupos.push({ id, nombre: nombre || id });
  }
  return grupos;
}

export function validarTipos(raw: unknown): TipoExtraccion[] {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw)) {
    invalido("Los tipos deben ser una lista.");
  }
  if (raw.length > MAX_TIPOS) {
    invalido(`No se pueden configurar más de ${MAX_TIPOS} tipos.`);
  }
  const vistos = new Set<string>();
  const tipos: TipoExtraccion[] = [];
  for (const item of raw) {
    if (typeof item !== "string") {
      invalido("Cada tipo debe ser texto.");
    }
    const limpio = item.trim();
    if (!(TIPOS_EXTRACCION as readonly string[]).includes(limpio)) {
      invalido(
        `El tipo «${limpio}» no es válido. Usa: ${TIPOS_EXTRACCION.join(", ")}.`,
      );
    }
    if (!vistos.has(limpio)) {
      vistos.add(limpio);
      tipos.push(limpio as TipoExtraccion);
    }
  }
  return tipos;
}

const MAX_PALABRAS_POR_TIPO = 200;
const MAX_LARGO_PALABRA = 120;

/** Copia profunda de las palabras clave por tipo. */
export function clonarPalabrasClave(
  origen: Record<TipoExtraccion, string[]>,
): Record<TipoExtraccion, string[]> {
  const copia = {} as Record<TipoExtraccion, string[]>;
  for (const tipo of TIPOS_EXTRACCION) {
    copia[tipo] = [...(origen[tipo] ?? [])];
  }
  return copia;
}

/**
 * Valida `palabrasClave`: objeto `{ tipo: [palabra, ...] }`. Los tipos
 * omitidos conservan la lista actual; las listas vacías son válidas (el tipo
 * no filtraría por palabra).
 */
export function validarPalabrasClave(
  raw: unknown,
  actual: Record<TipoExtraccion, string[]>,
): Record<TipoExtraccion, string[]> {
  if (raw === undefined || raw === null) {
    return clonarPalabrasClave(actual);
  }
  if (!esObjeto(raw)) {
    invalido("Las palabras clave deben ser un objeto { tipo: [palabras] }.");
  }
  const resultado = clonarPalabrasClave(actual);
  for (const [clave, valor] of Object.entries(raw)) {
    if (!(TIPOS_EXTRACCION as readonly string[]).includes(clave)) {
      invalido(`El tipo «${clave}» no es válido en palabras clave.`);
    }
    if (!Array.isArray(valor)) {
      invalido(`Las palabras clave de «${clave}» deben ser una lista.`);
    }
    if (valor.length > MAX_PALABRAS_POR_TIPO) {
      invalido(
        `No se pueden configurar más de ${MAX_PALABRAS_POR_TIPO} palabras para «${clave}».`,
      );
    }
    const vistos = new Set<string>();
    const palabras: string[] = [];
    for (const item of valor) {
      if (typeof item !== "string") {
        invalido(`Cada palabra clave de «${clave}» debe ser texto.`);
      }
      const limpia = item.trim();
      if (!limpia) continue;
      if (limpia.length > MAX_LARGO_PALABRA) {
        invalido(
          `La palabra clave «${limpia.slice(0, 20)}…» supera ${MAX_LARGO_PALABRA} caracteres.`,
        );
      }
      const normalizada = normalizarTexto(limpia);
      if (!normalizada || vistos.has(normalizada)) continue;
      vistos.add(normalizada);
      palabras.push(limpia);
    }
    resultado[clave as TipoExtraccion] = palabras;
  }
  return resultado;
}

/** Valida `emojis`: objeto `{ tipo: [emoji, ...] }`. */
export function validarEmojis(
  raw: unknown,
  actual: Record<TipoExtraccion, string[]>,
): Record<TipoExtraccion, string[]> {
  if (raw === undefined || raw === null) {
    return clonarPalabrasClave(actual);
  }
  if (!esObjeto(raw)) {
    invalido("Los emojis deben ser un objeto { tipo: [emojis] }.");
  }
  const resultado = clonarPalabrasClave(actual);
  for (const [clave, valor] of Object.entries(raw)) {
    if (!(TIPOS_EXTRACCION as readonly string[]).includes(clave)) {
      invalido(`El tipo «${clave}» no es válido en emojis.`);
    }
    if (!Array.isArray(valor)) {
      invalido(`Los emojis de «${clave}» deben ser una lista.`);
    }
    if (valor.length > 20) {
      invalido(`No se pueden configurar más de 20 emojis para «${clave}».`);
    }
    const vistos = new Set<string>();
    const emojis: string[] = [];
    for (const item of valor) {
      if (typeof item !== "string") {
        invalido(`Cada emoji de «${clave}» debe ser texto.`);
      }
      const limpio = item.trim();
      if (!limpio) continue;
      if (limpio.length > 16) {
        invalido(`El emoji «${limpio.slice(0, 8)}…» es demasiado largo.`);
      }
      if (vistos.has(limpio)) continue;
      vistos.add(limpio);
      emojis.push(limpio);
    }
    resultado[clave as TipoExtraccion] = emojis;
  }
  return resultado;
}

/**
 * Valida un PATCH de la configuración automática y devuelve la configuración
 * efectiva completa (los campos omitidos conservan el valor actual).
 */
export function validarConfigAutomatica(
  input: unknown,
  actual: ConfigAutomatica,
): ConfigAutomaticaInput {
  if (!esObjeto(input)) {
    invalido("La configuración debe ser un objeto JSON.");
  }

  let activo = actual.activo;
  if (input.activo !== undefined) {
    if (typeof input.activo !== "boolean") {
      invalido("«activo» debe ser booleano.");
    }
    activo = input.activo;
  }

  let cadaHoras = actual.cadaHoras;
  if (input.cadaHoras !== undefined) {
    if (
      typeof input.cadaHoras !== "number" ||
      !Number.isInteger(input.cadaHoras) ||
      input.cadaHoras < 1 ||
      input.cadaHoras > 168
    ) {
      invalido("«cadaHoras» debe ser un entero entre 1 y 168.");
    }
    cadaHoras = input.cadaHoras;
  }

  const grupos =
    input.grupos !== undefined ? normalizarGrupos(input.grupos) : actual.grupos;
  const tipos =
    input.tipos !== undefined ? validarTipos(input.tipos) : actual.tipos;
  const palabrasClave =
    input.palabrasClave !== undefined
      ? validarPalabrasClave(input.palabrasClave, actual.palabrasClave)
      : clonarPalabrasClave(actual.palabrasClave);
  const emojis =
    input.emojis !== undefined
      ? validarEmojis(input.emojis, actual.emojis)
      : clonarPalabrasClave(actual.emojis);
  const categorias =
    input.categorias !== undefined
      ? validarCategorias(input.categorias, actual.categorias)
      : clonarCategorias(actual.categorias);

  const desde =
    input.desde !== undefined
      ? leerFechaOpcional(input.desde, "«desde»")
      : actual.desde;
  const hasta =
    input.hasta !== undefined
      ? leerFechaOpcional(input.hasta, "«hasta»")
      : actual.hasta;

  if (desde && hasta && desde > hasta) {
    invalido("La fecha «desde» no puede ser posterior a «hasta».");
  }

  return {
    activo,
    cadaHoras,
    grupos,
    tipos,
    palabrasClave,
    emojis,
    categorias,
    desde,
    hasta,
  };
}

export function calcularProximaEjecucion(
  ultimaEjecucion: string | Date | null | undefined,
  cadaHoras: number,
): Date | null {
  if (!ultimaEjecucion) return null;
  const fecha =
    ultimaEjecucion instanceof Date
      ? ultimaEjecucion
      : new Date(ultimaEjecucion);
  if (Number.isNaN(fecha.getTime())) return null;
  const horas =
    typeof cadaHoras === "number" && Number.isFinite(cadaHoras)
      ? Math.max(1, Math.trunc(cadaHoras))
      : 1;
  return new Date(fecha.getTime() + horas * 60 * 60 * 1000);
}

export type DecisionEjecucion = {
  ejecutar: boolean;
  motivo?: string;
  proximaEjecucion: string | null;
};

export function debeEjecutarAhora(
  config: Pick<ConfigAutomatica, "activo" | "cadaHoras" | "ultimaEjecucion">,
  ahora: Date,
  opciones: { esCron: boolean; forzar?: boolean },
): DecisionEjecucion {
  const proxima = calcularProximaEjecucion(
    config.ultimaEjecucion,
    config.cadaHoras,
  );
  const proximaEjecucion = proxima ? proxima.toISOString() : null;

  if (opciones.forzar) {
    return { ejecutar: true, proximaEjecucion };
  }
  if (!opciones.esCron) {
    return { ejecutar: true, proximaEjecucion };
  }
  if (!config.activo) {
    return {
      ejecutar: false,
      motivo: "La extracción automática está desactivada.",
      proximaEjecucion,
    };
  }
  if (!proxima) {
    return { ejecutar: true, proximaEjecucion: null };
  }
  if (ahora.getTime() >= proxima.getTime()) {
    return { ejecutar: true, proximaEjecucion };
  }
  return {
    ejecutar: false,
    motivo: `Aún no corresponde ejecutar (próxima ejecución: ${proxima.toISOString()}).`,
    proximaEjecucion,
  };
}

/** Rango por defecto: del primer día del mes actual (Lima) hasta hoy. */
export function rangoPorDefecto(ahora: Date): { desde: string; hasta: string } {
  const hoy = fechaEnLima(ahora);
  if (!hoy) {
    const iso = ahora.toISOString().slice(0, 10);
    return { desde: `${iso.slice(0, 7)}-01`, hasta: iso };
  }
  return { desde: `${hoy.slice(0, 7)}-01`, hasta: hoy };
}

export function resolverRango(
  config: Pick<ConfigAutomatica, "desde" | "hasta">,
  ahora: Date,
): { desde: string; hasta: string } {
  const defecto = rangoPorDefecto(ahora);
  const desde = config.desde ?? defecto.desde;
  const hasta = config.hasta ?? defecto.hasta;
  if (desde > hasta) {
    throw new ConfigAutomaticaError(
      422,
      "La fecha «desde» no puede ser posterior a «hasta».",
      "RANGO_INVALIDO",
    );
  }
  return { desde, hasta };
}

export function mapearMensajesWaha(
  mensajes: readonly MensajeWaha[],
  grupo: { id: string; nombre?: string | null },
): MensajeImportar[] {
  return mensajes.map((mensaje) => ({
    id: mensaje.id,
    fecha: mensaje.fecha,
    autor: mensaje.autor || null,
    texto: mensaje.texto,
    tieneAdjuntos: mensaje.tieneMedia,
    payload: {
      origen: "waha",
      tipo: mensaje.tipo,
      autorId: mensaje.autorId || null,
      tieneMedia: mensaje.tieneMedia,
      grupoId: grupo.id,
      grupoNombre: grupo.nombre ?? null,
    },
  }));
}

export type PropuestaWhatsapp = {
  punto: string;
  tablaDestino: string;
  datosJson: Record<string, unknown>;
  confianza: number | null;
};

/** Palabras que delatan un mensaje de ruido (acuses, saludos, emojis). */
const PALABRAS_RUIDO = [
  "ok",
  "okay",
  "okey",
  "gracias",
  "muchas gracias",
  "buenos dias",
  "buenas tardes",
  "buenas noches",
  "hola",
  "saludos",
  "perfecto",
  "listo",
  "de acuerdo",
  "enterado",
  "recibido",
  "conforme",
  "bien",
  "excelente",
  "genial",
  "si",
  "no",
  "jaja",
  "jajaja",
] as const;

/** Palabras clave por defecto por tipo de extracción (editables en la UI). */
export const PALABRAS_CLAVE_POR_DEFECTO: Record<TipoExtraccion, string[]> = {
  alertas_tempranas: [
    "alerta temprana",
    "alerta",
    "reporte de alerta",
    "conflictividad",
    "escalamiento",
    "paro",
    "protesta",
    "bloqueo",
    "huelga",
    "marcha",
    "planton",
    "movilizacion",
    "conflicto",
    "emergencia",
    "denuncia",
    "reclamo",
    "paralizacion",
    "toma",
    "cierre",
    "manifestacion",
    "violencia",
    "enfrentamiento",
    "herido",
    "detenido",
    "amenaza",
    "quema",
    "saqueo",
    "disturbios",
    "represion",
    "crisis",
    "exigen",
    "ultimatum",
  ],
  climas_sociales: [
    "reporte de clima social",
    "clima social",
    "percepcion",
    "encuesta",
    "situacion social",
    "conflicto social",
    "malestar",
    "descontento",
    "opinion",
    "sondeo",
    "reporte de clima",
    "riesgo social",
    "visita ministerial",
  ],
  compromisos: [
    "compromiso",
    "acuerdo",
    "se compromete",
    "plazo",
    "hito",
    "responsable",
    "cumplimiento",
    "cumplir",
    "obligacion",
  ],
  actas: [
    "acta",
    "reunion",
    "sesion",
    "asistentes",
    "relatoria",
    "ayuda memoria",
    "acuerdo",
    "mesa de dialogo",
  ],
  listas_asistencia: [
    "lista de asistencia",
    "asistencia",
    "participantes",
    "padron",
    "dni",
    "firmas",
    "asistentes",
  ],
  normativas: [
    "decreto",
    "resolucion",
    "ley",
    "norma",
    "ordenanza",
    "reglamento",
    "decreto supremo",
    "decreto legislativo",
  ],
  reportes_rapidos: [
    "reporte rapido",
    "reporte rápido",
    "reporte rapido | oaipcs",
    "reporte rápido | oaipcs",
    "para revision",
    "para revisión",
    "reunion de articulacion",
    "reunión de articulación",
    "conclusiones y acuerdos",
    "conclusiones y acuerdos alcanzados",
    "acuerdos alcanzados",
    "desarrollo de la reunion",
    "desarrollo de la reunión",
    "seguimiento",
    "participantes",
  ],
};

/**
 * Emojis marcadores por defecto. Se combinan con AND con las palabras clave:
 * un mensaje es candidato si contiene alguna palabra clave Y alguno de estos
 * emojis. Los reportes de OAIPCS empiezan con la campanita 🔔.
 */
export const EMOJIS_POR_DEFECTO: Record<TipoExtraccion, string[]> = {
  alertas_tempranas: ["🔔"],
  climas_sociales: ["🔔"],
  compromisos: [],
  actas: [],
  listas_asistencia: [],
  normativas: [],
  reportes_rapidos: ["🔔"],
};

/**
 * Categorías por defecto: nombre visible, tabla destino y traducción de los
 * campos del reporte a los atributos mínimos de la tabla.
 */
export const CATEGORIAS_POR_DEFECTO: Record<TipoExtraccion, CategoriaExtraccion> = {
  alertas_tempranas: {
    nombre: "Alertas tempranas",
    tablaDestino: "core.alertas_tempranas",
    traduccion: {
      titulo: "titulo",
      fecha: "fechaReporte",
      situacion: "situacionActual",
      hechos: "hechosRecientes",
      actores: "actoresClave",
      demandas: "demandasInmediatas",
      acciones: "accionesSugeridas",
      descripcionRiesgo: "descripcionRiesgo",
      riesgo: "riesgo",
      prioridad: "prioridad",
      alcance: "alcance",
      region: "region",
    },
  },
  climas_sociales: {
    nombre: "Climas sociales",
    tablaDestino: "core.documentos",
    traduccion: {
      titulo: "titulo",
      fecha: "fecha",
      resumen: "resumen",
      region: "region",
      ambito: "ambito",
      riesgo: "nivelRiesgo",
    },
  },
  compromisos: {
    nombre: "Compromisos",
    tablaDestino: "core.compromisos",
    traduccion: {
      resumen: "accion",
    },
  },
  actas: {
    nombre: "Actas",
    tablaDestino: "core.reuniones_dialogo",
    traduccion: {
      titulo: "titulo",
      fecha: "fechaInicio",
    },
  },
  listas_asistencia: {
    nombre: "Listas de asistencia",
    tablaDestino: "core.actores",
    traduccion: {
      titulo: "nombre",
    },
  },
  normativas: {
    nombre: "Normativas",
    tablaDestino: "core.documentos",
    traduccion: {
      titulo: "titulo",
      fecha: "fecha",
      resumen: "resumen",
    },
  },
  reportes_rapidos: {
    nombre: "Reportes rápidos",
    tablaDestino: "core.documentos",
    traduccion: {
      titulo: "titulo",
      fecha: "fecha",
      resumen: "resumen",
      region: "region",
      hora: "hora",
      lugar: "lugar",
      participantes: "participantes",
      desarrollo: "desarrollo",
      conclusiones: "conclusiones",
      seguimiento: "seguimiento",
    },
  },
};

/** Tablas destino válidas y su punto ETL asociado. */
export const TABLAS_DESTINO = [
  "core.alertas_tempranas",
  "core.documentos",
  "core.compromisos",
  "core.reuniones_dialogo",
  "core.actores",
] as const;

const PUNTO_POR_TABLA: Record<string, string> = {
  "core.alertas_tempranas": "alerta",
  "core.documentos": "documento",
  "core.compromisos": "compromiso",
  "core.reuniones_dialogo": "acta",
  "core.actores": "actor",
};

/** Copia profunda de las categorías por tipo. */
export function clonarCategorias(
  origen: Record<TipoExtraccion, CategoriaExtraccion>,
): Record<TipoExtraccion, CategoriaExtraccion> {
  const copia = {} as Record<TipoExtraccion, CategoriaExtraccion>;
  for (const tipo of TIPOS_EXTRACCION) {
    const base = origen[tipo] ?? CATEGORIAS_POR_DEFECTO[tipo];
    copia[tipo] = {
      nombre: base.nombre,
      tablaDestino: base.tablaDestino,
      traduccion: { ...base.traduccion },
    };
  }
  return copia;
}

/** Valida `categorias`: `{ tipo: { nombre, tablaDestino, traduccion } }`. */
export function validarCategorias(
  raw: unknown,
  actual: Record<TipoExtraccion, CategoriaExtraccion>,
): Record<TipoExtraccion, CategoriaExtraccion> {
  if (raw === undefined || raw === null) {
    return clonarCategorias(actual);
  }
  if (!esObjeto(raw)) {
    invalido("Las categorías deben ser un objeto { tipo: { nombre, tablaDestino, traduccion } }.");
  }
  const resultado = clonarCategorias(actual);
  for (const [clave, valor] of Object.entries(raw)) {
    if (!(TIPOS_EXTRACCION as readonly string[]).includes(clave)) {
      invalido(`El tipo «${clave}» no es válido en categorías.`);
    }
    if (!esObjeto(valor)) {
      invalido(`La categoría «${clave}» debe ser un objeto.`);
    }
    const tipo = clave as TipoExtraccion;
    const base = resultado[tipo];
    const nombreRaw = valor.nombre;
    if (nombreRaw !== undefined) {
      if (typeof nombreRaw !== "string" || !nombreRaw.trim()) {
        invalido(`El nombre de «${clave}» debe ser texto no vacío.`);
      }
      if (nombreRaw.trim().length > 80) {
        invalido(`El nombre de «${clave}» no puede superar 80 caracteres.`);
      }
      base.nombre = nombreRaw.trim();
    }
    const tablaRaw = valor.tablaDestino;
    if (tablaRaw !== undefined) {
      if (
        typeof tablaRaw !== "string" ||
        !(TABLAS_DESTINO as readonly string[]).includes(tablaRaw.trim())
      ) {
        invalido(
          `La tabla destino de «${clave}» debe ser una de: ${TABLAS_DESTINO.join(", ")}.`,
        );
      }
      base.tablaDestino = tablaRaw.trim();
    }
    const traduccionRaw = valor.traduccion;
    if (traduccionRaw !== undefined) {
      if (!esObjeto(traduccionRaw)) {
        invalido(`La traducción de «${clave}» debe ser un objeto { origen: destino }.`);
      }
      const traduccion: Record<string, string> = {};
      for (const [origen, destino] of Object.entries(traduccionRaw)) {
        if (typeof destino !== "string" || !destino.trim()) {
          invalido(`La traducción de «${clave}» debe mapear a textos no vacíos.`);
        }
        if (origen.length > 80 || destino.trim().length > 80) {
          invalido(`La traducción de «${clave}» tiene claves o valores demasiado largos.`);
        }
        traduccion[origen] = destino.trim();
      }
      base.traduccion = traduccion;
    }
  }
  return resultado;
}

function normalizarTexto(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Descarta acuses, saludos, emojis sueltos y mensajes demasiado cortos. */
export function esMensajeRuido(texto: string): boolean {
  const limpio = normalizarTexto(texto);
  if (!limpio) return true;
  if (/^\[media: [^\]]+\]$/.test(limpio)) return true;
  if (!/[a-z0-9]/.test(limpio)) return true;
  if (limpio.length < 25) return true;
  return (PALABRAS_RUIDO as readonly string[]).includes(limpio);
}

/**
 * `true` si el mensaje parece candidato para el tipo elegido.
 *
 * El filtro es `palabra clave AND emoji marcador`: si la lista de palabras o
 * la de emojis está vacía, ese lado no filtra. Los emojis se comparan sobre el
 * texto original (no normalizado) para no perderlos.
 */
export function esCandidatoParaTipo(
  mensaje: MensajeImportar,
  tipo: TipoExtraccion,
  palabras?: readonly string[],
  emojis?: readonly string[],
): boolean {
  if (esMensajeRuido(mensaje.texto)) return false;
  const texto = normalizarTexto(mensaje.texto);
  const lista = palabras ?? PALABRAS_CLAVE_POR_DEFECTO[tipo];
  const listaEmojis = emojis ?? EMOJIS_POR_DEFECTO[tipo];
  // El emoji puede venir dentro de la lista de palabras clave: se separa y se
  // combina con AND igual que los emojis marcadores.
  const esEmoji = (palabra: string): boolean =>
    !/[a-z0-9]/.test(normalizarTexto(palabra));
  const palabrasTexto = lista.filter((palabra) => !esEmoji(palabra));
  const emojisEnLista = lista.filter(esEmoji);
  const emojisEfectivos = [...listaEmojis, ...emojisEnLista];
  const coincidePalabra =
    palabrasTexto.length === 0 ||
    palabrasTexto.some((palabra) => texto.includes(normalizarTexto(palabra)));
  const coincideEmoji =
    emojisEfectivos.length === 0 ||
    emojisEfectivos.some((emoji) => mensaje.texto.includes(emoji));
  return coincidePalabra && coincideEmoji;
}

/** Punto ETL y tabla destino por tipo de extracción de WhatsApp. */
const DESTINO_POR_TIPO: Record<
  TipoExtraccion,
  { punto: string; tablaDestino: string }
> = {
  alertas_tempranas: { punto: "alerta", tablaDestino: "core.alertas_tempranas" },
  climas_sociales: { punto: "documento", tablaDestino: "core.documentos" },
  compromisos: { punto: "compromiso", tablaDestino: "core.compromisos" },
  actas: { punto: "acta", tablaDestino: "core.reuniones_dialogo" },
  listas_asistencia: { punto: "actor", tablaDestino: "core.actores" },
  normativas: { punto: "documento", tablaDestino: "core.documentos" },
  reportes_rapidos: { punto: "documento", tablaDestino: "core.documentos" },
};

const MESES_REPORTE: Record<string, string> = {
  ene: "01",
  feb: "02",
  mar: "03",
  abr: "04",
  may: "05",
  jun: "06",
  jul: "07",
  ago: "08",
  sep: "09",
  set: "09",
  oct: "10",
  nov: "11",
  dic: "12",
  enero: "01",
  febrero: "02",
  marzo: "03",
  abril: "04",
  mayo: "05",
  junio: "06",
  julio: "07",
  agosto: "08",
  septiembre: "09",
  setiembre: "09",
  octubre: "10",
  noviembre: "11",
  diciembre: "12",
};

function limpiarLineaReporte(linea: string): string {
  return linea
    .replace(/[*_`#]/g, "")
    .replace(/^[^A-Za-z0-9ÁÉÍÓÚÜÑáéíóúüñ]+/, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** `true` si el texto es solo la etiqueta del reporte, sin título propio. */
function esTituloGenerico(titulo: string): boolean {
  const norm = normalizarTexto(titulo)
    .replace(/[^a-z0-9 ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return (
    !norm ||
    norm === "reporte" ||
    norm === "reporte de" ||
    norm === "reporte de alerta temprana" ||
    norm === "reporte de clima social" ||
    norm === "alerta temprana" ||
    norm === "clima social" ||
    norm === "reporte rapido" ||
    norm === "oaipcs"
  );
}

function parsearFechaReporte(valor: string): string | null {
  // Acepta `18DIC2026`, `18.DIC.2026`, `18 DIC 2026`, `28.10.2026`,
  // `28/10/2026` y `2026-12-18`.
  const original = valor.trim();
  const mDiaMesAnio = original.match(/(\d{1,2})\.(\d{1,2})\.(\d{4})/);
  if (mDiaMesAnio) {
    return `${mDiaMesAnio[3]}-${mDiaMesAnio[2].padStart(2, "0")}-${mDiaMesAnio[1].padStart(2, "0")}`;
  }
  const limpio = original.replace(/\./g, " ");
  const m1 = limpio.match(/(\d{1,2})\s*([A-Za-zÁÉÍÓÚáéíóú]{3,})\s*(\d{4})/);
  if (m1) {
    const mes = MESES_REPORTE[normalizarTexto(m1[2])];
    if (mes) return `${m1[3]}-${mes}-${m1[1].padStart(2, "0")}`;
  }
  const m2 = limpio.match(/(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
  if (m2) {
    return `${m2[3]}-${m2[2].padStart(2, "0")}-${m2[1].padStart(2, "0")}`;
  }
  const m3 = limpio.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (m3) return `${m3[1]}-${m3[2]}-${m3[3]}`;
  return null;
}

/**
 * Normaliza el ámbito a un nombre de región reconocible: quita paréntesis,
 * prefijos administrativos y reduce «Lima Metropolitana» a «Lima».
 */
function limpiarRegion(valor: string): string | null {
  let limpio = valor
    .replace(/\([^)]*\)/g, " ")
    .replace(/^(regi[oó]n|departamento|provincia|distrito)\s+/i, "")
    .replace(/\s+/g, " ")
    .trim();
  if (/^lima metropolitana\b/i.test(limpio)) limpio = "Lima";
  if (!limpio || limpio.length > 60) return null;
  return limpio;
}

export type ReporteParseado = {
  tipo: "alertas_tempranas" | "climas_sociales" | "reportes_rapidos" | null;
  titulo: string | null;
  fecha: string | null;
  hora: string | null;
  lugar: string | null;
  ambito: string | null;
  region: string | null;
  resumen: string | null;
  situacion: string | null;
  actores: string | null;
  participantes: string | null;
  hechos: string | null;
  demandas: string | null;
  acciones: string | null;
  desarrollo: string | null;
  conclusiones: string | null;
  seguimiento: string | null;
  riesgoTexto: string | null;
  riesgo: "Alto" | "Medio" | "Bajo" | null;
};

/**
 * Reconoce los reportes estructurados de OAIPCS (alerta temprana y clima
 * social): encabezado con tipo y título, fecha, ámbito y secciones numeradas.
 */
export function parsearReporte(texto: string): ReporteParseado {
  const lineas = texto.split(/\r?\n/);
  const noVacias = lineas.map((linea) => linea.trim()).filter((linea) => linea.length > 0);

  // El encabezado puede no ser la primera línea (p. ej. «Para revisión:»).
  let encabezado = "";
  let encabezadoIdx = 0;
  for (let i = 0; i < Math.min(noVacias.length, 8); i += 1) {
    const limpia = limpiarLineaReporte(noVacias[i]);
    const norm = normalizarTexto(limpia);
    if (
      norm.includes("alerta temprana") ||
      norm.includes("clima social") ||
      norm.includes("reporte rapido")
    ) {
      encabezado = limpia;
      encabezadoIdx = i;
      break;
    }
  }
  if (!encabezado) {
    encabezado = limpiarLineaReporte(noVacias[0] ?? "");
    encabezadoIdx = 0;
  }
  const encabezadoNorm = normalizarTexto(encabezado);

  let tipo: ReporteParseado["tipo"] = null;
  if (encabezadoNorm.includes("alerta temprana")) tipo = "alertas_tempranas";
  else if (encabezadoNorm.includes("clima social")) tipo = "climas_sociales";
  else if (encabezadoNorm.includes("reporte rapido")) tipo = "reportes_rapidos";

  let titulo: string | null = null;
  if (encabezado) {
    let resto = encabezado;
    if (tipo === "alertas_tempranas") {
      resto = resto.replace(/alerta\s+temprana/i, "");
    } else if (tipo === "climas_sociales") {
      resto = resto
        .replace(/reporte\s+de\s+clima\s+social/i, "")
        .replace(/clima\s+social/i, "");
    } else if (tipo === "reportes_rapidos") {
      resto = resto.replace(/reporte\s+rapido/i, "");
    }
    resto = resto.replace(/^[\s–—\-:|]+/, "");
    let segmentos = resto
      .split("|")
      .map((segmento) => segmento.replace(/^[\s–—\-:]+/, "").replace(/[\s–—\-:]+$/, "").trim())
      .filter((segmento) => segmento.length > 0 && normalizarTexto(segmento) !== "oaipcs");
    if (tipo === "reportes_rapidos") {
      segmentos = segmentos
        .map((segmento) => segmento.replace(/^oaipcs\s*[-–—:]\s*/i, "").trim())
        .filter((segmento) => segmento.length > 0);
    }
    if (segmentos.length > 0) {
      titulo = segmentos.reduce((a, b) => (b.length > a.length ? b : a));
    }
  }

  // Si el encabezado es solo la etiqueta del tipo («REPORTE DE ALERTA
  // TEMPRANA»), el título real está en la siguiente línea no vacía.
  if (!titulo || esTituloGenerico(titulo)) {
    const siguiente = noVacias.slice(encabezadoIdx + 1).find((linea) => {
      const limpia = limpiarLineaReporte(linea);
      return (
        limpia.length > 0 &&
        !/^(fecha|hora|lugar|[aá]mbito|para\s+revisi[oó]n)\s*:/i.test(limpia)
      );
    });
    if (siguiente) {
      const limpia = limpiarLineaReporte(siguiente);
      if (!esTituloGenerico(limpia)) titulo = limpia;
    }
  }

  let fecha: string | null = null;
  let hora: string | null = null;
  let lugar: string | null = null;
  let ambito: string | null = null;
  for (const linea of noVacias.slice(0, 20)) {
    const limpia = limpiarLineaReporte(linea);
    if (!fecha) {
      const m = limpia.match(/fecha(?:\s+de\s+emisi[oó]n)?\s*:\s*([^|]+)/i);
      if (m) fecha = parsearFechaReporte(m[1]);
    }
    if (!hora) {
      const m = limpia.match(/hora\s*:\s*([^|]+)/i);
      if (m) hora = m[1].replace(/[*_]/g, "").trim().replace(/[.;]+$/, "");
    }
    if (!lugar) {
      const m = limpia.match(/lugar\s*:\s*([^|]+)/i);
      if (m) lugar = m[1].replace(/[*_]/g, "").trim().replace(/[.;]+$/, "");
    }
    if (!ambito) {
      const m = limpia.match(/[aá]mbito\s*:\s*([^|]+)/i);
      if (m) ambito = m[1].replace(/[*_]/g, "").trim().replace(/[.;]+$/, "");
    }
  }

  const secciones: Record<string, string[]> = {};
  let actual: string | null = null;
  for (const linea of lineas) {
    const limpia = limpiarLineaReporte(linea);
    const norm = normalizarTexto(limpia);
    const sinNumero = norm.replace(/^\d+(?:\.\d+)*\.\s*/, "");
    const esConocido =
      /^(resumen(?:\s+ejecutivo)?(?=\s*:|\s*$)|situacion actual|antecedentes|actores|participantes(?=\s*:|\s*$)|hechos|principales|demandas|acciones sugeridas|desarrollo(?:\s+de\s+la\s+reunion)?(?=\s*:|\s*$)|conclusiones(?:\s+y\s+acuerdos(?:\s+alcanzados)?)?(?=\s*:|\s*$)|acuerdos(?:\s+alcanzados)?(?=\s*:|\s*$)|seguimiento(?=\s*:|\s*$)|evaluacion de riesgo|riesgo\s+(?:muy\s+)?(?:alto|medio|moderado|bajo)\b|riesgo$)/.test(
        sinNumero,
      );
    // «Riesgo: …» sólo es encabezado si es corto (p. ej. «RIESGO: ALTO»);
    // en un reporte rápido puede ser una viñeta de contenido dentro de otra
    // sección («⚠️ Riesgo: las OSPA temen…»).
    const esRiesgoCabecera =
      /^riesgo\s*:/.test(sinNumero) && limpia.length <= 60;
    // Un ítem numerado en mayúsculas y corto es un encabezado de sección; una
    // oración numerada larga (p. ej. «1. Reglamentación de la Ley…») es contenido.
    const esNumeradoMayus =
      /^\d+\.\s+/.test(limpia) &&
      limpia === limpia.toUpperCase() &&
      limpia.length <= 90;
    if (esConocido || esRiesgoCabecera || esNumeradoMayus) {
      if (sinNumero.includes("situacion actual")) actual = "situacion";
      else if (sinNumero.includes("resumen")) actual = "resumen";
      else if (sinNumero.includes("participantes")) actual = "participantes";
      else if (sinNumero.includes("desarrollo")) actual = "desarrollo";
      else if (sinNumero.includes("conclusiones") || sinNumero.includes("acuerdos")) {
        actual = "conclusiones";
      } else if (sinNumero.includes("seguimiento")) {
        actual = "seguimiento";
      } else if (sinNumero.includes("actores")) actual = "actores";
      else if (sinNumero.includes("hechos") || sinNumero.includes("antecedentes")) {
        actual = "hechos";
      } else if (sinNumero.includes("demanda") || sinNumero.includes("temas")) {
        actual = "demandas";
      } else if (sinNumero.includes("acciones sugeridas")) {
        actual = "acciones";
      } else if (sinNumero.includes("riesgo")) {
        actual = "riesgo";
      } else {
        actual = null;
      }
      if (actual) secciones[actual] = [];
      continue;
    }
    // El cierre de OAIPCS no pertenece a la sección anterior.
    if (/^oaipcs\s*:/i.test(norm)) {
      actual = null;
      continue;
    }
    if (actual) secciones[actual].push(linea.trim());
  }
  const unir = (clave: string): string | null => {
    const partes = secciones[clave];
    if (!partes) return null;
    const textoSeccion = partes.join("\n").trim();
    return textoSeccion || null;
  };

  const textoNorm = normalizarTexto(texto);
  let riesgo: ReporteParseado["riesgo"] = null;
  const mRiesgo =
    textoNorm.match(/\briesgo\s+(?:social\s+)?(?:muy\s+)?(alto|medio|moderado|bajo)\b/) ??
    textoNorm.match(/\briesgo\s*:\s*(alto|medio|moderado|bajo)\b/) ??
    textoNorm.match(/\bevaluacion\s+de\s+riesgo(?:\s+social)?\s*:\s*(alto|medio|moderado|bajo)\b/);
  if (mRiesgo) {
    const valor = mRiesgo[1];
    riesgo = valor === "alto" ? "Alto" : valor === "bajo" ? "Bajo" : "Medio";
  }

  let region: string | null = null;
  if (ambito) {
    const sinPrefijo = ambito.replace(/^(regi[oó]n|departamento)\s+/i, "");
    // «Local - Lima» o «Nacional — Lima Metropolitana»: la región va tras el guion.
    const trasGuion = sinPrefijo.split(/\s[–—-]\s/).pop()?.trim();
    const primero = (trasGuion || sinPrefijo).split(/,|\sy\s|\//i)[0]?.trim();
    if (primero) region = limpiarRegion(primero);
  }

  return {
    tipo,
    titulo,
    fecha,
    hora,
    lugar,
    ambito,
    region,
    resumen: unir("resumen"),
    situacion: unir("situacion"),
    actores: unir("actores"),
    participantes: unir("participantes"),
    hechos: unir("hechos"),
    demandas: unir("demandas"),
    acciones: unir("acciones"),
    desarrollo: unir("desarrollo"),
    conclusiones: unir("conclusiones"),
    seguimiento: unir("seguimiento"),
    riesgoTexto: unir("riesgo"),
    riesgo,
  };
}

function tituloDeMensaje(texto: string): string {
  const linea =
    texto
      .split(/\r?\n/)
      .map((parte) => parte.trim())
      .find((parte) => parte.length > 0) ?? "";
  const limpio = linea.replace(/\s+/g, " ").trim();
  if (!limpio) return "Mensaje de WhatsApp";
  return limpio.length > 120 ? `${limpio.slice(0, 117)}…` : limpio;
}

function lineasDeSeccion(texto: string): string[] {
  return texto
    .split(/\r?\n/)
    .map((linea) =>
      linea
        .replace(/^[\s•·\-*–—]+/, "")
        .replace(/^\d+\.\s*/, "")
        .trim(),
    )
    .filter((linea) => linea.length > 0 && !linea.endsWith(":"));
}

function fuenteReporte(
  reporte: ReporteParseado,
  mensaje: MensajeImportar,
): Record<string, unknown> {
  return {
    titulo: reporte.titulo ?? tituloDeMensaje(mensaje.texto),
    fecha: reporte.fecha ?? mensaje.fecha.slice(0, 10),
    fechaReporte: reporte.fecha ?? mensaje.fecha.slice(0, 10),
    hora: reporte.hora ?? "",
    lugar: reporte.lugar ?? "",
    ambito: reporte.ambito ?? "",
    region: reporte.region ?? "",
    resumen: reporte.resumen ?? mensaje.texto,
    situacion: reporte.situacion ?? reporte.resumen ?? mensaje.texto,
    actores: lineasDeSeccion(reporte.actores ?? ""),
    participantes: lineasDeSeccion(reporte.participantes ?? ""),
    hechos: reporte.hechos ?? mensaje.texto,
    demandas: lineasDeSeccion(reporte.demandas ?? ""),
    acciones: lineasDeSeccion(reporte.acciones ?? ""),
    desarrollo: reporte.desarrollo ?? "",
    conclusiones: reporte.conclusiones ?? "",
    seguimiento: reporte.seguimiento ?? "",
    descripcionRiesgo: reporte.riesgoTexto ?? "",
    riesgo: reporte.riesgo ?? "Medio",
    prioridad: reporte.riesgo === "Alto" ? "Crítica inmediata" : "Seguimiento",
    alcance: reporte.ambito ? "Región" : "Distrito",
  };
}

function datosDePropuesta(
  tipo: TipoExtraccion,
  mensaje: MensajeImportar,
  grupo: { id: string; nombre?: string | null },
  reporte: ReporteParseado,
  categoria: CategoriaExtraccion,
): Record<string, unknown> {
  const base = {
    tipoExtraccion: tipo,
    mensajeId: mensaje.id,
    fecha: mensaje.fecha,
    autor: mensaje.autor,
    texto: mensaje.texto,
    grupoId: grupo.id,
    grupoNombre: grupo.nombre ?? null,
    origen: "whatsapp",
  };
  const fuente = fuenteReporte(reporte, mensaje);
  const datos: Record<string, unknown> = { ...base };
  for (const [origen, destino] of Object.entries(categoria.traduccion)) {
    if (origen in fuente) datos[destino] = fuente[origen];
  }
  // Atributos mínimos fijos por tipo (no dependen de la traducción).
  switch (tipo) {
    case "alertas_tempranas":
      datos.casoCode ??= "";
      datos.provincia ??= "";
      // Aceptar la propuesta la deja aprobada (paso 3 del flujo de alertas).
      datos.pasoActual ??= 3;
      break;
    case "climas_sociales":
      datos.tipo ??= "clima_social_general";
      break;
    case "compromisos":
      datos.casoCode ??= "";
      break;
    case "listas_asistencia":
      datos.naturaleza ??= "persona";
      datos.cargo ??= "";
      break;
    case "normativas":
      datos.tipo ??= "otro";
      break;
    case "reportes_rapidos":
      datos.tipo ??= "reporte_rapido";
      datos.origenDato ??= "WHATSAPP";
      datos.contenido ??= {
        hora: fuente.hora ?? "",
        lugar: fuente.lugar ?? "",
        participantes: fuente.participantes ?? [],
        desarrollo: fuente.desarrollo ?? "",
        conclusiones: fuente.conclusiones ?? "",
        seguimiento: fuente.seguimiento ?? "",
        region: fuente.region ?? "",
      };
      break;
  }
  return datos;
}

/** Propuesta genérica cuando no se marcó ningún tipo: se extrae todo mensaje. */
function propuestaGenerica(
  mensaje: MensajeImportar,
  grupo: { id: string; nombre?: string | null },
): PropuestaWhatsapp {
  const reporte = parsearReporte(mensaje.texto);
  const esReporteRapido = reporte.tipo === "reportes_rapidos";
  const datosJson: Record<string, unknown> = {
    tipo: esReporteRapido ? "reporte_rapido" : "otro",
    titulo: reporte.titulo ?? tituloDeMensaje(mensaje.texto),
    fecha: reporte.fecha ?? mensaje.fecha.slice(0, 10),
    resumen: reporte.resumen ?? mensaje.texto,
    texto: mensaje.texto,
    tipoExtraccion: "mensajes",
    mensajeId: mensaje.id,
    autor: mensaje.autor,
    grupoId: grupo.id,
    grupoNombre: grupo.nombre ?? null,
    origen: "whatsapp",
  };
  if (esReporteRapido) {
    datosJson.origenDato = "WHATSAPP";
    datosJson.contenido = {
      hora: reporte.hora ?? "",
      lugar: reporte.lugar ?? "",
      participantes: lineasDeSeccion(reporte.participantes ?? ""),
      desarrollo: reporte.desarrollo ?? "",
      conclusiones: reporte.conclusiones ?? "",
      seguimiento: reporte.seguimiento ?? "",
      region: reporte.region ?? "",
    };
  }
  return {
    punto: "documento",
    tablaDestino: "core.documentos",
    datosJson,
    confianza: null,
  };
}

/**
 * Convierte un mensaje de WhatsApp en una propuesta por cada tipo elegido.
 *
 * Si no se marcó ningún tipo, devuelve una propuesta genérica (documento) para
 * todos los mensajes, sin filtrar por palabras clave ni por ruido.
 *
 * El `punto` es el del ETL (`alerta`, `documento`, `compromiso`, `acta`,
 * `actor`) para que `aplicarPropuestas` sepa cómo aplicarla; el tipo de
 * extracción viaja en `datosJson.tipoExtraccion`.
 */
export function propuestasDeMensaje(
  mensaje: MensajeImportar,
  grupo: { id: string; nombre?: string | null },
  tipos: readonly TipoExtraccion[],
  palabrasClave: Partial<Record<TipoExtraccion, readonly string[]>> = {},
  emojis: Partial<Record<TipoExtraccion, readonly string[]>> = {},
  categorias: Partial<Record<TipoExtraccion, CategoriaExtraccion>> = {},
): PropuestaWhatsapp[] {
  if (tipos.length === 0) {
    return [propuestaGenerica(mensaje, grupo)];
  }
  const reporte = parsearReporte(mensaje.texto);
  return tipos
    .filter((tipo) => {
      // Un reporte estructurado reconocido solo se propone para su tipo real:
      // un «REPORTE DE CLIMA SOCIAL» no debe salir como alerta temprana.
      if (reporte.tipo && reporte.tipo !== tipo) return false;
      return esCandidatoParaTipo(mensaje, tipo, palabrasClave[tipo], emojis[tipo]);
    })
    .map((tipo) => {
      const categoria = categorias[tipo] ?? CATEGORIAS_POR_DEFECTO[tipo];
      const tablaDestino = categoria.tablaDestino;
      const punto = PUNTO_POR_TABLA[tablaDestino] ?? DESTINO_POR_TIPO[tipo].punto;
      return {
        punto,
        tablaDestino,
        datosJson: datosDePropuesta(tipo, mensaje, grupo, reporte, categoria),
        confianza: null,
      };
    });
}

export function dividirLotes<T>(
  items: readonly T[],
  tamano = 200,
): T[][] {
  const n = Math.max(1, Math.trunc(tamano));
  const lotes: T[][] = [];
  for (let i = 0; i < items.length; i += n) {
    lotes.push(items.slice(i, i + n));
  }
  return lotes;
}
