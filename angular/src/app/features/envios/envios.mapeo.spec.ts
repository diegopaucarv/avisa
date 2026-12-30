import { describe, expect, it } from 'vitest';

import {
  aColeccionEnvios,
  aEnvioComunicacion,
  etiquetaCanal,
  etiquetaEntidad,
  etiquetaEstadoEntrega,
} from './envios.mapeo';

describe('mapeo de envíos', () => {
  it('mapea una fila de core.envios_comunicacion', () => {
    const envio = aEnvioComunicacion({
      id: 'env-1',
      codigo: 'ENV-2026-ABCDEF12',
      fechaEnvio: '2026-12-30T12:00:00.000Z',
      canal: 'Correo',
      entidadTipo: 'alerta',
      entidadId: 'alerta-1',
      remitenteNombre: 'Ana Quispe',
      rolRemitente: 'sectorista',
      destinatario: 'destino@example.com',
      documento: 'https://example.com/oficio.pdf',
      resultado: 'enviado',
      estadoEntrega: 'enviado',
    });

    expect(envio.codigo).toBe('ENV-2026-ABCDEF12');
    expect(envio.destinatario).toBe('destino@example.com');
    expect(envio.documento).toBe('https://example.com/oficio.pdf');
    expect(etiquetaCanal(envio.canal)).toBe('Correo');
    expect(etiquetaEstadoEntrega(envio.estadoEntrega)).toBe('Enviado');
    expect(etiquetaEntidad(envio.entidadTipo)).toBe('Alerta temprana');
  });

  it('normaliza el sobre paginado y tolera campos ausentes', () => {
    const coleccion = aColeccionEnvios({
      items: [{ id: '1', canal: 'Otro' }],
      total: 1,
      page: 1,
      pageSize: 25,
    });

    expect(coleccion.elementos).toHaveLength(1);
    expect(coleccion.elementos[0]?.destinatario).toBeNull();
    expect(coleccion.total).toBe(1);
    expect(etiquetaCanal(null)).toBe('—');
    expect(etiquetaEstadoEntrega(null)).toBe('—');
    expect(etiquetaEntidad(null)).toBe('—');
  });
});
