import { inject } from '@angular/core';
import { CanActivateFn, RedirectFunction, Router, Routes } from '@angular/router';

import { sesionGuard, visitanteGuard } from './core/auth/sesion.guard';
import { CapacidadesService } from './core/permisos/capacidades.service';

/**
 * Redirect que conserva los parámetros de consulta y el fragmento. Los enlaces
 * históricos los usan (`?registrar=`, `?abrir=`, `?q=`, `?crear=1`…), así que
 * un redirect a secas los perdería.
 */
function redirigir(
  destino: string,
  extraQueryParams?: Record<string, string>,
): RedirectFunction {
  return ({ params, queryParams, fragment }) => {
    const router = inject(Router);
    const ruta = destino.replace(/:([A-Za-z0-9_]+)/g, (_, nombre: string) => params[nombre] ?? '');
    return router.createUrlTree(['/' + ruta], {
      queryParams: extraQueryParams
        ? { ...(queryParams ?? {}), ...extraQueryParams }
        : queryParams,
      fragment: fragment ?? undefined,
    });
  };
}

/**
 * Las rutas de administración sólo se abren al rol `administrador`. La barra
 * ya oculta los enlaces; el guard evita que un enlace directo salte la UI.
 */
const adminGuard: CanActivateFn = () => {
  const capacidades = inject(CapacidadesService);
  const router = inject(Router);
  return capacidades.esAdmin() ? true : router.createUrlTree(['/']);
};

/**
 * Rutas de la aplicación.
 *
 * Todo es `loadComponent` (lazy) para que el bundle inicial quede pequeño.
 * La raíz es el launcher de inicio (patrón F3): cuatro modos por intención
 * —Entrada, Repositorios, Análisis y Productos— más los accesos transversales.
 * Las rutas históricas se conservan como redirects para no romper enlaces.
 */
