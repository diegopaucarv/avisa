/**
 * Parser del «reporte rápido» de WhatsApp (formato OAIPCS).
 *
 * Replica en la SPA la misma lectura que `lib/extraccion/automatica.ts` hace en
 * el backend: encabezado `REPORTE RÁPIDO | OAIPCS - …`, fecha/hora/lugar y las
 * secciones Resumen, Participantes, Desarrollo de la reunión, Conclusiones y
 * acuerdos alcanzados, y Seguimiento. El resultado sólo llena el formulario:
 * la persona revisa, edita y recién entonces guarda (patrón de propuestas).
 */

export type ReporteRapidoParseado = {
  titulo: string;
  /** `YYYY-MM-DD`; vacío si no se reconoció una fecha. */
  fecha: string;
  hora: string;
  lugar: string;
  resumen: string;
  participantes: string[];
  desarrollo: string;
  conclusiones: string;
  seguimiento: string;
};

const MESES: Record<string, string> = {
  ene: '01',
  feb: '02',
  mar: '03',
  abr: '04',
  may: '05',
  jun: '06',
  jul: '07',
  ago: '08',
  sep: '09',
  set: '09',
  oct: '10',
  nov: '11',
  dic: '12',
  enero: '01',
  febrero: '02',
  marzo: '03',
  abril: '04',
  mayo: '05',
  junio: '06',
  julio: '07',
  agosto: '08',
  septiembre: '09',
  setiembre: '09',
  octubre: '10',
  noviembre: '11',
  diciembre: '12',
};

function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function limpiarLinea(linea: string): string {
  return linea
    .replace(/[*_`#]/g, '')
    .replace(/^[^A-Za-z0-9ÁÉÍÓÚÜÑáéíóúüñ]+/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function parsearFecha(valor: string): string {
  const original = valor.trim();
  const mDiaMesAnio = original.match(/(\d{1,2})\.(\d{1,2})\.(\d{4})/);
  if (mDiaMesAnio) {
    return `${mDiaMesAnio[3]}-${mDiaMesAnio[2].padStart(2, '0')}-${mDiaMesAnio[1].padStart(2, '0')}`;
  }
  const mBarras = original.match(/(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  if (mBarras) {
    return `${mBarras[3]}-${mBarras[2].padStart(2, '0')}-${mBarras[1].padStart(2, '0')}`;
  }
  const mIso = original.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (mIso) return `${mIso[1]}-${mIso[2]}-${mIso[3]}`;
  const mTexto = original.match(/(\d{1,2})\s*([A-Za-zÁÉÍÓÚáéíóú]{3,})\s*(\d{4})/);
  if (mTexto) {
    const mes = MESES[normalizar(mTexto[2])];
    if (mes) return `${mTexto[3]}-${mes}-${mTexto[1].padStart(2, '0')}`;
  }
  return '';
}

type Seccion =
  | 'resumen'
  | 'participantes'
  | 'desarrollo'
  | 'conclusiones'
  | 'seguimiento'
  | null;

function seccionDeLinea(linea: string): Seccion {
  const norm = normalizar(limpiarLinea(linea))
    .replace(/[:]+$/g, '')
    .trim();
  if (/^resumen(?:\s+ejecutivo)?$/.test(norm)) return 'resumen';
  if (/^participantes$/.test(norm)) return 'participantes';
  if (/^desarrollo(?:\s+de\s+la\s+reunion)?$/.test(norm)) return 'desarrollo';
  if (/^conclusiones(?:\s+y\s+acuerdos(?:\s+alcanzados)?)?$/.test(norm)) {
    return 'conclusiones';
  }
  if (/^acuerdos(?:\s+alcanzados)?$/.test(norm)) return 'conclusiones';
  if (/^seguimiento$/.test(norm)) return 'seguimiento';
  return null;
}

export function parsearReporteRapido(texto: string): ReporteRapidoParseado {
  const lineas = texto.split(/\r?\n/);
  const secciones: Record<Exclude<Seccion, null>, string[]> = {
    resumen: [],
    participantes: [],
    desarrollo: [],
    conclusiones: [],
    seguimiento: [],
  };

  let titulo = '';
  let fecha = '';
  let hora = '';
  let lugar = '';
  let esperandoTitulo = false;
  let actual: Seccion = null;

  for (const linea of lineas) {
    const limpia = limpiarLinea(linea);
    if (!limpia) continue;
    const norm = normalizar(limpia);

    if (!titulo && norm.includes('reporte rapido')) {
      const partes = limpia
        .split('|')
        .map((parte) => parte.trim())
        .filter(Boolean)
        .map((parte) => parte.replace(/^oaipcs\s*[-–—:]\s*/i, '').trim())
        .filter(
          (parte) =>
            parte.length > 0 &&
            normalizar(parte) !== 'oaipcs' &&
            !/^reporte\s+rapido$/.test(normalizar(parte)),
        );
      titulo = partes.reduce((a, b) => (b.length > a.length ? b : a), '');
      if (!titulo) esperandoTitulo = true;
      continue;
    }

    if (esperandoTitulo) {
      if (!/^(fecha|hora|lugar|para\s+revision)\s*:/i.test(limpia)) {
        titulo = limpia;
        esperandoTitulo = false;
        continue;
      }
      esperandoTitulo = false;
    }

    if (!fecha) {
      const m = limpia.match(/fecha(?:\s+de\s+emisi[oó]n)?\s*:\s*([^|]+)/i);
      if (m) fecha = parsearFecha(m[1]);
    }
    if (!hora) {
      const m = limpia.match(/hora\s*:\s*([^|]+)/i);
      if (m) hora = m[1].trim();
    }
    if (!lugar) {
      const m = limpia.match(/lugar\s*:\s*([^|]+)/i);
      if (m) lugar = m[1].trim();
    }

    const seccion = seccionDeLinea(limpia);
    if (seccion) {
      actual = seccion;
      continue;
    }
    if (actual) secciones[actual].push(limpia);
  }

  if (!titulo) {
    const primera = lineas
      .map((linea) => limpiarLinea(linea))
      .find(
        (linea) =>
          linea.length > 0 &&
          !/^(para\s+revisi[oó]n|fecha|hora|lugar)\s*:/i.test(linea),
      );
    titulo = primera ?? '';
  }

  const unir = (lista: string[]): string => lista.join('\n').trim();
  const participantes = secciones.participantes
    .map((linea) => linea.replace(/^[-•·*–—]+\s*/, '').trim())
    .filter((linea) => linea.length > 0);

  return {
    titulo,
    fecha,
    hora,
    lugar,
    resumen: unir(secciones.resumen),
    participantes,
    desarrollo: unir(secciones.desarrollo),
    conclusiones: unir(secciones.conclusiones),
    seguimiento: unir(secciones.seguimiento),
  };
}
