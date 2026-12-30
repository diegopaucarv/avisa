import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { MesaModalComponent } from './mesa-modal.component';
import type { MesaFicha } from './mesa.mapeo';

function montar() {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting()],
  });
  const fixture = TestBed.createComponent(MesaModalComponent);
  fixture.detectChanges();
  return fixture;
}

const MESA: MesaFicha = {
  id: 'm-1',
  codigo: 'OAIPCS-001',
  titulo: 'Mesa Loreto',
  tipoInstrumento: 'Acta',
  naturaleza: 'Temporal',
  estadoVigencia: 'Vigente',
  ambito: 'Loreto',
  ambitoDetalle: 'Loreto',
  esNacional: false,
  fechaInstalacion: '2025-03-01',
  fechaFinVigencia: '2026-12-31',
  miembros: 4,
  compromisos: 0,
  compromisosCumplidos: 0,
  casoCodigo: 'MD-2026-0001',
  priorizado: false,
  priorizadoOrigen: null,
  objetivo: 'Coordinar',
  baseLegal: 'R.M. 123',
  fechaNorma: '2025-02-01',
  rolProduce: 'Secretaría técnica',
  linkEvidencia: null,
  docDesignacion: null,
  origenDato: null,
};

describe('MesaModalComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('hereda región y caso del contexto y crea la mesa', () => {
    const fixture = montar();
    fixture.componentRef.setInput('regionCaso', 'Loreto');
    fixture.componentRef.setInput('caso', 'MD-2026-0001');
    fixture.detectChanges();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);

    expect(componente.ambito()).toBe('Loreto');
    expect(componente.casoCodigo()).toBe('MD-2026-0001');

    componente.codigo.set('OAIPCS-002');
    componente.titulo.set('Mesa nueva');
    let guardada = false;
    componente.guardado.subscribe(() => (guardada = true));
    componente.guardar({ preventDefault() {} } as Event);

    const req = http.expectOne('/api/v1/mesas');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toMatchObject({
      codigo: 'OAIPCS-002',
      titulo: 'Mesa nueva',
      ambito: 'Loreto',
      casoCodigo: 'MD-2026-0001',
    });
    req.flush({ id: 'm-2', codigo: 'OAIPCS-002', titulo: 'Mesa nueva' });
    expect(guardada).toBe(true);
  });

  it('precarga la ficha y guarda con PATCH en edición', () => {
    const fixture = montar();
    fixture.componentRef.setInput('mesa', MESA);
    fixture.detectChanges();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);

    expect(componente.codigo()).toBe('OAIPCS-001');
    expect(componente.titulo()).toBe('Mesa Loreto');
    expect(componente.objetivo()).toBe('Coordinar');

    componente.titulo.set('Mesa Loreto actualizada');
    componente.guardar({ preventDefault() {} } as Event);

    const req = http.expectOne('/api/v1/mesas/OAIPCS-001');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body.titulo).toBe('Mesa Loreto actualizada');
    req.flush({ id: 'm-1', codigo: 'OAIPCS-001', titulo: 'Mesa Loreto actualizada' });
  });
});
