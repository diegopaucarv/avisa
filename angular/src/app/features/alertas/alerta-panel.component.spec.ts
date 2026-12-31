import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, describe, expect, it } from 'vitest';

import { SesionStore } from '../../core/auth/sesion.store';
import { AlertaPanelComponent } from './alerta-panel.component';
import { aAlerta } from './alerta.mapeo';

const ALERTA = aAlerta({
  id: 'al-1',
  codigo: 'AL-001',
  titulo: 'Alerta de prueba',
  casoCode: 'CASO-001',
  casoTitulo: 'Caso de prueba',
  casoResumen: 'Resumen del caso vinculado',
  riesgo: 'Medio',
  estado: 'Atendida',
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

  const fixture = TestBed.createComponent(AlertaPanelComponent);
  fixture.componentRef.setInput('alerta', ALERTA);
  fixture.componentRef.setInput('puedeModificar', true);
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

describe('AlertaPanelComponent: procesar reporte', () => {
  afterEach(() => TestBed.resetTestingModule());


  it('prellena el alta con el borrador inicial de una propuesta', async () => {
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
    const fixture = TestBed.createComponent(AlertaPanelComponent);
    fixture.componentRef.setInput('alerta', null);
    fixture.componentRef.setInput('puedeModificar', true);
    fixture.detectChanges();
    // El borrador llega después de montar el panel (cuando responde la API).
    fixture.componentRef.setInput('borradorInicial', {
      titulo: 'Título de prueba',
      riesgo: 'Alto',
      alcance: 'Región',
      situacionActual: 'Situación de prueba',
      hechosRecientes: 'Hecho de prueba',
      descripcionRiesgo: 'Riesgo de prueba',
      actoresClave: ['Actor de prueba'],
      demandasInmediatas: ['Demanda de prueba'],
      accionesSugeridas: ['Acción de prueba'],
    });
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    await flushPendientes(http);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector<HTMLInputElement>('#alta-titulo')?.value).toBe('Título de prueba');
    expect(host.querySelector<HTMLTextAreaElement>('#alta-situacion')?.value).toBe(
      'Situación de prueba',
    );
    const valores = (selector: string): string[] =>
      Array.from(host.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(selector)).map(
        (campo) => campo.value,
      );
    expect(valores('textarea[aria-label="Hecho reciente"]')).toContain('Hecho de prueba');
    expect(valores('input[aria-label="Actor clave"]')).toContain('Actor de prueba');
    expect(valores('textarea[aria-label="Demanda"]')).toContain('Demanda de prueba');
    expect(valores('textarea[aria-label="Descripción del riesgo"]')).toContain('Riesgo de prueba');
    expect(valores('textarea[aria-label="Acción sugerida"]')).toContain('Acción de prueba');
  });

});
