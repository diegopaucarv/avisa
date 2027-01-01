import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { ClimaSocialCrearComponent } from './clima-social-crear.component';
import type { DocumentoClima } from './clima-social.mapeo';

function montar() {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting()],
  });
  const fixture = TestBed.createComponent(ClimaSocialCrearComponent);
  fixture.componentRef.setInput('regiones', ['Piura', 'Lima']);
  fixture.detectChanges();
  return fixture;
}

const DOCUMENTO = {
  id: 'doc-1',
  codigo: 'RED-2026-001',
  titulo: 'Reporte de diciembre',
  tipo: 'clima_social_general',
  fecha: '2026-12-20',
  estado: 'Cargado',
};

/** `subirArchivo` lee el archivo con FileReader antes de disparar el POST. */
async function esperarPeticion<T>(obtener: () => T): Promise<T> {
  for (let intento = 0; intento < 40; intento += 1) {
    try {
      return obtener();
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }
  return obtener();
}

describe('ClimaSocialCrearComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('crea el documento vía POST /v1/documents y cierra al terminar', async () => {
    const fixture = montar();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);

    componente.titulo.set('  Reporte de diciembre  ');
    componente.fecha.set('2026-12-20');
    componente.region.set('Piura');
    componente.ambito.set('Cuenca del Chira');
    componente.nivelRiesgo.set('medio');
    componente.resumen.set('Tensión moderada.');
    componente.contenido.set('Observaciones de campo.');

    const creadas: DocumentoClima[] = [];
    let cerrado = false;
    componente.creada.subscribe((documento) => creadas.push(documento));
    componente.cerrado.subscribe(() => (cerrado = true));

    const promesa = componente.crear();
    const req = http.expectOne('/api/v1/documents');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toMatchObject({
      tipo: 'clima_social_general',
      titulo: 'Reporte de diciembre',
      fecha: '2026-12-20',
      resumen: 'Tensión moderada.',
      contenido: {
        region: 'Piura',
        ambito: 'Cuenca del Chira',
        nivelRiesgo: 'medio',
        c13: 'Tensión moderada.',
        c14: 'Observaciones de campo.',
      },
    });
    req.flush({ document: DOCUMENTO });
    await promesa;

    expect(creadas[0]?.id).toBe('doc-1');
    expect(cerrado).toBe(true);
    expect(componente.documentoCreado()?.codigo).toBe('RED-2026-001');
    http.expectNone(() => true);
  });

  it('sube el archivo final a /v1/documents/{id}/archivo tras crear', async () => {
    const fixture = montar();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);

    componente.titulo.set('Reporte de diciembre');
    componente.archivo.set(new File(['contenido'], 'reporte.pdf', { type: 'application/pdf' }));
    let cerrado = false;
    componente.cerrado.subscribe(() => (cerrado = true));

    const promesa = componente.crear();
    const reqDoc = http.expectOne('/api/v1/documents');
    expect(reqDoc.request.body).not.toHaveProperty('archivo');
    reqDoc.flush({ document: DOCUMENTO });

    const reqArchivo = await esperarPeticion(() =>
      http.expectOne('/api/v1/documents/doc-1/archivo'),
    );
    expect(reqArchivo.request.method).toBe('POST');
    expect(reqArchivo.request.body).toMatchObject({
      nombre: 'reporte.pdf',
      mime: 'application/pdf',
      contenidoBase64: 'Y29udGVuaWRv',
    });
    reqArchivo.flush({ document: DOCUMENTO });
    await promesa;

    expect(cerrado).toBe(true);
    http.expectNone(() => true);
  });

  it('envía el correo opcional después de crear', async () => {
    const fixture = montar();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);

    componente.titulo.set('Reporte de diciembre');
    componente.enviarCorreo.set(true);
    componente.destinatario.set('secretaria.general@produce.gob.pe');
    componente.asunto.set('Reporte de clima social — diciembre');
    componente.cuerpoCorreo.set('Se remite el reporte de clima social.');

    let cerrado = false;
    componente.cerrado.subscribe(() => (cerrado = true));

    const promesa = componente.crear();
    const reqDoc = http.expectOne('/api/v1/documents');
    reqDoc.flush({ document: DOCUMENTO });

    const reqCorreo = await esperarPeticion(() =>
      http.expectOne('/api/v1/mensajes/correo'),
    );
    expect(reqCorreo.request.method).toBe('POST');
    expect(reqCorreo.request.body).toEqual({
      destinatario: 'secretaria.general@produce.gob.pe',
      asunto: 'Reporte de clima social — diciembre',
      cuerpo: 'Se remite el reporte de clima social.',
    });
    reqCorreo.flush({ enviado: true });
    await promesa;

    expect(cerrado).toBe(true);
    http.expectNone(() => true);
  });

  it('si el correo falla, el documento queda creado y muestra el error', async () => {
    const fixture = montar();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);

    componente.titulo.set('Reporte de diciembre');
    componente.enviarCorreo.set(true);
    componente.destinatario.set('secretaria.general@produce.gob.pe');
    componente.asunto.set('Reporte de clima social');
    componente.cuerpoCorreo.set('Se remite el reporte.');

    let creada = false;
    let cerrado = false;
    componente.creada.subscribe(() => (creada = true));
    componente.cerrado.subscribe(() => (cerrado = true));

    const promesa = componente.crear();
    http.expectOne('/api/v1/documents').flush({ document: DOCUMENTO });

    const reqCorreo = await esperarPeticion(() =>
      http.expectOne('/api/v1/mensajes/correo'),
    );
    reqCorreo.flush(
      { detail: 'No se pudo enviar el correo institucional.', code: 'CORREO_FALLO' },
      { status: 502, statusText: 'Bad Gateway' },
    );
    await promesa;

    expect(creada).toBe(true);
    expect(cerrado).toBe(false);
    expect(componente.documentoCreado()?.id).toBe('doc-1');
    expect(componente.aviso()).toContain('Reporte creado');
    expect(componente.error()).toContain('correo');
    expect(componente.error()).toContain('No se pudo enviar el correo institucional.');

    // No se repite el alta al pulsar de nuevo.
    await componente.crear();
    http.expectNone(() => true);
  });

  it('exige título y no hace POST si falta', async () => {
    const fixture = montar();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);

    await componente.crear();
    http.expectNone(() => true);
    expect(componente.error()).toContain('título');
  });

  it('valida destinatario/asunto/cuerpo antes de crear si se marca correo', async () => {
    const fixture = montar();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);

    componente.titulo.set('Reporte de diciembre');
    componente.enviarCorreo.set(true);
    await componente.crear();

    http.expectNone(() => true);
    expect(componente.error()).toContain('destinatario');
  });

  it('muestra el error de la API y no emite creada si falla el alta', async () => {
    const fixture = montar();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);

    componente.titulo.set('Reporte de diciembre');
    let creada = false;
    componente.creada.subscribe(() => (creada = true));

    const promesa = componente.crear();
    http.expectOne('/api/v1/documents').flush(
      { detail: 'Datos inválidos.', code: 'INVALID_INPUT' },
      { status: 422, statusText: 'Unprocessable Entity' },
    );
    await promesa;

    expect(creada).toBe(false);
    expect(componente.documentoCreado()).toBeNull();
    expect(componente.error()).toBe('Datos inválidos.');
  });

  it('el botón de correo prepara asunto y cuerpo con la plantilla de envío', () => {
    const fixture = montar();
    const componente = fixture.componentInstance;

    componente.titulo.set('Reporte de diciembre');
    componente.cambiarEnvioCorreo({
      target: { checked: true },
    } as unknown as Event);

    expect(componente.enviarCorreo()).toBe(true);
    expect(componente.asunto()).toContain('Reporte de diciembre');
    expect(componente.cuerpoCorreo()).toContain('Dirección → Secretaría General → Ministro');
  });

  it('vincula caso y compromiso con chips, cadena y los envía al crear', async () => {
    const fixture = montar();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);

    componente.alVincular('caso');
    const reqCasos = http.expectOne((req) => req.url.startsWith('/api/v1/cases'));
    expect(reqCasos.request.method).toBe('GET');
    reqCasos.flush({
      items: [{ id: 'caso-1', codigo: 'CAS-1', titulo: 'Caso uno' }],
    });
    expect(componente.resultadosVinculo().length).toBe(1);
    componente.elegirVinculo({ id: 'caso-1', codigo: 'CAS-1', titulo: 'Caso uno' });

    componente.alVincular('compromiso');
    const reqCompromisos = http.expectOne((req) =>
      req.url.startsWith('/api/v1/commitments'),
    );
    expect(reqCompromisos.request.method).toBe('GET');
    reqCompromisos.flush({
      items: [{ id: 'comp-1', codigo: 'CMP-1', accion: 'Acción uno' }],
    });
    componente.elegirVinculo({ id: 'comp-1', codigo: 'CMP-1', titulo: 'Acción uno' });

    fixture.detectChanges();
    expect(componente.casoVinculado()?.codigo).toBe('CAS-1');
    expect(componente.compromisoVinculado()?.id).toBe('comp-1');
    expect(componente.vinculos().map((item) => item.tipo)).toEqual(['caso', 'compromiso']);
    const cadena = fixture.nativeElement.querySelector('.cadena-pertenencia') as HTMLElement;
    expect(cadena.textContent).toContain('Clima');
    expect(cadena.textContent).toContain('CAS-1');
    expect(cadena.textContent).toContain('CMP-1');

    componente.titulo.set('Reporte vinculado');
    let cerrado = false;
    componente.cerrado.subscribe(() => (cerrado = true));
    const promesa = componente.crear();
    const reqDoc = http.expectOne('/api/v1/documents');
    expect(reqDoc.request.body).toMatchObject({
      titulo: 'Reporte vinculado',
      casoCode: 'CAS-1',
      compromisoId: 'comp-1',
    });
    reqDoc.flush({ document: DOCUMENTO });
    await promesa;
    expect(cerrado).toBe(true);
    http.expectNone(() => true);
  });

  it('inicializa los chips desde el documento en edición y los envía en el PATCH', async () => {
    const fixture = montar();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);

    fixture.componentRef.setInput('documento', {
      id: 'doc-1',
      codigo: 'RED-2026-001',
      titulo: 'Reporte anterior',
      fecha: '2026-12-20',
      tipo: 'clima_social_general',
      tipoNombre: 'Clima social general',
      anexoNumero: 4,
      estado: 'Cargado',
      estadoUi: 'Cargado',
      resumen: 'Resumen anterior',
      archivo: null,
      tieneArchivo: false,
      validado: null,
      responsableNombre: null,
      casoCode: 'CAS-9',
      casoTitulo: 'Caso editado',
      compromisoId: 'comp-9',
    });
    fixture.detectChanges();

    expect(componente.casoVinculado()?.codigo).toBe('CAS-9');
    expect(componente.compromisoVinculado()?.id).toBe('comp-9');

    componente.titulo.set('Reporte actualizado');
    const promesa = componente.crear();
    const req = http.expectOne('/api/v1/documents/doc-1');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toMatchObject({
      casoCode: 'CAS-9',
      compromisoId: 'comp-9',
    });
    req.flush({ document: DOCUMENTO });
    await promesa;
    http.expectNone(() => true);
  });

  it('en modo edición actualiza con PATCH y conserva el contenido previo', async () => {
    const fixture = montar();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);

    fixture.componentRef.setInput('documento', {
      id: 'doc-1',
      codigo: 'RED-2026-001',
      titulo: 'Reporte anterior',
      fecha: '2026-12-20',
      tipo: 'clima_social_general',
      tipoNombre: 'Clima social general',
      anexoNumero: 4,
      estado: 'Cargado',
      estadoUi: 'Cargado',
      resumen: 'Resumen anterior',
      archivo: null,
      tieneArchivo: false,
      validado: null,
      responsableNombre: null,
      casoCode: null,
      casoTitulo: null,
    });
    fixture.componentRef.setInput('contenidoInicial', {
      region: 'Piura',
      c20: 'https://ejemplo.test/reporte.pdf',
    });
    fixture.detectChanges();

    componente.titulo.set('Reporte actualizado');
    componente.resumen.set('Resumen nuevo');
    componente.region.set('Lima');
    componente.ambito.set('Cuenca');
    componente.nivelRiesgo.set('alto');
    componente.contenido.set('Observaciones nuevas');

    let cerrado = false;
    componente.cerrado.subscribe(() => (cerrado = true));

    const promesa = componente.crear();
    const req = http.expectOne('/api/v1/documents/doc-1');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toMatchObject({
      titulo: 'Reporte actualizado',
      tipo: 'clima_social_general',
      fecha: '2026-12-20',
      resumen: 'Resumen nuevo',
      contenido: {
        region: 'Lima',
        ambito: 'Cuenca',
        nivelRiesgo: 'alto',
        c13: 'Resumen nuevo',
        c14: 'Observaciones nuevas',
        c20: 'https://ejemplo.test/reporte.pdf',
      },
    });
    req.flush({ document: DOCUMENTO });
    await promesa;

    expect(cerrado).toBe(true);
    expect(componente.documentoCreado()?.id).toBe('doc-1');
    http.expectNone(() => true);
  });
});
