/**
 * Modelo único de navegación por intención (patrón F3).
 *
 * Los cuatro modos —Entrada, Repositorios, Análisis y Productos— comparten la
 * misma forma: una ruta de aterrizaje y una lista de tarjetas grandes. El
 * bloque transversal (Mi espacio, Búsqueda, Ayuda, Preferencias y
 * Administración) vive fuera de los modos, pero usa el mismo formato de
 * tarjeta en el launcher.
 *
 * `ENLACES_NAV` es la fuente de verdad: de ahí salen tanto las tarjetas de
 * cada vista de aterrizaje como los enlaces de la barra lateral del shell.
 * Las banderas de visibilidad se conservan tal como estaban en el shell.
 */

export type ModoId = 'entrada' | 'repositorios' | 'analisis' | 'productos';

export type AccesoNav = {
  etiqueta: string;
  ruta: string;
  icono: string;
  descripcion?: string;
};

export type EnlaceNav = AccesoNav & {
  modo: ModoId | 'transversal';
  grupo: string;
  exacto?: boolean;
  /** Sólo se dibuja para roles con capacidad de escritura (`puedeEditar`). */
  soloSiPuedeEditar?: boolean;
  /** Sólo se dibuja para roles con capacidad de anular/restaurar. */
  soloSiPuedeEliminar?: boolean;
  /** Sólo se dibuja para el rol `administrador`. */
  soloSiEsAdmin?: boolean;
  /** Retirada del menú: la ruta sigue viva y se alcanza por URL. */
  oculto?: boolean;
};

export type ModoNav = AccesoNav & {
  id: ModoId;
  enlaces: readonly EnlaceNav[];
};

export type GrupoNav = {
  etiqueta: string;
  enlaces: readonly EnlaceNav[];
};

/** Permisos mínimos que necesita la navegación para filtrar enlaces. */
export type PermisosNav = {
  puedeEditar: () => boolean;
  puedeEliminar: () => boolean;
  esAdmin: () => boolean;
};

export const MODOS_INFO: readonly Omit<ModoNav, 'enlaces'>[] = [
  {
    id: 'entrada',
    etiqueta: 'Entrada',
    ruta: '/entrada',
    icono: 'bandeja',
    descripcion: 'Registrar reuniones, procesar documentos y dar seguimiento a acuerdos.',
  },
  {
    id: 'repositorios',
    etiqueta: 'Repositorios',
    ruta: '/repositorios',
    icono: 'carpeta',
    descripcion:
      'Consultar y mantener las entidades canónicas: casos, directorio, documentos y espacios.',
  },
  {
    id: 'analisis',
    etiqueta: 'Análisis',
    ruta: '/analisis',
    icono: 'analisis',
    descripcion: 'Leer, comparar y decidir con tableros, territorio y resúmenes.',
  },
  {
    id: 'productos',
    etiqueta: 'Productos',
    ruta: '/productos',
    icono: 'compartir',
    descripcion: 'Revisar y difundir las salidas: clima social, alertas, reportes y exportaciones.',
  },
];

