import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';

import { urlApi } from '../../core/config/entorno';
import { TAMANO_PAGINA, paramsDePagina, urlConParametros } from '../../core/http/coleccion';
import { consulta } from '../../core/http/consulta';
import { aErrorApi } from '../../core/http/errores';
import { CapacidadesService } from '../../core/permisos/capacidades.service';
import { IconoComponent } from '../../shared/ui/icono.component';
import { PaginacionComponent } from '../../shared/ui/paginacion.component';
import {
  TablaComponent,
  type ColumnaTabla,
  type FilaTabla,
} from '../../shared/ui/tabla.component';
import {
  CANALES_ENVIO,
  ENTIDADES_ENVIO,
  ESTADOS_ENTREGA_ENVIO,
  aColeccionEnvios,
  etiquetaCanal,
  etiquetaEntidad,
  etiquetaEstadoEntrega,
  fechaHora,
  type EnvioComunicacion,
} from './envios.mapeo';
import { EnviosService } from './envios.service';

type FiltrosEnvios = {
  pagina: number;
  tamano: number;
  canal: string;
  entidadTipo: string;
  estado: string;
  q: string;
  desde: string;
  hasta: string;
};

const FILTROS_INICIALES: FiltrosEnvios = {
  pagina: 1,
  tamano: TAMANO_PAGINA,
  canal: '',
  entidadTipo: '',
  estado: '',
  q: '',
  desde: '',
  hasta: '',
};

function agregarObservacion(actual: string | null, extra: string): string {
  const base = actual?.trim();
  return base ? `${base} · ${extra}` : extra;
}

/**
 * Envíos y comunicaciones (PAN-09).
 *
 * Listado paginado sobre `core.envios_comunicacion` y alta de envíos. Para
 * correo y WhatsApp reutiliza los endpoints existentes: primero intenta el
 * envío y luego registra el resultado (incluido el fallo) en la bitácora.
 */
