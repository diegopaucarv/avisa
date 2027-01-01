import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SesionStore } from '../../core/auth/sesion.store';
import { AlertasPage } from './alertas.page';

function montar(params: Record<string, string> = {}) {
  const paramMap = convertToParamMap(params);
  const navigate = vi.fn();
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      {
        provide: ActivatedRoute,
        useValue: {
          queryParamMap: of(paramMap),
          snapshot: { queryParamMap: paramMap },
        },
      },
      { provide: Router, useValue: { navigate } },
      { provide: SesionStore, useValue: { roles: signal(['administrador']) } },
    ],
  });
  const fixture = TestBed.createComponent(AlertasPage);
  fixture.detectChanges();
  return { fixture, navigate };
}

function responderPendientes(http: HttpTestingController, alertas: unknown[] = []): void {
  for (const req of http.match(() => true)) {
    if (req.request.url.includes('/v1/alerts')) {
      req.flush({ items: alertas, total: alertas.length });
    } else {
      req.flush({});
    }
  }
}

function pulsarEnter(input: HTMLInputElement, texto: string): void {
  input.value = texto;
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
}

describe('AlertasPage: orden y búsqueda avanzada', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
  });

  it('abre por fecha de la alerta y deja solo búsqueda, orden y búsqueda avanzada en la barra', () => {
    const { fixture } = montar();
    const http = TestBed.inject(HttpTestingController);
    responderPendientes(http);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const barra = host.querySelector('.filter-bar') as HTMLElement;
    expect(barra.querySelector('app-orden-listado')).not.toBeNull();
    expect(barra.querySelector('.panel-avanzado')).toBeNull();
    expect(barra.textContent).not.toContain('Riesgo de escalamiento');
    expect(fixture.componentInstance.ordenListado()).toBe('recent');
    expect(fixture.componentInstance.ordenes[0]?.etiqueta).toBe('Más recientes');
    expect(fixture.componentInstance.filtrosAvanzadosActivos()).toBe(0);
  });

  it('envía sort=titulo:asc al elegir alfabético y limpia el orden heredado', () => {
    const { fixture, navigate } = montar();
    const http = TestBed.inject(HttpTestingController);
    responderPendientes(http);

    fixture.componentInstance.cambiarOrdenListado('alfabetico');

    expect(navigate).toHaveBeenCalled();
    const [, opciones] = navigate.mock.calls.at(-1) as [unknown, { queryParams: Record<string, unknown> }];
    expect(opciones.queryParams['sort']).toBe('titulo:asc');
    expect(opciones.queryParams['orden']).toBeNull();
    expect(opciones.queryParams['pagina']).toBeNull();
  });

  it('cuenta los filtros avanzados activos', () => {
    const { fixture } = montar({ riesgo: 'Alto', estado: 'Atendida' });
    const http = TestBed.inject(HttpTestingController);
    responderPendientes(http);

    expect(fixture.componentInstance.filtrosAvanzadosActivos()).toBe(2);
  });
});

describe('AlertasPage: buscar o crear', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
  });

  it('el botón Nueva alerta enfoca el buscador en modo crear sin abrir el panel', async () => {
    const { fixture } = montar();
    const http = TestBed.inject(HttpTestingController);
    responderPendientes(http);
    fixture.detectChanges();

    const input = fixture.nativeElement.querySelector('input[type="search"]') as HTMLInputElement;
    const focus = vi.spyOn(input, 'focus');
    fixture.componentInstance.activarBuscarOCrear();
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    expect(fixture.componentInstance.modoCrear()).toBe(true);
    expect(fixture.componentInstance.altaAbierta()).toBe(false);
    expect(focus).toHaveBeenCalled();
    expect(input.closest('label')?.classList.contains('search-field--crear')).toBe(true);
    expect(fixture.nativeElement.querySelector('.modo-crear-hint')).not.toBeNull();
  });

  it('Enter con coincidencia exacta abre la alerta existente', () => {
    const { fixture } = montar();
    const http = TestBed.inject(HttpTestingController);
    responderPendientes(http, [{ id: 'a1', codigo: 'AL-1', titulo: 'Alerta uno' }]);
    fixture.detectChanges();

    const input = fixture.nativeElement.querySelector('input[type="search"]') as HTMLInputElement;
    pulsarEnter(input, 'AL-1');
    fixture.detectChanges();

    expect(fixture.componentInstance.alertaAbierta()?.codigo).toBe('AL-1');
    expect(fixture.componentInstance.altaAbierta()).toBe(false);
  });

  it('Enter sin coincidencia abre el alta con el texto como título', () => {
    const { fixture } = montar();
    const http = TestBed.inject(HttpTestingController);
    responderPendientes(http);
    fixture.detectChanges();

    const input = fixture.nativeElement.querySelector('input[type="search"]') as HTMLInputElement;
    pulsarEnter(input, 'Alerta nueva');
    fixture.detectChanges();

    expect(fixture.componentInstance.altaAbierta()).toBe(true);
    expect(fixture.componentInstance.borradorAlta()?.titulo).toBe('Alerta nueva');
  });

  it('?registrar=alerta activa el buscador en modo crear y limpia el parámetro', () => {
    const { fixture, navigate } = montar({ registrar: 'alerta' });
    const http = TestBed.inject(HttpTestingController);
    responderPendientes(http);
    fixture.detectChanges();

    expect(fixture.componentInstance.modoCrear()).toBe(true);
    expect(fixture.componentInstance.altaAbierta()).toBe(false);
    expect(navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({ queryParams: expect.objectContaining({ registrar: null }) }),
    );
  });
});
