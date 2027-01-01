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

import type { FiltroBuscador } from '../../shared/ui/buscador-global.service';
import { emojiEntidad } from '../../shared/ui/entidad-emojis';

export type ModoId = 'entrada' | 'repositorios' | 'analisis' | 'productos';

/** Intención visual del botón en el launcher. */
export type TipoAccionNav = 'nuevo' | 'ver' | 'analizar' | 'bulk' | 'ir';

export type AccesoNav = {
  etiqueta: string;
  ruta: string;
  icono: string;
  descripcion?: string;
  /** Parámetros de consulta que abren el modal, filtro o vista pedidos. */
  queryParams?: Record<string, string | number | boolean>;
  /** Intención del botón; decide el texto y el acento de la tarjeta. */
  tipo?: TipoAccionNav;
  /**
   * «Nuevo» que abre su propia vista/modal en lugar de activar la barra de
   * búsqueda global (p. ej. «Nueva alerta» abre el repositorio con su modal).
   */
  sinBuscador?: boolean;
  /** Acción anunciada pero todavía no disponible: se pinta deshabilitada. */
  proximamente?: boolean;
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
    descripcion: 'Registrar reuniones, fuentes y dar seguimiento a acuerdos.',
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
    descripcion: 'Revisar y difundir las salidas: clima social, reportes y exportaciones.',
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
    descripcion: 'Registrar reuniones, fuentes y dar seguimiento a acuerdos.',
    filas: [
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
            etiqueta: 'Caso priorizado',
            ruta: '/repositorios/casos',
            queryParams: { registrar: 'caso', modo: 'prioridad' },
            icono: 'casos',
            descripcion: 'Buscar o crear un caso priorizado.',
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
            etiqueta: 'Casos',
            ruta: '/repositorios/casos',
            icono: 'casos',
            descripcion: 'Abrir la base de casos.',
            tipo: 'ir',
          },
        ],
      },
      {
        etiqueta: 'Alertas tempranas',
        acciones: [
          {
            etiqueta: 'Nueva alerta',
            ruta: '/repositorios/alertas',
            queryParams: { registrar: 'alerta' },
            icono: 'alertas',
            descripcion: 'Buscar o crear una alerta temprana desde un reporte.',
            tipo: 'nuevo',
            soloSiPuedeEditar: true,
          },
          {
            etiqueta: 'Extraer alertas tempranas de WhatsApp',
            ruta: '/entrada/extractores',
            queryParams: { extractor: 'whatsapp', tipo: 'alertas_tempranas' },
            icono: 'alertas',
            descripcion: 'Extraer alertas tempranas desde los grupos de WhatsApp.',
            tipo: 'bulk',
            soloSiPuedeEditar: true,
          },
          {
            etiqueta: 'Alertas tempranas',
            ruta: '/repositorios/alertas',
            icono: 'alertas',
            descripcion: 'Abrir la base de alertas tempranas.',
            tipo: 'ver',
          },
        ],
      },
      {
        etiqueta: 'Compromisos / Seguimiento',
        acciones: [
          {
            etiqueta: 'Compromiso rápido',
            ruta: '/entrada/compromisos',
            queryParams: { registrar: 'compromiso' },
            icono: 'compromisos',
            descripcion: 'Buscar o crear un compromiso PRODUCE.',
            tipo: 'nuevo',
            soloSiPuedeEditar: true,
          },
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
            etiqueta: 'Compromiso multisectorial',
            ruta: '/entrada/compromisos-multisectoriales',
            queryParams: { registrar: 'compromiso-multisectorial' },
            icono: 'organizaciones',
            descripcion: 'Buscar o crear un compromiso multisectorial.',
            tipo: 'nuevo',
            soloSiPuedeEditar: true,
          },
          {
            etiqueta: 'Compromisos PRODUCE',
            ruta: '/entrada/compromisos',
            icono: 'compromisos',
            descripcion: 'Abrir la base completa de compromisos PRODUCE.',
            tipo: 'ir',
          },
        ],
        bulk: [
          {
            etiqueta: 'Extracción masiva · Compromisos PRODUCE',
            ruta: '/entrada/compromisos/propuestas',
            queryParams: { clase: 'compromiso' },
            icono: 'bandeja',
            descripcion: 'Extraer en lote compromisos PRODUCE.',
            tipo: 'bulk',
            soloSiPuedeEditar: true,
          },
          {
            etiqueta: 'Extracción masiva · Acciones sensibles',
            ruta: '/entrada/compromisos/propuestas',
            queryParams: { clase: 'accion_sensible' },
            icono: 'bandeja',
            descripcion: 'Extraer en lote acciones sensibles.',
            tipo: 'bulk',
            soloSiPuedeEditar: true,
          },
          {
            etiqueta: 'Extracción masiva · Compromisos multisectoriales',
            ruta: '/entrada/compromisos/propuestas',
            queryParams: { clase: 'multisectorial' },
            icono: 'bandeja',
            descripcion: 'Extraer en lote compromisos multisectoriales.',
            tipo: 'bulk',
            soloSiPuedeEditar: true,
          },
        ],
      },
      {
        etiqueta: 'Reuniones y registros de asistencia',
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
            etiqueta: 'Ver todas las reuniones',
            ruta: '/repositorios/reuniones',
            icono: 'reloj',
            descripcion: 'Abrir la base completa de reuniones y eventos.',
            tipo: 'ir',
          },
        ],
      },
      {
        etiqueta: 'Actores / Directorio',
        acciones: [
          {
            etiqueta: 'Nuevo actor',
            ruta: '/repositorios/directorio/actores',
            queryParams: { registrar: 'actor-alta' },
            icono: 'actores',
            descripcion: 'Crear un actor (persona) en el Directorio.',
            tipo: 'nuevo',
            soloSiPuedeEditar: true,
          },
          {
            etiqueta: 'Nueva organización',
            ruta: '/repositorios/directorio/organizaciones',
            queryParams: { alta: 'organizacion' },
            icono: 'organizaciones',
            descripcion: 'Crear una organización en el Directorio.',
            tipo: 'nuevo',
            soloSiPuedeEditar: true,
          },
          {
            etiqueta: 'Nueva institución',
            ruta: '/repositorios/directorio/instituciones',
            queryParams: { registrar: 'institucion' },
            icono: 'instituciones',
            descripcion: 'Crear una institución en el Directorio.',
            tipo: 'nuevo',
            soloSiPuedeEditar: true,
          },
          {
            etiqueta: 'Muchos actores',
            ruta: '/entrada/extractores',
            queryParams: { extractor: 'whatsapp', tipo: 'listas_asistencia' },
            icono: 'actores',
            descripcion: 'Extraer actores en lote desde una lista de asistencia o padrón.',
            tipo: 'bulk',
            soloSiPuedeEditar: true,
          },
          {
            etiqueta: 'Directorio de actores',
            ruta: '/repositorios/directorio/actores',
            icono: 'actores',
            descripcion: 'Abrir el directorio de actores.',
            tipo: 'ver',
          },
        ],
      },
      {
        etiqueta: 'Fuentes / Documentos',
        acciones: [
          {
            etiqueta: 'Importar fuente',
            ruta: '/repositorios/documentos',
            queryParams: { registrar: 'documento' },
            icono: 'documentos',
            descripcion: 'Registrar una fuente o documento individual.',
            tipo: 'nuevo',
            soloSiPuedeEditar: true,
          },
          {
            etiqueta: 'Importar en lote',
            ruta: '/entrada/extractores',
            icono: 'actividad',
            descripcion: 'Importar fuentes en lote con los extractores automáticos.',
            tipo: 'bulk',
            soloSiPuedeEditar: true,
          },
          {
            etiqueta: 'Documentos / Fuentes',
            ruta: '/repositorios/documentos',
            icono: 'documentos',
            descripcion: 'Abrir el repositorio de documentos y fuentes.',
            tipo: 'ver',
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
        etiqueta: 'Prevención',
        acciones: [
          {
            etiqueta: 'Base de alertas tempranas',
            ruta: '/repositorios/alertas',
            icono: 'alertas',
            descripcion: 'Consultar y editar la base de alertas tempranas.',
            tipo: 'ver',
          },
          {
            etiqueta: 'Base de reportes rápidos',
            ruta: '/repositorios/resultados',
            queryParams: { tipo: 'reporte_rapido' },
            icono: 'alertas',
            descripcion: 'Consultar y editar la base de reportes rápidos.',
            tipo: 'ver',
          },
          {
            etiqueta: 'Base de climas sociales',
            ruta: '/productos/clima-social',
            icono: 'analisis',
            descripcion: 'Consultar y editar la base de climas sociales.',
            tipo: 'ver',
          },
        ],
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
        etiqueta: 'Seguimiento',
        acciones: [
          {
            etiqueta: 'Acciones sensibles',
            ruta: '/entrada/acciones-sensibles',
            icono: 'alertas',
            descripcion: 'Acciones sensibles en seguimiento.',
            tipo: 'ver',
          },
          {
            etiqueta: 'Compromisos PRODUCE',
            ruta: '/entrada/compromisos',
            icono: 'compromisos',
            descripcion: 'Compromisos PRODUCE en seguimiento.',
            tipo: 'ver',
          },
          {
            etiqueta: 'Compromisos multisectoriales',
            ruta: '/entrada/compromisos-multisectoriales',
            icono: 'organizaciones',
            descripcion: 'Compromisos multisectoriales en seguimiento.',
            tipo: 'ver',
          },
        ],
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
    descripcion: 'Revisar y difundir las salidas: clima social, reportes y exportaciones.',
    filas: [
      {
        etiqueta: 'Alertas tempranas',
        acciones: [
          {
            etiqueta: 'Nueva alerta',
            ruta: '/repositorios/alertas',
            queryParams: { registrar: 'alerta' },
            icono: 'alertas',
            descripcion: 'Registrar una nueva alerta temprana.',
            tipo: 'nuevo',
            sinBuscador: true,
            soloSiPuedeEditar: true,
          },
          {
            etiqueta: 'Reporte rápido',
            ruta: '/productos/reporte-rapido',
            icono: 'alertas',
            descripcion: 'Registrar un reporte rápido desde el formato de WhatsApp.',
            tipo: 'nuevo',
            sinBuscador: true,
            soloSiPuedeEditar: true,
          },
        ],
      },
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
          {
            etiqueta: 'Redacción con IA',
            ruta: '/productos/redaccion',
            icono: 'documentos',
            descripcion: 'Redactar actas, ayudas memoria y reportes con IA.',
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

/**
 * Filtro de la barra de búsqueda global para una acción «Buscar o crear».
 *
 * El tipo de resultado sale de `registrar` (o de la ruta cuando la acción no
 * lleva parámetro, como «Nueva alerta»). Si la búsqueda global no cubre esa
 * entidad, el filtro queda sin tipo: el badge se pinta igual y Enter lleva a la
 * ruta de creación.
 */
export function filtroDeAccion(accion: AccesoNav): FiltroBuscador | null {
  if (accion.tipo !== 'nuevo') return null;
  const registrar =
    typeof accion.queryParams?.['registrar'] === 'string'
      ? accion.queryParams['registrar']
      : '';
  const base = { rutaCrear: accion.ruta, queryParams: accion.queryParams };
  if (accion.queryParams?.['alta'] === 'organizacion') {
    return { ...base, tipo: 'actor', etiqueta: 'Organización', emoji: emojiEntidad('organizacion') };
  }
  switch (registrar) {
    case 'caso':
      return { ...base, tipo: 'case', etiqueta: 'Caso', emoji: '📁' };
    case 'alerta':
      return { ...base, tipo: 'alert', etiqueta: 'Alerta temprana', emoji: '🔔' };
    case 'compromiso':
      return { ...base, tipo: 'commitment', etiqueta: 'Compromiso', emoji: '📝' };
    case 'compromiso-multisectorial':
      return {
        ...base,
        tipo: 'commitment',
        etiqueta: 'Compromiso multisectorial',
        emoji: '📝',
      };
    case 'documento':
      return { ...base, tipo: 'document', etiqueta: 'Documento', emoji: '📄' };
    case 'actor':
    case 'actor-alta':
      return { ...base, tipo: 'actor', etiqueta: 'Actor', emoji: '👤' };
    case 'institucion':
      return { ...base, tipo: 'actor', etiqueta: 'Institución', emoji: emojiEntidad('institucion') };
    case 'demanda':
      return { ...base, tipo: 'demanda', etiqueta: 'Demanda', emoji: '📌' };
    case 'reunion':
      return { ...base, tipo: null, etiqueta: 'Reunión', emoji: '📅' };
    case 'evento':
      return { ...base, tipo: null, etiqueta: 'Evento', emoji: '🗓️' };
    case 'mesa':
      return { ...base, tipo: null, etiqueta: accion.etiqueta, emoji: '🗣️' };
    case 'accion-sensible':
      return { ...base, tipo: null, etiqueta: 'Acción sensible', emoji: '🔔' };
    default:
      if (accion.ruta.includes('/alertas')) {
        return { ...base, tipo: 'alert', etiqueta: 'Alerta temprana', emoji: '🔔' };
      }
      return { ...base, tipo: null, etiqueta: accion.etiqueta, emoji: '🔎' };
  }
}

/** Filtro de la barra de búsqueda global para el menú «Nuevo» del shell. */
export function filtroDeRegistro(
  tipo: 'caso' | 'alerta' | 'demanda' | 'compromiso' | 'clima' | 'documento',
): FiltroBuscador | null {
  switch (tipo) {
    case 'caso':
      return {
        tipo: 'case',
        etiqueta: 'Caso',
        emoji: '📁',
        rutaCrear: '/repositorios/casos',
        queryParams: { registrar: 'caso' },
      };
    case 'alerta':
      return {
        tipo: 'alert',
        etiqueta: 'Alerta temprana',
        emoji: '🔔',
        rutaCrear: '/repositorios/alertas',
        queryParams: { registrar: 'alerta' },
      };
    case 'compromiso':
      return {
        tipo: 'commitment',
        etiqueta: 'Compromiso',
        emoji: '📝',
        rutaCrear: '/entrada/compromisos',
        queryParams: { registrar: 'compromiso' },
      };
    case 'documento':
      return {
        tipo: 'document',
        etiqueta: 'Documento',
        emoji: '📄',
        rutaCrear: '/repositorios/documentos',
        queryParams: { registrar: 'documento' },
      };
    case 'clima':
      return {
        tipo: null,
        etiqueta: 'Clima social',
        emoji: '☁️',
        rutaCrear: '/productos/clima-social',
        queryParams: { crear: 1 },
      };
    case 'demanda':
      return null;
  }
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
