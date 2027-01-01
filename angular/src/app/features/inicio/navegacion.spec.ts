import { describe, expect, it } from 'vitest';

import {
  agruparEnlaces,
  enlaceVisible,
  enlacesDeSecciones,
  filtroDeAccion,
  filtroDeRegistro,
  MODOS,
  SECCIONES_LAUNCHER,
  seccionDeModo,
  TRANSVERSAL,
  type EnlaceNav,
  type PermisosNav,
} from './navegacion';

const sinPermisos: PermisosNav = {
  puedeEditar: () => false,
  puedeEliminar: () => false,
  esAdmin: () => false,
};

const conTodo: PermisosNav = {
  puedeEditar: () => true,
  puedeEliminar: () => true,
  esAdmin: () => true,
};

function enlace(parcial: Partial<EnlaceNav> = {}): EnlaceNav {
  return {
    modo: 'transversal',
    grupo: 'GRUPO',
    etiqueta: 'Enlace',
    ruta: '/enlace',
    icono: 'punto',
    ...parcial,
  };
}

describe('navegación por intención', () => {
  it('expone los cuatro modos con sus enlaces', () => {
    expect(MODOS.map((modo) => modo.id)).toEqual([
      'entrada',
      'repositorios',
      'analisis',
      'productos',
    ]);
    for (const modo of MODOS) {
      expect(modo.enlaces.length).toBeGreaterThan(0);
      expect(modo.enlaces.every((item) => item.modo === modo.id)).toBe(true);
    }
  });

  it('agrupa los accesos transversales por intención', () => {
    expect(TRANSVERSAL.map((grupo) => grupo.etiqueta)).toEqual([
      'MI ESPACIO',
      'AYUDA',
      'PREFERENCIAS',
      'ADMINISTRACIÓN',
      'GOBIERNO',
    ]);
  });

  it('respeta las banderas de visibilidad por rol', () => {
    const admin = enlace({ soloSiEsAdmin: true });
    const editar = enlace({ soloSiPuedeEditar: true });
    const eliminar = enlace({ soloSiPuedeEliminar: true });
    const oculto = enlace({ oculto: true });

    expect(enlaceVisible(admin, sinPermisos)).toBe(false);
    expect(enlaceVisible(admin, conTodo)).toBe(true);
    expect(enlaceVisible(editar, sinPermisos)).toBe(false);
    expect(enlaceVisible(editar, conTodo)).toBe(true);
    expect(enlaceVisible(eliminar, sinPermisos)).toBe(false);
    expect(enlaceVisible(eliminar, conTodo)).toBe(true);
    expect(enlaceVisible(oculto, conTodo)).toBe(false);
  });

  it('agrupa por contigüidad conservando el orden', () => {
    const grupos = agruparEnlaces([
      enlace({ grupo: 'A', ruta: '/a1' }),
      enlace({ grupo: 'A', ruta: '/a2' }),
      enlace({ grupo: 'B', ruta: '/b1' }),
    ]);

    expect(grupos.map((grupo) => grupo.etiqueta)).toEqual(['A', 'B']);
    expect(grupos[0]?.enlaces.map((item) => item.ruta)).toEqual(['/a1', '/a2']);
    expect(grupos[1]?.enlaces.map((item) => item.ruta)).toEqual(['/b1']);
  });

  it('expone las cuatro etapas del launcher en orden', () => {
    expect(SECCIONES_LAUNCHER.map((seccion) => seccion.id)).toEqual([
      'entrada',
      'repositorios',
      'analisis',
      'productos',
    ]);
  });

  it('organiza Entrada por filas de entidades con acciones y carga masiva', () => {
    const entrada = seccionDeModo('entrada');
    expect(entrada?.filas.map((fila) => fila.etiqueta)).toEqual([
      'Casos',
      'Prevención',
      'Compromisos / Seguimiento',
      'Reuniones y registros de asistencia',
      'Actores / Directorio',
      'Fuentes / Documentos',
    ]);

    const casos = entrada?.filas.find((fila) => fila.etiqueta === 'Casos');
    expect(casos?.acciones.map((accion) => accion.etiqueta)).toEqual([
      'Caso mínimo',
      'Caso priorizado',
      'Matriz de casos prioridad',
      'Casos',
    ]);
    expect(casos?.bulk).toBeUndefined();
    expect(casos?.acciones[1]?.queryParams).toEqual({ registrar: 'caso', modo: 'prioridad' });
    expect(casos?.acciones[2]?.queryParams).toEqual({ importar: 'matriz-prioridad' });

    const prevencion = entrada?.filas.find((fila) => fila.etiqueta === 'Prevención');
    expect(prevencion?.acciones.map((accion) => accion.etiqueta)).toEqual([
      'Crear alerta, clima social o reporte rápido',
      'Extraer alertas, climas sociales o reportes rápidos',
    ]);
    expect(prevencion?.bulk).toBeUndefined();
    expect(prevencion?.acciones[0]?.ruta).toBe('/');
    expect(prevencion?.acciones[0]?.queryParams).toEqual({ seccion: 'productos' });
    expect(prevencion?.acciones[1]?.ruta).toBe('/entrada/extractores');
    expect(prevencion?.acciones[1]?.queryParams).toEqual({
      extractor: 'whatsapp',
      tipo: 'alertas_tempranas',
    });

    const seguimiento = entrada?.filas.find(
      (fila) => fila.etiqueta === 'Compromisos / Seguimiento',
    );
    expect(seguimiento?.acciones.map((accion) => accion.etiqueta)).toEqual([
      'Compromiso rápido',
      'Acción sensible',
      'Compromiso multisectorial',
      'Compromisos PRODUCE',
    ]);
    expect(seguimiento?.bulk?.map((accion) => accion.etiqueta)).toEqual([
      'Extracción masiva · Compromisos PRODUCE',
      'Extracción masiva · Acciones sensibles',
      'Extracción masiva · Compromisos multisectoriales',
    ]);
    expect(seguimiento?.bulk?.map((accion) => accion.ruta)).toEqual([
      '/entrada/compromisos/propuestas',
      '/entrada/compromisos/propuestas',
      '/entrada/compromisos/propuestas',
    ]);
    expect(seguimiento?.bulk?.map((accion) => accion.queryParams)).toEqual([
      { clase: 'compromiso' },
      { clase: 'accion_sensible' },
      { clase: 'multisectorial' },
    ]);

    const reuniones = entrada?.filas.find(
      (fila) => fila.etiqueta === 'Reuniones y registros de asistencia',
    );
    expect(reuniones?.bulk).toBeUndefined();
    expect(reuniones?.acciones.map((accion) => accion.etiqueta)).toContain(
      'Ver todas las reuniones',
    );
    expect(
      reuniones?.acciones.find((accion) => accion.etiqueta === 'Ver todas las reuniones')?.ruta,
    ).toBe('/repositorios/reuniones');

    const fuentes = entrada?.filas.find((fila) => fila.etiqueta === 'Fuentes / Documentos');
    expect(fuentes?.acciones.map((accion) => accion.etiqueta)).toEqual([
      'Importar fuente',
      'Importar en lote',
      'Documentos / Fuentes',
    ]);
    expect(fuentes?.bulk).toBeUndefined();

    const actores = entrada?.filas.find((fila) => fila.etiqueta === 'Actores / Directorio');
    expect(actores?.acciones.map((accion) => accion.etiqueta)).toEqual([
      'Nuevo actor',
      'Nueva organización',
      'Nueva institución',
      'Muchos actores',
      'Directorio de actores',
    ]);
    expect(actores?.bulk).toBeUndefined();

    const rutas = entrada?.filas.flatMap((fila) => [
      ...fila.acciones.map((accion) => accion.ruta),
      ...(fila.bulk ?? []).map((accion) => accion.ruta),
    ]);
    expect(rutas).not.toContain('/entrada/procesar');
  });

  it('organiza Repositorios por filas con su botón de análisis', () => {
    const repositorios = seccionDeModo('repositorios');
    expect(repositorios?.filas.map((fila) => fila.etiqueta)).toEqual([
      'Casos',
      'Prevención',
      'Reuniones',
      'Seguimiento',
      'Directorios',
      'Documentos',
    ]);
    expect(repositorios?.filas.map((fila) => fila.analizar?.etiqueta)).toEqual([
      'Analizar casos',
      undefined,
      'Analizar reuniones',
      undefined,
      'Analizar actores',
      'Analizar documentos',
    ]);
    const prevencion = repositorios?.filas.find((fila) => fila.etiqueta === 'Prevención');
    expect(prevencion?.acciones.map((accion) => accion.etiqueta)).toEqual([
      'Base de alertas tempranas',
      'Base de reportes rápidos',
      'Base de climas sociales',
    ]);
    expect(prevencion?.acciones.map((accion) => accion.ruta)).toEqual([
      '/repositorios/alertas',
      '/repositorios/resultados',
      '/productos/clima-social',
    ]);
    expect(prevencion?.acciones[1]?.queryParams).toEqual({ tipo: 'reporte_rapido' });

    const seguimiento = repositorios?.filas.find((fila) => fila.etiqueta === 'Seguimiento');
    expect(seguimiento?.acciones.map((accion) => accion.ruta)).toEqual([
      '/entrada/acciones-sensibles',
      '/entrada/compromisos',
      '/entrada/compromisos-multisectoriales',
    ]);
  });

  it('marca las acciones próximas y enlaza Redacción con IA en Productos', () => {
    const productos = seccionDeModo('productos');
    const alertas = productos?.filas.find((fila) => fila.etiqueta === 'Alertas tempranas');
    expect(alertas?.acciones.map((accion) => accion.etiqueta)).toEqual([
      'Nueva alerta',
      'Reporte rápido',
    ]);
    expect(alertas?.acciones[1]?.ruta).toBe('/productos/reporte-rapido');

    const salidas = productos?.filas.find((fila) => fila.etiqueta === 'Salidas');
    expect(salidas?.acciones.map((accion) => accion.ruta)).toContain('/productos/redaccion');
  });

  it('no repite claves de acción dentro de una fila', () => {
    for (const seccion of SECCIONES_LAUNCHER) {
      for (const fila of seccion.filas) {
        const claves = [...fila.acciones, ...(fila.bulk ?? [])].map(
          (accion) => accion.ruta + accion.etiqueta,
        );
        expect(new Set(claves).size).toBe(claves.length);
      }
    }
  });

  it('deriva los enlaces de las secciones hacia MODOS', () => {
    const enlaces = enlacesDeSecciones();
    expect(enlaces.length).toBeGreaterThan(0);
    expect(enlaces.every((item) => item.modo !== 'transversal')).toBe(true);
    expect(MODOS.find((modo) => modo.id === 'repositorios')?.enlaces.length).toBeGreaterThan(0);
  });

  it('asigna filtro de búsqueda a las acciones «Buscar o crear»', () => {
    const caso = filtroDeAccion({
      etiqueta: 'Caso mínimo',
      ruta: '/repositorios/casos',
      queryParams: { registrar: 'caso', modo: 'minimo' },
      icono: 'casos',
      tipo: 'nuevo',
    });
    expect(caso).toMatchObject({
      tipo: 'case',
      etiqueta: 'Caso',
      rutaCrear: '/repositorios/casos',
      queryParams: { registrar: 'caso', modo: 'minimo' },
    });

    const reunion = filtroDeAccion({
      etiqueta: 'Reunión',
      ruta: '/repositorios/reuniones',
      queryParams: { registrar: 'reunion' },
      icono: 'reloj',
      tipo: 'nuevo',
    });
    expect(reunion).toMatchObject({ tipo: null, etiqueta: 'Reunión' });

    const actor = filtroDeAccion({
      etiqueta: 'Actor',
      ruta: '/repositorios/directorio/actores',
      queryParams: { registrar: 'actor-alta' },
      icono: 'actores',
      tipo: 'nuevo',
    });
    expect(actor).toMatchObject({ tipo: 'actor', etiqueta: 'Actor' });

    expect(
      filtroDeAccion({
        etiqueta: 'Casos (tabla)',
        ruta: '/repositorios/casos',
        icono: 'casos',
        tipo: 'ir',
      }),
    ).toBeNull();
  });

  it('asigna filtro de búsqueda al menú «Nuevo» del shell', () => {
    expect(filtroDeRegistro('caso')).toMatchObject({ tipo: 'case', etiqueta: 'Caso' });
    expect(filtroDeRegistro('alerta')).toMatchObject({ tipo: 'alert' });
    expect(filtroDeRegistro('compromiso')).toMatchObject({ tipo: 'commitment' });
    expect(filtroDeRegistro('documento')).toMatchObject({ tipo: 'document' });
    expect(filtroDeRegistro('demanda')).toBeNull();
  });
});
