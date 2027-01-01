/**
 * Ámbito geográfico compartido.
 *
 * Patrón de la alerta temprana: un selector múltiple de territorios (regiones,
 * provincias y distritos) del que se derivan las columnas simples (`alcance`,
 * `region`, `provincia`, `distrito`, `distritoId`). Sin territorios = Nacional.
 *
 * Módulo puro: sin Angular ni HTTP, para que lo usen componentes y pruebas.
 */

export type NivelTerritorio = 'region' | 'provincia' | 'distrito';

export type TerritorioSeleccion = {
  nivel: NivelTerritorio;
  id: number;
  nombre: string;
  region?: string;
  regionId?: number;
  provincia?: string;
  provinciaId?: number;
  ubigeo?: string | null;
};

/** Alias histórico usado por alertas. */
export type NivelTerritorioAlerta = NivelTerritorio;
export type TerritorioAlerta = TerritorioSeleccion;

/** Granularidad territorial de la alerta (Distrito cubre provincia y distrito). */
export type AlcanceTerritorial = 'Nacional' | 'Región' | 'Distrito';

export type AmbitoGeografico = {
  territorios: TerritorioSeleccion[];
  alcance: AlcanceTerritorial;
  region: string;
  provincia: string;
  distrito: string;
  distritoId: number | null;
};

export type ColumnasTerritorio = {
  region?: string | null;
  provincia?: string | null;
  distrito?: string | null;
  distritoId?: number | null;
  ubigeo?: string | null;
};

export type InicialTerritorio = {
  territorios?: readonly TerritorioSeleccion[] | null;
  region?: string | null;
  provincia?: string | null;
  distrito?: string | null;
  distritoId?: number | null;
  ubigeo?: string | null;
};

/** Forma mínima de `OpcionTerritorio` del buscador (sin importar Angular). */
export type OpcionTerritorioLike = {
  tipo: 'distrito' | 'lugar';
  id: number | string;
  nombre: string;
  ruta: string;
  region: string;
  provincia?: string;
  distrito?: string;
  ubigeo?: string | null;
};

export function etiquetaNivel(nivel: NivelTerritorio): string {
  switch (nivel) {
    case 'region':
      return 'Región';
    case 'provincia':
      return 'Provincia';
    case 'distrito':
      return 'Distrito';
  }
}

/**
 * Territorio principal: el más específico (distrito > provincia > región).
 * Alimenta las columnas simples para no romper listados ni filtros existentes.
 */
export function territorioPrincipal(territorios: readonly TerritorioSeleccion[]): {
  alcance: AlcanceTerritorial;
  region: string;
  provincia: string;
  distrito: TerritorioSeleccion | null;
  distritoId: number | null;
} {
  if (territorios.length === 0) {
    return {
      alcance: 'Nacional',
      region: '',
      provincia: '',
      distrito: null,
      distritoId: null,
    };
  }
  const distrito = territorios.find((t) => t.nivel === 'distrito') ?? null;
  if (distrito) {
    return {
      alcance: 'Distrito',
      region: distrito.region ?? '',
      provincia: distrito.provincia ?? '',
      distrito,
      distritoId: distrito.id,
    };
  }
  const provincia = territorios.find((t) => t.nivel === 'provincia');
  if (provincia) {
    return {
      alcance: 'Distrito',
      region: provincia.region ?? '',
      provincia: provincia.nombre,
      distrito: null,
      distritoId: null,
    };
  }
  const region = territorios.find((t) => t.nivel === 'region');
  return {
    alcance: 'Región',
    region: region?.nombre ?? '',
    provincia: '',
    distrito: null,
    distritoId: null,
  };
}

/** Deriva el contrato completo del ámbito a partir de los territorios elegidos. */
export function derivarAmbito(territorios: readonly TerritorioSeleccion[]): AmbitoGeografico {
  const principal = territorioPrincipal(territorios);
  return {
    territorios: [...territorios],
    alcance: principal.alcance,
    region: principal.region,
    provincia: principal.provincia,
    distrito: principal.distrito?.nombre ?? '',
    distritoId: principal.distritoId,
  };
}

