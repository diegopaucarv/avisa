import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import {
  ActorMultipleComponent,
  etiquetaActorSolicitante,
  type ActorSeleccion,
} from './actor-multiple.component';

const ACTORES: readonly ActorSeleccion[] = [
  { id: 'a-1', nombre: 'Ana Pérez', institucion: 'Federación de Pescadores' },
  { id: 'a-2', nombre: 'Luis Gómez', institucion: 'Gobierno Regional' },
];

function montar(permitirTodos = true) {
  TestBed.configureTestingModule({});
  const fixture = TestBed.createComponent(ActorMultipleComponent);
  fixture.componentRef.setInput('actores', ACTORES);
  fixture.componentRef.setInput('permitirTodos', permitirTodos);
  return fixture;
}

describe('ActorMultipleComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('por defecto selecciona todos los actores disponibles', () => {
    const fixture = montar();
    const componente = fixture.componentInstance;
    const emitidos: string[][] = [];
    componente.cambiado.subscribe((valor) => emitidos.push([...valor]));

    fixture.detectChanges();

    const esperado = ACTORES.map(etiquetaActorSolicitante);
    expect(componente.seleccion()).toEqual(esperado);
    expect(emitidos).toEqual([esperado]);
  });

  it('no selecciona todos si permitirTodos es falso', () => {
    const fixture = montar(false);
    const componente = fixture.componentInstance;
    fixture.detectChanges();

    expect(componente.seleccion()).toEqual([]);
  });

  it('agrega y quita actores emitiendo la selección', () => {
    const fixture = montar(false);
    const componente = fixture.componentInstance;
    const emitidos: string[][] = [];
    componente.cambiado.subscribe((valor) => emitidos.push([...valor]));
    fixture.detectChanges();

    componente.agregar(ACTORES[0]);
    expect(componente.seleccion()).toEqual([etiquetaActorSolicitante(ACTORES[0])]);
    expect(emitidos.at(-1)).toEqual([etiquetaActorSolicitante(ACTORES[0])]);

    componente.quitar(etiquetaActorSolicitante(ACTORES[0]), {
      stopPropagation() {},
    } as unknown as Event);
    expect(componente.seleccion()).toEqual([]);
    expect(emitidos.at(-1)).toEqual([]);
  });

  it('filtra sugerencias por nombre o institución normalizados', () => {
    const fixture = montar(false);
    const componente = fixture.componentInstance;
    fixture.detectChanges();

    componente.alTeclear({ target: { value: 'pescadores' } } as unknown as Event);

    expect(componente.sugerencias().map((actor) => actor.id)).toEqual(['a-1']);
  });

  it('seleccionarTodos y limpiar actualizan la selección', () => {
    const fixture = montar(false);
    const componente = fixture.componentInstance;
    fixture.detectChanges();

    componente.seleccionarTodos();
    expect(componente.seleccion()).toEqual(ACTORES.map(etiquetaActorSolicitante));

    componente.limpiar();
    expect(componente.seleccion()).toEqual([]);
  });

  it('sincroniza una selección explícita del padre', () => {
    const fixture = montar();
    const componente = fixture.componentInstance;
    fixture.componentRef.setInput('seleccionados', [etiquetaActorSolicitante(ACTORES[1])]);
    fixture.detectChanges();

    expect(componente.seleccion()).toEqual([etiquetaActorSolicitante(ACTORES[1])]);
  });
});