export const ENLACES_NAV: readonly EnlaceNav[] = [
  /* ------------------------------------------------------------------ */
  /* Entrada                                                             */
  /* ------------------------------------------------------------------ */
  {
    modo: 'entrada',
    grupo: 'Reuniones',
    etiqueta: 'Reuniones',
    ruta: '/entrada/reuniones',
    icono: 'reloj',
    descripcion: 'Registrar y dar seguimiento a reuniones de diálogo.',
  },
  {
    modo: 'entrada',
    grupo: 'Procesar documentos',
    etiqueta: 'Documentos',
    ruta: '/entrada/documentos',
    icono: 'documentos',
    descripcion: 'Cargar y procesar documentos de la gestión.',
  },
  {
    modo: 'entrada',
    grupo: 'Procesar documentos',
    etiqueta: 'Extracción de mensajes',
    ruta: '/entrada/extraccion',
    icono: 'bandeja',
    descripcion: 'Extraer mensajes de WhatsApp y correo.',
    soloSiPuedeEditar: true,
  },
  {
    modo: 'entrada',
    grupo: 'Seguimiento de Acuerdos',
    etiqueta: 'Acciones sensibles',
    ruta: '/entrada/acciones-sensibles',
    icono: 'alertas',
    descripcion: 'Seguimiento de acciones sensibles de seguimiento.',
  },
  {
    modo: 'entrada',
    grupo: 'Seguimiento de Acuerdos',
    etiqueta: 'Compromisos PRODUCE',
    ruta: '/entrada/compromisos',
    icono: 'compromisos',
    descripcion: 'Registrar y actualizar compromisos PRODUCE.',
  },
  {
    modo: 'entrada',
    grupo: 'Seguimiento de Acuerdos',
    etiqueta: 'Validación de compromisos',
    ruta: '/entrada/compromisos/validacion',
    icono: 'check',
    descripcion: 'Validar compromisos y sus hitos.',
  },
  {
    modo: 'entrada',
    grupo: 'Seguimiento de Acuerdos',
    etiqueta: 'Seguimiento multisectorial',
    ruta: '/entrada/compromisos-multisectoriales',
    icono: 'organizaciones',
    descripcion: 'Compromisos y acuerdos multisectoriales.',
  },

  /* ------------------------------------------------------------------ */
  /* Repositorios                                                        */
  /* ------------------------------------------------------------------ */
  {
    modo: 'repositorios',
    grupo: 'Casos',
    etiqueta: 'Casos',
    ruta: '/repositorios/casos',
    icono: 'casos',
    descripcion: 'Expedientes de casos y su seguimiento.',
  },
  {
    modo: 'repositorios',
    grupo: 'Casos',
    etiqueta: 'Demandas sin caso',
    ruta: '/repositorios/casos/sin-caso',
    icono: 'bandeja',
    descripcion: 'Demandas pendientes de asignar a un caso.',
  },
  {
    modo: 'repositorios',
    grupo: 'Reuniones y espacios',
    etiqueta: 'Reuniones',
    ruta: '/repositorios/reuniones',
    icono: 'reloj',
    descripcion: 'Reuniones de diálogo registradas.',
  },
  {
    modo: 'repositorios',
    grupo: 'Reuniones y espacios',
    etiqueta: 'Mesas de diálogo',
    ruta: '/repositorios/mesas',
    icono: 'organizaciones',
    descripcion: 'Mesas y espacios de diálogo.',
  },
  {
    modo: 'repositorios',
    grupo: 'Directorio',
    etiqueta: 'Directorios',
    ruta: '/repositorios/directorio',
    icono: 'cuadricula',
    descripcion: 'Portada de los directorios.',
  },
  {
    modo: 'repositorios',
    grupo: 'Directorio',
    etiqueta: 'Actores',
    ruta: '/repositorios/directorio/personas',
    icono: 'actores',
    descripcion: 'Personas y actores vinculados a los casos.',
  },
  {
    modo: 'repositorios',
    grupo: 'Directorio',
    etiqueta: 'Organizaciones',
    ruta: '/repositorios/directorio/organizaciones',
    icono: 'organizaciones',
    descripcion: 'Organizaciones sociales, gremiales y entidades públicas.',
  },
  {
    modo: 'repositorios',
    grupo: 'Directorio',
    etiqueta: 'Instituciones',
    ruta: '/repositorios/directorio/instituciones',
    icono: 'instituciones',
    descripcion: 'Instituciones públicas y privadas.',
  },
  {
    modo: 'repositorios',
    grupo: 'Directorio',
    etiqueta: 'Autoridades y agentes',
    ruta: '/repositorios/directorio/autoridades',
    icono: 'instituciones',
    descripcion: 'Autoridades y agentes del territorio.',
  },
  {
    modo: 'repositorios',
    grupo: 'Directorio',
    etiqueta: 'Locales',
    ruta: '/repositorios/directorio/locales',
    icono: 'mapa',
    descripcion: 'Sedes de reunión y locales.',
  },
  {
    modo: 'repositorios',
    grupo: 'Documentos y productos',
    etiqueta: 'Documentos',
    ruta: '/repositorios/documentos',
    icono: 'documentos',
    descripcion: 'Documentos y archivos de la gestión.',
  },
  {
    modo: 'repositorios',
    grupo: 'Documentos y productos',
    etiqueta: 'Productos del diálogo',
    ruta: '/repositorios/resultados',
    icono: 'check',
    descripcion: 'Resultados y productos del diálogo.',
  },
  {
    modo: 'repositorios',
    grupo: 'Documentos y productos',
    etiqueta: 'Matriz de conflictividad',
    ruta: '/repositorios/matriz-conflictividad',
    icono: 'casos',
    descripcion: 'Matriz de conflictividad por territorio.',
  },
  {
    modo: 'repositorios',
    grupo: 'Documentos y productos',
    etiqueta: 'Anexos',
    ruta: '/repositorios/anexos',
    icono: 'documentos',
    descripcion: 'Anexos y plantillas de la gestión.',
  },

  /* ------------------------------------------------------------------ */
  /* Análisis                                                            */
  /* ------------------------------------------------------------------ */
  {
    modo: 'analisis',
    grupo: 'Territorio y tableros',
    etiqueta: 'Gestión territorial',
    ruta: '/analisis/mapa',
    icono: 'mapa',
    descripcion: 'Panorama territorial y distribución de casos.',
  },
  {
    modo: 'analisis',
    grupo: 'Territorio y tableros',
    etiqueta: 'Dashboard analítico',
    ruta: '/analisis/dashboard',
    icono: 'analisis',
    descripcion: 'Indicadores y tablero analítico.',
  },
  {
    modo: 'analisis',
    grupo: 'Territorio y tableros',
    etiqueta: 'Bandeja RED-RADAR',
    ruta: '/analisis/red-radar',
    icono: 'alertas',
    descripcion: 'Bandeja de alertas RED-RADAR.',
  },
  {
    modo: 'analisis',
    grupo: 'Casos',
    etiqueta: 'Análisis de casos',
    ruta: '/analisis/casos',
    icono: 'casos',
    descripcion: 'Análisis de casos prioritarios y su evolución.',
  },
  {
    modo: 'analisis',
    grupo: 'Resúmenes',
    etiqueta: 'Resumen de Dirección',
    ruta: '/analisis/direccion',
    icono: 'actividad',
    descripcion: 'Resumen ejecutivo para la Dirección.',
  },
  {
    modo: 'analisis',
    grupo: 'Resúmenes',
    etiqueta: 'Resumen operativo',
    ruta: '/analisis/resumen',
    icono: 'cuadricula',
    descripcion: 'Resumen operativo de la gestión.',
  },

  /* ------------------------------------------------------------------ */
  /* Productos                                                           */
  /* ------------------------------------------------------------------ */
  {
    modo: 'productos',
    grupo: 'Salidas',
    etiqueta: 'Clima Social',
    ruta: '/productos/clima-social',
    icono: 'analisis',
    descripcion: 'Reportes de clima social.',
  },
  {
    modo: 'productos',
    grupo: 'Salidas',
    etiqueta: 'Alertas tempranas',
    ruta: '/productos/alertas',
    icono: 'alertas',
    descripcion: 'Alertas tempranas y su atención.',
  },
  {
    modo: 'productos',
    grupo: 'Salidas',
    etiqueta: 'Reportes',
    ruta: '/productos/reportes',
    icono: 'actividad',
    descripcion: 'Reportes de actividad.',
  },
  {
    modo: 'productos',
    grupo: 'Salidas',
    etiqueta: 'Exportaciones',
    ruta: '/productos/exportaciones',
    icono: 'documentos',
    descripcion: 'Plantillas y exportaciones de datos.',
  },

  /* ------------------------------------------------------------------ */
  /* Transversal                                                         */
  /* ------------------------------------------------------------------ */
  {
    modo: 'transversal',
    grupo: 'MI ESPACIO',
    etiqueta: 'Bandeja de trabajo',
    ruta: '/bandeja',
    icono: 'bandeja',
    descripcion: 'Tareas y pendientes de tu espacio.',
  },
  {
    modo: 'transversal',
    grupo: 'MI ESPACIO',
    etiqueta: 'Archivo',
    ruta: '/archivo',
    icono: 'archivo',
    descripcion: 'Archivo y papelera de registros.',
    soloSiPuedeEliminar: true,
  },
  {
    modo: 'transversal',
    grupo: 'MI ESPACIO',
    etiqueta: 'Notificaciones',
    ruta: '/notificaciones',
    icono: 'campana',
    descripcion: 'Avisos y notificaciones.',
  },
  {
    modo: 'transversal',
    grupo: 'BÚSQUEDA',
    etiqueta: 'Búsqueda transversal',
    ruta: '/busqueda',
    icono: 'buscar',
    descripcion: 'Buscar en casos, alertas, compromisos y documentos.',
  },
  {
    modo: 'transversal',
    grupo: 'AYUDA',
    etiqueta: 'Ayuda y criterios',
    ruta: '/ayuda',
    icono: 'ayuda',
    descripcion: 'Criterios, glosario y ayuda contextual.',
  },
  {
    modo: 'transversal',
    grupo: 'PREFERENCIAS',
    etiqueta: 'Preferencias',
    ruta: '/preferencias',
    icono: 'ajustes',
    descripcion: 'Tema, densidad y preferencias de la interfaz.',
  },
  {
    modo: 'transversal',
    grupo: 'ADMINISTRACIÓN',
    etiqueta: 'Administración',
    ruta: '/administracion',
    icono: 'ajustes',
    descripcion: 'Parámetros, cuentas y configuración.',
    soloSiEsAdmin: true,
    exacto: true,
  },
  {
    modo: 'transversal',
    grupo: 'ADMINISTRACIÓN',
    etiqueta: 'Consola ETL',
    ruta: '/administracion/etl',
    icono: 'actividad',
    descripcion: 'Consola de extracción, transformación y carga.',
    soloSiEsAdmin: true,
  },
  {
    modo: 'transversal',
    grupo: 'GOBIERNO',
    etiqueta: 'Archivo de sugerencias',
    ruta: '/gobierno-sugerencias',
    icono: 'analisis',
    descripcion: 'Sugerencias y gobierno de la información.',
  },
];