export const routes: Routes = [
  {
    path: 'acceso',
    canActivate: [visitanteGuard],
    loadComponent: () => import('./layouts/acceso/acceso.page').then((m) => m.AccesoPage),
  },
  {
    // Formulario público de avance de compromisos: la única credencial es el
    // token del enlace. Vive fuera del shell y no exige sesión.
    path: 'formulario-compromisos/:token',
    loadComponent: () =>
      import('./features/compromisos/formulario-publico.page').then((m) => m.FormularioPublicoPage),
  },
  {
    // Alias del formulario público multisectorial: mismo componente.
    path: 'formulario-multisectorial/:token',
    loadComponent: () =>
      import('./features/compromisos/formulario-publico.page').then((m) => m.FormularioPublicoPage),
  },
  {
    path: '',
    canActivate: [sesionGuard],
    loadComponent: () => import('./layouts/shell/shell.component').then((m) => m.ShellComponent),
    children: [
      {
        path: '',
        pathMatch: 'full',
        data: { titulo: 'Inicio' },
        loadComponent: () => import('./features/inicio/inicio.page').then((m) => m.InicioPage),
      },

      /* ------------------------------------------------------------------ */
      /* Vistas de aterrizaje de los cuatro modos                            */
      /* ------------------------------------------------------------------ */
      {
        path: 'entrada',
        data: { titulo: 'Entrada', modo: 'entrada' },
        loadComponent: () => import('./features/inicio/modo.page').then((m) => m.ModoPage),
      },
      {
        path: 'repositorios',
        data: { titulo: 'Repositorios', modo: 'repositorios' },
        loadComponent: () => import('./features/inicio/modo.page').then((m) => m.ModoPage),
      },
      {
        path: 'analisis',
        data: { titulo: 'Análisis', modo: 'analisis' },
        loadComponent: () => import('./features/inicio/modo.page').then((m) => m.ModoPage),
      },
      {
        path: 'productos',
        data: { titulo: 'Productos', modo: 'productos' },
        loadComponent: () => import('./features/inicio/modo.page').then((m) => m.ModoPage),
      },

      /* ------------------------------------------------------------------ */
      /* Entrada                                                             */
      /* ------------------------------------------------------------------ */
      {
        path: 'entrada/reuniones',
        data: { titulo: 'Reuniones' },
        loadComponent: () =>
          import('./features/reuniones/reuniones.page').then((m) => m.ReunionesPage),
      },
      {
        path: 'entrada/reuniones/nueva',
        data: { titulo: 'Nueva reunión', entidad: 'reunion', volver: '/entrada/reuniones' },
        loadComponent: () =>
          import('./features/modal-view/modal-view.page').then((m) => m.ModalViewPage),
      },
      {
        path: 'entrada/documentos',
        data: { titulo: 'Documentos' },
        loadComponent: () =>
          import('./features/documentos/documentos.page').then((m) => m.DocumentosPage),
      },
      {
        path: 'entrada/documentos/nuevo',
        data: { titulo: 'Nuevo documento', entidad: 'documento', volver: '/entrada/documentos' },
        loadComponent: () =>
          import('./features/modal-view/modal-view.page').then((m) => m.ModalViewPage),
      },
      {
        path: 'entrada/extraccion',
        redirectTo: redirigir('entrada/extractores'),
        pathMatch: 'full',
      },
      {
        path: 'entrada/extractores',
        data: { titulo: 'Extractores automáticos' },
        loadComponent: () =>
          import('./features/extraccion/extractores.page').then((m) => m.ExtractoresPage),
      },
      {
        path: 'entrada/procesar',
        redirectTo: redirigir('entrada'),
        pathMatch: 'full',
      },
      {
        path: 'entrada/procesar/cronologia',
        redirectTo: redirigir('repositorios/casos'),
        pathMatch: 'full',
      },
      {
        path: 'entrada/procesar/riesgo',
        redirectTo: redirigir('repositorios/casos'),
        pathMatch: 'full',
      },
      {
        path: 'entrada/procesar/documento',
        redirectTo: redirigir('repositorios/casos'),
        pathMatch: 'full',
      },
      {
        path: 'entrada/procesar/alerta',
        redirectTo: redirigir('repositorios/alertas'),
        pathMatch: 'full',
      },
      {
        path: 'entrada/procesar/acta',
        redirectTo: redirigir('repositorios/reuniones'),
        pathMatch: 'full',
      },
      {
        path: 'entrada/procesar/compromiso',
        redirectTo: redirigir('entrada/compromisos', { registrar: 'compromiso' }),
        pathMatch: 'full',
      },
      {
        path: 'entrada/procesar/actor',
        redirectTo: redirigir('repositorios/reuniones'),
        pathMatch: 'full',
      },
      {
        path: 'entrada/procesar/matriz',
        redirectTo: redirigir('repositorios/casos', { importar: 'matriz-prioridad' }),
        pathMatch: 'full',
      },
      {
        path: 'entrada/procesar/fragmento',
        redirectTo: redirigir('repositorios/documentos'),
        pathMatch: 'full',
      },
      {
        path: 'entrada/procesar/plantilla',
        redirectTo: redirigir('productos/redaccion'),
        pathMatch: 'full',
      },
      {
        path: 'entrada/procesar/:punto',
        redirectTo: redirigir('entrada'),
        pathMatch: 'full',
      },
      {
        path: 'entrada/acciones-sensibles',
        data: { titulo: 'Acciones sensibles' },
        loadComponent: () =>
          import('./features/seguimiento/acciones-sensibles.page').then(
            (m) => m.AccionesSensiblesPage,
          ),
      },

      {
        path: 'entrada/compromisos',
        data: { titulo: 'Compromisos PRODUCE' },
        loadComponent: () =>
          import('./features/compromisos/compromisos.page').then((m) => m.CompromisosPage),
      },
      {
        path: 'entrada/compromisos/propuestas',
        data: { titulo: 'Compromisos desde PDFs' },
        loadComponent: () =>
          import('./features/compromisos/propuestas-compromisos.page').then(
            (m) => m.PropuestasCompromisosPage,
          ),
      },
      {
        path: 'entrada/compromisos/nuevo',
        data: {
          titulo: 'Nuevo compromiso',
          entidad: 'compromiso',
          volver: '/entrada/compromisos',
        },
        loadComponent: () =>
          import('./features/modal-view/modal-view.page').then((m) => m.ModalViewPage),
      },
      {
        path: 'entrada/compromisos-multisectoriales',
        data: { titulo: 'Seguimiento multisectorial' },
        loadComponent: () =>
          import('./features/seguimiento/multisectoriales.page').then(
            (m) => m.MultisectorialesPage,
          ),
      },

      /* ------------------------------------------------------------------ */
      /* Repositorios                                                        */
      /* ------------------------------------------------------------------ */
      {
        path: 'repositorios/casos/sin-caso',
        data: { titulo: 'Demandas sin caso' },
        loadComponent: () =>
          import('./features/casos/demandas-sin-caso.page').then((m) => m.DemandasSinCasoPage),
      },
      {
        path: 'repositorios/casos/nuevo',
        data: { titulo: 'Nuevo caso', entidad: 'caso', volver: '/repositorios/casos' },
        loadComponent: () =>
          import('./features/modal-view/modal-view.page').then((m) => m.ModalViewPage),
      },
      {
        path: 'repositorios/casos/demandas/nueva',
        data: { titulo: 'Nueva demanda', entidad: 'demanda', volver: '/repositorios/casos' },
        loadComponent: () =>
          import('./features/modal-view/modal-view.page').then((m) => m.ModalViewPage),
      },
      {
        path: 'repositorios/casos/eventos/nuevo',
        data: { titulo: 'Nuevo hecho', entidad: 'evento', volver: '/repositorios/casos' },
        loadComponent: () =>
          import('./features/modal-view/modal-view.page').then((m) => m.ModalViewPage),
      },
      {
        path: 'repositorios/eventos',
        data: { titulo: 'Eventos' },
        loadComponent: () =>
          import('./features/eventos/eventos.page').then((m) => m.EventosPage),
      },
      {
        path: 'repositorios/casos/:codigo',
        data: { titulo: 'Caso' },
        loadComponent: () =>
          import('./features/casos/caso-detalle.page').then((m) => m.CasoDetallePage),
      },
      {
        path: 'repositorios/casos',
        data: { titulo: 'Casos' },
        loadComponent: () => import('./features/casos/casos.page').then((m) => m.CasosPage),
      },
      {
        path: 'repositorios/alertas',
        data: { titulo: 'Alertas tempranas' },
        loadComponent: () =>
          import('./features/alertas/alertas.page').then((m) => m.AlertasPage),
      },
      {
        path: 'repositorios/alertas/nueva',
        redirectTo: redirigir('productos/alertas/nueva'),
        pathMatch: 'full',
      },
      {
        path: 'repositorios/reuniones',
        data: { titulo: 'Reuniones' },
        loadComponent: () =>
          import('./features/reuniones/reuniones.page').then((m) => m.ReunionesPage),
      },
      {
        path: 'repositorios/reuniones/nueva',
        data: { titulo: 'Nueva reunión', entidad: 'reunion', volver: '/repositorios/reuniones' },
        loadComponent: () =>
          import('./features/modal-view/modal-view.page').then((m) => m.ModalViewPage),
      },
      {
        path: 'repositorios/mesas',
        data: { titulo: 'Mesas de diálogo' },
        loadComponent: () => import('./features/mesas/mesas.page').then((m) => m.MesasPage),
      },
      {
        path: 'repositorios/mesas/nueva',
        data: { titulo: 'Nueva mesa de diálogo', entidad: 'mesa', volver: '/repositorios/mesas' },
        loadComponent: () =>
          import('./features/modal-view/modal-view.page').then((m) => m.ModalViewPage),
      },
      {
        path: 'repositorios/documentos',
        data: { titulo: 'Documentos' },
        loadComponent: () =>
          import('./features/documentos/documentos.page').then((m) => m.DocumentosPage),
      },
      {
        path: 'repositorios/documentos/nuevo',
        data: { titulo: 'Nuevo documento', entidad: 'documento', volver: '/repositorios/documentos' },
        loadComponent: () =>
          import('./features/modal-view/modal-view.page').then((m) => m.ModalViewPage),
      },
      {
        path: 'repositorios/resultados',
        data: { titulo: 'Productos del diálogo' },
        loadComponent: () =>
          import('./features/resultados/resultados.page').then((m) => m.ResultadosPage),
      },
      {
        path: 'repositorios/resultados/nuevo',
        data: { titulo: 'Nuevo producto', entidad: 'producto', volver: '/repositorios/resultados' },
        loadComponent: () =>
          import('./features/modal-view/modal-view.page').then((m) => m.ModalViewPage),
      },
      {
        path: 'repositorios/matriz-conflictividad',
        data: { titulo: 'Matriz de conflictividad' },
        loadComponent: () =>
          import('./features/matriz-conflictividad/matriz-conflictividad.page').then(
            (m) => m.MatrizConflictividadPage,
          ),
      },
      {
        path: 'repositorios/anexos',
        data: { titulo: 'Anexos' },
        loadComponent: () => import('./features/anexos/anexos.page').then((m) => m.AnexosPage),
      },
      {
        path: 'repositorios/directorio/personas',
        data: { titulo: 'Actores', naturalezaFija: 'persona' },
        loadComponent: () =>
          import('./features/directorio/actores.page').then((m) => m.ActoresPage),
      },
      {
        path: 'repositorios/directorio/actores',
        data: { titulo: 'Actores' },
        loadComponent: () =>
          import('./features/directorio/actores.page').then((m) => m.ActoresPage),
      },
      {
        path: 'repositorios/directorio/actores/nuevo',
        data: {
          titulo: 'Nuevo actor',
          entidad: 'actor-alta',
          volver: '/repositorios/directorio/actores',
        },
        loadComponent: () =>
          import('./features/modal-view/modal-view.page').then((m) => m.ModalViewPage),
      },
      {
        path: 'repositorios/directorio/actores/:id',
        data: {
          titulo: 'Editar actor',
          entidad: 'actor',
          volver: '/repositorios/directorio/actores',
        },
        loadComponent: () =>
          import('./features/modal-view/modal-view.page').then((m) => m.ModalViewPage),
      },
      {
        path: 'repositorios/directorio/organizaciones',
        data: { titulo: 'Organizaciones' },
        loadComponent: () =>
          import('./features/directorio/organizaciones.page').then((m) => m.OrganizacionesPage),
      },
      {
        path: 'repositorios/directorio/organizaciones/nueva',
        data: {
          titulo: 'Nueva organización',
          entidad: 'organizacion',
          volver: '/repositorios/directorio/organizaciones',
        },
        loadComponent: () =>
          import('./features/modal-view/modal-view.page').then((m) => m.ModalViewPage),
      },
      {
        path: 'repositorios/directorio/instituciones',
        data: { titulo: 'Instituciones' },
        loadComponent: () =>
          import('./features/directorio/instituciones.page').then((m) => m.InstitucionesPage),
      },
      {
        path: 'repositorios/directorio/instituciones/nueva',
        data: {
          titulo: 'Nueva institución',
          entidad: 'institucion',
          volver: '/repositorios/directorio/instituciones',
        },
        loadComponent: () =>
          import('./features/modal-view/modal-view.page').then((m) => m.ModalViewPage),
      },
      {
        path: 'repositorios/directorio/locales',
        data: { titulo: 'Locales' },
        loadComponent: () =>
          import('./features/directorio/locales.page').then((m) => m.LocalesPage),
      },
      {
        path: 'repositorios/directorio/locales/nuevo',
        data: {
          titulo: 'Nuevo local',
          entidad: 'local',
          volver: '/repositorios/directorio/locales',
        },
        loadComponent: () =>
          import('./features/modal-view/modal-view.page').then((m) => m.ModalViewPage),
      },
      {
        path: 'repositorios/directorio/autoridades',
        data: { titulo: 'Autoridades y agentes' },
        loadComponent: () =>
          import('./features/directorio/autoridades.page').then((m) => m.AutoridadesPage),
      },
      {
        path: 'repositorios/directorio/autoridades/nueva',
        data: {
          titulo: 'Nueva autoridad',
          entidad: 'autoridad',
          volver: '/repositorios/directorio/autoridades',
        },
        loadComponent: () =>
          import('./features/modal-view/modal-view.page').then((m) => m.ModalViewPage),
      },
      {
        path: 'repositorios/directorio',
        data: { titulo: 'Directorios' },
        loadComponent: () =>
          import('./features/directorio/directorio.page').then((m) => m.DirectorioPage),
      },

      /* ------------------------------------------------------------------ */
      /* Análisis                                                            */
      /* ------------------------------------------------------------------ */
      {
        path: 'analisis/mapa',
        data: { titulo: 'Panorama territorial' },
        loadComponent: () => import('./features/mapa/mapa.page').then((m) => m.MapaPage),
      },
      {
        path: 'analisis/dashboard',
        data: { titulo: 'Dashboard analítico' },
        loadComponent: () =>
          import('./features/dashboard/dashboard.page').then((m) => m.DashboardPage),
      },
      {
        path: 'analisis/casos',
        data: { titulo: 'Análisis de casos' },
        loadComponent: () => import('./features/casos/casos.page').then((m) => m.CasosPage),
      },
      {
        path: 'analisis/direccion',
        data: { titulo: 'Resumen de Dirección' },
        loadComponent: () =>
          import('./features/direccion/direccion.page').then((m) => m.DireccionPage),
      },
      {
        path: 'analisis/resumen',
        data: { titulo: 'Resumen operativo' },
        loadComponent: () => import('./features/resumen/resumen.page').then((m) => m.ResumenPage),
      },
      {
        path: 'analisis/red-radar',
        data: { titulo: 'Bandeja RED-RADAR' },
        loadComponent: () =>
          import('./features/red-radar/red-radar.page').then((m) => m.RedRadarPage),
      },
      {
        path: 'analisis/reuniones',
        data: { titulo: 'Análisis de reuniones' },
        loadComponent: () =>
          import('./features/analisis/reuniones.page').then((m) => m.ReunionesAnalisisPage),
      },
      {
        path: 'analisis/actores',
        data: { titulo: 'Análisis de actores' },
        loadComponent: () =>
          import('./features/analisis/actores.page').then((m) => m.ActoresAnalisisPage),
      },
      {
        path: 'analisis/documentos',
        data: { titulo: 'Análisis de documentos' },
        loadComponent: () =>
          import('./features/analisis/documentos.page').then((m) => m.DocumentosAnalisisPage),
      },

      /* ------------------------------------------------------------------ */
      /* Productos                                                           */
      /* ------------------------------------------------------------------ */
      {
        path: 'productos/clima-social',
        data: { titulo: 'Clima Social' },
        loadComponent: () =>
          import('./features/clima-social/clima-social.page').then((m) => m.ClimaSocialPage),
      },
      {
        path: 'productos/clima-social/nueva',
        data: {
          titulo: 'Nuevo reporte de clima social',
          entidad: 'clima',
          volver: '/productos/clima-social',
        },
        loadComponent: () =>
          import('./features/modal-view/modal-view.page').then((m) => m.ModalViewPage),
      },
      {
        path: 'productos/clima-social/:id',
        data: {
          titulo: 'Editar reporte de clima social',
          entidad: 'clima',
          volver: '/productos/clima-social',
        },
        loadComponent: () =>
          import('./features/modal-view/modal-view.page').then((m) => m.ModalViewPage),
      },
      {
        path: 'productos/alertas',
        redirectTo: redirigir('repositorios/alertas'),
        pathMatch: 'full',
      },
      {
        path: 'productos/alertas/nueva',
        data: {
          titulo: 'Nueva alerta temprana',
          entidad: 'alerta',
          volver: '/repositorios/alertas',
        },
        loadComponent: () =>
          import('./features/modal-view/modal-view.page').then((m) => m.ModalViewPage),
      },
      {
        path: 'productos/reportes',
        data: { titulo: 'Reportes' },
        loadComponent: () =>
          import('./features/reportes/reportes.page').then((m) => m.ReportesPage),
      },
      {
        path: 'productos/exportaciones',
        data: { titulo: 'Exportaciones' },
        loadComponent: () =>
          import('./features/exportaciones/exportaciones.page').then((m) => m.ExportacionesPage),
      },
      {
        path: 'productos/redaccion',
        data: { titulo: 'Redacción con IA' },
        loadComponent: () =>
          import('./features/resultados/redaccion.page').then((m) => m.RedaccionPage),
      },
      {
        path: 'productos/reporte-rapido',
        data: { titulo: 'Reporte rápido' },
        loadComponent: () =>
          import('./features/resultados/reporte-rapido.page').then((m) => m.ReporteRapidoPage),
      },

      /* ------------------------------------------------------------------ */
      /* Transversal                                                         */
      /* ------------------------------------------------------------------ */
      {
        path: 'bandeja',
        data: { titulo: 'Bandeja de trabajo' },
        loadComponent: () => import('./features/bandeja/bandeja.page').then((m) => m.BandejaPage),
      },
      {
        path: 'busqueda',
        data: { titulo: 'Búsqueda transversal' },
        loadComponent: () =>
          import('./features/busqueda/busqueda.page').then((m) => m.BusquedaPage),
      },
      {
        path: 'notificaciones',
        data: { titulo: 'Notificaciones' },
        loadComponent: () =>
          import('./features/notificaciones/notificaciones.page').then((m) => m.NotificacionesPage),
      },
      {
        path: 'archivo',
        data: { titulo: 'Archivo' },
        loadComponent: () => import('./features/archivo/archivo.page').then((m) => m.ArchivoPage),
      },
      {
        path: 'papelera',
        redirectTo: redirigir('archivo'),
        pathMatch: 'full',
      },
      {
        path: 'gobierno-sugerencias',
        data: { titulo: 'Archivo de sugerencias' },
        loadComponent: () =>
          import('./features/gobierno-sugerencias/gobierno-sugerencias.page').then(
            (m) => m.GobiernoSugerenciasPage,
          ),
      },
      {
        path: 'gobierno-sugerencias/nueva',
        data: {
          titulo: 'Nueva sugerencia',
          entidad: 'sugerencia',
          volver: '/gobierno-sugerencias',
        },
        loadComponent: () =>
          import('./features/modal-view/modal-view.page').then((m) => m.ModalViewPage),
      },
      {
        path: 'ayuda',
        data: { titulo: 'Ayuda y criterios' },
        loadComponent: () => import('./features/ayuda/ayuda.page').then((m) => m.AyudaPage),
      },
      {
        path: 'preferencias',
        data: { titulo: 'Preferencias' },
        loadComponent: () =>
          import('./features/preferencias/preferencias.page').then((m) => m.PreferenciasPage),
      },
      {
        path: 'auditoria',
        data: { titulo: 'Auditoría' },
        loadComponent: () =>
          import('./features/auditoria/auditoria.page').then((m) => m.AuditoriaPage),
      },
      {
        path: 'envios',
        data: { titulo: 'Envíos y comunicaciones' },
        loadComponent: () =>
          import('./features/envios/envios.page').then((m) => m.EnviosPage),
      },
      {
        path: 'administracion/etl',
        canActivate: [adminGuard],
        data: { titulo: 'Configuración ETL' },
        loadComponent: () => import('./features/etl/etl.page').then((m) => m.EtlPage),
      },
      {
        path: 'administracion',
        canActivate: [adminGuard],
        data: { titulo: 'Administración' },
        loadComponent: () =>
          import('./features/administracion/administracion.page').then((m) => m.AdministracionPage),
      },

      /* ------------------------------------------------------------------ */
      /* Redirects de compatibilidad (enlaces históricos)                    */
      /* ------------------------------------------------------------------ */
      { path: 'mapa', redirectTo: redirigir('analisis/mapa'), pathMatch: 'full' },
      { path: 'dashboard', redirectTo: redirigir('analisis/dashboard'), pathMatch: 'full' },
      { path: 'red-radar', redirectTo: redirigir('analisis/red-radar'), pathMatch: 'full' },
      { path: 'direccion', redirectTo: redirigir('analisis/direccion'), pathMatch: 'full' },
      { path: 'resumen', redirectTo: redirigir('analisis/resumen'), pathMatch: 'full' },

      {
        path: 'casos/sin-caso',
        redirectTo: redirigir('repositorios/casos/sin-caso'),
        pathMatch: 'full',
      },
      {
        path: 'casos/:codigo',
        redirectTo: redirigir('repositorios/casos/:codigo'),
        pathMatch: 'full',
      },
      { path: 'casos', redirectTo: redirigir('repositorios/casos'), pathMatch: 'full' },
      { path: 'reuniones', redirectTo: redirigir('repositorios/reuniones'), pathMatch: 'full' },
      { path: 'eventos', redirectTo: redirigir('repositorios/eventos'), pathMatch: 'full' },
      { path: 'mesas', redirectTo: redirigir('repositorios/mesas'), pathMatch: 'full' },
      { path: 'documentos', redirectTo: redirigir('repositorios/documentos'), pathMatch: 'full' },
      { path: 'resultados', redirectTo: redirigir('repositorios/resultados'), pathMatch: 'full' },
      {
        path: 'matriz-conflictividad',
        redirectTo: redirigir('repositorios/matriz-conflictividad'),
        pathMatch: 'full',
      },
      { path: 'anexos', redirectTo: redirigir('repositorios/anexos'), pathMatch: 'full' },
      {
        path: 'directorio/personas',
        redirectTo: redirigir('repositorios/directorio/personas'),
        pathMatch: 'full',
      },
      {
        path: 'directorio/actores',
        redirectTo: redirigir('repositorios/directorio/actores'),
        pathMatch: 'full',
      },
      {
        path: 'directorio/organizaciones',
        redirectTo: redirigir('repositorios/directorio/organizaciones'),
        pathMatch: 'full',
      },
      {
        path: 'directorio/instituciones',
        redirectTo: redirigir('repositorios/directorio/instituciones'),
        pathMatch: 'full',
      },
      {
        path: 'directorio/locales',
        redirectTo: redirigir('repositorios/directorio/locales'),
        pathMatch: 'full',
      },
      {
        path: 'directorio/autoridades',
        redirectTo: redirigir('repositorios/directorio/autoridades'),
        pathMatch: 'full',
      },
      { path: 'directorio', redirectTo: redirigir('repositorios/directorio'), pathMatch: 'full' },

      { path: 'alertas', redirectTo: redirigir('repositorios/alertas'), pathMatch: 'full' },
      { path: 'clima-social', redirectTo: redirigir('productos/clima-social'), pathMatch: 'full' },
      { path: 'reportes', redirectTo: redirigir('productos/reportes'), pathMatch: 'full' },
      {
        path: 'exportaciones',
        redirectTo: redirigir('productos/exportaciones'),
        pathMatch: 'full',
      },


      { path: 'compromisos', redirectTo: redirigir('entrada/compromisos'), pathMatch: 'full' },
      {
        path: 'acciones-sensibles',
        redirectTo: redirigir('entrada/acciones-sensibles'),
        pathMatch: 'full',
      },
      {
        path: 'compromisos-multisectoriales',
        redirectTo: redirigir('entrada/compromisos-multisectoriales'),
        pathMatch: 'full',
      },
      { path: 'extraccion', redirectTo: redirigir('entrada/extractores'), pathMatch: 'full' },
    ],
  },
  { path: '**', redirectTo: '' },
];
