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
import { EtlPage } from './etl.page';

const RESUMEN = {
  generadoEn: '2026-12-30T15:00:00.000Z',
  esquemas: [
    {
      esquema: 'core',
      totalTablas: 10,
      totalFilas: 12,
      tablas: [
        { tabla: 'casos', filas: 10 },
        { tabla: 'caso_cronologia', filas: 2 },
        { tabla: 'caso_factores', filas: 0 },
        { tabla: 'documentos', filas: 0 },
        { tabla: 'alertas_tempranas', filas: 0 },
        { tabla: 'reuniones_dialogo', filas: 0 },
        { tabla: 'reunion_participantes', filas: 0 },
        { tabla: 'compromisos', filas: 0 },
        { tabla: 'hitos_compromiso', filas: 0 },
        { tabla: 'actores', filas: 0 },
      ],
    },
    {
      esquema: 'legacy',
      totalTablas: 1,
      totalFilas: 5,
      tablas: [{ tabla: 'dim_redaccion', filas: 5 }],
    },
    {
      esquema: 'staging',
      totalTablas: 2,
      totalFilas: 0,
      tablas: [
        { tabla: 'lote', filas: 0 },
        { tabla: 'registro', filas: 0 },
      ],
    },
  ],
  tablasOmitidas: 0,
  migraciones: {
    aplicadas: 114,
    primera: '2026-01-01',
    ultima: '2026-12-30',
    ultimaClave: '114_etl',
  },
  catalogos: {
    tiposDocumento: [{ codigo: 'OFICIO', nombre: 'Oficio', anexoNumero: 1 }],
    formatos: [{ extension: 'pdf', mime: 'application/pdf', nota: null }],
    puntosIngesta: [
      { codigo: 'whatsapp', descripcion: 'Mensajes de WhatsApp', destino: 'core' },
    ],
  },
  fuentesIntegracion: [
    {
      sistema: 'pide',
      enlaces: 2,
      tipos: ['pull'],
      protocolos: ['api_rest_pide'],
      estados: ['activa'],
      ultimaSincronizacion: null,
    },
  ],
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

  const fixture = TestBed.createComponent(EtlPage);
  fixture.detectChanges();

  const http = TestBed.inject(HttpTestingController);
  const peticion = http.expectOne((req) => req.url.includes('/v1/etl/resumen'));
  peticion.flush(RESUMEN);
  fixture.detectChanges();

  return { fixture, http };
}

function abrirPestana(
  host: HTMLElement,
  valor: string,
  fixture: { detectChanges(): void },
): void {
  const boton = host.querySelector<HTMLButtonElement>(
    `[role="tab"][data-tab="${valor}"]`,
  );
  expect(boton).not.toBeNull();
  boton?.click();
  fixture.detectChanges();
}

function textoBoton(host: HTMLElement, etiqueta: string): HTMLButtonElement | undefined {
  return Array.from(host.querySelectorAll('button')).find(
    (boton) => boton.textContent?.trim() === etiqueta,
  );
}

describe('EtlPage: Configuración ETL', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('muestra la cabecera, las cuatro pestañas y el enlace de procesamiento', () => {
    const { fixture } = montar();
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('h1')?.textContent).toContain('Configuración ETL');
    const pestanas = Array.from(host.querySelectorAll('[role="tab"]')).map((boton) =>
      boton.textContent?.trim(),
    );
    expect(pestanas).toEqual(['Fuentes', 'Catálogos', 'Diagnóstico', 'Aplicaciones']);
    expect(host.querySelector('a[href="/entrada/procesar"]')).toBeNull();
    expect(host.textContent).not.toContain('Lo que esta pestaña no puede hacer todavía');
  });

  it('no muestra el enlace legado «Procesar documentos»', () => {
    const { fixture } = montar('consulta_lectura');
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('a[href="/entrada/procesar"]')).toBeNull();
  });

  it('en Fuentes conserva los orígenes, el banner de fuentes autorizadas y enlaza a extractores', () => {
    const { fixture } = montar();
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent).toContain('Orígenes de integración registrados');
    expect(host.textContent).toContain('Las fuentes autorizadas viven en');
    expect(host.textContent).toContain('pide');
    expect(host.querySelector('a[href="/entrada/extractores"]')).not.toBeNull();
    expect(host.querySelector('a[href="/entrada/extraccion"]')).toBeNull();

    expect(textoBoton(host, 'Agregar fuente')).toBeUndefined();

    const editar = textoBoton(host, 'Editar');
    const suspender = textoBoton(host, 'Suspender');
    expect(editar?.disabled).toBe(true);
    expect(suspender?.disabled).toBe(true);
    expect(editar?.getAttribute('title')).toContain('endpoint');
  });

  it('en Catálogos enlaza a Administración y conserva los puntos de ingesta', () => {
    const { fixture } = montar();
    const host = fixture.nativeElement as HTMLElement;
    abrirPestana(host, 'catalogos', fixture);

    expect(host.querySelector('a[href="/administracion?tab=lista-blanca"]')).not.toBeNull();
    expect(host.querySelector('a[href="/administracion?tab=catalogos"]')).not.toBeNull();
    expect(host.textContent).toContain('Puntos de ingesta declarados');
    expect(host.textContent).toContain('whatsapp');
    expect(host.textContent).toContain('Mensajes de WhatsApp');
  });

  it('en Diagnóstico enlaza a migraciones y conserva conteos, lotes y métricas', () => {
    const { fixture } = montar();
    const host = fixture.nativeElement as HTMLElement;
    abrirPestana(host, 'diagnostico', fixture);

    expect(host.querySelector('a[href="/administracion?tab=migraciones"]')).not.toBeNull();
    expect(host.textContent).toContain('Conteos por esquema');
    expect(host.textContent).toContain('Lotes y fragmentos');
    expect(host.textContent).toContain('Migraciones aplicadas');
    expect(host.textContent).toContain('Tablas con datos');
    expect(host.textContent).toContain('Filas en core');
    expect(host.textContent).toContain('Generado el');
    expect(host.textContent).not.toContain('Detalle de la migración');
  });

  it('en Aplicaciones pinta el inventario de los diez puntos sin enlaces legados', () => {
    const { fixture } = montar();
    const host = fixture.nativeElement as HTMLElement;
    abrirPestana(host, 'aplicaciones', fixture);

    expect(host.textContent).toContain('3 · Dónde aplica en AVISA');
    expect(host.querySelectorAll('a[href^="/entrada/procesar/"]')).toHaveLength(0);
    for (const etiqueta of [
      'Narración cronológica del caso',
      'Descripción del riesgo y resumen del caso',
      'Informe u oficio en PDF',
      'Reporte rápido o insumo de alerta',
      'Acta, ayuda memoria o relatoría',
      'Compromiso redactado en prosa',
      'Lista de asistencia o padrón de un oficio',
      'Matriz del equipo en Excel',
      'Documento largo que hay que trocear',
      'Plantillas de redacción institucional',
    ]) {
      expect(host.textContent).toContain(etiqueta);
    }

    expect(host.textContent).toContain('existe');
    expect(host.textContent).toContain('no existe');
  });
});
