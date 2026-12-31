/**
 * Clasificación determinista de mensajes de WhatsApp en categorías de fuente
 * (noticias, enlaces, alertas, convocatorias). La IA no interviene: las reglas
 * son locales y explicables, y cada mensaje puede registrarse como fuente
 * autorizada en `core.fuente_autorizada`.
 */

export const CATEGORIAS_FUENTE_WHATSAPP = [
  "noticias",
  "enlaces",
  "alertas",
  "convocatorias",
  "otro",
] as const;

export type CategoriaFuenteWhatsapp = (typeof CATEGORIAS_FUENTE_WHATSAPP)[number];

export const ETIQUETA_CATEGORIA_WHATSAPP: Record<CategoriaFuenteWhatsapp, string> = {
  noticias: "Noticias",
  enlaces: "Enlaces",
  alertas: "Alertas",
  convocatorias: "Convocatorias",
  otro: "Otro",
};

export type MensajeClasificable = {
  id: string;
  fecha?: string | null;
  autor?: string | null;
  texto: string;
};

export type ClasificacionMensaje = {
  id: string;
  categoria: CategoriaFuenteWhatsapp;
  confianza: number;
  motivos: string[];
  enlaces: string[];
};

const RE_URL = /https?:\/\/[^\s<>"')]+/gi;

const PALABRAS_ALERTA = [
  "alerta",
  "emergencia",
  "evacuación",
  "evacuacion",
  "sismo",
  "huelga",
  "paro",
  "bloqueo",
  "derrumbe",
  "inundación",
  "inundacion",
  "sequía",
  "sequia",
  "incendio",
  "crisis",
  "urgente",
];

const PALABRAS_CONVOCATORIA = [
  "reunión",
  "reunion",
  "convocatoria",
  "convocan",
  "invitación",
  "invitacion",
  "mesa de diálogo",
  "mesa de dialogo",
  "agenda",
  "plazo",
  "participar",
  "asistencia",
];

const PALABRAS_NOTICIA = [
  "comunicado",
  "noticia",
  "pronunciamiento",
  "boletín",
  "boletin",
  "informe",
  "resolución",
  "resolucion",
  "decreto",
  "ministro",
  "gobernador",
];

function normalizar(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function contieneAlguna(normalizado: string, palabras: readonly string[]): string | null {
  for (const palabra of palabras) {
    if (normalizado.includes(normalizar(palabra))) return palabra;
  }
  return null;
}

export function extraerEnlaces(texto: string): string[] {
  const encontrados = texto.match(RE_URL) ?? [];
  const vistos = new Set<string>();
  const salida: string[] = [];
  for (const enlace of encontrados) {
    const limpio = enlace.replace(/[.,;:!?)\]]+$/, "");
    if (!limpio || vistos.has(limpio)) continue;
    vistos.add(limpio);
    salida.push(limpio.slice(0, 1000));
  }
  return salida;
}

export function clasificarMensaje(mensaje: MensajeClasificable): ClasificacionMensaje {
  const texto = typeof mensaje.texto === "string" ? mensaje.texto : "";
  const normalizado = normalizar(texto);
  const enlaces = extraerEnlaces(texto);
  const motivos: string[] = [];

  const alerta = contieneAlguna(normalizado, PALABRAS_ALERTA);
  if (alerta) motivos.push(`palabra de alerta: «${alerta}»`);
  const convocatoria = contieneAlguna(normalizado, PALABRAS_CONVOCATORIA);
  if (convocatoria) motivos.push(`palabra de convocatoria: «${convocatoria}»`);
  const noticia = contieneAlguna(normalizado, PALABRAS_NOTICIA);
  if (noticia) motivos.push(`palabra de noticia: «${noticia}»`);
  if (enlaces.length > 0) motivos.push(`${enlaces.length} enlace(s)`);

  let categoria: CategoriaFuenteWhatsapp = "otro";
  let confianza = 0.4;
  if (enlaces.length > 0 && !alerta && !convocatoria && !noticia) {
    categoria = "enlaces";
    confianza = 0.8;
  } else if (alerta) {
    categoria = "alertas";
    confianza = 0.75;
  } else if (convocatoria) {
    categoria = "convocatorias";
    confianza = 0.7;
  } else if (noticia || enlaces.length > 0) {
    categoria = "noticias";
    confianza = noticia ? 0.7 : 0.6;
  }

  return {
    id: String(mensaje.id ?? ""),
    categoria,
    confianza,
    motivos: motivos.length > 0 ? motivos : ["sin señales claras; revisar manualmente"],
    enlaces,
  };
}

export function clasificarMensajes(
  mensajes: readonly MensajeClasificable[],
): ClasificacionMensaje[] {
  return mensajes.map((mensaje) => clasificarMensaje(mensaje));
}

export function agruparPorCategoria(
  clasificaciones: readonly ClasificacionMensaje[],
): Record<CategoriaFuenteWhatsapp, string[]> {
  const grupos: Record<CategoriaFuenteWhatsapp, string[]> = {
    noticias: [],
    enlaces: [],
    alertas: [],
    convocatorias: [],
    otro: [],
  };
  for (const item of clasificaciones) {
    if (!grupos[item.categoria]) grupos[item.categoria] = [];
    grupos[item.categoria].push(item.id);
  }
  return grupos;
}

export function esCategoriaFuenteWhatsapp(
  valor: unknown,
): valor is CategoriaFuenteWhatsapp {
  return (
    typeof valor === "string" &&
    (CATEGORIAS_FUENTE_WHATSAPP as readonly string[]).includes(valor)
  );
}

/** Origen legible para registrar una categoría de un grupo como fuente. */
export function origenFuenteWhatsapp(
  grupoNombre: string,
  categoria: CategoriaFuenteWhatsapp,
): string {
  const grupo = (grupoNombre || "WhatsApp").trim().slice(0, 120);
  return `WhatsApp · ${grupo} · ${ETIQUETA_CATEGORIA_WHATSAPP[categoria]}`.slice(0, 255);
}
