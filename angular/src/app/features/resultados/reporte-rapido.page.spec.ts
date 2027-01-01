import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, describe, expect, it } from 'vitest';

import { SesionStore } from '../../core/auth/sesion.store';
import { ReporteRapidoPage } from './reporte-rapido.page';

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
  '',
  '📋 *Desarrollo de la reunión*',
  '- PRODUCE recomendó dos medidas para evitar que las OSPA sean descalificadas.',
  '',
  '✅ *Conclusiones y acuerdos alcanzados*',
  '- Acuerdo 1: PRODUCE (OAIPCS) dará seguimiento al concurso.',
  '',
  '📡 *Seguimiento*',
  'OAIPCS realizará seguimiento a las acciones y acuerdos tomados.',
].join('\n');

function montar() {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideRouter([]),
      {
        provide: SesionStore,
        useValue: {
          roles: signal(['administrador']),
          rolCodigo: signal('administrador'),
          usuario: signal(null),
          estado: signal('autenticado'),
          autenticado: signal(true),
          esRol: (codigo: string) => codigo === 'administrador',
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(ReporteRapidoPage);
  fixture.detectChanges();
  return { fixture, http: TestBed.inject(HttpTestingController) };
}

describe('ReporteRapidoPage', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('analiza el texto pegado y llena el formulario sin guardar', () => {
    const { fixture, http } = montar();
    const page = fixture.componentInstance;

    page.textoPegado.set(EJEMPLO);
    page.analizar();

    expect(page.titulo()).toBe(
      'Reunión de articulación — Concurso para la administración de DPA en Piura',
    );
    expect(page.fecha()).toBe('2026-10-28');
    expect(page.hora()).toBe('09:30');
    expect(page.lugar()).toBe('Piura');
    expect(page.resumen()).toContain('Reunión convocada por la DIREPRO Piura');
    expect(page.participantes()).toBe('PRODUCE - OAIPCS: Edith Bautista / Directora');
    expect(page.desarrollo()).toContain('PRODUCE recomendó dos medidas');
    expect(page.conclusiones()).toContain('Acuerdo 1');
    expect(page.seguimiento()).toContain('OAIPCS realizará seguimiento');
    http.verify();
  });

  it('guarda como documento reporte_rapido con las secciones en contenido', () => {
    const { fixture, http } = montar();
    const page = fixture.componentInstance;

    page.textoPegado.set(EJEMPLO);
    page.analizar();
    page.guardar({ preventDefault() {} } as Event);

    const req = http.expectOne('/api/v1/documents');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toMatchObject({
      titulo: 'Reunión de articulación — Concurso para la administración de DPA en Piura',
      tipo: 'reporte_rapido',
      origenDato: 'MANUAL',
      fecha: '2026-10-28',
      contenido: {
        hora: '09:30',
        lugar: 'Piura',
        participantes: ['PRODUCE - OAIPCS: Edith Bautista / Directora'],
        desarrollo: expect.stringContaining('PRODUCE recomendó dos medidas'),
        conclusiones: expect.stringContaining('Acuerdo 1'),
        seguimiento: expect.stringContaining('OAIPCS realizará seguimiento'),
      },
    });
    req.flush({
      document: {
        id: 'd-1',
        codigo: 'RED-2026-001',
        titulo: 'Reunión de articulación',
        tipo: 'reporte_rapido',
      },
    });

    expect(page.documentoGuardado()?.codigo).toBe('RED-2026-001');
  });
});
