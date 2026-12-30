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
import { CasosPage } from './casos.page';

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
      {
        provide: SesionStore,
        useValue: { roles: signal(['administrador']), usuario: signal(null) },
      },
    ],
  });
  const fixture = TestBed.createComponent(CasosPage);
  fixture.detectChanges();
  return { fixture, navigate };
}

function responderPendientes(http: HttpTestingController): void {
  for (const req of http.match(() => true)) {
    const url = req.request.url;
    if (url.includes('/v1/cases/nudos')) {
      req.flush({});
    } else if (url.includes('/v1/cases')) {
      req.flush({ items: [], total: 0 });
    } else if (url.includes('/v1/catalogs')) {
      req.flush({});
    } else {
      req.flush({});
    }
  }
}

describe('CasosPage: orden y búsqueda avanzada', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('abre por última modificación y muestra el orden en la barra', () => {
    const { fixture } = montar();
    const http = TestBed.inject(HttpTestingController);
    responderPendientes(http);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const barra = host.querySelector('.filter-bar') as HTMLElement;
    expect(barra.querySelector('app-orden-listado')).not.toBeNull();
    expect(barra.querySelector('.chips-espacio')).toBeNull();
    expect(barra.textContent).not.toContain('Espacios de Diálogo');
    expect(fixture.componentInstance.ordenListado()).toBe('recent');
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
    const { fixture } = montar({ riesgo: 'Alto', nivel: 'Alto' });
    const http = TestBed.inject(HttpTestingController);
    responderPendientes(http);

    expect(fixture.componentInstance.filtrosAvanzadosActivos()).toBe(2);
  });
});
