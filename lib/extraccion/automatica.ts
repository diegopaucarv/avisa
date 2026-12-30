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
] as const;
export type TipoExtraccion = (typeof TIPOS_EXTRACCION)[number];

export type GrupoAutomatico = {
  id: string;
  nombre: string;
};

export type ConfigAutomatica = {
  activo: boolean;
  cadaHoras: number;
  grupos: GrupoAutomatico[];
  tipos: TipoExtraccion[];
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

  return { activo, cadaHoras, grupos, tipos, desde, hasta };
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

/** Señales mínimas por tipo de extracción (heurística determinista). */
const PALABRAS_POR_TIPO: Record<TipoExtraccion, readonly string[]> = {
  alertas_tempranas: [
    "alerta",
    "reporte de alerta",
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
};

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

/** `true` si el mensaje parece candidato para el tipo elegido. */
export function esCandidatoParaTipo(
  mensaje: MensajeImportar,
  tipo: TipoExtraccion,
): boolean {
  if (esMensajeRuido(mensaje.texto)) return false;
  const texto = normalizarTexto(mensaje.texto);
  return PALABRAS_POR_TIPO[tipo].some((palabra) => texto.includes(palabra));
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
};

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

function datosDePropuesta(
  tipo: TipoExtraccion,
  mensaje: MensajeImportar,
  grupo: { id: string; nombre?: string | null },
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
  const titulo = tituloDeMensaje(mensaje.texto);
  const fechaCorta = mensaje.fecha.slice(0, 10);
  switch (tipo) {
    case "alertas_tempranas":
      return {
        ...base,
        titulo,
        situacionActual: mensaje.texto,
        hechosRecientes: mensaje.texto,
        riesgo: "Medio",
        prioridad: "Seguimiento",
        alcance: "Local",
        region: "",
        provincia: "",
        casoCode: "",
      };
    case "climas_sociales":
      return {
        ...base,
        tipo: "clima_social_general",
        titulo,
        fecha: fechaCorta,
        resumen: mensaje.texto,
      };
    case "compromisos":
      return {
        ...base,
        accion: mensaje.texto,
        casoCode: "",
      };
    case "actas":
      return {
        ...base,
        titulo,
        fechaInicio: fechaCorta,
      };
    case "listas_asistencia":
      return {
        ...base,
        naturaleza: "persona",
        nombre: titulo,
        cargo: "",
      };
    case "normativas":
      return {
        ...base,
        tipo: "otro",
        titulo,
        fecha: fechaCorta,
        resumen: mensaje.texto,
      };
  }
}

/**
 * Convierte un mensaje de WhatsApp en una propuesta por cada tipo elegido.
 *
 * El `punto` es el del ETL (`alerta`, `documento`, `compromiso`, `acta`,
 * `actor`) para que `aplicarPropuestas` sepa cómo aplicarla; el tipo de
 * extracción viaja en `datosJson.tipoExtraccion`.
 */
export function propuestasDeMensaje(
  mensaje: MensajeImportar,
  grupo: { id: string; nombre?: string | null },
  tipos: readonly TipoExtraccion[],
): PropuestaWhatsapp[] {
  return tipos
    .filter((tipo) => esCandidatoParaTipo(mensaje, tipo))
    .map((tipo) => {
      const destino = DESTINO_POR_TIPO[tipo];
      return {
        punto: destino.punto,
        tablaDestino: destino.tablaDestino,
        datosJson: datosDePropuesta(tipo, mensaje, grupo),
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
