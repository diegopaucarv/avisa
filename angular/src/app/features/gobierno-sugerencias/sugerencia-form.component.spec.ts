import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { derivarAmbito } from '../../core/territorio/ambito';
import { SugerenciaFormComponent } from './sugerencia-form.component';

function montar() {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting()],
  });
  const fixture = TestBed.createComponent(SugerenciaFormComponent);
  fixture.componentRef.setInput('regiones', [
    { id: 5, nombre: 'Piura' },
    { id: 7, nombre: 'Lima' },
  ]);
  fixture.detectChanges();
  return fixture;
}

describe('SugerenciaFormComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('sintetiza territorios iniciales desde la región o el texto declarado', () => {
    const fixture = montar();
    const componente = fixture.componentInstance;

    componente.formulario.update((form) => ({ ...form, regionId: '5' }));
    expect(componente.territoriosIniciales()).toEqual([
      { nivel: 'region', id: 5, nombre: 'Piura' },
    ]);

    componente.formulario.update((form) => ({
      ...form,
      regionId: '',
      territorioTexto: 'Cuenca del Chira',
    }));
    expect(componente.territoriosIniciales()).toEqual([
      { nivel: 'region', id: 0, nombre: 'Cuenca del Chira' },
    ]);

    componente.formulario.update((form) => ({ ...form, territorioTexto: '' }));
    expect(componente.territoriosIniciales()).toEqual([]);
  });

  it('actualiza región del catálogo y resumen territorial al cambiar el ámbito', () => {
    const fixture = montar();
    const componente = fixture.componentInstance;

    componente.alCambiarAmbito(
      derivarAmbito([
        {
          nivel: 'distrito',
          id: 9,
          nombre: 'Castilla',
          provincia: 'Sullana',
          region: 'Piura',
        },
      ]),
    );
    expect(componente.formulario().regionId).toBe('5');
    expect(componente.formulario().territorioTexto).toBe('Piura · Sullana · Castilla');

    componente.alCambiarAmbito(
      derivarAmbito([{ nivel: 'region', id: 0, nombre: 'Tumbes' }]),
    );
    expect(componente.formulario().regionId).toBe('');
    expect(componente.formulario().territorioTexto).toBe('Tumbes');

    componente.alCambiarAmbito(derivarAmbito([]));
    expect(componente.formulario().regionId).toBe('');
    expect(componente.formulario().territorioTexto).toBe('');
  });

  it('exige región o territorio al guardar una sugerencia territorial', () => {
    const fixture = montar();
    const componente = fixture.componentInstance;

    componente.formulario.update((form) => ({
      ...form,
      entidadTipo: 'territorio',
      titulo: 'Sugerencia territorial',
    }));
    componente.guardar();

    expect(componente.error()).toContain('región');
  });
});
