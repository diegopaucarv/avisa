import { describe, expect, it } from 'vitest';

import {
  aAccesoPii,
  aColeccionAccesos,
  aDescargaAuditoria,
  etiquetaOperacion,
  formatearJson,
} from './auditoria.mapeo';

describe('mapeo de auditoría', () => {
  it('mapea un acceso a datos personales', () => {
    const acceso = aAccesoPii({
      id: '3089',
      ocurridoEn: '2026-12-30T12:00:00.000Z',
      usuario: 'avisa_api',
      operacion: 'select_descifrado',
      actorUid: 'actor-1',
      motivo: 'Verificación',
      filasAfectadas: 1,
      contexto: { origen: 'avisa-next usuario=u1' },
    });

    expect(acceso).toEqual({
      id: '3089',
      ocurridoEn: '2026-12-30T12:00:00.000Z',
      usuario: 'avisa_api',
      operacion: 'select_descifrado',
      actorUid: 'actor-1',
      motivo: 'Verificación',
      filasAfectadas: 1,
      contexto: { origen: 'avisa-next usuario=u1' },
    });
    expect(etiquetaOperacion(acceso.operacion)).toBe('Consulta descifrada');
  });

  it('mapea una descarga y normaliza el sobre paginado', () => {
    const descarga = aDescargaAuditoria({
      id: 'd-1',
      ocurridoEn: '2026-12-30T12:00:00.000Z',
      usuarioNombre: 'Ana Quispe',
      usuarioRol: 'sectorista',
      entidad: 'casos',
      formato: 'xlsx',
      filtros: { region: 'Lima' },
      filas: 12,
      ip: '10.0.0.1',
    });

    expect(descarga.entidad).toBe('casos');
    expect(descarga.filtros).toEqual({ region: 'Lima' });
    expect(descarga.filas).toBe(12);

    const coleccion = aColeccionAccesos({
      items: [{ id: '1', operacion: 'insert' }],
      total: 1,
      page: 2,
      pageSize: 25,
    });
    expect(coleccion.elementos).toHaveLength(1);
    expect(coleccion.total).toBe(1);
    expect(coleccion.pagina).toBe(2);
  });

  it('formatea JSON y valores ausentes', () => {
    expect(formatearJson({ a: 1 })).toBe('{"a":1}');
    expect(formatearJson(null)).toBe('—');
    expect(etiquetaOperacion(null)).toBe('—');
    expect(etiquetaOperacion('otra')).toBe('otra');
  });
});
