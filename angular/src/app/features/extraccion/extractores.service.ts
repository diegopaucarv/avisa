import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom, type Observable } from 'rxjs';

import { urlApi } from '../../core/config/entorno';
import { aErrorApi } from '../../core/http/errores';
import type {
  ConfigAutomatica,
  CorridaEtl,
  CuerpoAplicar,
  CuerpoFuente,
  CuerpoConfigAutomatica,
  CuerpoPropuestaPatch,
  FuenteAutorizada,
  ParametrosCorridas,
  ParametrosPropuestas,
  PropuestaEtl,
  RespuestaAplicar,
  RespuestaFuente,
  RespuestaFuentes,
  RespuestaGruposWhatsapp,
  RespuestaPaginada,
  RespuestaSincronizar,
} from './extractores.tipos';

/**
 * Cliente HTTP de los extractores automáticos.
 *
 * Agrupa la configuración del cron de WhatsApp, la sincronización manual, el
 * historial de corridas, las propuestas ETL y las fuentes autorizadas. Todos
 * los errores pasan por `aErrorApi()` para conservar el sobre `{ detail, code }`.
 */
@Injectable({ providedIn: 'root' })
export class ExtractoresService {
  private readonly http = inject(HttpClient);

  obtenerConfigAutomatica(): Promise<ConfigAutomatica> {
    return this.pedir(
      this.http.get<ConfigAutomatica>(urlApi('/v1/extraccion/automatica')),
      'No se pudo cargar la configuración de extracción automática.',
    );
  }

  guardarConfigAutomatica(cuerpo: CuerpoConfigAutomatica): Promise<ConfigAutomatica> {
    return this.pedir(
      this.http.patch<ConfigAutomatica>(urlApi('/v1/extraccion/automatica'), cuerpo),
      'No se pudo guardar la configuración de extracción automática.',
    );
  }

  listarGruposWhatsapp(): Promise<RespuestaGruposWhatsapp> {
    return this.pedir(
      this.http.get<RespuestaGruposWhatsapp>(urlApi('/v1/extraccion/whatsapp/grupos')),
      'No se pudieron listar los grupos de WhatsApp.',
    );
  }

  /**
   * Lanza la extracción manual. Devuelve el Observable para que la pantalla
   * pueda cancelar la espera con «Detener extracción» (unsubscribe). El
   * `corridaId` lo genera la SPA para poder consultar el progreso y cancelar
   * la corrida en el servidor mientras descarga.
   */
  sincronizarWhatsapp$(corridaId?: string): Observable<RespuestaSincronizar> {
    let params = new HttpParams().set('forzar', '1');
    if (corridaId) params = params.set('corridaId', corridaId);
    return this.http.post<RespuestaSincronizar>(
      urlApi('/v1/extraccion/whatsapp/sincronizar'),
      null,
      { params },
    );
  }

  obtenerCorrida(id: string): Promise<{ corrida: CorridaEtl }> {
    return this.pedir(
      this.http.get<{ corrida: CorridaEtl }>(
        urlApi(`/v1/etl/corridas/${encodeURIComponent(id)}`),
      ),
      'No se pudo consultar la corrida.',
    );
  }

  cancelarCorrida(id: string): Promise<{ corrida: CorridaEtl }> {
    return this.pedir(
      this.http.post<{ corrida: CorridaEtl }>(
        urlApi(`/v1/etl/corridas/${encodeURIComponent(id)}/cancelar`),
        null,
      ),
      'No se pudo cancelar la corrida.',
    );
  }

  listarCorridasWhatsapp(params: ParametrosCorridas): Promise<RespuestaPaginada<CorridaEtl>> {
    return this.pedir(
      this.http.get<RespuestaPaginada<CorridaEtl>>(urlApi('/v1/extraccion/corridas'), {
        params: this.paramsCorridas('whatsapp', params),
      }),
      'No se pudo cargar el historial de corridas de WhatsApp.',
    );
  }

  listarCorridasNormativas(params: ParametrosCorridas): Promise<RespuestaPaginada<CorridaEtl>> {
    return this.pedir(
      this.http.get<RespuestaPaginada<CorridaEtl>>(urlApi('/v1/etl/corridas'), {
        params: this.paramsCorridas('normativas', params),
      }),
      'No se pudo cargar el historial de corridas de normativas.',
    );
  }

