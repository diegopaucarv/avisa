import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { afterEach, describe, expect, it } from 'vitest';

import { SesionStore } from '../../core/auth/sesion.store';
import { aDdMmAaaa, hoyIso, primerDiaDelMes } from '../../core/fecha/zona-horaria';
import { AvisosService } from '../../shared/ui/avisos.service';
import { ExtractoresPage } from './extractores.page';
import type {
  ConfigAutomatica,
  PropuestaEtl,
  RespuestaGruposWhatsapp,
} from './extractores.tipos';

const PALABRAS_CLAVE = {
  alertas_tempranas: ['alerta temprana', 'paro'],
  climas_sociales: ['clima social'],
  compromisos: ['compromiso'],
  actas: ['acta'],
  listas_asistencia: ['lista de asistencia'],
  normativas: ['decreto'],
  reportes_rapidos: ['reporte rápido', 'para revisión'],
};

const EMOJIS = {
  alertas_tempranas: ['🔔'],
  climas_sociales: ['🔔'],
  compromisos: [],
  actas: [],
  listas_asistencia: [],
  normativas: [],
  reportes_rapidos: ['🔔'],
};

const CATEGORIAS = {
  alertas_tempranas: {
    nombre: 'Alertas tempranas',
    tablaDestino: 'core.alertas_tempranas',
    traduccion: { titulo: 'titulo', resumen: 'situacionActual' },
  },
  climas_sociales: {
    nombre: 'Climas sociales',
    tablaDestino: 'core.documentos',
    traduccion: { titulo: 'titulo', resumen: 'resumen' },
  },
  compromisos: {
    nombre: 'Compromisos',
    tablaDestino: 'core.compromisos',
    traduccion: { resumen: 'accion' },
  },
  actas: {
    nombre: 'Actas',
    tablaDestino: 'core.reuniones_dialogo',
    traduccion: { titulo: 'titulo' },
  },
  listas_asistencia: {
    nombre: 'Listas de asistencia',
    tablaDestino: 'core.actores',
    traduccion: { titulo: 'nombre' },
  },
  normativas: {
    nombre: 'Normativas',
    tablaDestino: 'core.documentos',
    traduccion: { titulo: 'titulo' },
  },
  reportes_rapidos: {
    nombre: 'Reportes rápidos',
    tablaDestino: 'core.documentos',
    traduccion: { titulo: 'titulo', fecha: 'fecha', resumen: 'resumen' },
  },
};

const CONFIG: ConfigAutomatica = {
  activo: true,
  cadaHoras: 6,
  grupos: [{ id: '1203630@g.us', nombre: 'Mesa de diálogo' }],
  tipos: ['alertas_tempranas', 'compromisos'],
  palabrasClave: PALABRAS_CLAVE,
  emojis: EMOJIS,
  categorias: CATEGORIAS,
  desde: null,
  hasta: null,
  ultimaEjecucion: '2026-12-30T15:00:00.000Z',
  actualizadoPor: null,
  actualizadoEn: '2026-12-30T14:00:00.000Z',
  proximaEjecucion: '2026-12-30T21:00:00.000Z',
};

const GRUPOS: RespuestaGruposWhatsapp = {
  grupos: [
    { id: '1203630@g.us', nombre: 'Mesa de diálogo', participantes: 12 },
    { id: '1203631@g.us', nombre: 'Comité', participantes: 8 },
  ],
  origen: 'bd',
};

const CORRIDAS = {
  items: [
    {
      id: 'c1',
      punto: 'whatsapp',
      origen: 'manual',
      estado: 'completada',
      propuestas: 2,
      aceptadas: 1,
      descartadas: 0,
      operadorId: null,
      inicio: '2026-12-30T15:00:00.000Z',
      fin: '2026-12-30T15:01:00.000Z',
      error: null,
      payloadJson: {},
    },
  ],
  total: 1,
  page: 1,
  pageSize: 25,
  pagina: 1,
  tamanoPagina: 25,
};

const CORRIDAS_NORMATIVAS = {
  items: [
    {
      id: 'c2',
      punto: 'normativas',
      origen: 'script',
      estado: 'completada',
      propuestas: 3,
      aceptadas: 0,
      descartadas: 0,
      operadorId: null,
      inicio: '2026-12-29T10:00:00.000Z',
      fin: '2026-12-29T10:05:00.000Z',
      error: null,
      payloadJson: {},
    },
  ],
  total: 1,
  page: 1,
  pageSize: 25,
  pagina: 1,
  tamanoPagina: 25,
};

