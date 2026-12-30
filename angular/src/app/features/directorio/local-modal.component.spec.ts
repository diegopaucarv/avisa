import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { LocalModalComponent } from './local-modal.component';
import type { LocalDirectorio } from './local.mapeo';

function montar() {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting()],
  });
  const fixture = TestBed.createComponent(LocalModalComponent);
  fixture.detectChanges();
  return fixture;
}

const LOCAL: LocalDirectorio = {
  id: 'l-1',
  codigo: 'LOC-001',
  nombre: 'Local comunal',
  distritoId: 1,
  distrito: 'Castilla',
  provincia: 'Arequipa',
  region: 'Arequipa',
  direccion: 'Av. Principal 123',
  ubicacionRef: null,
  latitud: null,
  longitud: null,
  aforo: 50,
  ingresos: 'Puerta principal',
  tieneProyector: true,
  tieneEquiposComputo: false,
  tieneAudioMicro: null,
  responsables: [],
  responsable: null,
  correo: null,
  telefono: null,
  contactoNombre: null,
  contactoCelular: null,
  contactoEmail: null,
  recomendacion: null,
  fotoUrl: null,
  disponible: true,
};

describe('LocalModalComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('hereda la región del contexto y crea el local', () => {
    const fixture = montar();
    fixture.componentRef.setInput('regionCaso', 'Arequipa');
    fixture.detectChanges();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);

    expect(componente.region()).toBe('Arequipa');

    componente.nombre.set('Local nuevo');
    componente.guardar({ preventDefault() {} } as Event);

    const req = http.expectOne('/api/v1/locales');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toMatchObject({
      nombre: 'Local nuevo',
      region: 'Arequipa',
    });
    req.flush({ id: 'l-2', nombre: 'Local nuevo', region: 'Arequipa' });
  });

  it('precarga la ficha y guarda con PATCH en edición', () => {
    const fixture = montar();
    fixture.componentRef.setInput('local', LOCAL);
    fixture.detectChanges();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);

    expect(componente.nombre()).toBe('Local comunal');
    expect(componente.aforo()).toBe('50');
    expect(componente.tieneProyector()).toBe(true);

    componente.nombre.set('Local comunal actualizado');
    componente.guardar({ preventDefault() {} } as Event);

    const req = http.expectOne('/api/v1/locales/l-1');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body.nombre).toBe('Local comunal actualizado');
    req.flush({ id: 'l-1', nombre: 'Local comunal actualizado' });
  });
});
