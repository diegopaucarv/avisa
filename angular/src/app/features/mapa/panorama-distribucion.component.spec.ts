import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import type { FilaDistribucion } from './panorama.agregados';
import { PanoramaDistribucionComponent } from './panorama-distribucion.component';

const FILAS: readonly FilaDistribucion[] = [
  {
    clave: 'ana',
    titulo: 'Ana Pérez',
    valor: 12,
    proporcion: 60,
    regiones: [
      { region: 'Lima', valor: 10 },
      { region: 'Callao', valor: 2 },
    ],
  },
  {
    clave: 'luis',
    titulo: 'Luis Gómez',
    valor: 0,
    proporcion: 0,
    regiones: [],
  },
];

function montar() {
  const fixture = TestBed.createComponent(PanoramaDistribucionComponent);
  fixture.componentRef.setInput('filas', FILAS);
  fixture.componentRef.setInput('variable', 'casos');
  fixture.componentRef.setInput('metrica', 'total');
  fixture.detectChanges();
  return fixture;
}

describe('PanoramaDistribucionComponent: selección desde los chips', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('emite la región del chip pulsado', () => {
    const fixture = montar();
    const emitidas: string[] = [];
    fixture.componentInstance.regionSeleccionada.subscribe((region) => emitidas.push(region));

    const host = fixture.nativeElement as HTMLElement;
    const chips = host.querySelectorAll<HTMLButtonElement>('button.region-chip');
    expect(chips).toHaveLength(2);

    chips[1].click();

    expect(emitidas).toEqual(['Callao']);
  });

  it('deja el chip vacío como texto y no emite al pulsarlo', () => {
    const fixture = montar();
    const emitidas: string[] = [];
    fixture.componentInstance.regionSeleccionada.subscribe((region) => emitidas.push(region));

    const host = fixture.nativeElement as HTMLElement;
    const vacio = host.querySelector('.region-chip-vacia') as HTMLElement;
    expect(vacio.tagName).toBe('SPAN');
    expect(host.querySelectorAll('button.region-chip-vacia')).toHaveLength(0);

    vacio.click();

    expect(emitidas).toEqual([]);
  });
});