function propuesta(
  id: string,
  punto: string,
  extra: Partial<PropuestaEtl> = {},
): PropuestaEtl {
  return {
    id,
    corridaId: 'c1',
    punto,
    tablaDestino: 'core.alertas_tempranas',
    datosJson: { titulo: `Propuesta ${id}`, tipo: punto, casoCode: 'CS-2026-0001' },
    confianza: 0.85,
    estado: 'pendiente',
    resultado: null,
    resueltoPor: null,
    resueltoEn: null,
    createdAt: '2026-12-30T15:00:00.000Z',
    ...extra,
  };
}

const PROPUESTAS = {
  items: [propuesta('p1', 'alertas_tempranas')],
  total: 1,
  page: 1,
  pageSize: 25,
  pagina: 1,
  tamanoPagina: 25,
};

const PROPUESTAS_NORMATIVAS = {
  items: [
    propuesta('p2', 'normativas', {
      corridaId: 'c2',
      tablaDestino: 'core.documentos',
      datosJson: { titulo: 'DS 149-2026-PCM', tipo: 'normativas' },
      confianza: 0.9,
    }),
  ],
  total: 1,
  page: 1,
  pageSize: 25,
  pagina: 1,
  tamanoPagina: 25,
};

const FUENTES = {
  items: [
    {
      id: 'f1',
      origen: 'El Peruano',
      tipo: 'rss',
      formatos: ['xml'],
      estado: 'activa',
      autorizadaPor: null,
      autorizadaEn: '2026-12-01T00:00:00.000Z',
      ultimaEjecucion: '2026-12-29T10:00:00.000Z',
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-29T10:00:00.000Z',
    },
  ],
  total: 1,
};

const RESUMEN_SYNC = {
  corridaId: 'c3',
  origen: 'manual',
  grupos: 1,
  mensajes: 5,
  propuestas: 3,
  filtrados: 0,
  duplicados: 2,
  tipos: ['alertas_tempranas'],
  desde: '2026-12-01',
  hasta: '2026-12-30',
  errores: [],
  detalleGrupos: [],
};

type OpcionesMontaje = {
  extractor?: 'whatsapp' | 'normativas';
  grupos?: '503' | RespuestaGruposWhatsapp;
  config?: ConfigAutomatica;
  propuestas?: typeof PROPUESTAS;
};

async function montar(rol = 'administrador', opciones: OpcionesMontaje = {}) {
  const queryParamMap = of(
    convertToParamMap(opciones.extractor ? { extractor: opciones.extractor } : {}),
  );

  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideRouter([]),
      { provide: ActivatedRoute, useValue: { queryParamMap } },
      { provide: SesionStore, useValue: { roles: signal([rol]) } },
    ],
  });

  const fixture = TestBed.createComponent(ExtractoresPage);
  fixture.detectChanges();
  const http = TestBed.inject(HttpTestingController);

  const puedeEditar = rol !== 'consulta_lectura';
  if (puedeEditar) {
    const reqConfig = http.expectOne(
      (req) => req.url === '/api/v1/extraccion/automatica',
    );
    reqConfig.flush(opciones.config ?? CONFIG);

    const reqGrupos = http.expectOne(
      (req) => req.url === '/api/v1/extraccion/whatsapp/grupos',
    );
    if (opciones.grupos === '503') {
      reqGrupos.flush(
        {
          detail: 'La extracción de WhatsApp no está configurada (WAHA_URL, WAHA_API_KEY).',
          code: 'EXTRACCION_NO_CONFIGURADA',
        },
        { status: 503, statusText: 'Service Unavailable' },
      );
    } else {
      reqGrupos.flush(opciones.grupos ?? GRUPOS);
    }
  }

  const extractor = opciones.extractor ?? 'whatsapp';
  if (extractor === 'whatsapp') {
    const reqCorridas = http.expectOne(
      (req) => req.url === '/api/v1/extraccion/corridas',
    );
    expect(reqCorridas.request.params.get('punto')).toBe('whatsapp');
    expect(reqCorridas.request.params.get('pagina')).toBe('1');
    expect(reqCorridas.request.params.get('tamano')).toBe('25');
    reqCorridas.flush(CORRIDAS);

    const reqPropuestas = http.expectOne(
      (req) => req.url === '/api/v1/etl/propuestas',
    );
    expect(reqPropuestas.request.params.get('estado')).toBe('pendiente');
    expect(reqPropuestas.request.params.get('corridaPunto')).toBe('whatsapp');
    reqPropuestas.flush(opciones.propuestas ?? PROPUESTAS);
  } else {
    const reqCorridas = http.expectOne((req) => req.url === '/api/v1/etl/corridas');
    expect(reqCorridas.request.params.get('punto')).toBe('normativas');
    reqCorridas.flush(CORRIDAS_NORMATIVAS);

    const reqPropuestas = http.expectOne(
      (req) => req.url === '/api/v1/etl/propuestas',
    );
    expect(reqPropuestas.request.params.get('estado')).toBe('pendiente');
    expect(reqPropuestas.request.params.get('corridaPunto')).toBe('normativas');
    reqPropuestas.flush(PROPUESTAS_NORMATIVAS);

    const reqFuentes = http.expectOne((req) => req.url === '/api/v1/etl/fuentes');
    expect(reqFuentes.request.params.get('tipo')).toBe('rss');
    reqFuentes.flush(FUENTES);
  }

  await asentar(fixture);
  return { fixture, http };
}

