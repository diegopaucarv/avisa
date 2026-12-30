import { describe, expect, it } from 'vitest';

import {
  agruparEnlaces,
  enlaceVisible,
  MODOS,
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
      'BÚSQUEDA',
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
});
