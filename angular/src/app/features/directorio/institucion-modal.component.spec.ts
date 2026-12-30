import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { InstitucionModalComponent } from './institucion-modal.component';

function montar() {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting()],
  });
  const fixture = TestBed.createComponent(InstitucionModalComponent);
  fixture.detectChanges();
  return fixture;
}

describe('InstitucionModalComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('crea una institución con siglas y nombre', () => {
    const fixture = montar();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);

    componente.siglas.set('PRODUCE');
    componente.nombre.set('Ministerio de la Producción');
    componente.guardar({ preventDefault() {} } as Event);

    const req = http.expectOne('/api/v1/instituciones');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toMatchObject({
      siglas: 'PRODUCE',
      nombre: 'Ministerio de la Producción',
      tipo: 'entidad',
    });
    req.flush({ id: 'i-1' });
  });

  it('precarga la ficha y guarda con PATCH en edición', () => {
    const fixture = montar();
    fixture.componentRef.setInput('institucion', {
      id: 'i-1',
      clave: 'PRODUCE',
      siglas: 'PRODUCE',
      nombre: 'Ministerio de la Producción',
      tipo: 'entidad',
      padreId: null,
      estado: 'Activo',
    });
    fixture.detectChanges();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);

    expect(componente.siglas()).toBe('PRODUCE');
    expect(componente.nombre()).toBe('Ministerio de la Producción');

    componente.nombre.set('Ministerio de la Producción actualizado');
    componente.guardar({ preventDefault() {} } as Event);

    const req = http.expectOne('/api/v1/instituciones/i-1');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body.nombre).toBe('Ministerio de la Producción actualizado');
    req.flush({ id: 'i-1' });
  });
});
