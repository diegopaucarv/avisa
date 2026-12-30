import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SesionStore } from '../../core/auth/sesion.store';
import { ProcesarDocumentoPage } from './procesar-documento.page';

const RESUMEN = {
  generadoEn: '2026-12-30T15:00:00.000Z',
  esquemas: [
    {
      esquema: 'core',
      totalTablas: 10,
      totalFilas: 60,
      tablas: [
        { tabla: 'caso_cronologia', filas: 5 },
        { tabla: 'casos', filas: 12 },
        { tabla: 'caso_factores', filas: 0 },
        { tabla: 'documentos', filas: 3 },
        { tabla: 'alertas_tempranas', filas: 2 },
        { tabla: 'reuniones_dialogo', filas: 4 },
        { tabla: 'reunion_participantes', filas: 10 },
        { tabla: 'compromisos', filas: 7 },
        { tabla: 'hitos_compromiso', filas: 14 },
        { tabla: 'actores', filas: 20 },
      ],
    },
    {
      esquema: 'legacy',
      totalTablas: 1,
      totalFilas: 51,
      tablas: [{ tabla: 'dim_redaccion', filas: 51 }],
    },
  ],
  tablasOmitidas: 0,
  migraciones: {
    aplicadas: 114,
    primera: '2026-01-01',
    ultima: '2026-12-30',
    ultimaClave: '114_etl',
  },
  catalogos: { tiposDocumento: [], formatos: [], puntosIngesta: [] },
  fuentesIntegracion: [],
};

function montar(punto: string, rol = 'administrador') {
  const paramMap = convertToParamMap({ punto });

  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideRouter([]),
      {
        provide: ActivatedRoute,
        useValue: {
          paramMap: of(paramMap),
          snapshot: { paramMap },
        },
      },
      { provide: SesionStore, useValue: { roles: signal([rol]) } },
    ],
  });

  const router = TestBed.inject(Router);
  const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);

  const fixture = TestBed.createComponent(ProcesarDocumentoPage);
  fixture.detectChanges();

  const http = TestBed.inject(HttpTestingController);
  const peticion = http.expectOne((req) => req.url.includes('/v1/etl/resumen'));
  peticion.flush(RESUMEN);
  fixture.detectChanges();

  return { fixture, navigate };
}

describe('ProcesarDocumentoPage', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('muestra el punto, el formulario, la propuesta sin motor y el destino con conteos', () => {
    const { fixture } = montar('cronologia');
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('h1')?.textContent).toContain('Narración cronológica');
    expect(host.querySelector('a[href="/entrada/procesar"]')).not.toBeNull();
    expect(host.querySelector('a[href="/administracion/etl"]')).not.toBeNull();

    expect(host.textContent).toContain('No hay motor conectado');
    expect(host.textContent).toContain('1 · Entrada');
    expect(host.textContent).toContain('2 · Propuesta');
    expect(host.textContent).toContain('3 · Destino');
    expect(host.textContent).toContain('Lo que falta');

    expect(host.textContent).toContain('0 propuestas');
    expect(host.textContent).toContain('Sin motor');
    expect(host.textContent).toContain('Agregar propuesta a mano');
    expect(host.textContent).toContain('Aplicar aceptadas');

    const analizar = Array.from(host.querySelectorAll('button')).find(
      (boton) => boton.textContent?.trim() === 'Analizar',
    );
    expect(analizar?.disabled).toBe(true);
    expect(analizar?.getAttribute('title')).toContain('endpoint');

    expect(host.textContent).toContain('core.caso_cronologia');
    expect(host.textContent).toContain('5 filas');
    expect(host.textContent).toContain('existe');
  });

  it('oculta «Configuración ETL» si el rol no es administrador', () => {
    const { fixture } = montar('cronologia', 'consulta_lectura');
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('a[href="/administracion/etl"]')).toBeNull();
    expect(host.querySelector('a[href="/entrada/procesar"]')).not.toBeNull();
  });

  it('redirige a /entrada/procesar cuando el punto no existe', () => {
    const { navigate } = montar('inventado');

    expect(navigate).toHaveBeenCalledWith(['/entrada/procesar'], { replaceUrl: true });
  });

  it('en fragmento declara el bloqueo de core.documento_fragmento', () => {
    const { fixture } = montar('fragmento');
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent).toContain('Bloqueado');
    expect(host.textContent).toContain('core.documento_fragmento no existe');
    expect(host.textContent).toContain('no existe');
  });
});
