import { describe, expect, it } from 'vitest';

import { parsearReporteRapido } from './reporte-rapido.parser';

const EJEMPLO = [
  'Para revisión:',
  '',
  '🔔 *REPORTE RÁPIDO | OAIPCS - Reunión de articulación — Concurso para la administración de DPA en Piura*',
  '',
  '🗓️ *Fecha*: 28.10.2026 | Hora: 09:30',
  '📍 *Lugar:* Piura',
  '',
  '🔍 *Resumen*',
  'Reunión convocada por la DIREPRO Piura para tratar la convocatoria del concurso.',
  '',
  '👥 *Participantes*',
  '- PRODUCE - OAIPCS: Edith Bautista / Directora',
  '- OSPA Lobitos: [Nombre por confirmar]',
  '',
  '📋 *Desarrollo de la reunión*',
  '- PRODUCE recomendó dos medidas para evitar que las OSPA sean descalificadas.',
  '- ⚠️ Riesgo: las OSPA temen que el concurso no concluya antes del fin de la gestión regional.',
  '',
  '✅ *Conclusiones y acuerdos alcanzados*',
  '- Acuerdo 1: PRODUCE (OAIPCS) dará seguimiento al concurso.',
  '- Aclaración: el cumplimiento de requisitos corresponde a las OSPA.',
  '',
  '📡 *Seguimiento*',
  'OAIPCS realizará seguimiento a las acciones y acuerdos tomados.',
].join('\n');

describe('parsearReporteRapido', () => {
  it('extrae encabezado, fecha, hora, lugar y secciones del formato WhatsApp', () => {
    const reporte = parsearReporteRapido(EJEMPLO);
    expect(reporte.titulo).toBe(
      'Reunión de articulación — Concurso para la administración de DPA en Piura',
    );
    expect(reporte.fecha).toBe('2026-10-28');
    expect(reporte.hora).toBe('09:30');
    expect(reporte.lugar).toBe('Piura');
    expect(reporte.resumen).toContain('Reunión convocada por la DIREPRO Piura');
    expect(reporte.participantes).toEqual([
      'PRODUCE - OAIPCS: Edith Bautista / Directora',
      'OSPA Lobitos: [Nombre por confirmar]',
    ]);
    expect(reporte.desarrollo).toContain('PRODUCE recomendó dos medidas');
    expect(reporte.desarrollo).toContain('Riesgo: las OSPA temen');
    expect(reporte.conclusiones).toContain('Acuerdo 1');
    expect(reporte.conclusiones).toContain('Aclaración');
    expect(reporte.seguimiento).toContain('OAIPCS realizará seguimiento');
  });

  it('normaliza fechas con barras y guiones', () => {
    const conBarras = parsearReporteRapido(
      ['🔔 REPORTE RÁPIDO | OAIPCS - Prueba', 'Fecha: 28/10/2026 | Hora: 10:15'].join('\n'),
    );
    expect(conBarras.fecha).toBe('2026-10-28');
    expect(conBarras.hora).toBe('10:15');

    const conGuiones = parsearReporteRapido(
      ['🔔 REPORTE RÁPIDO | OAIPCS - Prueba', 'Fecha: 2026-10-28'].join('\n'),
    );
    expect(conGuiones.fecha).toBe('2026-10-28');
  });

  it('tolera un encabezado sin título y toma la línea siguiente', () => {
    const reporte = parsearReporteRapido(
      ['🔔 REPORTE RÁPIDO', 'Reunión de prueba', 'Fecha: 28.10.2026'].join('\n'),
    );
    expect(reporte.titulo).toBe('Reunión de prueba');
    expect(reporte.fecha).toBe('2026-10-28');
  });
});
