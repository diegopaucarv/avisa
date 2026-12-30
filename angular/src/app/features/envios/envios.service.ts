import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { urlApi } from '../../core/config/entorno';
import { aErrorApi } from '../../core/http/errores';
import { esRegistro } from '../../dominio/mapeo';
import { aEnvioComunicacion, type EnvioComunicacion } from './envios.mapeo';

export type NuevoEnvio = {
  canal: string;
  destinatario: string;
  documento?: string | null;
  resultado: string;
  observacion?: string | null;
  entidadTipo?: string | null;
  entidadId?: string | null;
  estadoEntrega?: string | null;
  idExterno?: string | null;
  plantillaCodigo?: string | null;
  costoEstimadoUsd?: number | null;
  fechaEnvio?: string | null;
  codigo?: string | null;
};

export type CorreoInstitucional = {
  destinatario: string;
  asunto: string;
  cuerpo: string;
};

/**
 * Única puerta de la SPA a los envíos y comunicaciones (PAN-09).
 *
 * El registro vive en `POST /v1/envios`. Para correo y WhatsApp se reutilizan
 * los endpoints existentes (`POST /v1/mensajes/correo` y
 * `POST /v1/alerts/{id}/whatsapp`): la pantalla primero intenta el envío y
 * luego registra el resultado, de modo que un fallo también queda en la
 * bitácora.
 */
@Injectable({ providedIn: 'root' })
export class EnviosService {
  private readonly http = inject(HttpClient);

  async registrar(input: NuevoEnvio): Promise<EnvioComunicacion> {
    try {
      const bruto = await firstValueFrom(
        this.http.post<unknown>(urlApi('/v1/envios'), input),
      );
      return aEnvioComunicacion(esRegistro(bruto) ? bruto['envio'] : null);
    } catch (fallo) {
      throw aErrorApi(fallo, 'No se pudo registrar el envío.');
    }
  }

  async enviarCorreo(input: CorreoInstitucional): Promise<void> {
    try {
      await firstValueFrom(
        this.http.post<unknown>(urlApi('/v1/mensajes/correo'), input),
      );
    } catch (fallo) {
      throw aErrorApi(fallo, 'No se pudo enviar el correo institucional.');
    }
  }

  async registrarWhatsapp(alertaId: string): Promise<void> {
    try {
      await firstValueFrom(
        this.http.post<unknown>(
          urlApi(`/v1/alerts/${encodeURIComponent(alertaId)}/whatsapp`),
          {},
        ),
      );
    } catch (fallo) {
      throw aErrorApi(fallo, 'No se pudo registrar el uso de WhatsApp.');
    }
  }
}
