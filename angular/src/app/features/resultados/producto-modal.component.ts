import { HttpClient } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';

import { urlApi } from '../../core/config/entorno';
import { aErrorApi } from '../../core/http/errores';
import { ModalPanelComponent } from '../../shared/ui/modal-panel.component';
import {
  aDetalleDocumento,
  type AltaDocumento,
  type Documento,
  type PatchDocumento,
} from '../documentos/documento.mapeo';

type TipoProducto = 'acta' | 'ayuda_memoria' | 'relatoria' | 'reporte_actividad';

const TIPOS_PRODUCTO: readonly { valor: TipoProducto; etiqueta: string }[] = [
  { valor: 'acta', etiqueta: 'Acta' },
  { valor: 'ayuda_memoria', etiqueta: 'Ayuda memoria' },
  { valor: 'relatoria', etiqueta: 'Relatoría' },
  { valor: 'reporte_actividad', etiqueta: 'Reporte de actividad' },
];

/** Estados que acepta `updateDocument` (incluye los pasos 3 y 4 del flujo). */
const ESTADOS_PRODUCTO = [
  'Cargado',
  'En análisis',
  'Extraído',
  'Validado',
  'Aprobado',
  'Remitido',
  'Rechazado',
] as const;

/**
 * Alta y edición canónica de un producto / resultado del diálogo.
 *
 * Sustituye la carga inline de `resultados.page.ts` por un modal que reutiliza
 * `app-modal-panel`. El producto es un documento de `core.documentos` con tipo
 * `acta`, `ayuda_memoria`, `relatoria` o `reporte_actividad`; el alta usa
 * `POST /api/v1/documents` y la edición `PATCH /api/v1/documents/{id}`.
 *
 * La generación con IA vive en `RedaccionPage` (`/productos/redaccion`): este
 * modal ofrece el acceso directo y conserva el alta/edición canónica. El botón
 * de extracción desde archivo queda deshabilitado («Próximamente») para no
 * simular una capacidad que no existe.
 */
