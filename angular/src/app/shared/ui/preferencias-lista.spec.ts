import { describe, expect, it } from 'vitest';

import { claveOrden, claveVista } from '../../core/http/preferencias.service';
import { resolverLista, resolverVista } from './preferencias-lista';

describe('preferencias de lista', () => {
  it('deriva las claves por entidad', () => {
    expect(claveOrden('casos')).toBe('ordenCasos');
    expect(claveVista('casos')).toBe('vistaCasos');
    expect(claveOrden('demandas-sin-caso')).toBe('ordenDemandasSinCaso');
    expect(claveVista('clima-social')).toBe('vistaClimaSocial');
  });

  it('resuelve orden: URL explícita > preferencia > defecto', () => {
    expect(resolverLista('nombre:asc', 'titulo:asc', '')).toBe('nombre:asc');
    expect(resolverLista('', 'titulo:asc', '')).toBe('titulo:asc');
    expect(resolverLista(null, 'titulo:asc', '')).toBe('titulo:asc');
    expect(resolverLista('', null, '')).toBe('');
    expect(resolverLista(undefined, undefined, 'recent')).toBe('recent');
  });

  it('resuelve vista y descarta valores no permitidos', () => {
    const permitidas = ['tabla', 'calendario'] as const;
    expect(resolverVista('', 'calendario', permitidas, 'tabla')).toBe('calendario');
    expect(resolverVista('tabla', 'calendario', permitidas, 'tabla')).toBe('tabla');
    expect(resolverVista('', 'invalida', permitidas, 'tabla')).toBe('tabla');
    expect(resolverVista(null, null, permitidas, 'tabla')).toBe('tabla');
  });
});
