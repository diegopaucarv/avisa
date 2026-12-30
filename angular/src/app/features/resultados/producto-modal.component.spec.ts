import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { ProductoModalComponent } from './producto-modal.component';
import type { Documento } from '../documentos/documento.mapeo';

function montar() {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting()],
  });
  const fixture = TestBed.createComponent(ProductoModalComponent);
  fixture.detectChanges();
  return fixture;
}

const PRODUCTO: Documento = {
  id: 'd-1',
  codigo: 'DOC-001',
  titulo: 'Acta de reunión',
  fecha: '2026-12-01',
  tipo: 'acta',
  tipoNombre: 'Acta',
  anexoNumero: null,
  casoId: null,
  casoCode: 'CS-2026-0001',
  casoTitulo: null,
  estado: 'Cargado',
  estadoUi: 'Cargado',
  resumen: 'Resumen',
  archivo: null,
  urlLista: null,
  urlFoto: null,
  mime: null,
  tamanoBytes: null,
  hashSha256: null,
  tieneArchivo: false,
  versionActual: 1,
  origen: null,
  confianza: null,
  validado: false,
  clasificacion: 1,
  responsableUsuarioId: null,
  responsableNombre: null,
  reunionId: null,
  distritoId: null,
  codigoLegado: null,
  anuladoEn: null,
  motivoAnulacion: null,
  anuladoPor: null,
  anuladoPorNombre: null,
  anulacionId: null,
};

describe('ProductoModalComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('hereda el caso y crea el producto con POST /v1/documents', () => {
    const fixture = montar();
    fixture.componentRef.setInput('caso', 'CS-2026-0001');
    fixture.componentRef.setInput('tipoInicial', 'relatoria');
    fixture.detectChanges();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);

    expect(componente.casoCode()).toBe('CS-2026-0001');
    expect(componente.tipo()).toBe('relatoria');

    componente.titulo.set('Relatoría de la reunión');
    componente.guardar({ preventDefault() {} } as Event);

    const req = http.expectOne('/api/v1/documents');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toMatchObject({
      titulo: 'Relatoría de la reunión',
      tipo: 'relatoria',
      casoCode: 'CS-2026-0001',
    });
    req.flush({ document: { id: 'd-2', titulo: 'Relatoría de la reunión' } });
  });

  it('precarga la ficha y guarda con PATCH en edición', () => {
    const fixture = montar();
    fixture.componentRef.setInput('producto', PRODUCTO);
    fixture.detectChanges();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);

    expect(componente.titulo()).toBe('Acta de reunión');
    expect(componente.tipo()).toBe('acta');

    componente.titulo.set('Acta de reunión actualizada');
    componente.guardar({ preventDefault() {} } as Event);

    const req = http.expectOne('/api/v1/documents/d-1');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body.titulo).toBe('Acta de reunión actualizada');
    req.flush({ document: { id: 'd-1', titulo: 'Acta de reunión actualizada' } });
  });
});
