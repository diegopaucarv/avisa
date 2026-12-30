import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, describe, expect, it } from 'vitest';

import { SesionStore } from '../../core/auth/sesion.store';
import { ActorPanelComponent } from './actor-panel.component';
import { aActorDirectorio } from './directorio.mapeo';

const ACTOR = aActorDirectorio({
  id: 'actor-1',
  nombre: 'Ana Pérez',
  clasificacion: 1,
  activo: true,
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

  const fixture = TestBed.createComponent(ActorPanelComponent);
  fixture.componentRef.setInput('actor', ACTOR);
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

describe('ActorPanelComponent: procesar lista', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('abre el modal ETL con el punto actor', async () => {
    const fixture = montar();
    const http = TestBed.inject(HttpTestingController);
    await flushPendientes(http);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const boton = Array.from(host.querySelectorAll('button')).find((item) =>
      item.textContent?.includes('Procesar lista'),
    ) as HTMLButtonElement | undefined;
    expect(boton).toBeTruthy();

    boton?.click();
    fixture.detectChanges();

    expect(fixture.componentInstance.procesarPunto()).toBe('actor');
    expect(host.querySelector('app-etl-procesar-modal')).not.toBeNull();

    const resumen = http.expectOne((req) => req.url.includes('/v1/etl/resumen'));
    resumen.flush({});
    fixture.detectChanges();

    expect(host.textContent).toContain('No hay motor conectado');
  });

  it('oculta la acción cuando el rol no puede editar el actor', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: SesionStore,
          useValue: {
            roles: signal(['consulta_lectura']),
            rolCodigo: signal('consulta_lectura'),
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(ActorPanelComponent);
    fixture.componentRef.setInput('actor', ACTOR);
    fixture.detectChanges();

    const http = TestBed.inject(HttpTestingController);
    await flushPendientes(http);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).not.toContain('Procesar lista');
  });
});
