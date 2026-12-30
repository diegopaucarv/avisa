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
import { EventosPage } from './eventos.page';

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
  const fixture = TestBed.createComponent(EventosPage);
  fixture.detectChanges();
  return { fixture, navigate, http: TestBed.inject(HttpTestingController) };
}

describe('EventosPage', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('lista eventos desde GET /api/v1/eventos', () => {
    const { fixture, http } = montar();
    const req = http.expectOne((peticion) => peticion.url.startsWith('/api/v1/eventos'));
    expect(req.request.method).toBe('GET');
    req.flush({
      items: [
        {
          eventoCanonicoId: 'EV-001',
          fecha: '2026-12-20',
          lugar: 'Piura',
          tema: 'Mesa de diálogo',
          totalAsistencias: 12,
          actoresUnicos: 8,
          totalFirmas: 10,
          ospasDistintas: 2,
        },
      ],
      total: 1,
      page: 1,
      pageSize: 25,
    });
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('EV-001');
    expect(host.textContent).toContain('Piura');
    expect(host.textContent).toContain('Mesa de diálogo');
  });

  it('la búsqueda actualiza ?q= en la URL', async () => {
    const { fixture, navigate, http } = montar();
    http.expectOne((peticion) => peticion.url.startsWith('/api/v1/eventos')).flush({
      items: [],
      total: 0,
    });
    fixture.detectChanges();

    const input = fixture.nativeElement.querySelector('input[type="search"]') as HTMLInputElement;
    input.value = 'Piura';
    input.dispatchEvent(new Event('input'));
    await new Promise((resolve) => setTimeout(resolve, 350));

    expect(navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({
        queryParams: expect.objectContaining({ q: 'Piura', pagina: null }),
        replaceUrl: true,
      }),
    );
  });

  it('«Nuevo evento» abre el diálogo y al elegir un caso navega a la vista de alta', async () => {
    const { fixture, navigate, http } = montar();
    http.expectOne((peticion) => peticion.url.startsWith('/api/v1/eventos')).flush({
      items: [],
      total: 0,
    });
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const boton = Array.from(host.querySelectorAll('button')).find((elemento) =>
      elemento.textContent?.includes('Nuevo evento'),
    );
    expect(boton).toBeDefined();
    boton?.click();
    fixture.detectChanges();
    expect(host.querySelector('app-modal-panel')).not.toBeNull();

    const input = host.querySelector(
      'app-modal-panel input[type="search"]',
    ) as HTMLInputElement;
    input.value = 'CAS';
    input.dispatchEvent(new Event('input'));
    await new Promise((resolve) => setTimeout(resolve, 300));
    fixture.detectChanges();

    const req = http.expectOne((peticion) => peticion.url.startsWith('/api/v1/cases'));
    req.flush({
      items: [{ id: 'c1', codigo: 'CAS-2026-001', titulo: 'Caso de prueba' }],
      total: 1,
    });
    fixture.detectChanges();

    const caso = Array.from(host.querySelectorAll('.eventos-caso')).find((elemento) =>
      elemento.textContent?.includes('CAS-2026-001'),
    ) as HTMLButtonElement | undefined;
    expect(caso).toBeDefined();
    caso?.click();

    expect(navigate).toHaveBeenCalledWith(['/repositorios/casos/eventos/nuevo'], {
      queryParams: { caso: 'CAS-2026-001', volver: '/repositorios/eventos' },
    });
  });
});
