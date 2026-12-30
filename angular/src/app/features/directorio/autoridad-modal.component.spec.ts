import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { AutoridadModalComponent } from './autoridad-modal.component';
import type { ActorDirectorio } from './directorio.mapeo';

function montar() {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting()],
  });
  const fixture = TestBed.createComponent(AutoridadModalComponent);
  fixture.detectChanges();
  return fixture;
}

const AUTORIDAD: ActorDirectorio = {
  id: 'a-1',
  nombre: 'Ana Pérez',
  abreviatura: null,
  naturaleza: 'Persona',
  tipo: 'Actor público',
  funcion: null,
  posicionamiento: null,
  cargo: 'Directora',
  nivelGobierno: 'Nacional',
  categoria: null,
  email: 'ana@produce.gob.pe',
  region: 'Lima',
  distrito: null,
  organizacionAncla: null,
  validado: true,
  activo: true,
  clasificacion: 1,
  perfil: null,
  localesDelActor: [],
};

describe('AutoridadModalComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('hereda la región y crea la autoridad como Actor público', () => {
    const fixture = montar();
    fixture.componentRef.setInput('regionCaso', 'Lima');
    fixture.detectChanges();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);

    expect(componente.region()).toBe('Lima');

    componente.nombre.set('Ana Pérez');
    componente.cargo.set('Directora');
    componente.guardar({ preventDefault() {} } as Event);

    const req = http.expectOne('/api/v1/actors');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toMatchObject({
      nombre: 'Ana Pérez',
      cargo: 'Directora',
      naturaleza: 'persona',
      tipo: 'Actor público',
      region: 'Lima',
    });
    req.flush({ id: 'a-2', nombre: 'Ana Pérez' });
  });

  it('precarga la ficha y guarda con PATCH en edición', () => {
    const fixture = montar();
    fixture.componentRef.setInput('autoridad', AUTORIDAD);
    fixture.detectChanges();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);

    expect(componente.nombre()).toBe('Ana Pérez');
    expect(componente.cargo()).toBe('Directora');

    componente.cargo.set('Directora general');
    componente.guardar({ preventDefault() {} } as Event);

    const req = http.expectOne('/api/v1/actors/a-1');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body.cargo).toBe('Directora general');
    req.flush({ id: 'a-1', nombre: 'Ana Pérez', cargo: 'Directora general' });
  });
});