/** Sintetiza territorios desde las columnas simples de una entidad. */
export function territoriosDeColumnas(columnas: ColumnasTerritorio): TerritorioSeleccion[] {
  const region = (columnas.region ?? '').trim();
  const provincia = (columnas.provincia ?? '').trim();
  const distrito = (columnas.distrito ?? '').trim();
  const distritoId = columnas.distritoId ?? null;

  if (distritoId !== null && distrito) {
    return [
      {
        nivel: 'distrito',
        id: distritoId,
        nombre: distrito,
        provincia: provincia || undefined,
        region: region || undefined,
        ubigeo: columnas.ubigeo ?? null,
      },
    ];
  }
  if (provincia) {
    return [
      {
        nivel: 'provincia',
        id: 0,
        nombre: provincia,
        region: region || undefined,
      },
    ];
  }
  if (region) {
    return [{ nivel: 'region', id: 0, nombre: region }];
  }
  return [];
}

/** Territorios iniciales de una propuesta o de una entidad con columnas simples. */
export function territoriosDeInicial(inicial: InicialTerritorio): TerritorioSeleccion[] {
  if (inicial.territorios?.length) return [...inicial.territorios];
  return territoriosDeColumnas(inicial);
}

/** `Distrito · Provincia · Región` → provincia y región. */
export function partesDeRuta(ruta: string | null | undefined): {
  provincia: string;
  region: string;
} {
  const partes = (ruta ?? '')
    .split('·')
    .map((parte) => parte.trim())
    .filter((parte) => parte.length > 0);
  return { provincia: partes[1] ?? '', region: partes[2] ?? '' };
}

/**
 * Hash estable y positivo por nombre de provincia.
 *
 * El buscador de territorio sólo reaplica `inicial` cuando cambia su `id`; como
 * la provincia se guarda por nombre, se deriva un id reproducible para forzar
 * el repinte cuando cambia.
 */
export function claveProvincia(nombre: string): number {
  let hash = 0;
  for (let i = 0; i < nombre.length; i += 1) {
    hash = (hash * 31 + nombre.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) || 1;
}

/** Regiones únicas (por nombre) que cubren los territorios elegidos. */
export function regionesDeTerritorios(territorios: readonly TerritorioSeleccion[]): string[] {
  const vistas = new Set<string>();
  const regiones: string[] = [];
  for (const territorio of territorios) {
    const region =
      territorio.nivel === 'region' ? territorio.nombre : (territorio.region ?? '').trim();
    if (!region) continue;
    const clave = region.toLowerCase();
    if (vistas.has(clave)) continue;
    vistas.add(clave);
    regiones.push(region);
  }
  return regiones;
}

/** Convierte una opción del buscador (distrito) al modelo de territorio. */
export function territorioDesdeOpcion(
  opcion: OpcionTerritorioLike | null | undefined,
): TerritorioSeleccion | null {
  if (!opcion || opcion.tipo !== 'distrito' || typeof opcion.id !== 'number') return null;
  return {
    nivel: 'distrito',
    id: opcion.id,
    nombre: opcion.nombre,
    region: opcion.region || undefined,
    provincia: opcion.provincia || undefined,
    ubigeo: opcion.ubigeo ?? null,
  };
}

/** Distrito principal (el primero de nivel distrito), si existe. */
export function distritoPrincipal(
  territorios: readonly TerritorioSeleccion[],
): TerritorioSeleccion | null {
  return territorios.find((t) => t.nivel === 'distrito') ?? null;
}

/** Resumen legible del ámbito: «Nacional» o la ruta del territorio principal. */
export function resumenTerritorios(territorios: readonly TerritorioSeleccion[]): string {
  if (territorios.length === 0) return 'Nacional';
  const principal = territorioPrincipal(territorios);
  if (principal.distrito) {
    return [principal.region, principal.provincia, principal.distrito.nombre]
      .filter(Boolean)
      .join(' · ');
  }
  if (principal.provincia) {
    return [principal.region, principal.provincia].filter(Boolean).join(' · ');
  }
  return principal.region || 'Nacional';
}
