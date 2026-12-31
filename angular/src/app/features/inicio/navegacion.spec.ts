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

  it('organiza Entrada por filas de acciones', () => {
    const entrada = seccionDeModo('entrada');
    expect(entrada?.filas.map((fila) => fila.etiqueta)).toEqual([
      'Procesar documentos',
      'Extractores automáticos',
      'Seguimiento de acuerdos',
      'Casos',
      'Reuniones',
    ]);
    const procesar = entrada?.filas.find((fila) => fila.etiqueta === 'Procesar documentos');
    expect(procesar?.acciones.map((accion) => accion.ruta)).toContain('/entrada/procesar');
    expect(procesar?.acciones.length).toBe(10);
    const extractores = entrada?.filas.find((fila) => fila.etiqueta === 'Extractores automáticos');
    expect(extractores?.acciones.map((accion) => accion.etiqueta)).toEqual([
      'Extractores automáticos',
      'WhatsApp',
      'Extraer alertas tempranas de WhatsApp',
      'Normativas (FEN)',
    ]);
    expect(extractores?.acciones.map((accion) => accion.ruta)).toEqual([
      '/entrada/extractores',
      '/entrada/extractores',
      '/entrada/extractores',
      '/entrada/extractores',
    ]);
    expect(extractores?.acciones.map((accion) => accion.queryParams)).toEqual([
      undefined,
      { extractor: 'whatsapp' },
      { extractor: 'whatsapp', tipo: 'alertas_tempranas' },
      { extractor: 'normativas' },
    ]);
    expect(extractores?.acciones.map((accion) => accion.tipo)).toEqual([
      'ver',
      'procesar',
      'procesar',
      'procesar',
    ]);
    const seguimiento = entrada?.filas.find((fila) => fila.etiqueta === 'Seguimiento de acuerdos');
    expect(seguimiento?.bulk?.map((accion) => accion.etiqueta)).toEqual([
      'Extracción masiva · Acciones sensibles',
      'Extracción masiva · Compromisos PRODUCE',
      'Extracción masiva · Compromisos multisectoriales',
    ]);
  });

  it('organiza Repositorios por filas con su botón de análisis', () => {
    const repositorios = seccionDeModo('repositorios');
    expect(repositorios?.filas.map((fila) => fila.etiqueta)).toEqual([
      'Casos',
      'Alertas tempranas',
      'Reuniones',
      'Directorios',
      'Documentos',
    ]);
    expect(repositorios?.filas.map((fila) => fila.analizar?.etiqueta)).toEqual([
      'Analizar casos',
      undefined,
      'Analizar reuniones',
      'Analizar actores',
      'Analizar documentos',
    ]);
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
