import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { afterEach, describe, expect, it } from 'vitest';

import { SesionStore } from '../../core/auth/sesion.store';
import { EtlProcesarModalComponent } from '../etl/etl-procesar-modal.component';
import { aReunionResumen } from '../resultados/resultados.mapeo';
import { ReunionModalComponent } from './reunion-modal.component';

const REUNION = aReunionResumen({
  id: 'reu-1',
  codigo: 'REU-001',
  titulo: 'Reunión de prueba',
  fecha: '2026-12-30',
  casoCodigo: 'CASO-001',
  casoNombre: 'Caso de prueba',
})!;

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
        },
      },
    ],
  });

  const fixture = TestBed.createComponent(ReunionModalComponent);
  fixture.componentRef.setInput('reunion', REUNION);
  fixture.detectChanges();
  return fixture;
}

async function flushPendientes(http: HttpTestingController): Promise<void> {
  for (let vuelta = 0; vuelta < 6; vuelta += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    const peticiones = http.match(() => true);
    if (peticiones.length === 0) continue;
    for (const req of peticiones) req.flush({});
  }
}

describe('ReunionModalComponent: procesar acta', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('abre el modal ETL con el punto acta y el contexto de la reunión', async () => {
    const fixture = montar();
    const http = TestBed.inject(HttpTestingController);
    await flushPendientes(http);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const boton = Array.from(host.querySelectorAll('button')).find((item) =>
      item.textContent?.includes('Procesar acta'),
    ) as HTMLButtonElement | undefined;
    expect(boton).toBeTruthy();

    boton?.click();
    fixture.detectChanges();

    expect(fixture.componentInstance.procesarPunto()).toBe('acta');
    const modal = fixture.debugElement.query(By.directive(EtlProcesarModalComponent));
    expect(modal).not.toBeNull();
    expect(modal.componentInstance.punto()).toBe('acta');
    expect(modal.componentInstance.contexto()).toEqual({
      reunion: 'REU-001',
      caso: 'CASO-001',
    });

    const resumen = http.expectOne((req) => req.url.includes('/v1/etl/resumen'));
    resumen.flush({});
    fixture.detectChanges();

    expect(host.textContent).toContain('No hay motor conectado');
  });
});
