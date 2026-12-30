/**
 * Modelo único de navegación por intención (patrón F3).
 *
 * Los cuatro modos —Entrada, Repositorios, Análisis y Productos— comparten la
 * misma forma: una ruta de aterrizaje y una lista de tarjetas grandes. El
 * bloque transversal (Mi espacio, Búsqueda, Ayuda, Preferencias y
 * Administración) vive fuera de los modos, pero usa el mismo formato de
 * tarjeta en el launcher.
 *
 * `SECCIONES_LAUNCHER` es la fuente de verdad del launcher: cada modo se
 * organiza en filas de acciones (y, cuando aplica, una fila de extracción
 * masiva y un botón de análisis al final). `ENLACES_NAV` se deriva de esas
 * secciones y sigue alimentando `MODOS` y `TRANSVERSAL`, de modo que la barra
 * lateral y las vistas de aterrizaje conservan su estructura.
 *
 * Las banderas de visibilidad se conservan tal como estaban en el shell.
 */

export type ModoId = 'entrada' | 'repositorios' | 'analisis' | 'productos';

/** Intención visual del botón en el launcher. */
export type TipoAccionNav = 'nuevo' | 'ver' | 'analizar' | 'bulk' | 'ir' | 'procesar';

export type AccesoNav = {
  etiqueta: string;
  ruta: string;
  icono: string;
  descripcion?: string;
  /** Parámetros de consulta que abren el modal, filtro o vista pedidos. */
  queryParams?: Record<string, string | number | boolean>;
  /** Intención del botón; decide el texto y el acento de la tarjeta. */
  tipo?: TipoAccionNav;
};

export type AccionNav = AccesoNav & {
  /** Sólo se dibuja para roles con capacidad de escritura (`puedeEditar`). */
  soloSiPuedeEditar?: boolean;
  /** Sólo se dibuja para roles con capacidad de anular/restaurar. */
  soloSiPuedeEliminar?: boolean;
  /** Sólo se dibuja para el rol `administrador`. */
  soloSiEsAdmin?: boolean;
  /** Retirada del menú: la ruta sigue viva y se alcanza por URL. */
  oculto?: boolean;
};

export type EnlaceNav = AccionNav & {
  modo: ModoId | 'transversal';
  grupo: string;
  exacto?: boolean;
};

export type ModoNav = AccesoNav & {
  id: ModoId;
  enlaces: readonly EnlaceNav[];
};

export type GrupoNav = {
  etiqueta: string;
  enlaces: readonly EnlaceNav[];
};

/** Una fila del launcher: acciones principales, extracción masiva y análisis. */
export type FilaNav = {
  etiqueta: string;
  descripcion?: string;
  acciones: readonly AccionNav[];
  /** Botones correlativos de extracción/carga masiva bajo la fila. */
  bulk?: readonly AccionNav[];
  /** Botón de análisis al final de la fila. */
  analizar?: AccionNav;
};

