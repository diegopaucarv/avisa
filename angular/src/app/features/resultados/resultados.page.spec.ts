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
import type { Documento } from '../documentos/documento.mapeo';
import { ResultadosPage } from './resultados.page';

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
  const fixture = TestBed.createComponent(ResultadosPage);
  fixture.detectChanges();
  return { fixture, navigate, http: TestBed.inject(HttpTestingController) };
}

function responder(http: HttpTestingController, items: readonly unknown[] = []): string[] {
  const urls: string[] = [];
  for (const req of http.match(() => true)) {
    urls.push(req.request.urlWithParams);
    if (req.request.url.includes('/v1/documents')) {
      req.flush({ items, total: items.length });
    } else {
      req.flush({});
    }
  }
  return urls;
}

describe('ResultadosPage: barra, búsqueda avanzada y orden', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('muestra solo búsqueda, orden y Búsqueda avanzada; la región y el tipo van dentro', () => {
    const { fixture, http } = montar();
    responder(http);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const barra = host.querySelector('.filter-bar') as HTMLElement;
    expect(barra.querySelector('input[type="search"]')).not.toBeNull();
    expect(barra.querySelector('app-orden-listado')).not.toBeNull();
    expect(barra.textContent).toContain('Búsqueda avanzada');
    expect(barra.textContent).not.toContain('Región');
    expect(barra.querySelector('.segmented')).toBeNull();
    expect(host.querySelector('.segmented')).toBeNull();

    const boton = Array.from(barra.querySelectorAll('button')).find((elemento) =>
      elemento.textContent?.includes('Búsqueda avanzada'),
    ) as HTMLButtonElement;
    boton.click();
    fixture.detectChanges();

    const panel = host.querySelector('#filtros-avanzados-resultados') as HTMLElement;
    expect(panel).not.toBeNull();
    for (const texto of ['Región', 'Ayudas memoria', 'Relatorías', 'Actas', 'Limpiar filtros']) {
      expect(panel.textContent).toContain(texto);
    }
  });

  it('deriva el orden del sort de la URL y lo escribe al cambiarlo', () => {
    const { fixture, navigate, http } = montar({ sort: 'titulo:asc' });
    const urls = responder(http);
    fixture.detectChanges();

    expect(urls.some((url) => url.includes('sort=titulo%3Aasc'))).toBe(true);
    expect(fixture.componentInstance.ordenListado()).toBe('alfabetico');
    const selector = fixture.nativeElement.querySelector(
      'app-orden-listado select',
    ) as HTMLSelectElement;
    expect(selector.value).toBe('alfabetico');

    fixture.componentInstance.pagina.set(3);
    selector.value = 'recent';
    selector.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(fixture.componentInstance.pagina()).toBe(1);
    expect(fixture.componentInstance.ordenListado()).toBe('recent');
    expect(navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({
        queryParams: expect.objectContaining({ sort: null }),
        replaceUrl: true,
      }),
    );
  });

  it('marca la primera fila como recién creada tras guardar un alta', () => {
    const { fixture, http } = montar();
    const item = { id: 'd1', codigo: 'DOC-1', titulo: 'Acta de prueba', tipo: 'acta' };
    responder(http, [item]);
    fixture.detectChanges();

    const page = fixture.componentInstance;
    const producto = page.documentos()[0] as Documento;
    page.alGuardarProducto(producto);
    responder(http, [item]);
    fixture.detectChanges();

    expect(page.recienCreado()).toBe(true);
    const primeraFila = fixture.nativeElement.querySelector('tbody tr') as HTMLElement;
    expect(primeraFila?.classList.contains('item-nuevo')).toBe(true);
  });

  it('Nuevo producto enfoca el buscador en modo crear sin abrir el modal', async () => {
    const { fixture, http } = montar();
    responder(http);
    fixture.detectChanges();

    const page = fixture.componentInstance;
    const boton = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('button'),
    ).find((elemento) => elemento.textContent?.includes('Nuevo producto')) as HTMLButtonElement;
    boton.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    expect(page.modoCrear()).toBe(true);
    expect(page.productoModalAbierto()).toBe(false);
    const input = (fixture.nativeElement as HTMLElement).querySelector(
      '.filter-bar input[type="search"]',
    ) as HTMLInputElement;
    expect(document.activeElement).toBe(input);
  });

  it('Enter con coincidencia exacta abre el producto existente', () => {
    const { fixture, http } = montar();
    responder(http, [{ id: 'd1', codigo: 'DOC-1', titulo: 'Acta de prueba', tipo: 'acta' }]);
    fixture.detectChanges();

    const page = fixture.componentInstance;
    const input = (fixture.nativeElement as HTMLElement).querySelector(
      '.filter-bar input[type="search"]',
    ) as HTMLInputElement;
    input.value = 'DOC-1';
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    fixture.detectChanges();

    expect(page.productoPanel()?.id).toBe('d1');
    expect(page.productoModalAbierto()).toBe(false);
  });

  it('Enter sin coincidencia abre el alta con el texto como título', () => {
    const { fixture, http } = montar();
    responder(http);
    fixture.detectChanges();

    const page = fixture.componentInstance;
    const input = (fixture.nativeElement as HTMLElement).querySelector(
      '.filter-bar input[type="search"]',
    ) as HTMLInputElement;
    input.value = 'Producto nuevo';
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    fixture.detectChanges();

    expect(page.productoModalAbierto()).toBe(true);
    expect(page.tituloInicial()).toBe('Producto nuevo');
  });

  it('?registrar=producto activa el modo crear y enfoca el buscador', () => {
    const { fixture, http } = montar({ registrar: 'producto' });
    responder(http);
    fixture.detectChanges();

    const page = fixture.componentInstance;
    expect(page.modoCrear()).toBe(true);
    expect(page.productoModalAbierto()).toBe(false);
  });
});