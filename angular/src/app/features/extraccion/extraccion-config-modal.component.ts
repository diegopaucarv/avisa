import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

import { aErrorApi } from '../../core/http/errores';
import { AvisosService } from '../../shared/ui/avisos.service';
import { ModalPanelComponent } from '../../shared/ui/modal-panel.component';
import {
  LIMITES_CONFIG,
  validarBaseUrl,
  validarSession,
  validarUserId,
} from './extraccion.config';
import { ExtraccionService } from './extraccion.service';
import type {
  CuerpoConfig,
  CuerpoConfigCorreo,
  CuerpoConfigWhatsapp,
  OrigenConfig,
  RespuestaConfig,
} from './extraccion.tipos';

type ErroresCampo = {
  baseUrl?: string;
  session?: string;
  apiKey?: string;
  clientId?: string;
  clientSecret?: string;
  refreshToken?: string;
  userId?: string;
};

function etiquetaOrigen(origen: OrigenConfig | undefined): string {
  switch (origen) {
    case 'bd':
      return 'BD';
    case 'entorno':
      return 'Entorno';
    case 'mixto':
      return 'Mixto';
    case 'ninguno':
      return 'Ninguno';
    default:
      return 'Sin dato';
  }
}

/**
 * Configuración de accesos de extracción (sólo administrador).
 *
 * Los secretos nunca se devuelven completos: el campo de contraseña queda
 * vacío y su placeholder muestra la máscara actual. Vacío = no cambiar;
 * «Quitar override» envía `""` para volver a las variables de entorno.
 */
