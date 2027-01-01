import { describe, expect, it } from 'vitest';

import {
  claveProvincia,
  derivarAmbito,
  distritoPrincipal,
  partesDeRuta,
  regionesDeTerritorios,
  resumenTerritorios,
  territorioDesdeOpcion,
  territorioPrincipal,
  territoriosDeColumnas,
  territoriosDeInicial,
  type TerritorioSeleccion,
} from './ambito';

const REGION: TerritorioSeleccion = { nivel: 'region', id: 1, nombre: 'Loreto' };
const PROVINCIA: TerritorioSeleccion = {
  nivel: 'provincia',
  id: 2,
  nombre: 'Maynas',
  region: 'Loreto',
};
const DISTRITO: TerritorioSeleccion = {
  nivel: 'distrito',
  id: 3,
  nombre: 'Iquitos',
  region: 'Loreto',
  provincia: 'Maynas',
  ubigeo: '160101',
};

describe('ámbito geográfico compartido', () => {
  it('sin territorios deriva Nacional', () => {
    expect(territorioPrincipal([])).toEqual({
      alcance: 'Nacional',
      region: '',
      provincia: '',
      distrito: null,
      distritoId: null,
    });
    expect(derivarAmbito([])).toEqual({
      territorios: [],
      alcance: 'Nacional',
      region: '',
      provincia: '',
      distrito: '',
      distritoId: null,
    });
    expect(resumenTerritorios([])).toBe('Nacional');
  });

  it('prioriza distrito > provincia > región', () => {
    expect(territorioPrincipal([REGION, PROVINCIA, DISTRITO])).toMatchObject({
      alcance: 'Distrito',
      region: 'Loreto',
      provincia: 'Maynas',
      distritoId: 3,
    });
    expect(territorioPrincipal([REGION, PROVINCIA])).toMatchObject({
      alcance: 'Distrito',
      region: 'Loreto',
      provincia: 'Maynas',
      distrito: null,
    });
    expect(territorioPrincipal([REGION])).toMatchObject({
      alcance: 'Región',
      region: 'Loreto',
      provincia: '',
      distrito: null,
    });
  });

  it('sintetiza territorios desde columnas simples', () => {
    expect(
      territoriosDeColumnas({
        region: 'Loreto',
        provincia: 'Maynas',
        distrito: 'Iquitos',
        distritoId: 3,
      }),
    ).toEqual([
      {
        nivel: 'distrito',
        id: 3,
        nombre: 'Iquitos',
        provincia: 'Maynas',
        region: 'Loreto',
        ubigeo: null,
      },
    ]);
    expect(territoriosDeColumnas({ region: 'Loreto', provincia: 'Maynas' })).toEqual([
      { nivel: 'provincia', id: 0, nombre: 'Maynas', region: 'Loreto' },
    ]);
    expect(territoriosDeColumnas({ region: 'Loreto' })).toEqual([
      { nivel: 'region', id: 0, nombre: 'Loreto' },
    ]);
    expect(territoriosDeColumnas({})).toEqual([]);
  });

  it('prefiere el arreglo de territorios sobre las columnas', () => {
    expect(
      territoriosDeInicial({ territorios: [DISTRITO], region: 'Loreto' }),
    ).toEqual([DISTRITO]);
    expect(territoriosDeInicial({ region: 'Loreto' })).toEqual([
      { nivel: 'region', id: 0, nombre: 'Loreto' },
    ]);
  });

  it('deriva regiones únicas de los territorios', () => {
    expect(regionesDeTerritorios([REGION, PROVINCIA, DISTRITO])).toEqual(['Loreto']);
    expect(
      regionesDeTerritorios([
        DISTRITO,
        { nivel: 'distrito', id: 4, nombre: 'Yurimaguas', region: 'San Martín' },
      ]),
    ).toEqual(['Loreto', 'San Martín']);
  });

  it('convierte una opción de distrito y descarta lugares', () => {
    expect(
      territorioDesdeOpcion({
        tipo: 'distrito',
        id: 3,
        nombre: 'Iquitos',
        ruta: 'Iquitos · Maynas · Loreto',
        region: 'Loreto',
        provincia: 'Maynas',
        ubigeo: '160101',
      }),
    ).toEqual({
      nivel: 'distrito',
      id: 3,
      nombre: 'Iquitos',
      region: 'Loreto',
      provincia: 'Maynas',
      ubigeo: '160101',
    });
    expect(
      territorioDesdeOpcion({
        tipo: 'lugar',
        id: 'lugar-1',
        nombre: 'Puerto',
        ruta: 'Puerto · Maynas · Loreto',
        region: 'Loreto',
      }),
    ).toBeNull();
  });

  it('resume la ruta del territorio principal', () => {
    expect(resumenTerritorios([DISTRITO])).toBe('Loreto · Maynas · Iquitos');
    expect(resumenTerritorios([PROVINCIA])).toBe('Loreto · Maynas');
    expect(resumenTerritorios([REGION])).toBe('Loreto');
  });

  it('expone utilidades de apoyo', () => {
    expect(distritoPrincipal([REGION, DISTRITO])).toEqual(DISTRITO);
    expect(distritoPrincipal([REGION])).toBeNull();
    expect(partesDeRuta('Iquitos · Maynas · Loreto')).toEqual({
      provincia: 'Maynas',
      region: 'Loreto',
    });
    expect(claveProvincia('Maynas')).toBe(claveProvincia('Maynas'));
    expect(claveProvincia('Maynas')).toBeGreaterThan(0);
  });
});
