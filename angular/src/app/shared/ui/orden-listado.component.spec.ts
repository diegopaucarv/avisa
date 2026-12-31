import { describe, expect, it } from 'vitest';

import {
  ORDEN_ALFABETICO,
  ORDEN_ALFABETICO_DESC,
  ORDEN_RECIENTE,
  ORDEN_RECIENTE_ASC,
  OPCIONES_ORDEN_LISTADO,
  ordenListadoDeSort,
  sortDeOrdenListado,
} from './orden-listado.component';

describe('orden-listado', () => {
  it('ofrece cuatro opciones: fecha desc/asc y alfabético asc/desc', () => {
    expect(OPCIONES_ORDEN_LISTADO.map((opcion) => opcion.valor)).toEqual([
      ORDEN_RECIENTE,
      ORDEN_RECIENTE_ASC,
      ORDEN_ALFABETICO,
      ORDEN_ALFABETICO_DESC,
    ]);
  });

  it('traduce cada opción al sort de la API', () => {
    expect(sortDeOrdenListado(ORDEN_RECIENTE, 'titulo')).toBe('');
    expect(sortDeOrdenListado(ORDEN_RECIENTE_ASC, 'titulo')).toBe('reciente:asc');
    expect(sortDeOrdenListado(ORDEN_ALFABETICO, 'titulo')).toBe('titulo:asc');
    expect(sortDeOrdenListado(ORDEN_ALFABETICO_DESC, 'titulo')).toBe('titulo:desc');
  });

  it('deduce la opción a partir del sort', () => {
    expect(ordenListadoDeSort('', 'titulo')).toBe(ORDEN_RECIENTE);
    expect(ordenListadoDeSort('reciente:asc', 'titulo')).toBe(ORDEN_RECIENTE_ASC);
    expect(ordenListadoDeSort('titulo:asc', 'titulo')).toBe(ORDEN_ALFABETICO);
    expect(ordenListadoDeSort('titulo:desc', 'titulo')).toBe(ORDEN_ALFABETICO_DESC);
  });
});
