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
import { DocumentosPage } from './documentos.page';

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
  const fixture = TestBed.createComponent(DocumentosPage);
  fixture.detectChanges();
  return { fixture, navigate, http: TestBed.inject(HttpTestingController) };
}

function responder(http: HttpTestingController, items: readonly unknown[] = []): string[] {
  const urls: string[] = [];
  for (const req of http.match(() => true)) {
    const url = req.request.url;
    urls.push(req.request.urlWithParams);
    if (url.includes('/v1/documents/arbol')) {
      req.flush({ items, total: items.length });
    } else if (url.includes('/v1/documents')) {
      req.flush({ items, total: items.length });
    } else {
      req.flush({});
    }
  }
  return urls;
}

describe('DocumentosPage: barra, búsqueda avanzada y orden', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('muestra solo búsqueda, orden y Búsqueda avanzada y conserva Árbol / Tabla', () => {
    const { fixture, http } = montar();
    responder(http);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const barra = host.querySelector('.filter-bar') as HTMLElement;
    expect(barra.querySelector('input[type="search"]')).not.toBeNull();
    expect(barra.querySelector('app-orden-listado')).not.toBeNull();
    const selects = Array.from(barra.children).filter((hijo) =>
      hijo.classList.contains('select-filter'),
    );
    expect(selects.length).toBe(0);
    expect(barra.textContent).toContain('Búsqueda avanzada');
    expect(barra.textContent).not.toContain('Tipo');
    expect(barra.textContent).not.toContain('Estado');
    expect(barra.textContent).not.toContain('Región');
    expect(barra.textContent).not.toContain('Activos');
    expect(barra.textContent).not.toContain('Anulados');

    expect(barra.textContent).toContain('Árbol');
    expect(barra.textContent).toContain('Tabla');
  });

  it('mueve los filtros y el switch Activos / Anulados al panel avanzado', () => {
    const { fixture, http } = montar({ tipo: 'acta' });
    responder(http);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('#filtros-avanzados-documentos')).toBeNull();
    expect(host.textContent).not.toContain('Anulados');

    const boton = Array.from(host.querySelectorAll('button')).find((elemento) =>
      elemento.textContent?.includes('Búsqueda avanzada'),
    ) as HTMLButtonElement;
    expect(boton.textContent).toContain('· 1');
    boton.click();
    fixture.detectChanges();

    const panel = host.querySelector('#filtros-avanzados-documentos') as HTMLElement;
    expect(panel).not.toBeNull();
    for (const texto of [
      'Tipo',
      'Estado',
      'Región',
      'Activos',
      'Anulados',
      'Limpiar filtros',
    ]) {
      expect(panel.textContent).toContain(texto);
    }
  });

  it('lee sort=titulo:asc de la URL y lo escribe al elegir el orden', () => {
    const { fixture, navigate, http } = montar({ sort: 'titulo:asc', pagina: '2' });
    const urls = responder(http);
    fixture.detectChanges();

    expect(urls.some((url) => url.includes('sort=titulo%3Aasc'))).toBe(true);
    expect(fixture.componentInstance.ordenListado()).toBe('alfabetico');

    const selector = fixture.nativeElement.querySelector(
      'app-orden-listado select',
    ) as HTMLSelectElement;
    selector.value = 'recent';
    selector.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({
        queryParams: expect.objectContaining({ sort: null, pagina: null }),
        replaceUrl: true,
      }),
    );
  });

  it('Nuevo documento enfoca el buscador en modo crear sin abrir el panel', async () => {
    const { fixture, http } = montar();
    responder(http);
    fixture.detectChanges();

    const page = fixture.componentInstance;
    const boton = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('button'),
    ).find((elemento) => elemento.textContent?.includes('Nuevo documento')) as HTMLButtonElement;
    boton.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    expect(page.modoCrear()).toBe(true);
    expect(page.altaAbierta()).toBe(false);
    const input = (fixture.nativeElement as HTMLElement).querySelector(
      '.filter-bar input[type="search"]',
    ) as HTMLInputElement;
    expect(document.activeElement).toBe(input);
  });

  it('Enter con coincidencia exacta abre el documento existente', () => {
    const { fixture, http } = montar();
    responder(http, [{ id: 'd1', codigo: 'DOC-1', titulo: 'Acta de prueba' }]);
    fixture.detectChanges();

    const page = fixture.componentInstance;
    const input = (fixture.nativeElement as HTMLElement).querySelector(
      '.filter-bar input[type="search"]',
    ) as HTMLInputElement;
    input.value = 'DOC-1';
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    fixture.detectChanges();

    expect(page.seleccionadaId()).toBe('d1');
    expect(page.altaAbierta()).toBe(false);
  });

  it('Enter sin coincidencia abre el alta con el texto como título', () => {
    const { fixture, http } = montar();
    responder(http);
    fixture.detectChanges();

    const page = fixture.componentInstance;
    const input = (fixture.nativeElement as HTMLElement).querySelector(
      '.filter-bar input[type="search"]',
    ) as HTMLInputElement;
    input.value = 'Documento nuevo';
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    fixture.detectChanges();

    expect(page.altaAbierta()).toBe(true);
    expect(page.tituloInicial()).toBe('Documento nuevo');
  });

  it('?registrar=documento activa el modo crear y enfoca el buscador', () => {
    const { fixture, http } = montar({ registrar: 'documento' });
    responder(http);
    fixture.detectChanges();

    const page = fixture.componentInstance;
    expect(page.modoCrear()).toBe(true);
    expect(page.altaAbierta()).toBe(false);
  });
});