import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, describe, expect, it } from 'vitest';

import { CompromisosPdfComponent } from '../extraccion/compromisos-pdf.component';
import { CamposFaltantesComponent } from './campos-faltantes.component';

describe('CamposFaltantesComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('agrupa faltantes por nivel y muestra inferidos', () => {
    TestBed.configureTestingModule({});
    const fixture = TestBed.createComponent(CamposFaltantesComponent);
    fixture.componentRef.setInput('faltantes', [
      { campo: 'caso_id', nivel: 'bloqueante', motivo: 'FK', sugerencia: null },
      { campo: 'titulo', nivel: 'recomendado', motivo: 'Falta', sugerencia: null },
      { campo: 'clima_social', nivel: 'opcional', motivo: 'Falta', sugerencia: null },
    ]);
    fixture.componentRef.setInput('camposInferidos', ['clima_social']);
    fixture.detectChanges();
    const texto = fixture.nativeElement.textContent as string;
    expect(texto).toContain('Obligatorios (1)');
    expect(texto).toContain('Caso');
    expect(texto).toContain('Recomendado completar (1)');
    expect(texto).toContain('Opcionales (1)');
    expect(texto).toContain('Inferidos · revisar (1)');
  });
});

function respuestaBulk() {
  return {
    loteId: 'lote-1',
    clase: 'compromiso',
    modelo: 'deepseek/deepseek-v4.1-flash-1214',
    versionModelo: null,
    proveedor: 'PrimaLabs',
    uso: { promptTokens: 100, cachedTokens: 80 },
    generadoEn: '2026-12-31T00:00:00.000Z',
    extracciones: [
      {
        extraccionId: 'ex-1',
        loteId: 'lote-1',
        orden: 1,
        estado: 'borrador',
        documentoId: null,
        documento: {
          documentoId: null,
          titulo: 'Relatoría',
          fecha_reunion: '2026-08-06',
          tipo_documento: 'relatoria',
          lugar: null,
          organizaciones_mencionadas: [],
          autoridades_mencionadas: [],
        },
        propuesta: {
          orden: 1,
          compromiso: {
            clase: 'compromiso',
            accion_compromiso: 'Entregar el informe técnico',
            titulo: 'Informe técnico',
            fecha_inicio: '2026-08-06',
            tipo_compromiso: 'Articulación y gestión',
            unidad_responsable_texto: 'FONDEPES',
          },
          faltantes: [
            { campo: 'caso_id', nivel: 'bloqueante', motivo: 'FK', sugerencia: null },
            { campo: 'unidad_responsable_id', nivel: 'bloqueante', motivo: 'FK', sugerencia: 'FONDEPES' },
          ],
          camposInferidos: ['clima_social'],
          camposNoParseados: [
            { texto: 'S/ 34 millones', campo_sugerido: null, motivo: 'Monto sin campo' },
          ],
          advertencias: ['Sin fechas de vencimiento'],
          confianza: 'alta',
          origen: 'tabla_compromisos',
        },
        modelo: 'deepseek/deepseek-v4.1-flash-1214',
        versionModelo: null,
        creadoEn: '2026-12-31T00:00:00.000Z',
      },
    ],
  };
}

describe('CompromisosPdfComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  function montar() {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    });
    const fixture = TestBed.createComponent(CompromisosPdfComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('envía los documentos y muestra las propuestas con HITL', async () => {
    const fixture = montar();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);

    componente.textoPegado.set('Entregar el informe técnico');
    componente.tituloTexto.set('Relatoría');
    const extrayendo = componente.extraer();
    const req = http.expectOne('/api/v1/commitments/ia/extraer-pdf');
    expect(req.request.method).toBe('POST');
    expect(req.request.body.clase).toBe('compromiso');
    expect(req.request.body.documentos).toHaveLength(1);
    expect(req.request.body.documentos[0].texto).toBe('Entregar el informe técnico');
    req.flush(respuestaBulk());
    await extrayendo;

    expect(componente.propuestas()).toHaveLength(1);
    expect(componente.conBloqueantes()).toBe(1);
    expect(componente.listas()).toBe(0);
    fixture.detectChanges();
    const texto = fixture.nativeElement.textContent as string;
    expect(texto).toContain('Entregar el informe técnico');
    expect(texto).toContain('Obligatorios (2)');
    expect(texto).toContain('Información del documento no parseada (1)');
  });

  it('descarta una propuesta y la quita de la lista', async () => {
    const fixture = montar();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);

    componente.textoPegado.set('Entregar el informe técnico');
    const extrayendo = componente.extraer();
    http.expectOne('/api/v1/commitments/ia/extraer-pdf').flush(respuestaBulk());
    await extrayendo;

    const propuesta = componente.propuestas()[0];
    const descartando = componente.descartar(propuesta);
    const req = http.expectOne('/api/v1/commitments/ia/extraer-pdf');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ extraccionId: 'ex-1', estado: 'rechazada' });
    req.flush({ extraccionId: 'ex-1', estado: 'rechazada' });
    await descartando;

    expect(componente.propuestas()).toHaveLength(0);
  });
});
