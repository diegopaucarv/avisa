import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

/**
 * Cadencia de seguimiento: días (1–21) para acciones sensibles o meses (1–10)
 * para compromisos y multisectoriales.
 */
@Component({
  selector: 'app-campo-cadencia',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="form-field form-campo">
      @if (campo() === 'cadenciaDias') {
        <label class="form-label" [attr.for]="idPrefijo() + '-cadencia-dias'">
          Cadencia (días, 0–21)
        </label>
        <input
          [id]="idPrefijo() + '-cadencia-dias'"
          class="form-input"
          type="number"
          min="0"
          max="21"
          [value]="valor() ?? ''"
          [disabled]="soloLectura()"
          (input)="alCambiar($event)"
        />
      } @else {
        <label class="form-label" [attr.for]="idPrefijo() + '-cadencia-meses'">
          Cadencia (meses, 0–10)
        </label>
        <input
          [id]="idPrefijo() + '-cadencia-meses'"
          class="form-input"
          type="number"
          min="0"
          max="10"
          [value]="valor() ?? ''"
          [disabled]="soloLectura()"
          (input)="alCambiar($event)"
        />
      }
    </div>
  `,
  styles: `
    :host {
      display: contents;
    }
    .form-campo {
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 0;
    }
  `,
})
export class CampoCadenciaComponent {
  readonly campo = input.required<'cadenciaDias' | 'cadenciaMeses'>();
  readonly valor = input<number | null>(null);
  readonly soloLectura = input(false);
  readonly idPrefijo = input('campo');

  readonly valorCambio = output<number | null>();

  alCambiar(evento: Event): void {
    const texto = (evento.target as HTMLInputElement).value.trim();
    if (!texto) {
      this.valorCambio.emit(null);
      return;
    }
    const valor = Number(texto);
    this.valorCambio.emit(Number.isFinite(valor) ? Math.trunc(valor) : null);
  }
}