  listarPropuestas(params: ParametrosPropuestas): Promise<RespuestaPaginada<PropuestaEtl>> {
    let httpParams = new HttpParams()
      .set('pagina', String(params.pagina))
      .set('tamano', String(params.tamano));
    if (params.estado) httpParams = httpParams.set('estado', params.estado);
    if (params.punto) httpParams = httpParams.set('punto', params.punto);
    if (params.corridaId) httpParams = httpParams.set('corridaId', params.corridaId);
    if (params.corridaPunto) httpParams = httpParams.set('corridaPunto', params.corridaPunto);

    return this.pedir(
      this.http.get<RespuestaPaginada<PropuestaEtl>>(urlApi('/v1/etl/propuestas'), {
        params: httpParams,
      }),
      'No se pudieron cargar las propuestas.',
    );
  }

  actualizarPropuesta(
    id: string,
    cuerpo: CuerpoPropuestaPatch,
  ): Promise<{ propuesta: PropuestaEtl }> {
    return this.pedir(
      this.http.patch<{ propuesta: PropuestaEtl }>(
        urlApi(`/v1/etl/propuestas/${encodeURIComponent(id)}`),
        cuerpo,
      ),
      'No se pudo actualizar la propuesta.',
    );
  }

  aplicarPropuestas(cuerpo: CuerpoAplicar): Promise<RespuestaAplicar> {
    return this.pedir(
      this.http.post<RespuestaAplicar>(urlApi('/v1/etl/propuestas/aplicar'), cuerpo),
      'No se pudieron aplicar las propuestas.',
    );
  }

  eliminarPropuesta(id: string): Promise<{ eliminada: boolean }> {
    return this.pedir(
      this.http.delete<{ eliminada: boolean }>(
        urlApi(`/v1/etl/propuestas/${encodeURIComponent(id)}`),
      ),
      'No se pudo eliminar la propuesta.',
    );
  }

  eliminarCorrida(id: string): Promise<{ eliminada: boolean }> {
    return this.pedir(
      this.http.delete<{ eliminada: boolean }>(
        urlApi(`/v1/etl/corridas/${encodeURIComponent(id)}`),
      ),
      'No se pudo eliminar la corrida.',
    );
  }

  /** Registra una alerta desde una propuesta revisada en el panel lateral. */
  registrarAlerta(cuerpo: unknown): Promise<unknown> {
    return this.pedir(
      this.http.post(urlApi('/v1/alerts'), cuerpo),
      'No se pudo registrar la alerta.',
    );
  }

  listarFuentes(tipo?: string, q?: string, estado?: string): Promise<RespuestaFuentes> {
    let httpParams = new HttpParams();
    if (tipo) httpParams = httpParams.set('tipo', tipo);
    if (q) httpParams = httpParams.set('q', q);
    if (estado) httpParams = httpParams.set('estado', estado);
    return this.pedir(
      this.http.get<RespuestaFuentes>(urlApi('/v1/etl/fuentes'), { params: httpParams }),
      'No se pudieron cargar las fuentes autorizadas.',
    );
  }

  crearFuente(cuerpo: CuerpoFuente): Promise<RespuestaFuente> {
    return this.pedir(
      this.http.post<RespuestaFuente>(urlApi('/v1/etl/fuentes'), cuerpo),
      'No se pudo crear la fuente autorizada.',
    );
  }

  actualizarFuente(id: string, cuerpo: Partial<CuerpoFuente>): Promise<RespuestaFuente> {
    return this.pedir(
      this.http.patch<RespuestaFuente>(
        urlApi(`/v1/etl/fuentes/${encodeURIComponent(id)}`),
        cuerpo,
      ),
      'No se pudo actualizar la fuente autorizada.',
    );
  }

  eliminarFuente(id: string): Promise<void> {
    return this.pedir(
      this.http.delete<void>(urlApi(`/v1/etl/fuentes/${encodeURIComponent(id)}`)),
      'No se pudo eliminar la fuente autorizada.',
    );
  }

  private paramsCorridas(punto: string, params: ParametrosCorridas): HttpParams {
    let httpParams = new HttpParams()
      .set('punto', punto)
      .set('pagina', String(params.pagina))
      .set('tamano', String(params.tamano));
    if (params.estado) httpParams = httpParams.set('estado', params.estado);
    return httpParams;
  }

  private async pedir<T>(peticion: Observable<T>, respaldo: string): Promise<T> {
    try {
      return await firstValueFrom(peticion);
    } catch (error) {
      throw aErrorApi(error, respaldo);
    }
  }
}