/** Una etapa del launcher (Entrada, Repositorios, Análisis o Productos). */
export type SeccionNav = {
  id: ModoId;
  etiqueta: string;
  descripcion?: string;
  filas: readonly FilaNav[];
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

/**
 * Estructura del launcher por etapa.
 *
 * Entrada y Repositorios se organizan en filas de acciones. Los botones
 * «nuevo» abren la búsqueda para editar o crear la entidad (no sólo un alta),
 * por eso se nombran por la entidad y no por el verbo «Nuevo».
 */
export const SECCIONES_LAUNCHER: readonly SeccionNav[] = [
  /* ------------------------------------------------------------------ */
  /* Entrada                                                             */
  /* ------------------------------------------------------------------ */
  {
    id: 'entrada',
    etiqueta: 'Entrada',
    descripcion: 'Registrar reuniones, procesar documentos y dar seguimiento a acuerdos.',
    filas: [
      {
        etiqueta: 'Alertas tempranas',
        acciones: [
          {
            etiqueta: 'Alerta temprana',
            ruta: '/productos/alertas',
            queryParams: { registrar: 'alerta' },
            icono: 'alertas',
            descripcion: 'Buscar o registrar una alerta temprana.',
            tipo: 'nuevo',
            soloSiPuedeEditar: true,
          },
          {
            etiqueta: 'Base de alertas tempranas',
            ruta: '/productos/alertas',
            icono: 'alertas',
            descripcion: 'Consultar y editar la base de alertas tempranas.',
            tipo: 'ver',
          },
        ],
      },
      {
        etiqueta: 'Procesar documentos',
        acciones: [
          {
            etiqueta: 'Procesar documentos',
            ruta: '/entrada/procesar',
            icono: 'documentos',
            descripcion: 'Elegir el tipo de documento o texto a procesar.',
            tipo: 'ver',
          },
          {
            etiqueta: 'Narración cronológica',
            ruta: '/entrada/procesar/cronologia',
            icono: 'reloj',
            descripcion: 'Convertir una narración en hechos fechados.',
            tipo: 'procesar',
            soloSiPuedeEditar: true,
          },
          {
            etiqueta: 'Riesgo y resumen',
            ruta: '/entrada/procesar/riesgo',
            icono: 'alertas',
            descripcion: 'Extraer riesgo, factores y resumen del caso.',
            tipo: 'procesar',
            soloSiPuedeEditar: true,
          },
          {
            etiqueta: 'Informe u oficio PDF',
            ruta: '/entrada/procesar/documento',
            icono: 'documentos',
            descripcion: 'Procesar un PDF y sus registros derivados.',
            tipo: 'procesar',
            soloSiPuedeEditar: true,
          },
          {
            etiqueta: 'Reporte rápido / alerta',
            ruta: '/entrada/procesar/alerta',
            icono: 'alertas',
            descripcion: 'Convertir un reporte en una alerta temprana.',
            tipo: 'procesar',
            soloSiPuedeEditar: true,
          },
          {
            etiqueta: 'Acta / ayuda memoria',
            ruta: '/entrada/procesar/acta',
            icono: 'compromisos',
            descripcion: 'Procesar un acta, ayuda memoria o relatoría.',
            tipo: 'procesar',
            soloSiPuedeEditar: true,
          },
          {
            etiqueta: 'Compromiso en prosa',
            ruta: '/entrada/procesar/compromiso',
            icono: 'compromisos',
            descripcion: 'Convertir un compromiso redactado en hitos.',
            tipo: 'procesar',
            soloSiPuedeEditar: true,
          },
          {
            etiqueta: 'Lista de asistencia',
            ruta: '/entrada/procesar/actor',
            icono: 'actores',
            descripcion: 'Convertir una lista o padrón en actores.',
            tipo: 'procesar',
            soloSiPuedeEditar: true,
          },
          {
            etiqueta: 'Matriz del equipo',
            ruta: '/entrada/procesar/matriz',
            icono: 'cuadricula',
            descripcion: 'Procesar la matriz de acciones e hitos en Excel.',
            tipo: 'procesar',
            soloSiPuedeEditar: true,
          },
          {
            etiqueta: 'Documento largo',
            ruta: '/entrada/procesar/fragmento',
            icono: 'documentos',
            descripcion: 'Trocear un documento largo en fragmentos.',
            tipo: 'procesar',
            soloSiPuedeEditar: true,
          },
          {
            etiqueta: 'Plantillas de redacción',
            ruta: '/entrada/procesar/plantilla',
            icono: 'template',
            descripcion: 'Gestionar plantillas de redacción institucional.',
            tipo: 'procesar',
            soloSiPuedeEditar: true,
          },
        ],
      },
      {
        etiqueta: 'Extractores automáticos',
        acciones: [
          {
            etiqueta: 'Extractores automáticos',
            ruta: '/entrada/extractores',
            icono: 'actividad',
            descripcion: 'Configurar y ejecutar los extractores automáticos.',
            tipo: 'ver',
          },
          {
            etiqueta: 'WhatsApp',
            ruta: '/entrada/extractores',
            queryParams: { extractor: 'whatsapp' },
            icono: 'whatsapp',
            descripcion: 'Configurar la extracción automática de WhatsApp.',
            tipo: 'procesar',
            soloSiPuedeEditar: true,
          },
          {
            etiqueta: 'Normativas (FEN)',
            ruta: '/entrada/extractores',
            queryParams: { extractor: 'normativas' },
            icono: 'documentos',
            descripcion: 'Revisar el extractor de normativas y emergencias FEN.',
            tipo: 'procesar',
            soloSiPuedeEditar: true,
          },
        ],
      },
      {
        etiqueta: 'Seguimiento de acuerdos',
        acciones: [
          {
            etiqueta: 'Acción sensible',
            ruta: '/entrada/acciones-sensibles',
            queryParams: { registrar: 'accion-sensible' },
            icono: 'alertas',
            descripcion: 'Buscar o crear una acción sensible.',
            tipo: 'nuevo',
            soloSiPuedeEditar: true,
          },
          {
            etiqueta: 'Compromiso PRODUCE',
            ruta: '/entrada/compromisos',
            queryParams: { registrar: 'compromiso' },
            icono: 'compromisos',
            descripcion: 'Buscar o crear un compromiso PRODUCE.',
            tipo: 'nuevo',
            soloSiPuedeEditar: true,
          },
          {
            etiqueta: 'Compromiso multisectorial',
            ruta: '/entrada/compromisos-multisectoriales',
            queryParams: { registrar: 'compromiso-multisectorial' },
            icono: 'organizaciones',
            descripcion: 'Buscar o crear un compromiso multisectorial.',
            tipo: 'nuevo',
            soloSiPuedeEditar: true,
          },
          {
            etiqueta: 'Compromisos',
            ruta: '/entrada/compromisos',
            icono: 'compromisos',
            descripcion: 'Abrir la base completa de compromisos.',
            tipo: 'ir',
          },
        ],
        bulk: [
          {
            etiqueta: 'Extracción masiva · Acciones sensibles',
            ruta: '/entrada/extraccion',
            queryParams: { tipo: 'acciones-sensibles' },
            icono: 'bandeja',
            descripcion: 'Extraer en lote acciones sensibles.',
            tipo: 'bulk',
            soloSiPuedeEditar: true,
          },
          {
            etiqueta: 'Extracción masiva · Compromisos PRODUCE',
            ruta: '/entrada/extraccion',
            queryParams: { tipo: 'compromisos' },
            icono: 'bandeja',
            descripcion: 'Extraer en lote compromisos PRODUCE.',
            tipo: 'bulk',
            soloSiPuedeEditar: true,
          },
          {
            etiqueta: 'Extracción masiva · Compromisos multisectoriales',
            ruta: '/entrada/extraccion',
            queryParams: { tipo: 'compromisos-multisectoriales' },
            icono: 'bandeja',
            descripcion: 'Extraer en lote compromisos multisectoriales.',
            tipo: 'bulk',
            soloSiPuedeEditar: true,
          },
        ],
      },
      {
        etiqueta: 'Casos',
        acciones: [
          {
            etiqueta: 'Caso mínimo',
            ruta: '/repositorios/casos',
            queryParams: { registrar: 'caso', modo: 'minimo' },
            icono: 'casos',
            descripcion: 'Buscar o crear un caso mínimo.',
            tipo: 'nuevo',
            soloSiPuedeEditar: true,
          },
          {
            etiqueta: 'Caso prioridad',
            ruta: '/repositorios/casos',
            queryParams: { registrar: 'caso', modo: 'prioridad' },
            icono: 'casos',
            descripcion: 'Buscar o crear un caso prioridad; cambia el estado y abre el detalle.',
            tipo: 'nuevo',
            soloSiPuedeEditar: true,
          },
          {
            etiqueta: 'Matriz de casos prioridad',
            ruta: '/repositorios/casos',
            queryParams: { importar: 'matriz-prioridad' },
            icono: 'cuadricula',
            descripcion: 'Añadir en lote la matriz de casos prioridad.',
            tipo: 'bulk',
            soloSiPuedeEditar: true,
          },
          {
            etiqueta: 'Casos (tabla)',
            ruta: '/repositorios/casos',
            queryParams: { modo: 'tabla' },
            icono: 'casos',
            descripcion: 'Abrir la vista de tabla de casos.',
            tipo: 'ir',
          },
        ],
      },
      {
        etiqueta: 'Reuniones',
        acciones: [
          {
            etiqueta: 'Reunión',
            ruta: '/repositorios/reuniones',
            queryParams: { registrar: 'reunion' },
            icono: 'reloj',
            descripcion: 'Buscar o crear una reunión.',
            tipo: 'nuevo',
            soloSiPuedeEditar: true,
          },
          {
            etiqueta: 'Evento',
            ruta: '/repositorios/reuniones',
            queryParams: { vista: 'eventos', registrar: 'evento' },
            icono: 'reloj',
            descripcion: 'Buscar o crear un evento.',
            tipo: 'nuevo',
            soloSiPuedeEditar: true,
          },
          {
            etiqueta: 'Espacio de diálogo',
            ruta: '/repositorios/mesas',
            queryParams: { registrar: 'mesa' },
            icono: 'organizaciones',
            descripcion: 'Buscar o crear un espacio de diálogo.',
            tipo: 'nuevo',
            soloSiPuedeEditar: true,
          },
          {
            etiqueta: 'Mesa multisectorial',
            ruta: '/repositorios/mesas',
            queryParams: { registrar: 'mesa', tipo: 'multisectorial' },
            icono: 'organizaciones',
            descripcion: 'Buscar o crear una mesa multisectorial.',
            tipo: 'nuevo',
            soloSiPuedeEditar: true,
          },
          {
            etiqueta: 'Reuniones',
            ruta: '/repositorios/reuniones',
            icono: 'reloj',
            descripcion: 'Abrir la base de reuniones y eventos.',
            tipo: 'ir',
          },
        ],
      },
    ],
  },

  /* ------------------------------------------------------------------ */
  /* Repositorios                                                        */
  /* ------------------------------------------------------------------ */
  {
    id: 'repositorios',
    etiqueta: 'Repositorios',
    descripcion:
      'Consultar y mantener las entidades canónicas: casos, directorio, documentos y espacios.',
    filas: [
      {
        etiqueta: 'Casos',
        acciones: [
          {
            etiqueta: 'Casos prioridad',
            ruta: '/repositorios/casos',
            queryParams: { priorizado: 'true' },
            icono: 'casos',
            descripcion: 'Casos marcados como prioridad por la Dirección.',
            tipo: 'ver',
          },
          {
            etiqueta: 'Todos los casos',
            ruta: '/repositorios/casos',
            icono: 'casos',
            descripcion: 'Listado completo de casos.',
            tipo: 'ver',
          },
          {
            etiqueta: 'Demandas sin caso',
            ruta: '/repositorios/casos/sin-caso',
            icono: 'bandeja',
            descripcion: 'Demandas pendientes de asignar a un caso.',
            tipo: 'ver',
          },
        ],
        analizar: {
          etiqueta: 'Analizar casos',
          ruta: '/analisis/casos',
          icono: 'analisis',
          descripcion: 'Abrir el análisis de casos.',
          tipo: 'analizar',
        },
      },
      {
        etiqueta: 'Reuniones',
        acciones: [
          {
            etiqueta: 'Locales',
            ruta: '/repositorios/directorio/locales',
            icono: 'mapa',
            descripcion: 'Sedes de reunión y locales.',
            tipo: 'ver',
          },
          {
            etiqueta: 'Reuniones varias',
            ruta: '/repositorios/reuniones',
            icono: 'reloj',
            descripcion: 'Reuniones de diálogo registradas.',
            tipo: 'ver',
          },
          {
            etiqueta: 'Espacios de diálogo',
            ruta: '/repositorios/mesas',
            icono: 'organizaciones',
            descripcion: 'Mesas y espacios de diálogo.',
            tipo: 'ver',
          },
          {
            etiqueta: 'Eventos',
            ruta: '/repositorios/reuniones',
            queryParams: { vista: 'eventos' },
            icono: 'reloj',
            descripcion: 'Eventos registrados.',
            tipo: 'ver',
          },
          {
            etiqueta: 'Mesas multisectoriales',
            ruta: '/repositorios/mesas',
            queryParams: { tipo: 'multisectorial' },
            icono: 'organizaciones',
            descripcion: 'Mesas multisectoriales.',
            tipo: 'ver',
          },
        ],
        analizar: {
          etiqueta: 'Analizar reuniones',
          ruta: '/analisis/reuniones',
          icono: 'analisis',
          descripcion: 'Abrir el análisis de reuniones.',
          tipo: 'analizar',
        },
      },
      {
        etiqueta: 'Directorios',
        acciones: [
          {
            etiqueta: 'Actores',
            ruta: '/repositorios/directorio/personas',
            icono: 'actores',
            descripcion: 'Personas y actores vinculados a los casos.',
            tipo: 'ver',
          },
          {
            etiqueta: 'OSPAS',
            ruta: '/repositorios/directorio/organizaciones',
            queryParams: { tipo: 'OSPA' },
            icono: 'organizaciones',
            descripcion: 'Organizaciones pesqueras artesanales.',
            tipo: 'ver',
          },
          {
            etiqueta: 'Autoridades y Agentes',
            ruta: '/repositorios/directorio/autoridades',
            icono: 'instituciones',
            descripcion: 'Autoridades y agentes del territorio.',
            tipo: 'ver',
          },
          {
            etiqueta: 'Instituciones',
            ruta: '/repositorios/directorio/instituciones',
            icono: 'instituciones',
            descripcion: 'Instituciones públicas y privadas.',
            tipo: 'ver',
          },
        ],
        analizar: {
          etiqueta: 'Analizar actores',
          ruta: '/analisis/actores',
          icono: 'analisis',
          descripcion: 'Abrir el análisis de actores.',
          tipo: 'analizar',
        },
      },
      {
        etiqueta: 'Documentos',
        acciones: [
          {
            etiqueta: 'Alertas tempranas',
            ruta: '/productos/alertas',
            icono: 'alertas',
            descripcion: 'Base de alertas tempranas.',
            tipo: 'ver',
          },
          {
            etiqueta: 'Normativas',
            ruta: '/repositorios/documentos',
            queryParams: { tipo: 'normativa' },
            icono: 'documentos',
            descripcion: 'Normativas y marco legal.',
            tipo: 'ver',
          },
          {
            etiqueta: 'Productos del diálogo',
            ruta: '/repositorios/resultados',
            icono: 'check',
            descripcion: 'Resultados y productos del diálogo.',
            tipo: 'ver',
          },
          {
            etiqueta: 'Reportes',
            ruta: '/productos/reportes',
            icono: 'actividad',
            descripcion: 'Reportes de actividad.',
            tipo: 'ver',
          },
          {
            etiqueta: 'Clima Social',
            ruta: '/productos/clima-social',
            icono: 'analisis',
            descripcion: 'Reportes de clima social.',
            tipo: 'ver',
          },
        ],
        analizar: {
          etiqueta: 'Analizar documentos',
          ruta: '/analisis/documentos',
          icono: 'analisis',
          descripcion: 'Abrir el análisis de documentos.',
          tipo: 'analizar',
        },
      },
    ],
  },

  /* ------------------------------------------------------------------ */
  /* Análisis                                                            */
  /* ------------------------------------------------------------------ */
  {
    id: 'analisis',
    etiqueta: 'Análisis',
    descripcion: 'Leer, comparar y decidir con tableros, territorio y resúmenes.',
    filas: [
      {
        etiqueta: 'Territorio y tableros',
        acciones: [
          {
            etiqueta: 'Gestión territorial',
            ruta: '/analisis/mapa',
            icono: 'mapa',
            descripcion: 'Panorama territorial y distribución de casos.',
            tipo: 'ver',
          },
          {
            etiqueta: 'Dashboard analítico',
            ruta: '/analisis/dashboard',
            icono: 'analisis',
            descripcion: 'Indicadores y tablero analítico.',
            tipo: 'ver',
          },
          {
            etiqueta: 'Bandeja RED-RADAR',
            ruta: '/analisis/red-radar',
            icono: 'alertas',
            descripcion: 'Bandeja de alertas RED-RADAR.',
            tipo: 'ver',
          },
        ],
      },
      {
        etiqueta: 'Casos',
        acciones: [
          {
            etiqueta: 'Análisis de casos',
            ruta: '/analisis/casos',
            icono: 'casos',
            descripcion: 'Análisis de casos prioritarios y su evolución.',
            tipo: 'ver',
          },
        ],
      },
      {
        etiqueta: 'Resúmenes',
        acciones: [
          {
            etiqueta: 'Resumen de Dirección',
            ruta: '/analisis/direccion',
            icono: 'actividad',
            descripcion: 'Resumen ejecutivo para la Dirección.',
            tipo: 'ver',
          },
          {
            etiqueta: 'Resumen operativo',
            ruta: '/analisis/resumen',
            icono: 'cuadricula',
            descripcion: 'Resumen operativo de la gestión.',
            tipo: 'ver',
          },
        ],
      },
    ],
  },

  /* ------------------------------------------------------------------ */
  /* Productos                                                           */
  /* ------------------------------------------------------------------ */
  {
    id: 'productos',
    etiqueta: 'Productos',
    descripcion: 'Revisar y difundir las salidas: clima social, alertas, reportes y exportaciones.',
    filas: [
      {
        etiqueta: 'Salidas',
        acciones: [
          {
            etiqueta: 'Clima Social',
            ruta: '/productos/clima-social',
            icono: 'analisis',
            descripcion: 'Reportes de clima social.',
            tipo: 'ver',
          },
          {
            etiqueta: 'Alertas tempranas',
            ruta: '/productos/alertas',
            icono: 'alertas',
            descripcion: 'Alertas tempranas y su atención.',
            tipo: 'ver',
          },
          {
            etiqueta: 'Reportes',
            ruta: '/productos/reportes',
            icono: 'actividad',
            descripcion: 'Reportes de actividad.',
            tipo: 'ver',
          },
          {
            etiqueta: 'Exportaciones',
            ruta: '/productos/exportaciones',
            icono: 'documentos',
            descripcion: 'Plantillas y exportaciones de datos.',
            tipo: 'ver',
          },
        ],
      },
    ],
  },
];

const ENLACES_TRANSVERSALES: readonly EnlaceNav[] = [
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
    etiqueta: 'Configuración ETL',
    ruta: '/administracion/etl',
    icono: 'actividad',
    descripcion: 'Configuración, catálogos y diagnóstico de la ingesta.',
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

/** Convierte las acciones de una fila en enlaces planos de navegación. */
function enlacesDeFila(seccion: SeccionNav, fila: FilaNav): EnlaceNav[] {
  const base = { modo: seccion.id, grupo: fila.etiqueta };
  const acciones = fila.acciones.map((accion) => ({ ...accion, ...base }));
  const bulk = (fila.bulk ?? []).map((accion) => ({
    ...accion,
    ...base,
    grupo: `${fila.etiqueta} · extracción masiva`,
  }));
  const analizar = fila.analizar ? [{ ...fila.analizar, ...base }] : [];
  return [...acciones, ...bulk, ...analizar];
}

/** Enlaces planos de una sección del launcher. */
export function enlacesDeSeccion(seccion: SeccionNav): EnlaceNav[] {
  return seccion.filas.flatMap((fila) => enlacesDeFila(seccion, fila));
}

/** Enlaces planos de todas las secciones del launcher. */
export function enlacesDeSecciones(): EnlaceNav[] {
  return SECCIONES_LAUNCHER.flatMap(enlacesDeSeccion);
}

/** Sección del launcher correspondiente a un modo. */
export function seccionDeModo(modo: ModoId): SeccionNav | undefined {
  return SECCIONES_LAUNCHER.find((seccion) => seccion.id === modo);
}

export const ENLACES_NAV: readonly EnlaceNav[] = [
  ...enlacesDeSecciones(),
  ...ENLACES_TRANSVERSALES,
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
export function enlaceVisible(enlace: AccionNav, permisos: PermisosNav): boolean {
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
