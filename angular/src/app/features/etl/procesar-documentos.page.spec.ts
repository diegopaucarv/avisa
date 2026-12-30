import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, describe, expect, it } from 'vitest';

import { SesionStore } from '../../core/auth/sesion.store';
import { ProcesarDocumentosPage } from './procesar-documentos.page';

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

function montar(rol = 'administrador') {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideRouter([]),
      { provide: SesionStore, useValue: { roles: signal([rol]) } },
    ],
  });

  const fixture = TestBed.createComponent(ProcesarDocumentosPage);
  fixture.detectChanges();

  const http = TestBed.inject(HttpTestingController);
  const peticion = http.expectOne((req) => req.url.includes('/v1/etl/resumen'));
  peticion.flush(RESUMEN);
  fixture.detectChanges();

  return { fixture, http };
}

describe('ProcesarDocumentosPage', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('muestra la cabecera, las diez tarjetas y el enlace de configuración para admin', () => {
    const { fixture } = montar();
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('h1')?.textContent).toContain('Procesar documentos');
    expect(host.querySelector('a[href="/administracion/etl"]')).not.toBeNull();

    const tarjetas = host.querySelectorAll('app-tarjeta-acceso');
    expect(tarjetas).toHaveLength(10);

    const enlaces = Array.from(
      host.querySelectorAll<HTMLAnchorElement>('a.acceso-card'),
    ).map((enlace) => enlace.getAttribute('href'));
    expect(enlaces).toContain('/entrada/procesar/cronologia');
    expect(enlaces).toContain('/entrada/procesar/plantilla');
  });

  it('pinta el estado real de las tablas y el inventario compartido', () => {
    const { fixture } = montar();
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent).toContain('existe');
    expect(host.textContent).toContain('5 filas');
    expect(host.textContent).toContain('no existe');
    expect(host.textContent).toContain('51 filas en legacy');
    expect(host.querySelectorAll('app-etl-inventario tbody tr')).toHaveLength(10);
  });

  it('oculta «Configuración ETL» si el rol no es administrador', () => {
    const { fixture } = montar('consulta_lectura');
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('a[href="/administracion/etl"]')).toBeNull();
    expect(host.querySelectorAll('app-tarjeta-acceso')).toHaveLength(10);
  });
});