@Component({
  selector: 'app-envios-page',
  imports: [IconoComponent, PaginacionComponent, TablaComponent],
  templateUrl: './envios.page.html',
  styleUrl: './envios.page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EnviosPage {
  private readonly capacidades = inject(CapacidadesService);
  private readonly servicio = inject(EnviosService);

  readonly puedeVer = this.capacidades.puedeVerEnvios;
  readonly puedeRegistrar = this.capacidades.puedeRegistrarEnvios;

  readonly canales = CANALES_ENVIO;
  readonly estados = ESTADOS_ENTREGA_ENVIO;
  readonly entidades = ENTIDADES_ENVIO;

  readonly filtros = signal<FiltrosEnvios>(FILTROS_INICIALES);

  private readonly listado = consulta({
    fuente: () => {
      if (!this.puedeVer()) return null;
      const f = this.filtros();
      return urlConParametros(urlApi('/v1/envios'), {
        ...paramsDePagina({ pagina: f.pagina, tamano: f.tamano }),
        canal: f.canal,
        entidadTipo: f.entidadTipo,
        estado: f.estado,
        q: f.q,
        desde: f.desde,
        hasta: f.hasta,
      });
    },
    esquema: aColeccionEnvios,
  });

  readonly envios = computed(() => this.listado.valor()?.elementos ?? []);
  readonly total = computed(() => this.listado.valor()?.total ?? 0);
  readonly cargando = computed(() => {
    const estado = this.listado.estado();
    return estado === 'cargando' || estado === 'inactivo';
  });
  readonly error = this.listado.error;

  readonly columnas: readonly ColumnaTabla[] = [
    {
      clave: 'fechaEnvio',
      titulo: 'Fecha y hora',
      formato: (valor) => fechaHora(valor as string | null),
    },
    {
      clave: 'canal',
      titulo: 'Canal',
      formato: (valor) => etiquetaCanal(valor as string | null),
    },
    { clave: 'destinatario', titulo: 'Destinatario' },
    { clave: 'documento', titulo: 'Documento' },
    {
      clave: 'entidadTipo',
      titulo: 'Entidad',
      formato: (valor) => etiquetaEntidad(valor as string | null),
    },
    { clave: 'resultado', titulo: 'Resultado' },
    {
      clave: 'estadoEntrega',
      titulo: 'Estado',
      formato: (valor) => etiquetaEstadoEntrega(valor as string | null),
    },
    {
      clave: 'remitente',
      titulo: 'Remitente',
      acceso: (fila) => {
        const envio = fila as unknown as EnvioComunicacion;
        return (
          envio.remitenteNombre ??
          envio.rolRemitente ??
          envio.remitenteUsuarioId ??
          '—'
        );
      },
    },
  ];

  readonly filas = computed<readonly FilaTabla[]>(() =>
    this.envios().map((item) => ({ ...item })),
  );

  readonly resumenTabla = computed(() => {
    const f = this.filtros();
    const partes = [`Total: ${this.total()}`];
    if (f.canal) partes.push(`canal: ${etiquetaCanal(f.canal)}`);
    if (f.entidadTipo) partes.push(`entidad: ${etiquetaEntidad(f.entidadTipo)}`);
    if (f.estado) partes.push(`estado: ${etiquetaEstadoEntrega(f.estado)}`);
    if (f.q) partes.push(`búsqueda: «${f.q}»`);
    return `${partes.join(' · ')}.`;
  });

  /* ── Formulario de alta ─────────────────────────────────────────────── */

  readonly formAbierto = signal(false);
  readonly fCanal = signal('Correo');
  readonly fDestinatario = signal('');
  readonly fDocumento = signal('');
  readonly fEntidadTipo = signal('');
  readonly fEntidadId = signal('');
  readonly fResultado = signal('enviado');
  readonly fEstadoEntrega = signal('enviado');
  readonly fObservacion = signal('');
  readonly fAsunto = signal('');
  readonly fCuerpo = signal('');
  readonly fEnviarAhora = signal(true);
  readonly fAlertaId = signal('');
  readonly guardando = signal(false);
  readonly errorFormulario = signal<string | null>(null);
  readonly aviso = signal<string | null>(null);

  abrirFormulario(): void {
    if (!this.puedeRegistrar()) return;
    this.fCanal.set('Correo');
    this.fDestinatario.set('');
    this.fDocumento.set('');
    this.fEntidadTipo.set('');
    this.fEntidadId.set('');
    this.fResultado.set('enviado');
    this.fEstadoEntrega.set('enviado');
    this.fObservacion.set('');
    this.fAsunto.set('');
    this.fCuerpo.set('');
    this.fEnviarAhora.set(true);
    this.fAlertaId.set('');
    this.errorFormulario.set(null);
    this.aviso.set(null);
    this.formAbierto.set(true);
  }

  cerrarFormulario(): void {
    if (this.guardando()) return;
    this.formAbierto.set(false);
    this.errorFormulario.set(null);
  }

  async guardar(): Promise<void> {
    if (this.guardando() || !this.puedeRegistrar()) return;

    const canal = this.fCanal();
    const destinatario = this.fDestinatario().trim();
    if (!destinatario) {
      this.errorFormulario.set('Indique el destinatario.');
      return;
    }

    let resultado = this.fResultado().trim();
    if (!resultado) {
      this.errorFormulario.set('Indique el resultado del envío.');
      return;
    }

    let estadoEntrega: string | null = this.fEstadoEntrega() || null;
    let observacion: string | null = this.fObservacion().trim() || null;
    let entidadTipo: string | null = this.fEntidadTipo() || null;
    let entidadId: string | null = this.fEntidadId().trim() || null;

    if (canal === 'WhatsApp' && this.fAlertaId().trim()) {
      if (!entidadTipo) entidadTipo = 'alerta';
      if (!entidadId) entidadId = this.fAlertaId().trim();
    }

    this.guardando.set(true);
    this.errorFormulario.set(null);

    try {
      if (canal === 'Correo' && this.fEnviarAhora()) {
        const asunto = this.fAsunto().trim();
        const cuerpo = this.fCuerpo().trim();
        if (!asunto || !cuerpo) {
          this.errorFormulario.set('Indique asunto y cuerpo del correo.');
          return;
        }
        try {
          await this.servicio.enviarCorreo({ destinatario, asunto, cuerpo });
          resultado = 'enviado';
          estadoEntrega = 'enviado';
        } catch (fallo) {
          const error = aErrorApi(fallo, 'No se pudo enviar el correo institucional.');
          resultado = 'fallido';
          estadoEntrega = 'fallido';
          observacion = agregarObservacion(
            observacion,
            `Correo no enviado: ${error.message}`,
          );
        }
      } else if (canal === 'WhatsApp' && this.fAlertaId().trim()) {
        const alertaId = this.fAlertaId().trim();
        try {
          await this.servicio.registrarWhatsapp(alertaId);
          resultado = 'enviado';
          estadoEntrega = 'sin_confirmar';
        } catch (fallo) {
          const error = aErrorApi(fallo, 'No se pudo registrar el uso de WhatsApp.');
          resultado = 'fallido';
          estadoEntrega = 'fallido';
          observacion = agregarObservacion(
            observacion,
            `WhatsApp no registrado: ${error.message}`,
          );
        }
      }

      await this.servicio.registrar({
        canal,
        destinatario,
        documento: this.fDocumento().trim() || null,
        resultado,
        observacion,
        entidadTipo,
        entidadId,
        estadoEntrega,
      });

      this.formAbierto.set(false);
      this.aviso.set(
        resultado === 'fallido'
          ? 'Intento registrado como fallido.'
          : 'Envío registrado.',
      );
      this.listado.recargar();
    } catch (fallo) {
      this.errorFormulario.set(
        aErrorApi(fallo, 'No se pudo registrar el envío.').message,
      );
    } finally {
      this.guardando.set(false);
    }
  }

  /* ── Filtros y paginación ───────────────────────────────────────────── */

  cambiarPagina(pagina: number): void {
    this.filtros.update((f) => ({ ...f, pagina }));
  }

  cambiarTamano(tamano: number): void {
    this.filtros.update((f) => ({ ...f, tamano, pagina: 1 }));
  }

  cambiarCanal(evento: Event): void {
    this.actualizarFiltro({ canal: this.valor(evento) });
  }

  cambiarEntidadTipo(evento: Event): void {
    this.actualizarFiltro({ entidadTipo: this.valor(evento) });
  }

  cambiarEstado(evento: Event): void {
    this.actualizarFiltro({ estado: this.valor(evento) });
  }

  cambiarQ(evento: Event): void {
    this.actualizarFiltro({ q: this.valor(evento) });
  }

  cambiarDesde(evento: Event): void {
    this.actualizarFiltro({ desde: this.valor(evento) });
  }

  cambiarHasta(evento: Event): void {
    this.actualizarFiltro({ hasta: this.valor(evento) });
  }

  limpiar(): void {
    this.filtros.set({ ...FILTROS_INICIALES, tamano: this.filtros().tamano });
  }

  recargar(): void {
    this.listado.recargar();
  }

  /* ── Helpers de formulario ──────────────────────────────────────────── */

  cambiarCanalFormulario(evento: Event): void {
    this.fCanal.set(this.valor(evento));
  }

  cambiarEnviarAhora(evento: Event): void {
    this.fEnviarAhora.set((evento.target as HTMLInputElement | null)?.checked === true);
  }

  aTexto(evento: Event): string {
    return this.valor(evento);
  }

  private actualizarFiltro(parcial: Partial<FiltrosEnvios>): void {
    this.filtros.update((f) => ({ ...f, ...parcial, pagina: 1 }));
  }

  private valor(evento: Event): string {
    const elemento = evento.target as
      | HTMLInputElement
      | HTMLTextAreaElement
      | HTMLSelectElement
      | null;
    return elemento?.value ?? '';
  }
}