function textoBoton(
  host: HTMLElement,
  etiqueta: string,
): HTMLButtonElement | undefined {
  return Array.from(host.querySelectorAll('button')).find(
    (boton) => boton.textContent?.trim() === etiqueta,
  );
}

async function asentar(fixture: {
  whenStable(): Promise<unknown>;
  detectChanges(): void;
}): Promise<void> {
  await fixture.whenStable();
  await new Promise((resolve) => setTimeout(resolve, 0));
  fixture.detectChanges();
}

describe('ExtractoresPage', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('muestra la cabecera, las pestañas y los accesos de administración', async () => {
    const { fixture } = await montar();
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('h1')?.textContent).toContain('Extractores automáticos');
    expect(host.querySelector('a[href="/administracion/etl"]')).not.toBeNull();
    expect(host.querySelector('a[href="/entrada/procesar"]')).toBeNull();

    const pestanas = Array.from(host.querySelectorAll('[role="tab"]')).map((boton) =>
      boton.textContent?.trim(),
    );
    expect(pestanas).toEqual(['WhatsApp', 'Normativas (FEN)']);
    expect(host.querySelector('#panel-whatsapp')).not.toBeNull();
    expect(host.querySelector('#panel-normativas')).toBeNull();
  });

  it('carga la configuración, los grupos y las propuestas pendientes', async () => {
    const { fixture } = await montar();
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent).toContain('Configurado');
    expect(host.textContent).toContain('Mesa de diálogo');
    expect(host.textContent).toContain('1203630@g.us');
    expect(host.textContent).toContain('Comité');
    expect(host.textContent).toContain('1203631@g.us');
    expect(host.textContent).toContain('Última ejecución');
    expect(host.textContent).toContain('Próxima ejecución');

    expect(host.querySelectorAll('app-tabla')).toHaveLength(2);
    expect(host.querySelectorAll('app-tabla')[0]?.querySelectorAll('tbody tr')).toHaveLength(1);
    expect(host.querySelectorAll('app-tabla')[1]?.querySelectorAll('tbody tr')).toHaveLength(1);

    expect(host.textContent).toContain('Alertas tempranas');
    expect(host.textContent).toContain('core.alertas_tempranas');
    expect(host.textContent).toContain('Pendiente');
    expect(host.textContent).toContain('Revisar');
    expect(host.textContent).toContain('Copiar texto');
    expect(host.textContent).toContain('Eliminar');
  });

  it('usa el mes actual como rango de fechas por defecto', async () => {
    const { fixture } = await montar();
    const host = fixture.nativeElement as HTMLElement;

    const hoy = hoyIso();
    const desde = host.querySelector<HTMLInputElement>('#extractor-rango-desde');
    const hasta = host.querySelector<HTMLInputElement>('#extractor-rango-hasta');

    expect(desde?.value).toBe(aDdMmAaaa(primerDiaDelMes(hoy)));
    expect(hasta?.value).toBe(aDdMmAaaa(hoy));

    const atajoMes = Array.from(
      host.querySelectorAll<HTMLButtonElement>('app-rango-fechas .atajo'),
    ).find((boton) => boton.textContent?.trim() === 'Mes actual');
    expect(atajoMes).toBeTruthy();
  });

  it('ofrece las categorías visibles y marca las configuradas', async () => {
    const { fixture } = await montar();
    const host = fixture.nativeElement as HTMLElement;

    const etiquetas = Array.from(host.querySelectorAll('.extractor-tipo')).map(
      (label) => label.textContent?.trim(),
    );
    expect(etiquetas).toEqual(['Alertas tempranas', 'Climas sociales', 'Reportes rápidos']);

    const marcados = Array.from(
      host.querySelectorAll<HTMLInputElement>('.extractor-tipo input'),
    )
      .filter((input) => input.checked)
      .map((input) => input.closest('label')?.textContent?.trim());
    expect(marcados).toEqual(['Alertas tempranas']);
  });

  it('guarda la configuración con PATCH y envía grupos, tipos y rango', async () => {
    const { fixture, http } = await montar();
    const host = fixture.nativeElement as HTMLElement;
    const avisos = TestBed.inject(AvisosService);

    const form = host.querySelector<HTMLFormElement>('form.extractor-form');
    expect(form).not.toBeNull();
    form?.dispatchEvent(new Event('submit'));

    const req = http.expectOne('/api/v1/extraccion/automatica');
    expect(req.request.method).toBe('PATCH');
    const hoy = hoyIso();
    expect(req.request.body).toEqual({
      activo: false,
      cadaHoras: 6,
      grupos: [{ id: '1203630@g.us', nombre: 'Mesa de diálogo' }],
      tipos: ['alertas_tempranas'],
      palabrasClave: PALABRAS_CLAVE,
      emojis: EMOJIS,
      categorias: CATEGORIAS,
      desde: primerDiaDelMes(hoy),
      hasta: hoy,
    });
    req.flush(CONFIG);
    await asentar(fixture);

    expect(avisos.avisos().some((aviso) => aviso.titulo === 'Configuración guardada')).toBe(
      true,
    );
  });

  it('autoguarda las palabras clave al editarlas en su textbox', async () => {
    const { fixture, http } = await montar();
    const host = fixture.nativeElement as HTMLElement;
    const hoy = hoyIso();

    const input = host.querySelectorAll<HTMLInputElement>('.extractor-palabras')[0];
    expect(input).toBeTruthy();
    input.value = 'paro, sequía, 🔔, ⚠️';
    input.dispatchEvent(new Event('change'));

    const req = http.expectOne('/api/v1/extraccion/automatica');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({
      grupos: [{ id: '1203630@g.us', nombre: 'Mesa de diálogo' }],
      tipos: ['alertas_tempranas'],
      palabrasClave: { ...PALABRAS_CLAVE, alertas_tempranas: ['paro', 'sequía'] },
      emojis: { ...EMOJIS, alertas_tempranas: ['🔔', '⚠️'] },
      categorias: CATEGORIAS,
      desde: primerDiaDelMes(hoy),
      hasta: hoy,
    });
    req.flush({
      ...CONFIG,
      palabrasClave: { ...PALABRAS_CLAVE, alertas_tempranas: ['paro', 'sequía'] },
      emojis: { ...EMOJIS, alertas_tempranas: ['🔔', '⚠️'] },
    });
    await asentar(fixture);

    expect(host.textContent).toContain('Cambios guardados automáticamente.');
    expect(input.value).toBe('paro, sequía, 🔔, ⚠️');
  });

  it('autoguarda los checkboxes de grupos y categorías', async () => {
    const { fixture, http } = await montar();
    const host = fixture.nativeElement as HTMLElement;
    const hoy = hoyIso();

    const grupos = host.querySelectorAll<HTMLInputElement>('.extractor-grupo input');
    expect(grupos).toHaveLength(2);
    grupos[1].checked = true;
    grupos[1].dispatchEvent(new Event('change'));

    const reqGrupo = http.expectOne('/api/v1/extraccion/automatica');
    expect(reqGrupo.request.method).toBe('PATCH');
    expect(reqGrupo.request.body).toEqual({
      grupos: [
        { id: '1203630@g.us', nombre: 'Mesa de diálogo' },
        { id: '1203631@g.us', nombre: 'Comité' },
      ],
      tipos: ['alertas_tempranas'],
      palabrasClave: PALABRAS_CLAVE,
      emojis: EMOJIS,
      categorias: CATEGORIAS,
      desde: primerDiaDelMes(hoy),
      hasta: hoy,
    });
    reqGrupo.flush({
      ...CONFIG,
      grupos: [
        { id: '1203630@g.us', nombre: 'Mesa de diálogo' },
        { id: '1203631@g.us', nombre: 'Comité' },
      ],
    });
    await asentar(fixture);

    const tipos = host.querySelectorAll<HTMLInputElement>('.extractor-tipo input');
    expect(tipos).toHaveLength(3);
    tipos[1].checked = true;
    tipos[1].dispatchEvent(new Event('change'));

    const reqTipo = http.expectOne('/api/v1/extraccion/automatica');
    const cuerpo = reqTipo.request.body as {
      grupos: readonly { id: string; nombre: string }[];
      tipos: readonly string[];
    };
    expect(cuerpo.grupos.map((grupo) => grupo.id)).toEqual([
      '1203630@g.us',
      '1203631@g.us',
    ]);
    expect(cuerpo.tipos).toEqual(['alertas_tempranas', 'climas_sociales']);
    reqTipo.flush({
      ...CONFIG,
      grupos: [
        { id: '1203630@g.us', nombre: 'Mesa de diálogo' },
        { id: '1203631@g.us', nombre: 'Comité' },
      ],
      tipos: ['alertas_tempranas', 'climas_sociales'],
    });
    await asentar(fixture);

    expect(host.textContent).toContain('Cambios guardados automáticamente.');
  });

  it('encola un segundo autoguardado si se edita otra categoría mientras se guarda', async () => {
    const { fixture, http } = await montar();
    const host = fixture.nativeElement as HTMLElement;
    const inputs = host.querySelectorAll<HTMLInputElement>('.extractor-palabras');

    inputs[0].value = 'paro';
    inputs[0].dispatchEvent(new Event('change'));
    const primero = http.expectOne('/api/v1/extraccion/automatica');
    inputs[1].value = 'clima social, bloqueo';
    inputs[1].dispatchEvent(new Event('change'));
    expect(http.match('/api/v1/extraccion/automatica')).toHaveLength(0);

    primero.flush({
      ...CONFIG,
      palabrasClave: { ...PALABRAS_CLAVE, alertas_tempranas: ['paro'] },
      emojis: { ...EMOJIS, alertas_tempranas: [] },
    });
    await asentar(fixture);

    const segundo = http.expectOne('/api/v1/extraccion/automatica');
    const cuerpo = segundo.request.body as {
      palabrasClave: Record<string, readonly string[]>;
    };
    expect(cuerpo.palabrasClave['alertas_tempranas']).toEqual(['paro']);
    expect(cuerpo.palabrasClave['climas_sociales']).toEqual(['clima social', 'bloqueo']);
    segundo.flush({
      ...CONFIG,
      palabrasClave: {
        ...PALABRAS_CLAVE,
        alertas_tempranas: ['paro'],
        climas_sociales: ['clima social', 'bloqueo'],
      },
      emojis: { ...EMOJIS, alertas_tempranas: [] },
    });
    await asentar(fixture);

    expect(host.textContent).toContain('Cambios guardados automáticamente.');
  });

  it('autoguarda también para roles con edición que no son administrador', async () => {
    const { fixture, http } = await montar('sectorista');
    const host = fixture.nativeElement as HTMLElement;
    const hoy = hoyIso();

    const input = host.querySelectorAll<HTMLInputElement>('.extractor-palabras')[0];
    expect(input.readOnly).toBe(false);
    input.value = 'paro';
    input.dispatchEvent(new Event('change'));

    const req = http.expectOne('/api/v1/extraccion/automatica');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({
      grupos: [{ id: '1203630@g.us', nombre: 'Mesa de diálogo' }],
      tipos: ['alertas_tempranas'],
      palabrasClave: { ...PALABRAS_CLAVE, alertas_tempranas: ['paro'] },
      emojis: { ...EMOJIS, alertas_tempranas: [] },
      categorias: CATEGORIAS,
      desde: primerDiaDelMes(hoy),
      hasta: hoy,
    });
    req.flush({
      ...CONFIG,
      palabrasClave: { ...PALABRAS_CLAVE, alertas_tempranas: ['paro'] },
      emojis: { ...EMOJIS, alertas_tempranas: [] },
    });
    await asentar(fixture);

    expect(host.textContent).toContain('Cambios guardados automáticamente.');
  });

  it('ejecuta la extracción manual con POST sincronizar?forzar=1 y muestra el resumen', async () => {
    const { fixture, http } = await montar();
    const host = fixture.nativeElement as HTMLElement;

    const extraer = textoBoton(host, 'Extraer ahora');
    expect(extraer).toBeTruthy();
    expect(extraer?.disabled).toBe(false);
    extraer?.click();

    const req = http.expectOne(
      (peticion) => peticion.url === '/api/v1/extraccion/whatsapp/sincronizar',
    );
    expect(req.request.method).toBe('POST');
    expect(req.request.params.get('forzar')).toBe('1');
    req.flush(RESUMEN_SYNC);
    await new Promise((resolve) => setTimeout(resolve, 0));

    http
      .expectOne((peticion) => peticion.url === '/api/v1/extraccion/automatica')
      .flush(CONFIG);
    http
      .expectOne((peticion) => peticion.url === '/api/v1/extraccion/corridas')
      .flush(CORRIDAS);
    http
      .expectOne((peticion) => peticion.url === '/api/v1/etl/propuestas')
      .flush(PROPUESTAS);

    await asentar(fixture);

    expect(host.textContent).toContain('Resultado de la extracción');
    expect(host.textContent).toContain('3 propuestas');
    expect(host.textContent).toContain('2 duplicados');
    expect(host.textContent).toContain('0 error(es)');
  });

  it('muestra «Detener extracción» mientras extrae y cancela la corrida en el servidor', async () => {
    const { fixture, http } = await montar();
    const host = fixture.nativeElement as HTMLElement;

    textoBoton(host, 'Extraer ahora')?.click();
    const req = http.expectOne(
      (peticion) => peticion.url === '/api/v1/extraccion/whatsapp/sincronizar',
    );
    const corridaId = req.request.params.get('corridaId');
    expect(corridaId).toBeTruthy();
    await asentar(fixture);

    const detener = textoBoton(host, 'Detener extracción');
    expect(detener).toBeTruthy();
    detener?.click();
    expect(req.cancelled).toBe(true);

    const reqCancelar = http.expectOne(
      (peticion) =>
        peticion.url === `/api/v1/etl/corridas/${corridaId}/cancelar`,
    );
    expect(reqCancelar.request.method).toBe('POST');
    reqCancelar.flush({
      corrida: { ...CORRIDAS.items[0], id: corridaId, estado: 'cancelada' },
    });

    await asentar(fixture);
    expect(textoBoton(host, 'Extraer ahora')).toBeTruthy();
  });

  it('consulta el progreso de la corrida y pinta la barra mientras extrae', async () => {
    const { fixture, http } = await montar();
    const host = fixture.nativeElement as HTMLElement;

    textoBoton(host, 'Extraer ahora')?.click();
    const req = http.expectOne(
      (peticion) => peticion.url === '/api/v1/extraccion/whatsapp/sincronizar',
    );
    const corridaId = req.request.params.get('corridaId');
    expect(corridaId).toBeTruthy();
    await asentar(fixture);

    const reqProgreso = http.expectOne(
      (peticion) => peticion.url === `/api/v1/etl/corridas/${corridaId}`,
    );
    expect(reqProgreso.request.method).toBe('GET');
    reqProgreso.flush({
      corrida: {
        ...CORRIDAS.items[0],
        id: corridaId,
        estado: 'en_curso',
        payloadJson: {
          progreso: {
            fase: 'descargando',
            actual: 1,
            total: 2,
            mensaje: 'Descargando mensajes de Mesa de diálogo…',
          },
        },
      },
    });
    await asentar(fixture);

    expect(host.textContent).toContain('Descargando mensajes de Mesa de diálogo…');
    expect(host.textContent).toContain('1 / 2 · 50%');
    expect(host.querySelector('[role="progressbar"]')).not.toBeNull();

    req.flush(RESUMEN_SYNC);
    await new Promise((resolve) => setTimeout(resolve, 0));
    http
      .expectOne((peticion) => peticion.url === '/api/v1/extraccion/automatica')
      .flush(CONFIG);
    http
      .expectOne((peticion) => peticion.url === '/api/v1/extraccion/corridas')
      .flush(CORRIDAS);
    http
      .expectOne((peticion) => peticion.url === '/api/v1/etl/propuestas')
      .flush(PROPUESTAS);
    await asentar(fixture);

    expect(host.querySelector('[role="progressbar"]')).toBeNull();
  });

  it('descarta una propuesta con el botón Eliminar de la fila', async () => {
    const { fixture, http } = await montar();
    const host = fixture.nativeElement as HTMLElement;

    const propuestasTabla = host.querySelectorAll('app-tabla')[1];
    const eliminar = Array.from(propuestasTabla?.querySelectorAll('button') ?? []).find(
      (boton) => boton.textContent?.trim() === 'Eliminar',
    );
    expect(eliminar).toBeTruthy();
    eliminar?.click();

    const reqPatch = http.expectOne('/api/v1/etl/propuestas/p1');
    expect(reqPatch.request.method).toBe('PATCH');
    expect(reqPatch.request.body).toEqual({ estado: 'descartada' });
    reqPatch.flush({ propuesta: { ...PROPUESTAS.items[0], estado: 'descartada' } });
    await new Promise((resolve) => setTimeout(resolve, 0));

    http
      .expectOne((peticion) => peticion.url === '/api/v1/extraccion/corridas')
      .flush(CORRIDAS);
    await asentar(fixture);

    const avisos = TestBed.inject(AvisosService);
    expect(avisos.avisos().some((aviso) => aviso.titulo === 'Propuesta descartada')).toBe(true);
  });

  it('bloquea aplicar una alerta sin título y muestra el aviso antes de llamar a la API', async () => {
    const sinTitulo = {
      items: [
        propuesta('p1', 'alertas_tempranas', {
          datosJson: { titulo: '', tipo: 'alertas_tempranas', casoCode: '' },
        }),
      ],
      total: 1,
      page: 1,
      pageSize: 25,
      pagina: 1,
      tamanoPagina: 25,
    };
    const { fixture, http } = await montar('administrador', { propuestas: sinTitulo });
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent).toContain('Falta título para aplicar la propuesta');
    const propuestasTabla = host.querySelectorAll('app-tabla')[1];
    const checkbox = propuestasTabla?.querySelector<HTMLInputElement>(
      'tbody input[type="checkbox"]',
    );
    checkbox?.click();
    await asentar(fixture);
    const aplicar = textoBoton(host, 'Aplicar seleccionadas');
    expect(aplicar?.disabled).toBe(true);
    expect(aplicar?.getAttribute('title')).toContain('Falta título');
    http.expectNone('/api/v1/etl/propuestas/aplicar');
  });

  it('permite aplicar una alerta sin caso', async () => {
    const sinCaso = {
      items: [
        propuesta('p1', 'alertas_tempranas', {
          datosJson: { titulo: 'Alerta sin caso', tipo: 'alertas_tempranas', casoCode: '' },
        }),
      ],
      total: 1,
      page: 1,
      pageSize: 25,
      pagina: 1,
      tamanoPagina: 25,
    };
    const { fixture } = await montar('administrador', { propuestas: sinCaso });
    const host = fixture.nativeElement as HTMLElement;

    const propuestasTabla = host.querySelectorAll('app-tabla')[1];
    const checkbox = propuestasTabla?.querySelector<HTMLInputElement>(
      'tbody input[type="checkbox"]',
    );
    checkbox?.click();
    await asentar(fixture);
    const aplicar = textoBoton(host, 'Aplicar seleccionadas');
    expect(aplicar?.disabled).toBe(false);
  });

  it('aplica las propuestas seleccionadas en lote', async () => {
    const { fixture, http } = await montar();
    const host = fixture.nativeElement as HTMLElement;

    const propuestasTabla = host.querySelectorAll('app-tabla')[1];
    const checkbox = propuestasTabla?.querySelector<HTMLInputElement>(
      'tbody input[type="checkbox"]',
    );
    checkbox?.click();
    await asentar(fixture);
    const aplicar = textoBoton(host, 'Aplicar seleccionadas');
    expect(aplicar?.disabled).toBe(false);
    aplicar?.click();

    const reqAplicar = http.expectOne('/api/v1/etl/propuestas/aplicar');
    expect(reqAplicar.request.method).toBe('POST');
    expect(reqAplicar.request.body).toEqual({ ids: ['p1'] });
    reqAplicar.flush({
      aplicadas: 1,
      errores: 0,
      resultados: [
        {
          id: 'p1',
          punto: 'alertas_tempranas',
          tablaDestino: 'core.alertas_tempranas',
          ok: true,
          estado: 'aplicada',
          codigo: null,
          resultado: 'Alerta creada',
          registroId: 'r1',
        },
      ],
      corridaId: null,
    });
    await new Promise((resolve) => setTimeout(resolve, 0));

    http
      .expectOne((peticion) => peticion.url === '/api/v1/etl/propuestas')
      .flush({ ...PROPUESTAS, items: [], total: 0 });
    http
      .expectOne((peticion) => peticion.url === '/api/v1/extraccion/corridas')
      .flush(CORRIDAS);
    await asentar(fixture);

    expect(host.textContent).toContain('Resultado de la aplicación');
    expect(host.textContent).toContain('1 aplicada(s)');
  });

  it('abre la propuesta de alerta en el panel lateral sin cambiar de vista', async () => {
    const propuestasMultiples = {
      items: [
        propuesta('p1', 'alertas_tempranas'),
        propuesta('p2', 'climas_sociales'),
      ],
      total: 2,
      page: 1,
      pageSize: 25,
      pagina: 1,
      tamanoPagina: 25,
    };
    const { fixture } = await montar('administrador', { propuestas: propuestasMultiples });
    const host = fixture.nativeElement as HTMLElement;

    const propuestasTabla = host.querySelectorAll('app-tabla')[1];
    const revisar = Array.from(propuestasTabla?.querySelectorAll('button') ?? []).find(
      (boton) => boton.textContent?.trim() === 'Revisar',
    );
    revisar?.click();
    await asentar(fixture);

    expect(host.querySelector('app-alerta-panel')).not.toBeNull();
  });

  it('muestra el estado no configurado si grupos responde 503', async () => {
    const { fixture } = await montar('administrador', { grupos: '503' });
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent).toContain('No configurado');
    expect(host.textContent).toContain('El acceso a WhatsApp no está configurado.');
    expect(host.querySelector('a[href="/entrada/extraccion"]')).toBeNull();

    const extraer = textoBoton(host, 'Extraer ahora');
    expect(extraer?.disabled).toBe(true);
    expect(extraer?.getAttribute('title')).toContain('El acceso a WhatsApp no está configurado.');
  });

  it('permite guardar y deshabilita extraer para un rol no administrador con edición', async () => {
    const { fixture } = await montar('sectorista');
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('a[href="/administracion/etl"]')).toBeNull();
    expect(host.querySelector('a[href="/entrada/procesar"]')).toBeNull();

    const guardar = textoBoton(host, 'Guardar configuración');
    expect(guardar?.disabled).toBe(false);

    const extraer = textoBoton(host, 'Extraer ahora');
    expect(extraer?.disabled).toBe(true);
    expect(extraer?.getAttribute('title')).toContain('Sólo administración');
  });

  it('oculta la configuración para un rol sin permiso de edición', async () => {
    const { fixture } = await montar('consulta_lectura');
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent).toContain(
      'Su rol no permite ver ni configurar la extracción automática de WhatsApp.',
    );
    expect(host.querySelector('form.extractor-form')).toBeNull();
    expect(host.querySelectorAll('app-tabla')).toHaveLength(2);

    const aplicar = textoBoton(host, 'Aplicar seleccionadas');
    expect(aplicar?.disabled).toBe(true);
    expect(aplicar?.getAttribute('title')).toContain('Su rol no permite aplicar propuestas.');
  });

  it('abre Normativas (FEN) con ?extractor=normativas y muestra el runner Python', async () => {
    const { fixture } = await montar('administrador', { extractor: 'normativas' });
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('#panel-normativas')).not.toBeNull();
    expect(host.querySelector('#panel-whatsapp')).toBeNull();
    expect(host.textContent).toContain('Normativas (FEN)');
    expect(host.textContent).toContain('Runner Python');
    expect(host.textContent).toContain('El runner es el script Python.');
    expect(host.textContent).toContain('Fuentes autorizadas (RSS)');
    expect(host.textContent).toContain('El Peruano');
    expect(host.textContent).toContain('Completada');

    const ejecutar = textoBoton(host, 'Ejecutar ahora');
    expect(ejecutar?.disabled).toBe(true);
    expect(ejecutar?.getAttribute('title')).toContain('Falta el endpoint');

    const propuestasTabla = host.querySelectorAll('app-tabla')[1];
    const revisar = Array.from(propuestasTabla?.querySelectorAll('button') ?? []).find(
      (boton) => boton.textContent?.trim() === 'Revisar',
    );
    expect(revisar).toBeTruthy();
  });

  it('cambia de pestaña y recarga corridas y propuestas del extractor', async () => {
    const { fixture, http } = await montar();
    const host = fixture.nativeElement as HTMLElement;

    const tab = host.querySelector<HTMLButtonElement>('[data-tab="normativas"]');
    expect(tab).not.toBeNull();
    tab?.click();
    fixture.detectChanges();

    const reqCorridas = http.expectOne((req) => req.url === '/api/v1/etl/corridas');
    expect(reqCorridas.request.params.get('punto')).toBe('normativas');
    reqCorridas.flush(CORRIDAS_NORMATIVAS);

    const reqPropuestas = http.expectOne(
      (req) => req.url === '/api/v1/etl/propuestas',
    );
    expect(reqPropuestas.request.params.get('corridaPunto')).toBe('normativas');
    reqPropuestas.flush(PROPUESTAS_NORMATIVAS);

    const reqFuentes = http.expectOne((req) => req.url === '/api/v1/etl/fuentes');
    expect(reqFuentes.request.params.get('tipo')).toBe('rss');
    reqFuentes.flush(FUENTES);

    await asentar(fixture);

    expect(host.querySelector('#panel-normativas')).not.toBeNull();
    expect(host.textContent).toContain('Runner Python');
    expect(host.textContent).toContain('El Peruano');
  });
});
