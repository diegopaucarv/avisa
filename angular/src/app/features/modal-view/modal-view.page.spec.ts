import { Location } from '@angular/common';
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
import { FeatureFlagsService } from '../../core/feature-flags/feature-flags.service';
import { ModalViewPage, type EntidadModal } from './modal-view.page';

const CASOS: ReadonlyArray<readonly [EntidadModal, string]> = [
  ['documento', 'app-documento-panel'],
  ['compromiso', 'app-compromiso-panel'],
  ['alerta', 'app-alerta-panel'],
  ['reunion', 'app-reunion-modal'],
  ['mesa', 'app-mesa-modal'],
  ['actor-alta', 'app-actor-panel-alta'],
  ['organizacion', 'app-actor-panel-alta'],
  ['actor', 'app-actor-panel'],
  ['clima', 'app-clima-social-crear'],
  ['caso', 'app-caso-panel'],
  ['demanda', 'app-demanda-panel'],
  ['evento', 'app-evento-panel'],
  ['local', 'app-local-modal'],
  ['autoridad', 'app-autoridad-modal'],
  ['institucion', 'app-institucion-modal'],
  ['producto', 'app-producto-modal'],
  ['sugerencia', 'app-sugerencia-form'],
];

async function montar(entidad: EntidadModal) {
  const data = { titulo: 'Formulario de prueba', entidad };
  const paramMap = convertToParamMap({});
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      {
        provide: ActivatedRoute,
        useValue: {
          data: of(data),
          snapshot: { data, queryParamMap: paramMap, paramMap },
        },
      },
      {
        provide: Router,
        useValue: { navigate: vi.fn(), navigateByUrl: vi.fn() },
      },
      { provide: Location, useValue: { back: vi.fn() } },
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
      {
        provide: FeatureFlagsService,
        useValue: {
          activo: () => false,
          cargar: () => Promise.resolve(),
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(ModalViewPage);
  fixture.detectChanges();
  const http = TestBed.inject(HttpTestingController);
  for (let vuelta = 0; vuelta < 6; vuelta += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    const pendientes = http.match(() => true);
    if (pendientes.length === 0) continue;
    for (const req of pendientes) req.flush({});
  }
  fixture.detectChanges();
  return fixture;
}

describe('ModalViewPage', () => {
  afterEach(() => TestBed.resetTestingModule());

  for (const [entidad, selector] of CASOS) {
    it(`renderiza ${selector} para la entidad ${entidad}`, async () => {
      const fixture = await montar(entidad);
      expect(fixture.nativeElement.querySelector(selector)).not.toBeNull();
    });
  }

  it('registrarCaso aplica los vínculos tras crear el caso', async () => {
    const fixture = await montar('caso');
    const http = TestBed.inject(HttpTestingController);
    const router = TestBed.inject(Router) as unknown as {
      navigateByUrl: ReturnType<typeof vi.fn>;
    };

    fixture.componentInstance.registrarCaso({
      titulo: 'Caso con vínculos',
      regiones: ['Piura'],
      vinculos: { mesaCodigo: 'MESA-1', reunionId: 'reu-1', compromisoId: 'comp-1' },
    });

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

    expect(router.navigateByUrl).toHaveBeenCalled();
  });
});
