import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { signal, type Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SesionStore } from '../../core/auth/sesion.store';
import { ActoresPage } from './actores.page';
import { AutoridadesPage } from './autoridades.page';
import type { ActorDirectorio } from './directorio.mapeo';
import { InstitucionesPage } from './instituciones.page';
import type { LocalDirectorio } from './local.mapeo';
import { LocalesPage } from './locales.page';
import { OrganizacionesPage } from './organizaciones.page';

const CATALOGOS = {
  catalogs: {
    tiposActor: [
      { codigo: 'Actor público', etiqueta: 'Actor público' },
      { codigo: 'Actor social', etiqueta: 'Actor social' },
    ],
    regiones: [{ codigo: 'Piura', etiqueta: 'Piura' }],
  },
};

const ACTOR: ActorDirectorio = {
  id: 'a1',
  nombre: 'Actor Nuevo',
  abreviatura: null,
  naturaleza: 'Persona',
  tipo: null,
  funcion: null,
  posicionamiento: null,
  cargo: null,
  nivelGobierno: null,
  categoria: null,
  region: null,
  distrito: null,
  organizacionAncla: null,
  validado: false,
  activo: true,
  clasificacion: 1,
  perfil: null,
  localesDelActor: [],
};

const LOCAL: LocalDirectorio = {
  id: 'l1',
  codigo: 'LOC-001',
  nombre: 'Local Nuevo',
  distritoId: null,
  distrito: null,
  provincia: null,
  region: null,
  direccion: null,
  ubicacionRef: null,
  latitud: null,
  longitud: null,
  aforo: null,
  ingresos: null,
  tieneProyector: null,
  tieneEquiposComputo: null,
  tieneAudioMicro: null,
  responsables: [],
  responsable: null,
  correo: null,
  telefono: null,
  contactoNombre: null,
  contactoCelular: null,
  contactoEmail: null,
  recomendacion: null,
  fotoUrl: null,
  disponible: true,
};

type Montaje<T> = {
  fixture: ComponentFixture<T>;
  navigate: ReturnType<typeof vi.fn>;
  http: HttpTestingController;
};

function montar<T>(componente: Type<T>, params: Record<string, string> = {}): Montaje<T> {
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
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(componente);
  fixture.detectChanges();
  return { fixture, navigate, http: TestBed.inject(HttpTestingController) };
}

/** Responde todas las cargas iniciales con colecciones vacías. */
function responderPendientes(
  http: HttpTestingController,
  fixture: ComponentFixture<unknown>,
  items: readonly unknown[] = [],
): void {
  for (let ronda = 0; ronda < 12; ronda += 1) {
    const pendientes = http.match(() => true);
    if (pendientes.length === 0) break;
    for (const req of pendientes) {
      const url = req.request.url;
      if (url.includes('/v1/catalogs')) {
        req.flush(CATALOGOS);
      } else if (url.includes('/v1/actors/membresias')) {
        req.flush({ items: [], total: 0 });
      } else if (
        url.includes('/v1/actors') ||
        url.includes('/v1/organizaciones') ||
        url.includes('/v1/instituciones') ||
        url.includes('/v1/autoridades') ||
        url.includes('/v1/locales') ||
        url.includes('/v1/media')
      ) {
        req.flush({ items, total: items.length });
      } else {
        req.flush({});
      }
    }
    fixture.detectChanges();
  }
}

function barra(fixture: ComponentFixture<unknown>): HTMLElement {
  return fixture.nativeElement.querySelector('.filter-bar') as HTMLElement;
}

function abrirAvanzada(fixture: ComponentFixture<unknown>): HTMLElement {
  const boton = Array.from(barra(fixture).querySelectorAll('button')).find((elemento) =>
    elemento.textContent?.includes('Búsqueda avanzada'),
  ) as HTMLButtonElement;
  boton.click();
  fixture.detectChanges();
  return fixture.nativeElement.querySelector('.panel-avanzado') as HTMLElement;
}

