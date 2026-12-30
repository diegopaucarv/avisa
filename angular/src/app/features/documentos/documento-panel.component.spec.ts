import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, describe, expect, it } from 'vitest';

import { SesionStore } from '../../core/auth/sesion.store';
import { DocumentoPanelComponent } from './documento-panel.component';
import { aDocumento } from './documento.mapeo';

const DOCUMENTO = aDocumento({
  id: 'doc-1',
  codigo: 'DOC-001',
  titulo: 'Informe de prueba',
  casoCode: 'CASO-001',
  clasificacion: 1,
});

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

  const fixture = TestBed.createComponent(DocumentoPanelComponent);
  fixture.componentRef.setInput('documento', DOCUMENTO);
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

describe('DocumentoPanelComponent: procesar documento', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('abre el modal ETL con el punto documento', async () => {
    const fixture = montar();
    const http = TestBed.inject(HttpTestingController);
    await flushPendientes(http);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const boton = Array.from(host.querySelectorAll('button')).find((item) =>
      item.textContent?.includes('Procesar documento'),
    ) as HTMLButtonElement | undefined;
    expect(boton).toBeTruthy();

    boton?.click();
    fixture.detectChanges();

    expect(fixture.componentInstance.procesarPunto()).toBe('documento');
    expect(host.querySelector('app-etl-procesar-modal')).not.toBeNull();

    const resumen = http.expectOne((req) => req.url.includes('/v1/etl/resumen'));
    resumen.flush({});
    fixture.detectChanges();

    expect(host.textContent).toContain('No hay motor conectado');
  });

  it('ofrece Trocear con el punto fragmento', async () => {
    const fixture = montar();
    const http = TestBed.inject(HttpTestingController);
    await flushPendientes(http);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const boton = Array.from(host.querySelectorAll('button')).find((item) =>
      item.textContent?.includes('Trocear'),
    ) as HTMLButtonElement | undefined;
    expect(boton).toBeTruthy();

    boton?.click();
    fixture.detectChanges();

    expect(fixture.componentInstance.procesarPunto()).toBe('fragmento');
    expect(host.querySelector('app-etl-procesar-modal')).not.toBeNull();

    const resumen = http.expectOne((req) => req.url.includes('/v1/etl/resumen'));
    resumen.flush({});
    fixture.detectChanges();
  });
});
