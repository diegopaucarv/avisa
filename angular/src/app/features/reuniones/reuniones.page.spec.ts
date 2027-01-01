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
import { ReunionesPage } from './reuniones.page';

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
  const fixture = TestBed.createComponent(ReunionesPage);
  fixture.detectChanges();
  return { fixture, navigate, http: TestBed.inject(HttpTestingController) };
}

/** Responde el listado de reuniones y el de eventos. */
function responder(http: HttpTestingController, reuniones: unknown[] = []): string[] {
  const urls: string[] = [];
  for (const req of http.match(() => true)) {
    urls.push(req.request.urlWithParams);
    if (req.request.url.includes('/v1/resultados/reuniones')) {
      req.flush({ items: reuniones, total: reuniones.length });
    } else if (req.request.url.includes('/v1/eventos')) {
      req.flush({ items: [], total: 0 });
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

describe('ReunionesPage: vista, barra, búsqueda avanzada y orden', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
  });

  it('no muestra el interruptor Eventos / Espacios de diálogo y abre reuniones por defecto', () => {
    const { fixture, http } = montar();
    const urls = responder(http);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.segmented')).toBeNull();
    expect(
      Array.from(host.querySelectorAll('button')).some((boton) =>
        boton.textContent?.trim() === 'Eventos',
      ),
    ).toBe(false);
    expect(fixture.componentInstance.vista()).toBe('reuniones');
    expect(
      urls.some((url) => url.includes('/v1/resultados/reuniones')),
    ).toBe(true);
  });

  it('muestra eventos cuando llega ?vista=eventos', () => {
    const { fixture, http } = montar({ vista: 'eventos' });
    responder(http);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(fixture.componentInstance.vista()).toBe('eventos');
    expect(host.querySelector('.segmented')).toBeNull();
    expect(host.textContent).toContain('Eventos');
    expect(host.querySelector('#filtros-avanzados-reuniones')).toBeNull();
  });

  it('deja en la barra solo búsqueda, orden y Búsqueda avanzada con la región dentro del panel', () => {
    const { fixture, http } = montar({ region: 'Piura' });
    responder(http);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const barra = host.querySelector('.filter-bar') as HTMLElement;
    expect(barra.querySelector('input[type="search"]')).not.toBeNull();
    expect(barra.querySelector('app-orden-listado')).not.toBeNull();
    expect(barra.querySelector('select[aria-label="Ordenar por"]')).not.toBeNull();
    expect(barra.querySelector('select[aria-label="Filtrar reuniones por región"]')).toBeNull();
    expect(barra.textContent).toContain('Búsqueda avanzada');
    expect(barra.textContent).not.toContain('Región');
    expect(host.querySelector('#filtros-avanzados-reuniones')).toBeNull();

    const boton = Array.from(barra.querySelectorAll('button')).find((elemento) =>
      elemento.textContent?.includes('Búsqueda avanzada'),
    ) as HTMLButtonElement;
    boton.click();
    fixture.detectChanges();

    const panel = host.querySelector('#filtros-avanzados-reuniones') as HTMLElement;
    expect(panel).not.toBeNull();
    expect(panel.textContent).toContain('Región');
  });

  it('ordena por última modificación por defecto y escribe sort=titulo:asc en la URL', () => {
    const { fixture, navigate, http } = montar({ pagina: '3' });
    const urls = responder(http);
    fixture.detectChanges();

    const listado = urls.find((url) => url.includes('/v1/resultados/reuniones'));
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
        queryParams: expect.objectContaining({ sort: 'titulo:asc' }),
        replaceUrl: true,
      }),
    );
  });

  it('lee sort=titulo:asc de la URL y lo envía a la API', () => {
    const { fixture, http } = montar({ sort: 'titulo:asc' });
    const urls = responder(http);
    fixture.detectChanges();

    const listado = urls.find((url) => url.includes('/v1/resultados/reuniones'));
    expect(listado).toContain('sort=titulo%3Aasc');
    expect(fixture.componentInstance.ordenListado()).toBe('alfabetico');
  });
});

describe('ReunionesPage: buscar o crear', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
  });

  it('el botón Nueva reunión enfoca el buscador en modo crear sin abrir el modal', async () => {
    const { fixture, http } = montar();
    responder(http);
    fixture.detectChanges();

    const input = fixture.nativeElement.querySelector('input[type="search"]') as HTMLInputElement;
    const focus = vi.spyOn(input, 'focus');
    fixture.componentInstance.activarBuscarOCrear();
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    expect(fixture.componentInstance.modoCrear()).toBe(true);
    expect(fixture.componentInstance.modalReunionAbierto()).toBe(false);
    expect(focus).toHaveBeenCalled();
    expect(input.closest('label')?.classList.contains('search-field--crear')).toBe(true);
    expect(fixture.nativeElement.querySelector('.modo-crear-hint')).not.toBeNull();
  });

  it('Enter con coincidencia exacta abre la reunión existente', () => {
    const { fixture, http } = montar();
    responder(http, [{ id: 'r1', codigo: 'REU-1', titulo: 'Reunión uno' }]);
    fixture.detectChanges();

    const input = fixture.nativeElement.querySelector('input[type="search"]') as HTMLInputElement;
    pulsarEnter(input, 'REU-1');
    fixture.detectChanges();

    expect(fixture.componentInstance.modalReunionAbierto()).toBe(true);
    expect(fixture.componentInstance.reunionSeleccionada()?.codigo).toBe('REU-1');
  });

  it('Enter sin coincidencia abre el alta con el texto como título', () => {
    const { fixture, http } = montar();
    responder(http);
    fixture.detectChanges();

    const input = fixture.nativeElement.querySelector('input[type="search"]') as HTMLInputElement;
    pulsarEnter(input, 'Reunión nueva');
    fixture.detectChanges();

    expect(fixture.componentInstance.modalReunionAbierto()).toBe(true);
    expect(fixture.componentInstance.tituloInicial()).toBe('Reunión nueva');
  });

  it('?registrar=reunion activa el buscador en modo crear y limpia el parámetro', () => {
    const { fixture, navigate, http } = montar({ registrar: 'reunion' });
    responder(http);
    fixture.detectChanges();

    expect(fixture.componentInstance.modoCrear()).toBe(true);
    expect(fixture.componentInstance.modalReunionAbierto()).toBe(false);
    expect(navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({ queryParams: expect.objectContaining({ registrar: null }) }),
    );
  });
});