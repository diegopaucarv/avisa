import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ClimaSocialPage } from './clima-social.page';
import type { DocumentoClima } from './clima-social.mapeo';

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
    ],
  });
  const fixture = TestBed.createComponent(ClimaSocialPage);
  fixture.detectChanges();
  return { fixture, navigate, http: TestBed.inject(HttpTestingController) };
}

/** Responde las cargas iniciales de reportes y de casos abiertos (vacíos). */
async function responderCargas(
  http: HttpTestingController,
  fixture: ComponentFixture<ClimaSocialPage>,
): Promise<void> {
  for (let ronda = 0; ronda < 10; ronda += 1) {
    const pendientes = http.match(() => true);
    if (pendientes.length === 0) break;
    for (const req of pendientes) {
      req.flush({ items: [], total: 0 });
    }
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}

/** Responde los documentos de clima social con los dos reportes indicados. */
async function responderDocumentos(
  http: HttpTestingController,
  fixture: ComponentFixture<ClimaSocialPage>,
  general: unknown,
  focalizado: unknown,
): Promise<void> {
  for (let ronda = 0; ronda < 10; ronda += 1) {
    const pendientes = http.match(() => true);
    if (pendientes.length === 0) break;
    for (const req of pendientes) {
      const url = req.request.urlWithParams;
      if (url.includes('/v1/documents') && url.includes('tipo=clima_social_general')) {
        req.flush({ items: [general], total: 1 });
      } else if (url.includes('/v1/documents') && url.includes('tipo=clima_social_focalizado')) {
        req.flush({ items: [focalizado], total: 1 });
      } else {
        req.flush({ items: [], total: 0 });
      }
    }
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  fixture.detectChanges();
}

describe('ClimaSocialPage · creación de reporte', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('abre el modal automáticamente con ?crear=1', async () => {
    const { fixture, http } = montar({ crear: '1' });
    await responderCargas(http, fixture);

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.clima-crear-modal')).not.toBeNull();
    expect(fixture.componentInstance.modalCrearAbierto()).toBe(true);
  });

  it('sin ?crear=1 no abre el modal hasta pulsar «Nuevo clima social»', async () => {
    const { fixture, http } = montar();
    await responderCargas(http, fixture);

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.clima-crear-modal')).toBeNull();

    const boton = Array.from(host.querySelectorAll('button')).find((elemento) =>
      elemento.textContent?.includes('Nuevo clima social'),
    );
    expect(boton).toBeDefined();
    boton?.click();
    fixture.detectChanges();

    expect(host.querySelector('.clima-crear-modal')).not.toBeNull();
  });

  it('al crear un reporte muestra aviso, va a su mes y recarga la lista', async () => {
    const { fixture, http } = montar();
    await responderCargas(http, fixture);

    const page = fixture.componentInstance;
    const recargar = vi.spyOn(page.servicio, 'recargar');
    const irAMes = vi.spyOn(page.servicio, 'irAMes');

    const documento: DocumentoClima = {
      id: 'doc-1',
      codigo: 'RED-2026-001',
      titulo: 'Reporte de noviembre',
      fecha: '2026-11-15',
      tipo: 'clima_social_general',
      tipoNombre: 'Clima social general',
      anexoNumero: 4,
      estado: 'Cargado',
      estadoUi: 'Cargado',
      resumen: null,
      archivo: null,
      tieneArchivo: false,
      validado: null,
      responsableNombre: null,
      casoCode: null,
      casoTitulo: null,
    };

    page.alCrearReporte(documento);

    expect(page.avisoCreacion()).toContain('RED-2026-001');
    expect(irAMes).toHaveBeenCalledWith({ anio: 2026, mes: 11 });
    expect(recargar).toHaveBeenCalled();
    expect(page.recienCreado()).toBe(true);
  });

  it('ordena el histórico por última modificación por defecto y escribe sort=titulo:asc al elegir alfabético', async () => {
    const { fixture, http, navigate } = montar();
    const general = {
      id: 'doc-a',
      codigo: 'RED-2025-002',
      titulo: 'Zeta',
      fecha: '2025-11-15',
      updatedAt: '2025-11-20T10:00:00.000Z',
      tipo: 'clima_social_general',
      tipoNombre: 'Clima social general',
    };
    const focalizado = {
      id: 'doc-b',
      codigo: 'RED-2025-001',
      titulo: 'Alfa',
      fecha: '2025-10-15',
      updatedAt: '2025-10-20T10:00:00.000Z',
      tipo: 'clima_social_focalizado',
      tipoNombre: 'Clima social focalizado',
    };

    await responderDocumentos(http, fixture, general, focalizado);

    const host = fixture.nativeElement as HTMLElement;
    const filas = () =>
      Array.from(host.querySelectorAll('.historico tbody tr')).map(
        (fila) => fila.textContent ?? '',
      );
    expect(filas().length).toBe(2);
    expect(filas()[0]).toContain('RED-2025-002');
    expect(filas()[1]).toContain('RED-2025-001');

    const selector = host.querySelector('.filter-bar app-orden-listado select') as HTMLSelectElement;
    expect(selector).not.toBeNull();
    expect(selector.value).toBe('recent');
    selector.value = 'alfabetico';
    selector.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({
        queryParams: expect.objectContaining({ sort: 'titulo:asc' }),
        queryParamsHandling: 'merge',
        replaceUrl: true,
      }),
    );
  });

  it('lee sort=titulo:asc de la URL y ordena el histórico alfabéticamente', async () => {
    const { fixture, http } = montar({ sort: 'titulo:asc' });
    const general = {
      id: 'doc-a',
      codigo: 'RED-2025-002',
      titulo: 'Zeta',
      fecha: '2025-11-15',
      updatedAt: '2025-11-20T10:00:00.000Z',
      tipo: 'clima_social_general',
      tipoNombre: 'Clima social general',
    };
    const focalizado = {
      id: 'doc-b',
      codigo: 'RED-2025-001',
      titulo: 'Alfa',
      fecha: '2025-10-15',
      updatedAt: '2025-10-20T10:00:00.000Z',
      tipo: 'clima_social_focalizado',
      tipoNombre: 'Clima social focalizado',
    };

    await responderDocumentos(http, fixture, general, focalizado);

    const host = fixture.nativeElement as HTMLElement;
    const filas = Array.from(host.querySelectorAll('.historico tbody tr')).map(
      (fila) => fila.textContent ?? '',
    );
    expect(filas.length).toBe(2);
    expect(filas[0]).toContain('RED-2025-001');
    expect(filas[1]).toContain('RED-2025-002');

    const selector = host.querySelector('.filter-bar app-orden-listado select') as HTMLSelectElement;
    expect(selector.value).toBe('alfabetico');
  });

  it('deja en la barra solo búsqueda, orden y Búsqueda avanzada con la región dentro del panel', async () => {
    const { fixture, http } = montar();
    await responderCargas(http, fixture);

    const host = fixture.nativeElement as HTMLElement;
    const barra = host.querySelector('.filter-bar') as HTMLElement;
    expect(barra.querySelector('input[type="search"]')).not.toBeNull();
    expect(barra.querySelector('app-orden-listado')).not.toBeNull();
    expect(barra.textContent).toContain('Búsqueda avanzada');
    expect(barra.textContent).not.toContain('Región');
    expect(host.querySelector('#filtros-avanzados-clima')).toBeNull();

    const boton = Array.from(barra.querySelectorAll('button')).find((elemento) =>
      elemento.textContent?.includes('Búsqueda avanzada'),
    ) as HTMLButtonElement;
    boton.click();
    fixture.detectChanges();

    const panel = host.querySelector('#filtros-avanzados-clima') as HTMLElement;
    expect(panel).not.toBeNull();
    expect(panel.textContent).toContain('Región');
    expect(panel.textContent).toContain('Limpiar filtros');
  });

  it('cerrarCrear oculta el modal y limpia ?crear de la URL sin tocar el orden', async () => {
    const { fixture, http, navigate } = montar({ crear: '1' });
    await responderCargas(http, fixture);

    const page = fixture.componentInstance;
    page.cerrarCrear();

    expect(page.modalCrearAbierto()).toBe(false);
    expect(navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({
        queryParams: { crear: null },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      }),
    );
  });
});