const PAGINAS: readonly {
  nombre: string;
  componente: Type<unknown>;
  filtros: readonly string[];
  filtroActivo: Record<string, string>;
}[] = [
  {
    nombre: 'actores',
    componente: ActoresPage,
    filtros: ['Tipo', 'Región', 'Por completar'],
    filtroActivo: { tipo: 'Actor social' },
  },
  {
    nombre: 'organizaciones',
    componente: OrganizacionesPage,
    filtros: ['Tipo', 'Priorizado', 'Región', 'Activo', 'Vigencia'],
    filtroActivo: { tipo: 'ASOCIACIÓN' },
  },
  {
    nombre: 'instituciones',
    componente: InstitucionesPage,
    filtros: ['Tipo', 'Estado'],
    filtroActivo: { tipo: 'entidad' },
  },
  {
    nombre: 'autoridades',
    componente: AutoridadesPage,
    filtros: ['Tipo', 'Institución', 'Territorio'],
    filtroActivo: { tipo: 'autoridad' },
  },
  {
    nombre: 'locales',
    componente: LocalesPage,
    filtros: ['Disponible'],
    filtroActivo: { activo: 'true' },
  },
];

describe('Directorio · listados principales', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    TestBed.resetTestingModule();
  });

  for (const pagina of PAGINAS) {
    describe(pagina.nombre, () => {
      it('la barra solo muestra búsqueda, orden y Búsqueda avanzada', () => {
        const { fixture, http } = montar(pagina.componente);
        responderPendientes(http, fixture);

        const barraFiltros = barra(fixture);
        expect(barraFiltros.querySelector('input[type="search"]')).not.toBeNull();
        expect(barraFiltros.querySelector('app-orden-listado')).not.toBeNull();
        expect(barraFiltros.querySelector('.panel-avanzado')).toBeNull();

        const selectsDirectos = Array.from(barraFiltros.children).filter((hijo) =>
          hijo.classList.contains('select-filter'),
        );
        expect(selectsDirectos.length).toBe(0);
        expect(barraFiltros.textContent).toContain('Búsqueda avanzada');
        expect(barraFiltros.textContent).not.toContain('Limpiar filtros');
        for (const etiqueta of pagina.filtros) {
          expect(barraFiltros.textContent).not.toContain(etiqueta);
        }
      });

      it('el botón de búsqueda avanzada muestra cuántos filtros hay activos', () => {
        const { fixture, http } = montar(pagina.componente, pagina.filtroActivo);
        responderPendientes(http, fixture);

        const boton = Array.from(barra(fixture).querySelectorAll('button')).find((elemento) =>
          elemento.textContent?.includes('Búsqueda avanzada'),
        ) as HTMLButtonElement;
        expect(boton.textContent).toContain('· 1');
      });

      it('abre el panel avanzado con los filtros y Limpiar filtros', () => {
        const { fixture, http } = montar(pagina.componente);
        responderPendientes(http, fixture);

        const panel = abrirAvanzada(fixture);
        expect(panel).not.toBeNull();
        for (const etiqueta of pagina.filtros) {
          expect(panel.textContent).toContain(etiqueta);
        }
        expect(panel.textContent).toContain('Limpiar filtros');
      });

      it('el orden por defecto es última modificación y el alfabético escribe sort=nombre:asc', () => {
        const { fixture, navigate, http } = montar(pagina.componente);
        responderPendientes(http, fixture);

        const select = barra(fixture).querySelector(
          'app-orden-listado select',
        ) as HTMLSelectElement;
        expect(select.value).toBe('recent');

        select.value = 'alfabetico';
        select.dispatchEvent(new Event('change'));

        expect(navigate).toHaveBeenCalledWith(
          [],
          expect.objectContaining({
            queryParams: expect.objectContaining({ sort: 'nombre:asc', pagina: null }),
            replaceUrl: true,
          }),
        );
      });

      it('lee sort=nombre:asc de la URL como orden alfabético', () => {
        const { fixture, http } = montar(pagina.componente, { sort: 'nombre:asc' });
        responderPendientes(http, fixture);

        const select = barra(fixture).querySelector(
          'app-orden-listado select',
        ) as HTMLSelectElement;
        expect(select.value).toBe('alfabetico');
      });
    });
  }

  describe('buscar o crear', () => {
    it('actores: Nuevo enfoca el buscador en modo crear sin abrir el alta', async () => {
      const { fixture, http } = montar(ActoresPage);
      responderPendientes(http, fixture);

      const page = fixture.componentInstance;
      const boton = Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll('button'),
      ).find((elemento) => elemento.textContent?.includes('Nuevo actor')) as HTMLButtonElement;
      boton.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
      fixture.detectChanges();

      expect(page.modoCrear()).toBe(true);
      expect(page.altaNaturaleza()).toBeNull();
      const input = (fixture.nativeElement as HTMLElement).querySelector(
        '.filter-bar input[type="search"]',
      ) as HTMLInputElement;
      expect(document.activeElement).toBe(input);
    });

    it('actores: Enter con coincidencia exacta abre el actor existente', () => {
      const { fixture, http } = montar(ActoresPage);
      responderPendientes(http, fixture, [
        { id: 'a1', nombre: 'Actor Uno', naturaleza: 'Persona', activo: true },
      ]);

      const page = fixture.componentInstance;
      const input = (fixture.nativeElement as HTMLElement).querySelector(
        '.filter-bar input[type="search"]',
      ) as HTMLInputElement;
      input.value = 'Actor Uno';
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      fixture.detectChanges();

      expect(page.seleccionado()?.id).toBe('a1');
      expect(page.altaNaturaleza()).toBeNull();
    });

    it('actores: Enter sin coincidencia abre el alta con el texto como nombre', () => {
      const { fixture, http } = montar(ActoresPage);
      responderPendientes(http, fixture);

      const page = fixture.componentInstance;
      const input = (fixture.nativeElement as HTMLElement).querySelector(
        '.filter-bar input[type="search"]',
      ) as HTMLInputElement;
      input.value = 'Actor Nuevo';
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      fixture.detectChanges();

      expect(page.altaNaturaleza()).toBe('persona');
      expect(page.tituloInicial()).toBe('Actor Nuevo');
    });

    it('actores: ?registrar=actor-alta activa el modo crear y enfoca el buscador', () => {
      const { fixture, http } = montar(ActoresPage, { registrar: 'actor-alta' });
      responderPendientes(http, fixture);

      const page = fixture.componentInstance;
      expect(page.modoCrear()).toBe(true);
      expect(page.altaNaturaleza()).toBeNull();
    });

    it('organizaciones: Nueva enfoca el buscador en modo crear sin abrir el alta', async () => {
      const { fixture, http } = montar(OrganizacionesPage);
      responderPendientes(http, fixture);

      const page = fixture.componentInstance;
      const boton = Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll('button'),
      ).find((elemento) =>
        elemento.textContent?.includes('Nueva organización'),
      ) as HTMLButtonElement;
      boton.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
      fixture.detectChanges();

      expect(page.modoCrear()).toBe(true);
      expect(page.altaNaturaleza()).toBeNull();
      const input = (fixture.nativeElement as HTMLElement).querySelector(
        '.filter-bar input[type="search"]',
      ) as HTMLInputElement;
      expect(document.activeElement).toBe(input);
    });

    it('organizaciones: Enter con coincidencia exacta abre la organización existente', () => {
      const { fixture, http } = montar(OrganizacionesPage);
      responderPendientes(http, fixture, [
        { id: 'o1', codigo: 'ORG-1', nombre: 'Organización Uno', activo: true },
      ]);

      const page = fixture.componentInstance;
      const input = (fixture.nativeElement as HTMLElement).querySelector(
        '.filter-bar input[type="search"]',
      ) as HTMLInputElement;
      input.value = 'ORG-1';
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      fixture.detectChanges();

      expect(page.seleccionado()?.id).toBe('o1');
      expect(page.altaNaturaleza()).toBeNull();
    });

    it('organizaciones: Enter sin coincidencia abre el alta con el texto como nombre', () => {
      const { fixture, http } = montar(OrganizacionesPage);
      responderPendientes(http, fixture);

      const page = fixture.componentInstance;
      const input = (fixture.nativeElement as HTMLElement).querySelector(
        '.filter-bar input[type="search"]',
      ) as HTMLInputElement;
      input.value = 'Organización Nueva';
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      fixture.detectChanges();

      expect(page.altaNaturaleza()).toBe('organizacion');
      expect(page.tituloInicial()).toBe('Organización Nueva');
    });

    it('organizaciones: ?alta=organizacion activa el modo crear sin navegar a /nueva', () => {
      const { fixture, navigate, http } = montar(OrganizacionesPage, { alta: 'organizacion' });
      responderPendientes(http, fixture);

      const page = fixture.componentInstance;
      expect(page.modoCrear()).toBe(true);
      expect(page.altaNaturaleza()).toBeNull();
      expect(navigate).not.toHaveBeenCalledWith(
        ['/repositorios/directorio/organizaciones/nueva'],
        expect.anything(),
      );
    });

    it('instituciones: Nueva enfoca el buscador en modo crear sin abrir el alta', async () => {
      const { fixture, http } = montar(InstitucionesPage);
      responderPendientes(http, fixture);

      const page = fixture.componentInstance;
      const boton = Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll('button'),
      ).find((elemento) =>
        elemento.textContent?.includes('Nueva institución'),
      ) as HTMLButtonElement;
      boton.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
      fixture.detectChanges();

      expect(page.modoCrear()).toBe(true);
      expect(page.modalAbierto()).toBe(false);
      const input = (fixture.nativeElement as HTMLElement).querySelector(
        '.filter-bar input[type="search"]',
      ) as HTMLInputElement;
      expect(document.activeElement).toBe(input);
    });

    it('instituciones: Enter con coincidencia exacta abre la institución existente', () => {
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue({ ok: true, json: async () => ({ contactos: [] }) }),
      );
      const { fixture, http } = montar(InstitucionesPage);
      responderPendientes(http, fixture, [
        {
          id: 'i1',
          clave: 'MIN-1',
          siglas: 'MIN',
          nombre: 'Ministerio Uno',
          tipo: 'entidad',
          estado: 'Activo',
          contactos: 0,
        },
      ]);

      const page = fixture.componentInstance;
      const input = (fixture.nativeElement as HTMLElement).querySelector(
        '.filter-bar input[type="search"]',
      ) as HTMLInputElement;
      input.value = 'MIN';
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      fixture.detectChanges();

      expect(page.seleccionada()?.id).toBe('i1');
      expect(page.modalAbierto()).toBe(false);
    });

    it('instituciones: Enter sin coincidencia abre el alta con el texto como nombre', () => {
      const { fixture, http } = montar(InstitucionesPage);
      responderPendientes(http, fixture);

      const page = fixture.componentInstance;
      const input = (fixture.nativeElement as HTMLElement).querySelector(
        '.filter-bar input[type="search"]',
      ) as HTMLInputElement;
      input.value = 'Institución Nueva';
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      fixture.detectChanges();

      expect(page.modalAbierto()).toBe(true);
      expect(page.tituloInicial()).toBe('Institución Nueva');
    });

    it('instituciones: ?registrar=institucion activa el modo crear y enfoca el buscador', () => {
      const { fixture, navigate, http } = montar(InstitucionesPage, {
        registrar: 'institucion',
      });
      responderPendientes(http, fixture);

      const page = fixture.componentInstance;
      expect(page.modoCrear()).toBe(true);
      expect(page.modalAbierto()).toBe(false);
      expect(navigate).toHaveBeenCalledWith(
        [],
        expect.objectContaining({ queryParams: expect.objectContaining({ registrar: null }) }),
      );
    });

    it('locales: Nuevo enfoca el buscador en modo crear sin abrir el alta', async () => {
      const { fixture, http } = montar(LocalesPage);
      responderPendientes(http, fixture);

      const page = fixture.componentInstance;
      const boton = Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll('button'),
      ).find((elemento) => elemento.textContent?.includes('Nuevo local')) as HTMLButtonElement;
      boton.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
      fixture.detectChanges();

      expect(page.modoCrear()).toBe(true);
      expect(page.localModalAbierta()).toBe(false);
      const input = (fixture.nativeElement as HTMLElement).querySelector(
        '.filter-bar input[type="search"]',
      ) as HTMLInputElement;
      expect(document.activeElement).toBe(input);
    });

    it('locales: Enter con coincidencia exacta abre el local existente', () => {
      const { fixture, http } = montar(LocalesPage);
      responderPendientes(http, fixture, [
        { id: 'l1', codigo: 'LOC-1', nombre: 'Local Uno', activo: true },
      ]);

      const page = fixture.componentInstance;
      const input = (fixture.nativeElement as HTMLElement).querySelector(
        '.filter-bar input[type="search"]',
      ) as HTMLInputElement;
      input.value = 'LOC-1';
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      fixture.detectChanges();

      expect(page.seleccionado()?.id).toBe('l1');
      expect(page.localModalAbierta()).toBe(false);
    });

    it('locales: Enter sin coincidencia abre el alta con el texto como nombre', () => {
      const { fixture, http } = montar(LocalesPage);
      responderPendientes(http, fixture);

      const page = fixture.componentInstance;
      const input = (fixture.nativeElement as HTMLElement).querySelector(
        '.filter-bar input[type="search"]',
      ) as HTMLInputElement;
      input.value = 'Local Nuevo';
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      fixture.detectChanges();

      expect(page.localModalAbierta()).toBe(true);
      expect(page.tituloInicial()).toBe('Local Nuevo');
    });

    it('locales: ?registrar=local activa el modo crear y enfoca el buscador', () => {
      const { fixture, navigate, http } = montar(LocalesPage, { registrar: 'local' });
      responderPendientes(http, fixture);

      const page = fixture.componentInstance;
      expect(page.modoCrear()).toBe(true);
      expect(page.localModalAbierta()).toBe(false);
      expect(navigate).toHaveBeenCalledWith(
        [],
        expect.objectContaining({ queryParams: expect.objectContaining({ registrar: null }) }),
      );
    });

    it('autoridades: Nueva enfoca el buscador en modo crear sin abrir el alta', async () => {
      const { fixture, http } = montar(AutoridadesPage);
      responderPendientes(http, fixture);

      const page = fixture.componentInstance;
      const boton = Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll('button'),
      ).find((elemento) =>
        elemento.textContent?.includes('Nueva autoridad'),
      ) as HTMLButtonElement;
      boton.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
      fixture.detectChanges();

      expect(page.modoCrear()).toBe(true);
      expect(page.altaAbierta()).toBe(false);
      const input = (fixture.nativeElement as HTMLElement).querySelector(
        '.filter-bar input[type="search"]',
      ) as HTMLInputElement;
      expect(document.activeElement).toBe(input);
    });

    it('autoridades: Enter con coincidencia exacta abre la autoridad existente', () => {
      const { fixture, http } = montar(AutoridadesPage);
      responderPendientes(http, fixture, [
        { id: 'au1', nombre: 'Autoridad Uno', tipo: 'autoridad', activo: true },
      ]);

      const page = fixture.componentInstance;
      const input = (fixture.nativeElement as HTMLElement).querySelector(
        '.filter-bar input[type="search"]',
      ) as HTMLInputElement;
      input.value = 'Autoridad Uno';
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      fixture.detectChanges();

      expect(page.seleccionada()?.id).toBe('au1');
      expect(page.altaAbierta()).toBe(false);
    });

    it('autoridades: Enter sin coincidencia abre el alta con el texto como nombre', () => {
      const { fixture, http } = montar(AutoridadesPage);
      responderPendientes(http, fixture);

      const page = fixture.componentInstance;
      const input = (fixture.nativeElement as HTMLElement).querySelector(
        '.filter-bar input[type="search"]',
      ) as HTMLInputElement;
      input.value = 'Autoridad Nueva';
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      fixture.detectChanges();

      expect(page.altaAbierta()).toBe(true);
      expect(page.tituloInicial()).toBe('Autoridad Nueva');
    });

    it('autoridades: ?registrar=autoridad activa el modo crear y enfoca el buscador', () => {
      const { fixture, navigate, http } = montar(AutoridadesPage, {
        registrar: 'autoridad',
      });
      responderPendientes(http, fixture);

      const page = fixture.componentInstance;
      expect(page.modoCrear()).toBe(true);
      expect(page.altaAbierta()).toBe(false);
      expect(navigate).toHaveBeenCalledWith(
        [],
        expect.objectContaining({ queryParams: expect.objectContaining({ registrar: null }) }),
      );
    });
  });

  describe('elemento recién creado', () => {
    it('actores marca la primera fila tras un alta', () => {
      const { fixture, http } = montar(ActoresPage);
      responderPendientes(http, fixture);

      const page = fixture.componentInstance;
      page.alCrearActor(ACTOR);

      const listado = http.expectOne(
        (req) =>
          req.url.includes('/api/v1/actors?') && req.url.includes('naturaleza=persona'),
      );
      listado.flush({
        items: [{ id: 'a1', nombre: 'Actor Nuevo', naturaleza: 'Persona', activo: true }],
        total: 1,
      });
      fixture.detectChanges();

      expect(page.recienCreado()).toBe(true);
      const fila = fixture.nativeElement.querySelector('tbody tr') as HTMLElement;
      expect(fila.classList.contains('item-nuevo')).toBe(true);
      responderPendientes(http, fixture);
    });

    it('organizaciones marca la primera fila tras un alta', async () => {
      const { fixture, http } = montar(OrganizacionesPage);
      responderPendientes(http, fixture);

      const page = fixture.componentInstance;
      page.alCrearOrganizacion(ACTOR);

      const listado = http.expectOne((req) => req.url.includes('/api/v1/organizaciones?'));
      listado.flush({
        items: [{ id: 'o1', nombre: 'Organización Nueva', activo: true }],
        total: 1,
      });
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(page.recienCreado()).toBe(true);
      const fila = fixture.nativeElement.querySelector('tbody tr') as HTMLElement;
      expect(fila.classList.contains('item-nuevo')).toBe(true);
      responderPendientes(http, fixture);
    });

    it('instituciones marca la primera fila tras un alta', () => {
      const { fixture, http } = montar(InstitucionesPage);
      responderPendientes(http, fixture);

      const page = fixture.componentInstance;
      page.alGuardarInstitucion();

      const listado = http.expectOne((req) => req.url.includes('/api/v1/instituciones?'));
      listado.flush({
        items: [
          {
            id: 'i1',
            siglas: 'MIN',
            nombre: 'Ministerio Nuevo',
            tipo: 'entidad',
            estado: 'Activo',
            contactos: 0,
          },
        ],
        total: 1,
      });
      fixture.detectChanges();

      expect(page.recienCreado()).toBe(true);
      const fila = fixture.nativeElement.querySelector('tbody tr') as HTMLElement;
      expect(fila.classList.contains('item-nuevo')).toBe(true);
      responderPendientes(http, fixture);
    });

    it('autoridades marca la primera fila tras un alta', () => {
      const { fixture, http } = montar(AutoridadesPage);
      responderPendientes(http, fixture);

      const page = fixture.componentInstance;
      page.alCrearAutoridad();

      const listado = http.expectOne((req) => req.url.includes('/api/v1/autoridades?'));
      listado.flush({
        items: [
          {
            id: 'au1',
            nombre: 'Autoridad Nueva',
            tipo: 'autoridad',
            activo: true,
          },
        ],
        total: 1,
      });
      fixture.detectChanges();

      expect(page.recienCreado()).toBe(true);
      const fila = fixture.nativeElement.querySelector('tbody tr') as HTMLElement;
      expect(fila.classList.contains('item-nuevo')).toBe(true);
      responderPendientes(http, fixture);
    });

    it('locales marca la primera fila tras un alta', async () => {
      const { fixture, http } = montar(LocalesPage);
      responderPendientes(http, fixture);

      const page = fixture.componentInstance;
      page.alGuardarLocal(LOCAL);

      const listado = http.expectOne((req) => req.url.includes('/api/v1/locales?'));
      listado.flush({
        items: [{ id: 'l1', nombre: 'Local Nuevo', activo: true }],
        total: 1,
      });
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(page.recienCreado()).toBe(true);
      const fila = fixture.nativeElement.querySelector('tbody tr') as HTMLElement;
      expect(fila.classList.contains('item-nuevo')).toBe(true);
      responderPendientes(http, fixture);
    });
  });
});
