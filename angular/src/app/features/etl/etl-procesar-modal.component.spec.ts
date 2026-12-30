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
import { EtlProcesarModalComponent } from './etl-procesar-modal.component';

const RESUMEN = {
  generadoEn: '2026-12-30T15:00:00.000Z',
  esquemas: [
    {
      esquema: 'core',
      totalTablas: 1,
      totalFilas: 5,
      tablas: [{ tabla: 'caso_cronologia', filas: 5 }],
    },
  ],
  tablasOmitidas: 0,
  migraciones: { aplicadas: 0, primera: null, ultima: null, ultimaClave: null },
  catalogos: { tiposDocumento: [], formatos: [], puntosIngesta: [] },
  fuentesIntegracion: [],
};

function montar(abierto: boolean) {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideRouter([]),
      { provide: SesionStore, useValue: { roles: signal(['administrador']) } },
    ],
  });

  const fixture = TestBed.createComponent(EtlProcesarModalComponent);
  fixture.componentRef.setInput('punto', 'cronologia');
  fixture.componentRef.setInput('abierto', abierto);
  fixture.detectChanges();

  return { fixture, http: TestBed.inject(HttpTestingController) };
}

describe('EtlProcesarModalComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('no consulta ni pinta nada mientras está cerrado', () => {
    const { fixture, http } = montar(false);
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('app-modal-panel')).toBeNull();
    expect(http.match(() => true)).toHaveLength(0);
  });

  it('abre el drawer con el formulario, la propuesta y el destino con conteos', () => {
    const { fixture, http } = montar(true);
    const host = fixture.nativeElement as HTMLElement;

    const peticion = http.expectOne((req) => req.url.includes('/v1/etl/resumen'));
    peticion.flush(RESUMEN);
    fixture.detectChanges();

    expect(host.querySelector('app-modal-panel')).not.toBeNull();
    expect(host.textContent).toContain('Narración cronológica');
    expect(host.textContent).toContain('No hay motor conectado');
    expect(host.textContent).toContain('1 · Entrada');
    expect(host.textContent).toContain('2 · Propuesta');
    expect(host.textContent).toContain('3 · Destino');
    expect(host.textContent).toContain('core.caso_cronologia');
    expect(host.textContent).toContain('5 filas');
  });

  it('emite cerrar desde el pie del modal', () => {
    const { fixture, http } = montar(true);
    const host = fixture.nativeElement as HTMLElement;

    http.expectOne((req) => req.url.includes('/v1/etl/resumen')).flush(RESUMEN);
    fixture.detectChanges();

    let cerrado = false;
    fixture.componentInstance.cerrar.subscribe(() => {
      cerrado = true;
    });

    const boton = Array.from(host.querySelectorAll('button')).find(
      (item) => item.textContent?.trim() === 'Cerrar',
    );
    expect(boton).toBeTruthy();
    boton?.click();

    expect(cerrado).toBe(true);
  });
});
