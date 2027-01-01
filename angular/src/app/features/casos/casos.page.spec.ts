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

function responderPendientes(http: HttpTestingController, casos: unknown[] = []): void {
  for (const req of http.match(() => true)) {
    const url = req.request.url;
    if (url.includes('/v1/cases/nudos')) {
      req.flush({});
    } else if (url.includes('/v1/cases')) {
      req.flush({ items: casos, total: casos.length });
    } else if (url.includes('/v1/catalogs')) {
      req.flush({});
    } else {
      req.flush({});
    }
  }
}

function pulsarEnter(input: HTMLInputElement, texto: string): void {
  input.value = texto;
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
}

describe('CasosPage: orden y búsqueda avanzada', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
  });

  it('abre por fecha del caso y muestra el orden en la barra', () => {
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

describe('CasosPage: buscar o crear', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
  });

  it('el botón Nuevo enfoca el buscador en modo crear sin abrir el panel', async () => {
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
    expect(fixture.componentInstance.panelAbierto()).toBe(false);
    expect(focus).toHaveBeenCalled();
    expect(input.closest('label')?.classList.contains('search-field--crear')).toBe(true);
    expect(fixture.nativeElement.querySelector('.modo-crear-hint')).not.toBeNull();
  });

  it('Enter con coincidencia exacta abre el caso existente', () => {
    const { fixture } = montar();
    const http = TestBed.inject(HttpTestingController);
    responderPendientes(http, [{ id: 'c1', codigo: 'CAS-1', titulo: 'Caso uno' }]);
    fixture.detectChanges();

    const input = fixture.nativeElement.querySelector('input[type="search"]') as HTMLInputElement;
    pulsarEnter(input, 'CAS-1');
    fixture.detectChanges();

    expect(fixture.componentInstance.casoPrevio()?.codigo).toBe('CAS-1');
    expect(fixture.componentInstance.panelAbierto()).toBe(false);
  });

  it('Enter sin coincidencia abre el alta con el texto como título', () => {
    const { fixture } = montar();
    const http = TestBed.inject(HttpTestingController);
    responderPendientes(http);
    fixture.detectChanges();

    const input = fixture.nativeElement.querySelector('input[type="search"]') as HTMLInputElement;
    pulsarEnter(input, 'Caso nuevo');
    fixture.detectChanges();

    expect(fixture.componentInstance.panelAbierto()).toBe(true);
    expect(fixture.componentInstance.tituloInicial()).toBe('Caso nuevo');
  });

  it('aplica los vínculos elegidos tras crear el caso', () => {
    const { fixture, navigate } = montar();
    const http = TestBed.inject(HttpTestingController);
    responderPendientes(http);
    fixture.detectChanges();

    fixture.componentInstance.registrarCaso({
      titulo: 'Caso con vínculos',
      regiones: ['Piura'],
      vinculos: { mesaCodigo: 'MESA-1', reunionId: 'reu-1', compromisoId: 'comp-1' },
    });

    const reqDup = http.expectOne((req) => req.url.includes('/v1/cases/duplicados'));
    reqDup.flush({ candidatos: [] });

    const reqPost = http.expectOne(
      (req) => req.method === 'POST' && req.url.endsWith('/v1/cases'),
    );
    reqPost.flush({ caso: { codigo: 'CAS-1' } });

    const reqMesa = http.expectOne(
      (req) => req.method === 'PATCH' && req.url === '/api/v1/mesas/MESA-1',
    );
    expect(reqMesa.request.body).toEqual({ casoCodigo: 'CAS-1' });
    reqMesa.flush({});

    const reqReunion = http.expectOne(
      (req) => req.method === 'PATCH' && req.url === '/api/v1/reuniones/reu-1',
    );
    expect(reqReunion.request.body).toEqual({ casoCodigo: 'CAS-1' });
    reqReunion.flush({});

    const reqCompromiso = http.expectOne(
      (req) => req.method === 'PATCH' && req.url === '/api/v1/commitments/comp-1',
    );
    expect(reqCompromiso.request.body).toEqual({ casoCode: 'CAS-1' });
    reqCompromiso.flush({});

    expect(navigate).toHaveBeenCalledWith(['/casos', 'CAS-1']);
  });

  it('informa el fallo de un vínculo sin deshacer el alta del caso', () => {
    const { fixture, navigate } = montar();
    const http = TestBed.inject(HttpTestingController);
    responderPendientes(http);
    fixture.detectChanges();

    fixture.componentInstance.registrarCaso({
      titulo: 'Caso con vínculo fallido',
      regiones: ['Piura'],
      vinculos: { compromisoId: 'comp-1' },
    });

    http.expectOne((req) => req.url.includes('/v1/cases/duplicados')).flush({ candidatos: [] });
    http
      .expectOne((req) => req.method === 'POST' && req.url.endsWith('/v1/cases'))
      .flush({ caso: { codigo: 'CAS-2' } });

    const reqCompromiso = http.expectOne(
      (req) => req.method === 'PATCH' && req.url === '/api/v1/commitments/comp-1',
    );
    reqCompromiso.flush(
      { detail: 'El compromiso no admite el vínculo.', code: 'VINCULO_INVALIDO' },
      { status: 422, statusText: 'Unprocessable Entity' },
    );

    expect(fixture.componentInstance.aviso()).toContain('Caso CAS-2 registrado');
    expect(fixture.componentInstance.aviso()).toContain('El compromiso no admite el vínculo.');
    expect(navigate).not.toHaveBeenCalled();
    responderPendientes(http);
  });

  it('?registrar=caso activa el buscador en modo crear y limpia el parámetro', () => {
    const { fixture, navigate } = montar({ registrar: 'caso' });
    const http = TestBed.inject(HttpTestingController);
    responderPendientes(http);
    fixture.detectChanges();

    expect(fixture.componentInstance.modoCrear()).toBe(true);
    expect(fixture.componentInstance.panelAbierto()).toBe(false);
    expect(navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({ queryParams: expect.objectContaining({ registrar: null }) }),
    );
  });
});
