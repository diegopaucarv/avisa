import { HttpClient } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';

import { urlApi } from '../../core/config/entorno';
import { aErrorApi } from '../../core/http/errores';
import { CapacidadesService } from '../../core/permisos/capacidades.service';
import { IconoComponent } from '../../shared/ui/icono.component';
import {
  aDetalleDocumento,
  type AltaDocumento,
  type Documento,
} from '../documentos/documento.mapeo';
import { parsearReporteRapido } from './reporte-rapido.parser';

/**
 * Reporte rápido (formato WhatsApp OAIPCS).
 *
 * La persona pega el mensaje, el parser llena el formulario como propuesta y
 * ella revisa/edita antes de guardar. El alta canónica es un documento de
 * `core.documentos` con tipo `reporte_rapido`; las secciones viajan en
 * `contenido_json` (`contenido` en el cuerpo de `POST /v1/documents`).
 */
@Component({
  selector: 'app-reporte-rapido',
  imports: [RouterLink, IconoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="view-body reporte-rapido" aria-labelledby="titulo-reporte-rapido">
      <header class="view-head">
        <div>
          <h1 id="titulo-reporte-rapido">Reporte rápido</h1>
          <p class="reporte-rapido-descripcion">
            Pegue el reporte rápido de WhatsApp, revise los campos extraídos y guárdelo como
            documento <code>reporte_rapido</code>. Nada se guarda hasta que usted lo confirme.
          </p>
        </div>
        <div class="view-actions">
          <a class="button-secondary" routerLink="/repositorios/resultados">
            Volver a Resultados
          </a>
        </div>
      </header>

      <section class="reporte-rapido-bloque" aria-labelledby="reporte-rapido-pegar">
        <h2 id="reporte-rapido-pegar">1 · Pegar reporte rápido</h2>
        <label class="form-field">
          <span class="form-label">Texto del reporte rápido (WhatsApp)</span>
          <textarea
            class="form-textarea"
            rows="10"
            placeholder="Pegue aquí el mensaje que empieza con «REPORTE RÁPIDO | OAIPCS - …»"
            [value]="textoPegado()"
            (input)="textoPegado.set(valorDe($event))"
          ></textarea>
        </label>
        <div class="reporte-rapido-acciones">
          <button
            type="button"
            class="button-primary"
            [disabled]="!textoPegado().trim()"
            (click)="analizar()"
          >
            <app-icono nombre="documentos" [tamano]="14" />
            Analizar reporte
          </button>
          <button
            type="button"
            class="button-secondary"
            [disabled]="!textoPegado().trim()"
            (click)="limpiarTexto()"
          >
            Limpiar texto
          </button>
        </div>
        @if (aviso(); as mensaje) {
          <p class="form-hint" role="status">{{ mensaje }}</p>
        }
        @if (error(); as mensaje) {
          <p class="form-error" role="alert">{{ mensaje }}</p>
        }
      </section>

      <section class="reporte-rapido-bloque" aria-labelledby="reporte-rapido-revision">
        <h2 id="reporte-rapido-revision">2 · Revisión y edición</h2>
        <form class="reporte-rapido-form" (submit)="guardar($event)">
          <div class="reporte-rapido-grid">
            <label class="form-field reporte-rapido-ancho">
              <span class="form-label campo-obligatorio">Título</span>
              <input
                class="form-input"
                type="text"
                maxlength="255"
                required
                placeholder="Reunión de articulación — …"
                [value]="titulo()"
                (input)="titulo.set(valorDe($event))"
              />
            </label>
            <label class="form-field">
              <span class="form-label">Fecha</span>
              <input
                class="form-input"
                type="date"
                [value]="fecha()"
                (input)="fecha.set(valorDe($event))"
              />
            </label>
            <label class="form-field">
              <span class="form-label">Hora</span>
              <input
                class="form-input"
                type="text"
                maxlength="40"
                placeholder="09:30"
                [value]="hora()"
                (input)="hora.set(valorDe($event))"
              />
            </label>
            <label class="form-field reporte-rapido-ancho">
              <span class="form-label">Lugar o modalidad</span>
              <input
                class="form-input"
                type="text"
                maxlength="255"
                placeholder="Piura / virtual"
                [value]="lugar()"
                (input)="lugar.set(valorDe($event))"
              />
            </label>
            <label class="form-field">
              <span class="form-label">Caso vinculado (opcional)</span>
              <input
                class="form-input"
                type="text"
                maxlength="60"
                placeholder="CS-2026-0001"
                [value]="casoCode()"
                (input)="casoCode.set(valorDe($event))"
              />
            </label>
            <label class="form-field reporte-rapido-ancho">
              <span class="form-label">Resumen</span>
              <textarea
                class="form-textarea"
                rows="4"
                [value]="resumen()"
                (input)="resumen.set(valorDe($event))"
              ></textarea>
            </label>
            <label class="form-field reporte-rapido-ancho">
              <span class="form-label">Participantes (uno por línea)</span>
              <textarea
                class="form-textarea"
                rows="6"
                [value]="participantes()"
                (input)="participantes.set(valorDe($event))"
              ></textarea>
            </label>
            <label class="form-field reporte-rapido-ancho">
              <span class="form-label">Desarrollo de la reunión</span>
              <textarea
                class="form-textarea"
                rows="8"
                [value]="desarrollo()"
                (input)="desarrollo.set(valorDe($event))"
              ></textarea>
            </label>
            <label class="form-field reporte-rapido-ancho">
              <span class="form-label">Conclusiones y acuerdos alcanzados</span>
              <textarea
                class="form-textarea"
                rows="8"
                [value]="conclusiones()"
                (input)="conclusiones.set(valorDe($event))"
              ></textarea>
            </label>
            <label class="form-field reporte-rapido-ancho">
              <span class="form-label">Seguimiento</span>
              <textarea
                class="form-textarea"
                rows="4"
                [value]="seguimiento()"
                (input)="seguimiento.set(valorDe($event))"
              ></textarea>
            </label>
          </div>

          <div class="reporte-rapido-acciones">
            <button
              type="submit"
              class="button-primary"
              [disabled]="!puedeGuardar()"
            >
              <app-icono nombre="check" [tamano]="14" />
              {{ guardando() ? 'Guardando…' : 'Guardar reporte rápido' }}
            </button>
            @if (!puedeEditar()) {
              <span class="form-hint">Su rol no puede crear documentos.</span>
            } @else if (!titulo().trim()) {
              <span class="form-hint">El título es obligatorio para guardar.</span>
            }
          </div>
        </form>

        @if (documentoGuardado(); as documento) {
          <p class="form-hint" role="status">
            Guardado como <strong>{{ documento.codigo || documento.titulo }}</strong>.
            <a routerLink="/repositorios/resultados">Ver en Resultados</a>
          </p>
        }
      </section>
    </section>
  `,
  styles: `
    :host {
      display: block;
    }
    .reporte-rapido {
      display: flex;
      flex-direction: column;
      gap: 16px;
      width: 100%;
      max-width: 1100px;
      margin: 0 auto;
      padding: 27px 34px 50px;
      box-sizing: border-box;
    }
    .reporte-rapido-descripcion {
      margin: 6px 0 0;
      color: var(--muted);
      font-size: 13px;
      line-height: 1.5;
    }
    .reporte-rapido-bloque {
      display: flex;
      flex-direction: column;
      gap: 12px;
      padding: 16px;
      border: 1px solid var(--line);
      border-radius: 12px;
      background: var(--paper);
    }
    .reporte-rapido-bloque h2 {
      margin: 0;
      color: var(--ink);
      font-size: 15px;
    }
    .reporte-rapido-form {
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .reporte-rapido-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px 16px;
    }
    .reporte-rapido-ancho {
      grid-column: 1 / -1;
    }
    .reporte-rapido-acciones {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }
    @media (max-width: 760px) {
      .reporte-rapido {
        padding: 18px 16px 40px;
      }
      .reporte-rapido-grid {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class ReporteRapidoPage {
  private readonly http = inject(HttpClient);
  private readonly capacidades = inject(CapacidadesService);
  private readonly destruccion = inject(DestroyRef);

  readonly puedeEditar = this.capacidades.puedeEditar;

  readonly textoPegado = signal('');
  readonly titulo = signal('');
  readonly fecha = signal('');
  readonly hora = signal('');
  readonly lugar = signal('');
  readonly resumen = signal('');
  readonly participantes = signal('');
  readonly desarrollo = signal('');
  readonly conclusiones = signal('');
  readonly seguimiento = signal('');
  readonly casoCode = signal('');

  readonly guardando = signal(false);
  readonly error = signal<string | null>(null);
  readonly aviso = signal<string | null>(null);
  readonly documentoGuardado = signal<Documento | null>(null);

  readonly puedeGuardar = computed(
    () => this.puedeEditar() && !this.guardando() && this.titulo().trim().length > 0,
  );

  valorDe(evento: Event): string {
    return (evento.target as HTMLInputElement | HTMLTextAreaElement).value;
  }

  analizar(): void {
    const texto = this.textoPegado().trim();
    if (!texto) {
      this.error.set('Pegue el reporte rápido para analizarlo.');
      return;
    }
    const parsed = parsearReporteRapido(texto);
    this.titulo.set(parsed.titulo);
    this.fecha.set(parsed.fecha);
    this.hora.set(parsed.hora);
    this.lugar.set(parsed.lugar);
    this.resumen.set(parsed.resumen);
    this.participantes.set(parsed.participantes.join('\n'));
    this.desarrollo.set(parsed.desarrollo);
    this.conclusiones.set(parsed.conclusiones);
    this.seguimiento.set(parsed.seguimiento);
    this.error.set(null);
    this.aviso.set('Reporte analizado. Revise y edite los campos antes de guardar.');
  }

  limpiarTexto(): void {
    this.textoPegado.set('');
  }

  guardar(evento: Event): void {
    evento.preventDefault();
    if (!this.puedeGuardar()) return;
    const titulo = this.titulo().trim();
    if (!titulo) {
      this.error.set('El título es obligatorio.');
      return;
    }

    this.guardando.set(true);
    this.error.set(null);
    this.aviso.set(null);

    const cuerpo: AltaDocumento = {
      titulo,
      tipo: 'reporte_rapido',
      origenDato: 'MANUAL',
      contenido: {
        hora: this.hora().trim(),
        lugar: this.lugar().trim(),
        participantes: this.participantes()
          .split(/\r?\n/)
          .map((linea) => linea.trim())
          .filter((linea) => linea.length > 0),
        desarrollo: this.desarrollo().trim(),
        conclusiones: this.conclusiones().trim(),
        seguimiento: this.seguimiento().trim(),
      },
    };
    if (this.fecha().trim()) cuerpo.fecha = this.fecha().trim();
    if (this.resumen().trim()) cuerpo.resumen = this.resumen().trim();
    if (this.casoCode().trim()) cuerpo.casoCode = this.casoCode().trim();

    this.http
      .post<unknown>(urlApi('/v1/documents'), cuerpo)
      .pipe(takeUntilDestroyed(this.destruccion))
      .subscribe({
        next: (respuesta) => {
          this.guardando.set(false);
          const documento = aDetalleDocumento(respuesta).documento;
          this.documentoGuardado.set(documento);
          this.aviso.set(
            `Reporte rápido guardado: ${documento.codigo || documento.titulo || 'documento'}.`,
          );
        },
        error: (fallo: unknown) => {
          this.guardando.set(false);
          this.error.set(
            aErrorApi(fallo, 'No se pudo guardar el reporte rápido.').message,
          );
        },
      });
  }
}
