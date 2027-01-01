import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import type { AmbitoGeografico, TerritorioSeleccion } from '../../core/territorio/ambito';
import { AmbitoGeograficoComponent } from './ambito-geografico.component';

const DISTRITO: TerritorioSeleccion = {
  nivel: 'distrito',
  id: 3,
  nombre: 'Iquitos',
  region: 'Loreto',
  provincia: 'Maynas',
  ubigeo: '160101',
};

function montar() {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting()],
  });
  const fixture = TestBed.createComponent(AmbitoGeograficoComponent);
  fixture.detectChanges();
  return fixture;
}

describe('AmbitoGeograficoComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('emite el ámbito derivado al cambiar los territorios', () => {
    const fixture = montar();
    const componente = fixture.componentInstance;
    const emitidos: AmbitoGeografico[] = [];
    componente.cambiado.subscribe((ambito) => emitidos.push(ambito));

    componente.alCambiar([DISTRITO]);

    expect(emitidos).toHaveLength(1);
    expect(emitidos[0]).toEqual({
      territorios: [DISTRITO],
      alcance: 'Distrito',
      region: 'Loreto',
      provincia: 'Maynas',
      distrito: 'Iquitos',
      distritoId: 3,
    });
    expect(componente.resumen()).toBe('Loreto · Maynas · Iquitos');
  });

  it('sin territorios resume Nacional', () => {
    const fixture = montar();
    const componente = fixture.componentInstance;

    componente.alCambiar([]);

    expect(componente.resumen()).toBe('Nacional');
    expect(componente.ambito().alcance).toBe('Nacional');
  });

  it('muestra aviso cuando la región difiere de la del caso', () => {
    const fixture = montar();
    fixture.componentRef.setInput('regionCaso', 'Lima');
    fixture.componentRef.setInput('sujetoAviso', 'del actor');
    fixture.detectChanges();
    const componente = fixture.componentInstance;

    componente.alCambiar([DISTRITO]);
    fixture.detectChanges();

    expect(componente.avisoRegion()).toBe(
      'La región del actor (Loreto) difiere de la del caso (Lima).',
    );
  });

  it('no muestra aviso si la región coincide o se desactiva', () => {
    const fixture = montar();
    fixture.componentRef.setInput('regionCaso', 'Loreto');
    fixture.detectChanges();
    const componente = fixture.componentInstance;

    componente.alCambiar([DISTRITO]);
    expect(componente.avisoRegion()).toBeNull();

    fixture.componentRef.setInput('regionCaso', 'Lima');
    fixture.componentRef.setInput('mostrarAvisoRegion', false);
    fixture.detectChanges();
    expect(componente.avisoRegion()).toBeNull();
  });

  it('sincroniza los territorios iniciales', () => {
    const fixture = montar();
    fixture.componentRef.setInput('inicial', [DISTRITO]);
    fixture.detectChanges();

    expect(fixture.componentInstance.territorios()).toEqual([DISTRITO]);
    expect(fixture.componentInstance.ambito().region).toBe('Loreto');
  });
});