@Component({
  selector: 'app-producto-modal',
  imports: [ModalPanelComponent],
  templateUrl: './producto-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: contents;
    }
    .producto-form {
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .producto-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px 16px;
    }
    .producto-grid label {
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 0;
      color: var(--ink-2, #33475b);
      font-size: 12.5px;
      font-weight: 600;
    }
    .producto-ancho {
      grid-column: 1 / -1;
    }
    .producto-grid input:not([type='file']),
    .producto-grid select,
    .producto-grid textarea {
      width: 100%;
      box-sizing: border-box;
      padding: 8px 10px;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 8px;
      background: var(--paper, #fff);
      color: var(--ink, #17283a);
      font: inherit;
      font-weight: 400;
    }
    .producto-grid textarea {
      resize: vertical;
    }
    .producto-pista {
      color: var(--muted, #5d6d7c);
      font-size: 11.5px;
      font-weight: 400;
      line-height: 1.4;
    }
    .producto-archivo {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      padding: 10px;
      border: 1px dashed var(--line, #dbe3ea);
      border-radius: 8px;
      background: var(--canvas, #f7fafc);
    }
    .producto-archivo strong {
      color: var(--ink, #17283a);
      font-size: 12.5px;
    }
    .producto-archivo small {
      color: var(--muted, #5d6d7c);
      font-size: 11.5px;
    }
    .producto-ia {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 10px 12px;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 8px;
      background: var(--blue-pale, #eef4fb);
    }
    .producto-ia div {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
    }
    .producto-ia strong {
      color: var(--ink, #17283a);
      font-size: 12.5px;
    }
    .producto-ia small {
      color: var(--muted, #5d6d7c);
      font-size: 11.5px;
      line-height: 1.4;
    }
    .producto-error {
      margin: 0;
      padding: 8px 10px;
      border-radius: 8px;
      background: var(--red-pale);
      color: #a3402f;
      font-size: 12.5px;
    }
    @media (max-width: 640px) {
      .producto-grid {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class ProductoModalComponent {
  /** Producto a editar; `null` para alta. */
  readonly producto = input<Documento | null>(null);
  /** Tipo preseleccionado al crear desde una pestaña de resultados. */
  readonly tipoInicial = input<string>('acta');
  /** Contexto heredado de la pantalla de origen. */
  readonly regionCaso = input('');
  readonly caso = input<string | null>(null);
  readonly reunion = input<string | null>(null);
  readonly organizacion = input<string | null>(null);
  /** Título con el que se abre el alta desde el buscador «buscar o crear». */
  readonly tituloInicial = input('');

  readonly cerrar = output<void>();
  readonly guardado = output<Documento>();

  private readonly http = inject(HttpClient);
  private readonly destruccion = inject(DestroyRef);
  private readonly router = inject(Router, { optional: true });

  readonly estados = ESTADOS_PRODUCTO;

  readonly tipos = computed(() => {
    const actual = this.producto()?.tipo;
    if (actual && !TIPOS_PRODUCTO.some((opcion) => opcion.valor === actual)) {
      return [...TIPOS_PRODUCTO, { valor: actual, etiqueta: actual }];
    }
    return TIPOS_PRODUCTO;
  });

  readonly titulo = signal('');
  readonly tipo = signal<string>('acta');
  readonly fecha = signal('');
  readonly casoCode = signal('');
  readonly resumen = signal('');
  readonly estado = signal<string>('Cargado');

  readonly archivoNombre = signal<string | null>(null);

  readonly enviando = signal(false);
  readonly error = signal<string | null>(null);

  readonly esEdicion = computed(() => this.producto() !== null);
  readonly tituloModal = computed(() =>
    this.esEdicion() ? 'Editar producto del diálogo' : 'Nuevo producto del diálogo',
  );
  readonly subtituloModal = computed(() =>
    this.esEdicion()
      ? 'Actualice los metadatos del resultado sin salir de la vista.'
      : 'Registre un acta, ayuda memoria, relatoría o reporte de actividad.',
  );

  private ultimoId: string | null = null;
  private ultimoTipoInicial: string | null = null;

  constructor() {
    effect(() => {
      const inicial = this.tituloInicial().trim();
      if (!inicial) return;
      untracked(() => {
        if (!this.titulo()) this.titulo.set(inicial);
      });
    });

    effect(() => {
      const producto = this.producto();
      const id = producto?.id ?? null;
      const caso = this.caso()?.trim() ?? '';
      const tipoInicial = this.tipoInicial();
      if (producto && id === this.ultimoId) return;
      this.ultimoId = id;

      untracked(() => {
        if (producto) {
          this.titulo.set(producto.titulo ?? '');
          this.tipo.set(producto.tipo || this.tipoInicialDe(tipoInicial));
          this.fecha.set(producto.fecha ?? '');
          this.casoCode.set(producto.casoCode ?? '');
          this.resumen.set(producto.resumen ?? '');
          this.estado.set(this.estadoDe(producto.estado));
          return;
        }

        if (tipoInicial !== this.ultimoTipoInicial) {
          this.ultimoTipoInicial = tipoInicial;
          this.tipo.set(this.tipoInicialDe(tipoInicial));
        }
        if (caso && !this.casoCode()) this.casoCode.set(caso);
      });
    });
  }

  private tipoInicialDe(valor: string): string {
    return TIPOS_PRODUCTO.some((opcion) => opcion.valor === valor) ? valor : 'acta';
  }

  private estadoDe(valor: string | null): string {
    if (!valor) return 'Cargado';
    return (ESTADOS_PRODUCTO as readonly string[]).includes(valor) ? valor : 'Cargado';
  }

  elegirArchivo(evento: Event): void {
    const entrada = evento.target as HTMLInputElement;
    this.archivoNombre.set(entrada.files?.[0]?.name ?? null);
  }

  limpiarArchivo(): void {
    this.archivoNombre.set(null);
  }

  irARedaccion(): void {
    void this.router?.navigate(['/productos/redaccion'], {
      queryParams: { tipo: this.tipo() },
    });
  }

  guardar(evento: Event): void {
    evento.preventDefault();
    if (this.enviando()) return;

    const error = this.validar();
    if (error) {
      this.error.set(error);
      return;
    }

    const actual = this.producto();
    this.enviando.set(true);
    this.error.set(null);

    if (actual) {
      const cambios: PatchDocumento = {
        titulo: this.titulo().trim(),
        tipo: this.tipo(),
        resumen: this.resumen().trim() || null,
        casoCode: this.casoCode().trim() || null,
        estado: this.estado() || null,
      };
      if (this.fecha()) cambios.fecha = this.fecha();

      this.http
        .patch<unknown>(urlApi(`/v1/documents/${encodeURIComponent(actual.id)}`), cambios)
        .pipe(takeUntilDestroyed(this.destruccion))
        .subscribe({
          next: (respuesta) => {
            this.enviando.set(false);
            this.guardado.emit(aDetalleDocumento(respuesta).documento);
          },
          error: (fallo: unknown) => {
            this.enviando.set(false);
            this.error.set(aErrorApi(fallo, 'No se pudo guardar el producto.').message);
          },
        });
      return;
    }

    const cuerpo: AltaDocumento = {
      titulo: this.titulo().trim(),
      tipo: this.tipo(),
    };
    if (this.fecha()) cuerpo.fecha = this.fecha();
    if (this.casoCode().trim()) cuerpo.casoCode = this.casoCode().trim();
    if (this.resumen().trim()) cuerpo.resumen = this.resumen().trim();

    this.http
      .post<unknown>(urlApi('/v1/documents'), cuerpo)
      .pipe(takeUntilDestroyed(this.destruccion))
      .subscribe({
        next: (respuesta) => {
          this.enviando.set(false);
          this.guardado.emit(aDetalleDocumento(respuesta).documento);
        },
        error: (fallo: unknown) => {
          this.enviando.set(false);
          this.error.set(aErrorApi(fallo, 'No se pudo crear el producto.').message);
        },
      });
  }

  private validar(): string | null {
    if (!this.titulo().trim()) return 'El título del producto es obligatorio.';
    if (!this.tipo()) return 'El tipo de producto es obligatorio.';
    return null;
  }
}