/** Agrupa enlaces por contigüidad de `grupo`, conservando el orden. */
export function agruparEnlaces(enlaces: readonly EnlaceNav[]): GrupoNav[] {
  const grupos: Array<{ etiqueta: string; enlaces: EnlaceNav[] }> = [];
  for (const enlace of enlaces) {
    const ultimo = grupos[grupos.length - 1];
    if (ultimo && ultimo.etiqueta === enlace.grupo) {
      ultimo.enlaces.push(enlace);
    } else {
      grupos.push({ etiqueta: enlace.grupo, enlaces: [enlace] });
    }
  }
  return grupos;
}

/** Aplica las banderas de visibilidad por rol a un enlace de navegación. */
export function enlaceVisible(enlace: EnlaceNav, permisos: PermisosNav): boolean {
  return (
    !enlace.oculto &&
    (!enlace.soloSiPuedeEliminar || permisos.puedeEliminar()) &&
    (!enlace.soloSiPuedeEditar || permisos.puedeEditar()) &&
    (!enlace.soloSiEsAdmin || permisos.esAdmin())
  );
}

export const MODOS: readonly ModoNav[] = MODOS_INFO.map((modo) => ({
  ...modo,
  enlaces: ENLACES_NAV.filter((enlace) => enlace.modo === modo.id),
}));

export const TRANSVERSAL: readonly GrupoNav[] = agruparEnlaces(
  ENLACES_NAV.filter((enlace) => enlace.modo === 'transversal'),
);
