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
import { MesasPage } from './mesas.page';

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
        useValue: {
          roles: signal(['administrador']),
          rolCodigo: signal('administrador'),
          usuario: signal(null),
          estado: signal('autenticado'),
          autenticado: signal(true),
          esRol: (codigo: string) => codigo === 'administrador',
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(MesasPage);
  fixture.detectChanges();
  return { fixture, navigate, http: TestBed.inject(HttpTestingController) };
}

/** Responde el listado de mesas y los indicadores de los gráficos. */
function responder(
  http: HttpTestingController,
  items: readonly unknown[] = [],
): string[] {
  const urls: string[] = [];
  for (const req of http.match(() => true)) {
    urls.push(req.request.urlWithParams);
    if (req.request.url.includes('/v1/mesas/indicadores')) {
      req.flush({});
    } else if (req.request.url.includes('/v1/mesas')) {
      req.flush({ items, total: items.length });
    } else {
      req.flush({});
    }
  }
  return urls;
}

function pulsarEnter(input: HTMLInputElement, texto: string): void {
  input.value = texto;
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
}

describe('MesasPage: barra, búsqueda avanzada y orden', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
  });

  it('deja en la barra solo búsqueda, orden y Búsqueda avanzada', () => {
    const { fixture, http } = montar({ vigencia: 'Vigente' });
    responder(http);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const barra = host.querySelector('.filter-bar') as HTMLElement;
    expect(barra).not.toBeNull();
    expect(barra.querySelector('input[type="search"]')).not.toBeNull();
    expect(barra.querySelector('app-orden-listado')).not.toBeNull();
    const selects = Array.from(barra.children).filter((hijo) =>
      hijo.classList.contains('select-filter'),
    );
    expect(selects.length).toBe(0);
    expect(barra.textContent).toContain('Búsqueda avanzada');
    expect(barra.textContent).not.toContain('Vigencia');
    expect(barra.textContent).not.toContain('Naturaleza');

    expect(host.querySelector('#filtros-avanzados-mesas')).toBeNull();
    expect(host.querySelector('.reality-strip')).toBeNull();
    expect(host.textContent).not.toContain('Limpiar filtros');
  });

  it('mueve indicadores y filtros dentro de la búsqueda avanzada y cuenta los activos', () => {
    const { fixture, http } = montar({ vigencia: 'Vigente' });
    responder(http);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const boton = Array.from(host.querySelectorAll('button')).find((elemento) =>
      elemento.textContent?.includes('Búsqueda avanzada'),
    ) as HTMLButtonElement;
    expect(boton.textContent).toContain('· 1');
    expect(boton.getAttribute('aria-expanded')).toBe('false');

    boton.click();
    fixture.detectChanges();

    expect(boton.getAttribute('aria-expanded')).toBe('true');
    const panel = host.querySelector('#filtros-avanzados-mesas') as HTMLElement;
    expect(panel).not.toBeNull();
    expect(panel.querySelector('.reality-strip')).not.toBeNull();
    for (const texto of ['mesas', 'vigentes', 'por vencer', 'vencidas', 'Vigencia', 'Naturaleza']) {
      expect(panel.textContent).toContain(texto);
    }
    expect(panel.textContent).toContain('Limpiar filtros');
  });

  it('ordena por última modificación por defecto y pide mesa:asc al elegir alfabético', () => {
    const { fixture, navigate, http } = montar({ pagina: '2' });
    const urls = responder(http);
    fixture.detectChanges();

    const listado = urls.find((url) => url.includes('/v1/mesas') && !url.includes('indicadores'));
    expect(listado).toBeDefined();
    expect(listado).not.toContain('sort=');
    expect(fixture.componentInstance.ordenListado()).toBe('recent');

    const selector = fixture.nativeElement.querySelector(
      'app-orden-listado select',
    ) as HTMLSelectElement;
    selector.value = 'alfabetico';
    selector.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({
        queryParams: expect.objectContaining({ sort: 'mesa:asc', pagina: null }),
        replaceUrl: true,
      }),
    );
  });

  it('lee sort=mesa:asc de la URL y lo envía a la API', () => {
    const { fixture, http } = montar({ sort: 'mesa:asc' });
    const urls = responder(http);
    fixture.detectChanges();

    const listado = urls.find((url) => url.includes('/v1/mesas') && !url.includes('indicadores'));
    expect(listado).toContain('sort=mesa%3Aasc');
    expect(fixture.componentInstance.ordenListado()).toBe('alfabetico');
    const selector = fixture.nativeElement.querySelector(
      'app-orden-listado select',
    ) as HTMLSelectElement;
    expect(selector.value).toBe('alfabetico');
  });
});

describe('MesasPage: buscar o crear', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
  });

  it('el botón Nueva mesa enfoca el buscador en modo crear sin abrir el modal', async () => {
    const { fixture, http } = montar();
    responder(http);
    fixture.detectChanges();

    const input = fixture.nativeElement.querySelector('input[type="search"]') as HTMLInputElement;
    const focus = vi.spyOn(input, 'focus');
    fixture.componentInstance.activarBuscarOCrear();
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    expect(fixture.componentInstance.modoCrear()).toBe(true);
    expect(fixture.componentInstance.mesaModalAbierta()).toBe(false);
    expect(focus).toHaveBeenCalled();
    expect(input.closest('label')?.classList.contains('search-field--crear')).toBe(true);
    expect(fixture.nativeElement.querySelector('.modo-crear-hint')).not.toBeNull();
  });

  it('Enter con coincidencia exacta abre la mesa existente', () => {
    const { fixture, http } = montar();
    responder(http, [{ id: 'm1', codigo: 'MESA-1', titulo: 'Mesa uno' }]);
    fixture.detectChanges();

    const input = fixture.nativeElement.querySelector('input[type="search"]') as HTMLInputElement;
    pulsarEnter(input, 'MESA-1');
    fixture.detectChanges();

    expect(fixture.componentInstance.seleccionada()).toBe('MESA-1');
    expect(fixture.componentInstance.mesaModalAbierta()).toBe(false);
  });

  it('Enter sin coincidencia abre el alta con el texto como título', () => {
    const { fixture, http } = montar();
    responder(http);
    fixture.detectChanges();

    const input = fixture.nativeElement.querySelector('input[type="search"]') as HTMLInputElement;
    pulsarEnter(input, 'Mesa nueva');
    fixture.detectChanges();

    expect(fixture.componentInstance.mesaModalAbierta()).toBe(true);
    expect(fixture.componentInstance.tituloInicial()).toBe('Mesa nueva');
  });

  it('?registrar=mesa activa el buscador en modo crear y limpia el parámetro', () => {
    const { fixture, navigate, http } = montar({ registrar: 'mesa' });
    responder(http);
    fixture.detectChanges();

    expect(fixture.componentInstance.modoCrear()).toBe(true);
    expect(fixture.componentInstance.mesaModalAbierta()).toBe(false);
    expect(navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({ queryParams: expect.objectContaining({ registrar: null }) }),
    );
  });
});