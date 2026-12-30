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

function responderPendientes(http: HttpTestingController): void {
  for (const req of http.match(() => true)) {
    if (req.request.url.includes('/v1/alerts')) {
      req.flush({ items: [], total: 0 });
    } else {
      req.flush({});
    }
  }
}

describe('AlertasPage: orden y búsqueda avanzada', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('abre por última modificación y deja solo búsqueda, orden y búsqueda avanzada en la barra', () => {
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
    expect(fixture.componentInstance.ordenes[0]?.etiqueta).toBe('Última modificación');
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