@Component({
  selector: 'app-extraccion-config-modal',
  imports: [ModalPanelComponent],
  templateUrl: './extraccion-config-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: contents;
      --modal-panel-cuerpo-gap: 14px;
    }

    .config-seccion {
      display: flex;
      flex-direction: column;
      gap: 10px;
      padding: 12px;
      border: 1px solid var(--line, #dce4ea);
      border-radius: 10px;
      background: var(--paper, #fff);
    }

    .config-seccion-head {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      justify-content: space-between;
      gap: 8px 12px;
    }

    .config-seccion h3 {
      margin: 0 0 4px;
      font-size: 13.5px;
      font-weight: 700;
      color: var(--ink-2, #33475b);
    }

    .config-estado {
      margin: 0;
      color: var(--muted, #5d6d7c);
      font-size: 12px;
      line-height: 1.5;
    }

    .config-campos {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 10px;
    }

    .config-campos .form-field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 0;
    }

    .config-campos .form-label {
      font-size: 11px;
    }

    .config-campo-ancho {
      grid-column: 1 / -1;
    }

    .config-nota {
      margin: 0;
      padding: 8px 10px;
      border-left: 3px solid #cfdae6;
      border-radius: 0 6px 6px 0;
      background: var(--canvas, #f7f9fb);
      color: var(--muted, #5d6d7c);
      font-size: 12px;
      line-height: 1.5;
    }

    .config-acciones {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }

    @media (max-width: 640px) {
      .config-campos {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class ExtraccionConfigModalComponent implements OnInit {
  readonly config = input<RespuestaConfig | null>(null);

  readonly cerrar = output<void>();
  readonly guardado = output<RespuestaConfig>();

  private readonly servicio = inject(ExtraccionService);
  private readonly avisos = inject(AvisosService);
  private readonly panel = viewChild(ModalPanelComponent);

  readonly whatsappBaseUrl = signal('');
  readonly whatsappSession = signal('');
  readonly whatsappApiKey = signal('');
  readonly correoClientId = signal('');
  readonly correoClientSecret = signal('');
  readonly correoRefreshToken = signal('');
  readonly correoUserId = signal('me');

  readonly limpiarWhatsapp = signal(false);
  readonly limpiarCorreo = signal(false);
  readonly guardando = signal(false);
  readonly errorGuardar = signal<string | null>(null);
  readonly erroresCampo = signal<ErroresCampo>({});

  readonly origenWhatsapp = computed(() => etiquetaOrigen(this.config()?.whatsapp.origen));
  readonly origenCorreo = computed(() => etiquetaOrigen(this.config()?.correo.origen));

  readonly estadoWhatsapp = computed(() =>
    this.config()?.whatsapp.configurado ? 'Configurado' : 'No configurado',
  );
  readonly estadoCorreo = computed(() =>
    this.config()?.correo.configurado ? 'Configurado' : 'No configurado',
  );

  readonly faltantesWhatsapp = computed(() => {
    const faltantes = this.config()?.whatsapp.faltantes ?? [];
    return faltantes.length ? faltantes.join(', ') : 'Ninguno';
  });
  readonly faltantesCorreo = computed(() => {
    const faltantes = this.config()?.correo.faltantes ?? [];
    return faltantes.length ? faltantes.join(', ') : 'Ninguno';
  });

  readonly placeholderApiKey = computed(() => {
    const secreto = this.config()?.whatsapp.apiKey;
    if (!secreto?.configurada) return 'Sin configurar';
    return secreto.enmascarada ?? '••••';
  });
  readonly placeholderClientSecret = computed(() => {
    const secreto = this.config()?.correo.clientSecret;
    if (!secreto?.configurado) return 'Sin configurar';
    return secreto.enmascarado ?? '••••';
  });
  readonly placeholderRefreshToken = computed(() => {
    const secreto = this.config()?.correo.refreshToken;
    if (!secreto?.configurado) return 'Sin configurar';
    return secreto.enmascarado ?? '••••';
  });

  ngOnInit(): void {
    const config = this.config();
    if (!config) return;
    this.whatsappBaseUrl.set(config.whatsapp.baseUrl ?? '');
    this.whatsappSession.set(config.whatsapp.session ?? '');
    this.correoClientId.set(config.correo.clientId ?? '');
    this.correoUserId.set(config.correo.userId ?? 'me');
  }

  alEscribirBaseUrl(evento: Event): void {
    this.whatsappBaseUrl.set((evento.target as HTMLInputElement).value);
  }

  alEscribirSession(evento: Event): void {
    this.whatsappSession.set((evento.target as HTMLInputElement).value);
  }

  alEscribirApiKey(evento: Event): void {
    this.whatsappApiKey.set((evento.target as HTMLInputElement).value);
  }

  alEscribirClientId(evento: Event): void {
    this.correoClientId.set((evento.target as HTMLInputElement).value);
  }

  alEscribirClientSecret(evento: Event): void {
    this.correoClientSecret.set((evento.target as HTMLInputElement).value);
  }

  alEscribirRefreshToken(evento: Event): void {
    this.correoRefreshToken.set((evento.target as HTMLInputElement).value);
  }

  alEscribirUserId(evento: Event): void {
    this.correoUserId.set((evento.target as HTMLInputElement).value);
  }

  quitarOverrideWhatsapp(): void {
    this.limpiarWhatsapp.set(true);
    this.whatsappBaseUrl.set('');
    this.whatsappSession.set('');
    this.whatsappApiKey.set('');
  }

  deshacerQuitarWhatsapp(): void {
    this.limpiarWhatsapp.set(false);
    const config = this.config();
    if (!config) return;
    this.whatsappBaseUrl.set(config.whatsapp.baseUrl ?? '');
    this.whatsappSession.set(config.whatsapp.session ?? '');
    this.whatsappApiKey.set('');
  }

  quitarOverrideCorreo(): void {
    this.limpiarCorreo.set(true);
    this.correoClientId.set('');
    this.correoClientSecret.set('');
    this.correoRefreshToken.set('');
    this.correoUserId.set('');
  }

  deshacerQuitarCorreo(): void {
    this.limpiarCorreo.set(false);
    const config = this.config();
    if (!config) return;
    this.correoClientId.set(config.correo.clientId ?? '');
    this.correoClientSecret.set('');
    this.correoRefreshToken.set('');
    this.correoUserId.set(config.correo.userId ?? 'me');
  }

  async guardar(): Promise<void> {
    if (this.guardando() || !this.config()) return;
    this.errorGuardar.set(null);
    if (!this.validar()) return;

    this.guardando.set(true);
    try {
      const respuesta = await this.servicio.guardarConfig(this.construirCuerpo());
      this.avisos.exito('Configuración guardada', 'Los accesos de extracción se actualizaron.');
      this.guardando.set(false);
      this.guardado.emit(respuesta);
      this.panel()?.cerrarConSalida();
    } catch (error) {
      const api = aErrorApi(error);
      this.errorGuardar.set(api.message);
      this.guardando.set(false);
    }
  }

  private validar(): boolean {
    const errores: ErroresCampo = {};

    if (!this.limpiarWhatsapp()) {
      const errorBaseUrl = validarBaseUrl(this.whatsappBaseUrl());
      if (errorBaseUrl) errores.baseUrl = errorBaseUrl;

      const errorSession = validarSession(this.whatsappSession());
      if (errorSession) errores.session = errorSession;

      if (this.whatsappApiKey().trim().length > LIMITES_CONFIG.apiKey) {
        errores.apiKey = `La clave no puede superar ${LIMITES_CONFIG.apiKey} caracteres.`;
      }
    }

    if (!this.limpiarCorreo()) {
      if (this.correoClientId().trim().length > LIMITES_CONFIG.clientId) {
        errores.clientId = `El clientId no puede superar ${LIMITES_CONFIG.clientId} caracteres.`;
      }
      if (this.correoClientSecret().trim().length > LIMITES_CONFIG.clientSecret) {
        errores.clientSecret = `El clientSecret no puede superar ${LIMITES_CONFIG.clientSecret} caracteres.`;
      }
      if (this.correoRefreshToken().trim().length > LIMITES_CONFIG.refreshToken) {
        errores.refreshToken = `El refreshToken no puede superar ${LIMITES_CONFIG.refreshToken} caracteres.`;
      }
      const errorUserId = validarUserId(this.correoUserId());
      if (errorUserId) errores.userId = errorUserId;
    }

    this.erroresCampo.set(errores);
    return Object.keys(errores).length === 0;
  }

  private construirCuerpo(): CuerpoConfig {
    const whatsapp: CuerpoConfigWhatsapp = {};
    if (this.limpiarWhatsapp()) {
      whatsapp.baseUrl = '';
      whatsapp.session = '';
      whatsapp.apiKey = '';
    } else {
      const baseUrl = this.whatsappBaseUrl().trim();
      if (baseUrl) whatsapp.baseUrl = baseUrl;
      else if (this.config()?.whatsapp.baseUrl) whatsapp.baseUrl = '';

      const session = this.whatsappSession().trim();
      if (session) whatsapp.session = session;
      else if (this.config()?.whatsapp.session) whatsapp.session = '';

      const apiKey = this.whatsappApiKey().trim();
      if (apiKey) whatsapp.apiKey = apiKey;
    }

    const correo: CuerpoConfigCorreo = {};
    if (this.limpiarCorreo()) {
      correo.clientId = '';
      correo.clientSecret = '';
      correo.refreshToken = '';
      correo.userId = '';
    } else {
      const clientId = this.correoClientId().trim();
      if (clientId) correo.clientId = clientId;
      else if (this.config()?.correo.clientId) correo.clientId = '';

      const clientSecret = this.correoClientSecret().trim();
      if (clientSecret) correo.clientSecret = clientSecret;

      const refreshToken = this.correoRefreshToken().trim();
      if (refreshToken) correo.refreshToken = refreshToken;

      correo.userId = this.correoUserId().trim() || '';
    }

    return { whatsapp, correo };
  }
}
