import { HttpClient } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  type OnInit,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

import { urlApi } from '../../core/config/entorno';
import { MAX_ADJUNTO_BYTES, AdjuntosService, type Adjunto } from '../../core/http/adjuntos.service';
import { aErrorApi } from '../../core/http/errores';
import { IconoComponent } from '../../shared/ui/icono.component';
import { AdjuntosPanelComponent } from '../../shared/ui/adjuntos-panel.component';
import { ModalPanelComponent } from '../../shared/ui/modal-panel.component';
import { ActorPanelAltaComponent } from '../directorio/actor-panel-alta.component';
import { type ActorDirectorio } from '../directorio/directorio.mapeo';
import {
  mejorMatch,
  similitudNombre,
  type EstadoMatchNombre,
} from '../directorio/match-nombre';
import { formatearFecha } from '../documentos/documento.mapeo';
import {
  type ActorOpcion,
  type AsistentePropuesto,
  type Extraccion,
  type ParticipanteReunion,
  type ReunionResumen,
  type Vinculacion,
} from './resultados.mapeo';
import { ResultadosService, type AsistenteEnvio } from './resultados.service';

type Paso = 'captura' | 'revision';

type EstadoFila = 'pendiente' | 'vinculado' | 'creado' | 'omitido' | 'error';

type OrigenFila = 'manual' | 'extraido' | 'directorio' | 'alta';

type SesionAsistencia = {
  etiqueta: string;
  fecha: string | null;
  asistio: boolean;
};

type Fila = {
  id: number;
  nombre: string;
  cargo: string;
  actorId: string | null;
  actorEtiqueta: string | null;
  estado: EstadoFila;
  origen: OrigenFila;
  mensaje: string | null;
  omitido: boolean;
  consulta: string;
  buscando: boolean;
  buscado: boolean;
  resultados: ActorOpcion[];
  mostrandoBusqueda: boolean;
  asistencia: boolean;
  sesiones: SesionAsistencia[];
  estadoMatch?: EstadoMatchNombre | null;
  puntajeMatch?: number | null;
};

type AsistentePropuestoExt = AsistentePropuesto & {
  organizacion?: string | null;
  dni?: string | null;
  telefono?: string | null;
  correo?: string | null;
  asistencia?: boolean;
  sesiones?: SesionAsistencia[];
};

type ExtraccionExt = Omit<Extraccion, 'asistentes'> & {
  asistentes: AsistentePropuestoExt[];
  sesiones?: { etiqueta: string; fecha: string | null }[];
};

type AsistenteEnvioExt = AsistenteEnvio & {
  sesiones?: SesionAsistencia[];
};

function textoDe(valor: unknown): string | null {
  if (typeof valor !== 'string') return null;
  const limpio = valor.trim();
  return limpio ? limpio : null;
}

function sesionesDe(valor: unknown): SesionAsistencia[] {
  if (!Array.isArray(valor)) return [];
  const sesiones: SesionAsistencia[] = [];
  for (const item of valor) {
    if (typeof item === 'string') {
      const etiqueta = item.trim();
      if (etiqueta) sesiones.push({ etiqueta, fecha: null, asistio: true });
      continue;
    }
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const registro = item as Record<string, unknown>;
    const etiqueta =
      textoDe(registro['etiqueta']) ??
      textoDe(registro['nombre']) ??
      textoDe(registro['sesion']) ??
      textoDe(registro['dia']) ??
      'Sesión';
    sesiones.push({
      etiqueta,
      fecha: textoDe(registro['fecha']),
      asistio:
        registro['asistio'] === true ||
        registro['asistencia'] === true ||
        registro['presente'] === true,
    });
  }
  return sesiones;
}

function aExtraccionExt(bruto: unknown): ExtraccionExt {
  const registro =
    bruto && typeof bruto === 'object' && !Array.isArray(bruto)
      ? (bruto as Record<string, unknown>)
      : {};
  const lista = Array.isArray(registro['asistentes']) ? registro['asistentes'] : [];
  const asistentes: AsistentePropuestoExt[] = [];
  for (const fila of lista) {
    if (!fila || typeof fila !== 'object' || Array.isArray(fila)) continue;
    const item = fila as Record<string, unknown>;
    const nombre = textoDe(item['nombre']);
    if (!nombre) continue;
    const sesiones = sesionesDe(
      item['sesiones'] ??
        item['presencias'] ??
        item['dias'] ??
        (Array.isArray(item['asistencia']) ? item['asistencia'] : undefined),
    );
    const asistencia =
      typeof item['asistencia'] === 'boolean'
        ? item['asistencia']
        : typeof item['asistio'] === 'boolean'
          ? item['asistio']
          : sesiones.length > 0
            ? sesiones.some((sesion) => sesion.asistio)
            : true;
    asistentes.push({
      nombre,
      cargo: textoDe(item['cargo']),
      organizacion: textoDe(item['organizacion']),
      dni: textoDe(item['dni']),
      telefono: textoDe(item['telefono'] ?? item['celular']),
      correo: textoDe(item['correo'] ?? item['email']),
      asistencia,
      sesiones,
    });
  }
  const cabeceraBruta = registro['cabecera'] ?? registro['reunion'] ?? registro['datos'];
  let cabecera: Extraccion['cabecera'] = null;
  if (cabeceraBruta && typeof cabeceraBruta === 'object' && !Array.isArray(cabeceraBruta)) {
    const item = cabeceraBruta as Record<string, unknown>;
    const valores = {
      titulo: textoDe(item['titulo']),
      fecha: textoDe(item['fecha']),
      lugar: textoDe(item['lugar']),
      region: textoDe(item['region'] ?? item['regionTexto']),
      casoCodigo: textoDe(item['casoCodigo'] ?? item['caso']),
    };
    if (Object.values(valores).some((valor) => valor !== null)) cabecera = valores;
  }
  return {
    disponible: registro['disponible'] === true,
    motor: textoDe(registro['motor']),
    asistentes,
    nota: textoDe(registro['nota']),
    cabecera,
    sesiones: sesionesDe(registro['sesiones']).map((sesion) => ({
      etiqueta: sesion.etiqueta,
      fecha: sesion.fecha,
    })),
  };
}

/**
 * Ventana flotante centrada con la lista de asistencia y las fichas.
 *
 * Copia la estructura de `actores_ventana_flotante_centrada_con_lista_de_asistencia_y_fichas.html`
 * (cabecera con contador, riel de actores con número, cargo y organización,
 * pie con «Vaciar lista» y el par de acciones) y de `reuniones-ayuda-memoria.html`
 * (riel «Asistentes» con casilla, cargo por registrar y la nota de que la
 * casilla es `asistio`).
 *
 * La foto se guarda como adjunto de la reunión (`entidadTipo="reunion"`, máximo
 * 20 MB). La extracción de nombres **no es OCR real**: si la instalación no
 * configura un motor, la lista arranca vacía y se escribe a mano. Cada fila se
 * resuelve contra el directorio (`GET /v1/actors?q=`) o se crea con el alta
 * mínima (`POST /v1/actors`). El vínculo se confirma en una sola transacción
 * (`POST /v1/resultados/asistentes`), que devuelve el estado por fila.
 */
@Component({
  selector: 'app-lista-asistencia',
  imports: [IconoComponent, AdjuntosPanelComponent, ModalPanelComponent, ActorPanelAltaComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-modal-panel
      #panel
      titulo="Listas de asistencia"
      variante="centrado"
      etiquetaCerrar="Cerrar ventana"
      [mostrarCuerpo]="!plegado()"
      [mostrarPie]="!plegado()"
      (cerrar)="cerrarModal()"
    >
      <app-icono modal-icono nombre="cuadricula" [tamano]="16" />
      <app-icono modal-icono nombre="check" [tamano]="18" />
      <span modal-insignia class="la-badge">{{ conteoFilas() }}</span>
      <button
        modal-acciones
        type="button"
        class="la-ico"
        [attr.title]="plegado() ? 'Desplegar contenido' : 'Plegar contenido'"
        (click)="alternarPlegado()"
      >
        <app-icono [nombre]="plegado() ? 'chevron-derecha' : 'chevron-abajo'" [tamano]="16" />
      </button>

      <div modal-subcabecera class="la-subbar">
        <span class="la-sub-texto">
          <span class="la-punto"></span>
          Revisa la lista antes de vincular
        </span>
        <span class="la-sub-paso">
          {{ paso() === 'captura' ? 'Paso 1 · Foto' : 'Paso 2 · Revisión' }}
        </span>
      </div>

      @if (!plegado()) {
        <div class="la-bloque">
          <span class="form-label">Reunión de diálogo</span>
          @if (reunion(); as r) {
            <div class="la-reunion-elegida">
              <div>
                <strong>{{ r.titulo || 'Reunión sin título' }}</strong>
                <small>
                  {{ formatearFecha(r.fecha) }}
                  @if (r.codigo) {
                    · {{ r.codigo }}
                  }
                  @if (r.casoCodigo) {
                    · Caso {{ r.casoCodigo }}
                  }
                  @if (r.lugar) {
                    · {{ r.lugar }}
                  }
                </small>
              </div>
              @if (paso() === 'captura') {
                <button type="button" class="la-link" (click)="cambiarReunion()">Cambiar</button>
              }
            </div>
          } @else {
            <input
              class="form-input"
              type="search"
              placeholder="Buscar reunión por código, título, lugar o caso"
              aria-label="Buscar reunión"
              (input)="alBuscarReunion($event)"
            />
            @if (cargandoReuniones()) {
              <p class="form-hint">Buscando reuniones…</p>
            } @else if (reuniones().length === 0) {
              <p class="form-hint">Sin reuniones que coincidan.</p>
            } @else {
              <ul class="la-opciones">
                @for (opcion of reuniones(); track opcion.id) {
                  <li>
                    <button type="button" class="la-opcion" (click)="elegirReunion(opcion)">
                      <span class="la-opcion-titulo">
                        {{ opcion.titulo || 'Reunión sin título' }}
                      </span>
                      <span class="la-opcion-meta">
                        {{ formatearFecha(opcion.fecha) }}
                        @if (opcion.codigo) {
                          · {{ opcion.codigo }}
                        }
                        @if (opcion.casoCodigo) {
                          · Caso {{ opcion.casoCodigo }}
                        }
                        · {{ opcion.asistentes }} asistentes
                      </span>
                    </button>
                  </li>
                }
              </ul>
            }
          }
          @if (cargandoParticipantes()) {
            <p class="form-hint">Cargando asistentes de la reunión…</p>
          }
          @if (errorReunion(); as mensaje) {
            <p class="form-error">{{ mensaje }}</p>
          }
        </div>

        @if (paso() === 'captura') {
          <div class="la-bloque">
            <span class="form-label">Foto de la lista</span>
            <input
              #inputFoto
              class="la-input-oculto"
              type="file"
              accept="image/*"
              capture="environment"
              (change)="alElegirFoto($event)"
            />
            @if (previewUrl(); as url) {
              <figure class="la-preview">
                <img [src]="url" alt="Vista previa de la foto de las listas de asistencia" />
              </figure>
              <p class="la-preview-meta">{{ nombreFoto() }} · {{ tamanoFoto() }}</p>
              <div class="la-acciones-foto">
                <button type="button" class="button-secondary" (click)="reintentarFoto()">
                  Repetir foto
                </button>
                <button
                  type="button"
                  class="button-primary"
                  [disabled]="!reunion() || subiendo() || extrayendo()"
                  (click)="usarFoto()"
                >
                  {{ subiendo() ? 'Guardando…' : extrayendo() ? 'Procesando…' : 'Usar esta foto' }}
                </button>
              </div>
            } @else {
              <button type="button" class="la-camara" (click)="abrirCamara()">
                <app-icono nombre="documentos" [tamano]="26" />
                <strong>Tomar foto de las listas de asistencia</strong>
                <small>En computadora, este botón abre el selector de archivos.</small>
                <small>Máximo 20 MB · JPG, PNG o WEBP</small>
              </button>
            }
            @if (errorFoto(); as mensaje) {
              <p class="form-error" role="alert">{{ mensaje }}</p>
            }
            <button type="button" class="la-link" (click)="continuarSinFoto()">
              Continuar sin foto (escribir la lista a mano)
            </button>
          </div>
        } @else {
          @if (extraccion(); as ex) {
            @if (ex.disponible) {
              <div class="la-nota la-nota--info">
                <app-icono nombre="info" [tamano]="18" />
                <span>
                  Se propusieron {{ ex.asistentes.length }} nombres con el motor de extracción.
                  <strong>Revísalos y corrígelos</strong> antes de vincular.
                  {{ ex.nota }}
                </span>
              </div>
            } @else {
              <div class="la-nota la-nota--amber">
                <app-icono nombre="alerta" [tamano]="18" />
                <span>
                  <strong>Sin motor de OCR:</strong> no se reconoce el texto de la foto. La lista
                  arranca vacía; escríbela y revísala a mano. {{ ex.nota }}
                </span>
              </div>
            }
          }

          @if (adjunto(); as a) {
            <p class="la-adjunto">
              <app-icono nombre="check" [tamano]="15" />
              Foto guardada como adjunto: <strong>{{ a.nombre }}</strong> ({{
                formatearTamano(a.tamanoBytes)
              }})
            </p>
          } @else {
            <p class="la-adjunto la-adjunto--vacio">
              Sin foto adjunta: la lista se registra a mano.
            </p>
          }

          @if (reunion(); as r) {
            <app-adjuntos-panel
              entidadTipo="reunion"
              [entidadId]="r.id"
              titulo="Adjuntos de la reunión"
            />
          }

          <label class="la-bloque">
            <span class="form-label">Sesiones / días de la lista</span>
            <input
              class="form-input"
              type="text"
              placeholder="Día 1, Día 2, Sesión ordinaria…"
              aria-label="Sesiones o días de las listas de asistencia"
              [value]="sesiones().join(', ')"
              (input)="actualizarSesiones($event)"
            />
          </label>

          <div class="la-lista">
            <div class="la-lista-head">
              <span>N.º</span>
              <span>Asistente y cargo</span>
              <span>Estado</span>
              <span class="la-lista-head-acc">Acciones</span>
            </div>

            @if (filas().length === 0) {
              <div class="empty-state">
                Sin asistentes en la lista. Agrega uno o busca en el directorio.
              </div>
            }

            @for (fila of filas(); track fila.id; let i = $index) {
              <div class="la-fila" [class.la-fila--om]="fila.omitido">
                <span class="la-num">{{ i + 1 }}.</span>
                <div class="la-campos">
                  <input
                    class="form-input"
                    type="text"
                    [value]="fila.nombre"
                    placeholder="Apellidos y nombres"
                    aria-label="Nombre del asistente"
                    (input)="actualizarNombre(fila.id, $event)"
                  />
                  <input
                    class="form-input"
                    type="text"
                    [value]="fila.cargo"
                    placeholder="Cargo (opcional)"
                    aria-label="Cargo del asistente"
                    (input)="actualizarCargo(fila.id, $event)"
                  />
                  @if (fila.actorEtiqueta) {
                    <span class="la-vinculo">
                      <app-icono nombre="check" [tamano]="13" />
                      {{ fila.actorEtiqueta }}
                    </span>
                  }
                  @if (fila.mensaje) {
                    <span class="la-motivo">{{ fila.mensaje }}</span>
                  }
                </div>
                <div class="la-estado-col">
                  <span [class]="'la-estado ' + claseEstado(fila)">{{ etiquetaEstado(fila) }}</span>
                  @if ((fila.sesiones.length ?? 0) > 0) {
                    <div class="la-sesiones">
                      @for (sesion of fila.sesiones; track sesion.etiqueta) {
                        <label class="la-sesion">
                          <input
                            type="checkbox"
                            [checked]="sesion.asistio"
                            (change)="alternarSesion(fila.id, sesion.etiqueta, $event)"
                          />
                          <span>{{ sesion.etiqueta }}</span>
                        </label>
                      }
                    </div>
                  } @else {
                    <label class="la-sesion">
                      <input
                        type="checkbox"
                        [checked]="fila.asistencia"
                        (change)="alternarAsistencia(fila.id, $event)"
                      />
                      <span>{{ fila.asistencia ? 'Asistió' : 'Invitado' }}</span>
                    </label>
                  }
                  @if (fila.estadoMatch) {
                    <span class="la-estado la-estado--info">
                      {{ fila.estadoMatch === 'total' ? 'Coincidencia total' : fila.estadoMatch === 'parcial' ? 'Coincidencia parcial' : 'Sin coincidencia' }}
                    </span>
                  }
                </div>
                <div class="la-fila-acciones">
                  <button
                    type="button"
                    class="la-mini"
                    title="Buscar en el directorio"
                    (click)="abrirBusqueda(fila.id)"
                  >
                    <app-icono nombre="buscar" [tamano]="15" />
                  </button>
                  @if (fila.actorId) {
                    <button
                      type="button"
                      class="la-mini"
                      title="Editar actor en el directorio"
                      (click)="abrirEdicionActor(fila.id)"
                    >
                      Editar
                    </button>
                  }
                  <button
                    type="button"
                    class="la-mini"
                    title="Crear actor en el directorio"
                    (click)="abrirAlta(fila.id)"
                  >
                    <app-icono nombre="actores" [tamano]="15" />
                  </button>
                  <button
                    type="button"
                    class="la-mini"
                    [attr.title]="fila.omitido ? 'Incluir en la lista' : 'Omitir de la lista'"
                    (click)="alternarOmitir(fila.id)"
                  >
                    {{ fila.omitido ? 'Incluir' : 'Omitir' }}
                  </button>
                  <button
                    type="button"
                    class="la-mini la-mini--quitar"
                    title="Quitar de la lista"
                    (click)="quitarFila(fila.id)"
                  >
                    <app-icono nombre="cerrar" [tamano]="14" />
                  </button>
                </div>

                @if (actorEditando() === fila.id && actorEditForm(); as form) {
                  <div class="la-subpanel">
                    <input
                      class="form-input"
                      type="text"
                      placeholder="Nombre"
                      aria-label="Nombre del actor"
                      [value]="form.nombre"
                      (input)="actualizarCampoActor('nombre', $event)"
                    />
                    <input
                      class="form-input"
                      type="text"
                      placeholder="Cargo"
                      aria-label="Cargo del actor"
                      [value]="form.cargo"
                      (input)="actualizarCampoActor('cargo', $event)"
                    />
                    <input
                      class="form-input"
                      type="text"
                      placeholder="Organización"
                      aria-label="Organización del actor"
                      [value]="form.organizacion"
                      (input)="actualizarCampoActor('organizacion', $event)"
                    />
                    <input
                      class="form-input"
                      type="text"
                      placeholder="Teléfono"
                      aria-label="Teléfono del actor"
                      [value]="form.telefono"
                      (input)="actualizarCampoActor('telefono', $event)"
                    />
                    <input
                      class="form-input"
                      type="email"
                      placeholder="Correo"
                      aria-label="Correo del actor"
                      [value]="form.correo"
                      (input)="actualizarCampoActor('correo', $event)"
                    />
                    @if (errorActor(); as mensaje) {
                      <p class="form-error" role="alert">{{ mensaje }}</p>
                    }
                    <div class="la-acciones-foto">
                      <button
                        type="button"
                        class="button-primary"
                        [disabled]="guardandoActor()"
                        (click)="guardarEdicionActor(fila.id)"
                      >
                        {{ guardandoActor() ? 'Guardando…' : 'Guardar actor' }}
                      </button>
                      <button type="button" class="button-secondary" (click)="cancelarEdicionActor()">
                        Cancelar
                      </button>
                    </div>
                  </div>
                }

                @if (fila.mostrandoBusqueda) {
                  <div class="la-subpanel">
                    <input
                      class="form-input"
                      type="search"
                      [value]="fila.consulta"
                      placeholder="Buscar por nombre en el directorio"
                      aria-label="Buscar actor en el directorio"
                      (input)="alBuscarActor(fila.id, $event)"
                    />
                    @if (fila.buscando) {
                      <span class="form-hint">Buscando…</span>
                    } @else if (fila.estadoMatch) {
                      <span class="form-hint">
                        {{ fila.estadoMatch === 'total' ? 'Coincidencia total' : fila.estadoMatch === 'parcial' ? 'Posible coincidencia' : 'Sin coincidencia' }}
                      </span>
                    }
                    @if (fila.resultados.length) {
                      <ul class="la-opciones">
                        @for (actor of fila.resultados; track actor.id) {
                          <li>
                            <button
                              type="button"
                              class="la-opcion"
                              (click)="elegirActor(fila.id, actor)"
                            >
                              <span class="la-opcion-titulo">{{ actor.nombre }}</span>
                              <span class="la-opcion-meta">
                                {{ actor.tipo || 'Sin tipo' }}
                                @if (actor.institucion) {
                                  · {{ actor.institucion }}
                                }
                              </span>
                            </button>
                          </li>
                        }
                      </ul>
                    } @else if (fila.buscado) {
                      <span class="form-hint">Sin coincidencias. Usa «Crear actor».</span>
                    }
                  </div>
                }
              </div>
            }
          </div>

          <button type="button" class="la-agregar" (click)="agregarFila()">
            <app-icono nombre="actores" [tamano]="15" />
            Agregar asistente a mano
          </button>

          @if (errorEnvio(); as mensaje) {
            <p class="form-error" role="alert">{{ mensaje }}</p>
          }

          @if (resultado(); as res) {
            <div class="la-nota la-nota--ok">
              <app-icono nombre="check" [tamano]="18" />
              <span>
                Listo: {{ res.resumen.vinculados }} vinculados · {{ res.resumen.omitidos }} omitidos
                @if (res.resumen.errores) {
                  · {{ res.resumen.errores }} con error
                }
              </span>
            </div>
          }
        }
      }

      @if (!plegado()) {
        <ng-container ngProjectAs="[modal-pie]">
          <div class="la-foot-info">
            @if (paso() === 'revision') {
              <span>{{ resumenFilas().listos }} listos</span>
              <span>· {{ resumenFilas().omitidos }} omitidos</span>
              @if (resumenFilas().sinActor) {
                <span>· {{ resumenFilas().sinActor }} sin actor</span>
              }
            } @else {
              <span>La foto se guarda como adjunto de la reunión (máximo 20 MB).</span>
            }
          </div>
          <div class="la-foot-botones">
            @if (paso() === 'revision' && !resultado()) {
              <button type="button" class="la-link" (click)="vaciar()">Vaciar lista</button>
              <button type="button" class="button-secondary" (click)="panel.cerrarConSalida()">
                Cancelar
              </button>
              <button
                type="button"
                class="button-primary"
                [disabled]="!puedeConfirmar()"
                (click)="confirmar()"
              >
                {{ confirmando() ? 'Vinculando…' : 'Confirmar y vincular' }}
              </button>
            }
          </div>
        </ng-container>
      }
    </app-modal-panel>

    @if (filaAlta(); as id) {
      <app-actor-panel-alta
        [compacto]="true"
        [regionCaso]="regionReunion()"
        [nombreInicial]="nombreFilaAlta()"
        [cargoInicial]="cargoFilaAlta()"
        (cerrar)="cerrarAlta()"
        (creado)="alCrearActor($event)"
      />
    }
  `,
  styles: `
    :host {
      display: contents;
    }

    app-modal-panel {
      --modal-panel-cabecera-padding: 12px 16px;
      --modal-panel-cabecera-bg: var(--canvas, #f5f7f8);
      --modal-panel-cabecera-align: center;
      --modal-panel-titulo-size: 15px;
      --modal-panel-cuerpo-padding: 16px;
      --modal-panel-cuerpo-gap: 14px;
      --modal-panel-pie-padding: 11px 16px;
      --modal-panel-pie-bg: var(--canvas, #f5f7f8);
      --modal-panel-pie-justify: space-between;
    }

    .la-badge {
      min-width: 20px;
      text-align: center;
      padding: 1px 6px;
      border-radius: 999px;
      background: var(--blue, #2455a2);
      color: #fff;
      font-size: 11.5px;
      font-weight: 700;
    }

    .la-ico {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 28px;
      height: 28px;
      border: 0;
      border-radius: 6px;
      background: transparent;
      color: var(--muted, #5d6d7c);
      cursor: pointer;
    }

    .la-ico:hover {
      background: var(--blue-pale, #eaf1fb);
      color: var(--ink, #17283a);
    }

    .la-subbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 6px 16px;
      border-bottom: 1px solid var(--line, #e6ebef);
      font-size: 12px;
      color: var(--muted, #5d6d7c);
    }

    .la-sub-texto {
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .la-punto {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: var(--teal, #397c79);
    }

    .la-sub-paso {
      font-weight: 600;
      color: var(--ink-2, #33475b);
    }

    .la-bloque {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .la-reunion-elegida {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 9px 11px;
      border: 1px solid var(--line, #e6ebef);
      border-radius: 8px;
      background: var(--canvas, #f5f7f8);
    }

    .la-reunion-elegida strong {
      display: block;
      font-size: 13.5px;
    }

    .la-reunion-elegida small {
      display: block;
      margin-top: 2px;
      font-size: 12px;
      color: var(--muted, #5d6d7c);
    }

    .la-opciones {
      list-style: none;
      margin: 0;
      padding: 4px;
      display: flex;
      flex-direction: column;
      gap: 2px;
      max-height: 220px;
      overflow-y: auto;
      border: 1px solid var(--line, #e6ebef);
      border-radius: 8px;
      background: var(--paper);
    }

    .la-opcion {
      width: 100%;
      display: flex;
      flex-direction: column;
      gap: 2px;
      padding: 7px 9px;
      border: 0;
      border-radius: 6px;
      background: transparent;
      text-align: left;
      cursor: pointer;
      font: inherit;
    }

    .la-opcion:hover {
      background: var(--blue-pale, #eaf1fb);
    }

    .la-opcion-titulo {
      font-size: 13px;
      font-weight: 600;
      color: var(--ink, #17283a);
    }

    .la-opcion-meta {
      font-size: 11.5px;
      color: var(--muted, #5d6d7c);
    }

    .la-input-oculto {
      position: absolute;
      width: 1px;
      height: 1px;
      opacity: 0;
      overflow: hidden;
      pointer-events: none;
    }

    .la-camara {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 5px;
      min-height: 150px;
      padding: 16px;
      border: 1.5px dashed var(--line, #e6ebef);
      border-radius: 10px;
      background: var(--canvas, #f5f7f8);
      color: var(--muted, #5d6d7c);
      cursor: pointer;
      text-align: center;
    }

    .la-camara:hover,
    .la-camara:focus-visible {
      border-color: var(--blue, #2455a2);
      color: var(--ink-2, #33475b);
    }

    .la-camara strong {
      font-size: 14.5px;
      color: var(--ink, #17283a);
    }

    .la-camara small {
      font-size: 12.5px;
    }

    .la-preview {
      margin: 0;
      border: 1px solid var(--line, #e6ebef);
      border-radius: 10px;
      overflow: hidden;
      background: #0f1b26;
    }

    .la-preview img {
      display: block;
      width: 100%;
      max-height: 320px;
      object-fit: contain;
    }

    .la-preview-meta {
      margin: 0;
      font-size: 12px;
      color: var(--muted, #5d6d7c);
    }

    .la-acciones-foto {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
    }

    .la-link {
      align-self: flex-start;
      padding: 0;
      border: 0;
      background: none;
      color: var(--blue, #2455a2);
      font: inherit;
      font-size: 12.5px;
      font-weight: 600;
      cursor: pointer;
    }

    .la-link:hover {
      text-decoration: underline;
    }

    .la-nota {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      padding: 10px 12px;
      border-radius: 8px;
      font-size: 12.5px;
      line-height: 1.5;
    }

    .la-nota--info {
      background: var(--blue-pale, #eaf1fb);
      color: var(--ink-2, #33475b);
    }

    .la-nota--amber {
      background: var(--amber-pale, var(--amber-pale));
      color: #7a4d0c;
    }

    .la-nota--ok {
      background: var(--green-pale, #e9f5ef);
      color: var(--green, #34785b);
    }

    .la-adjunto {
      display: flex;
      align-items: center;
      gap: 6px;
      margin: 0;
      font-size: 12.5px;
      color: var(--green, #34785b);
    }

    .la-adjunto--vacio {
      color: var(--muted, #5d6d7c);
    }

    .la-lista {
      border: 1px solid var(--line, #e6ebef);
      border-radius: 10px;
      overflow: hidden;
    }

    .la-lista-head {
      display: grid;
      grid-template-columns: 34px minmax(0, 1fr) 120px 168px;
      gap: 8px;
      padding: 7px 10px;
      background: var(--canvas, #f5f7f8);
      border-bottom: 1px solid var(--line, #e6ebef);
      font-size: 10.5px;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: var(--ink-2, #33475b);
      font-weight: 700;
    }

    .la-lista-head-acc {
      text-align: right;
    }

    .la-fila {
      display: grid;
      grid-template-columns: 34px minmax(0, 1fr) 120px 168px;
      gap: 8px;
      align-items: start;
      padding: 10px;
      border-bottom: 1px solid #eef2f6;
    }

    .la-fila:last-child {
      border-bottom: 0;
    }

    .la-fila--om {
      opacity: 0.62;
    }

    .la-num {
      font-size: 12.5px;
      font-weight: 700;
      color: var(--blue, #2455a2);
      padding-top: 8px;
    }

    .la-campos {
      display: flex;
      flex-direction: column;
      gap: 6px;
      min-width: 0;
    }

    .la-vinculo {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 12px;
      color: var(--green, #34785b);
      font-weight: 600;
    }

    .la-motivo {
      font-size: 11.5px;
      color: var(--red, #ad4d46);
    }

    .la-estado-col {
      padding-top: 6px;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .la-sesiones {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .la-sesion {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 11.5px;
      color: var(--ink-2, #33475b);
    }

    .la-estado {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 700;
      white-space: nowrap;
    }

    .la-estado--ok {
      background: var(--green-pale, #e9f5ef);
      color: var(--green, #34785b);
    }

    .la-estado--info {
      background: var(--blue-pale, #eaf1fb);
      color: var(--blue, #2455a2);
    }

    .la-estado--om {
      background: var(--canvas);
      color: var(--muted, #5d6d7c);
    }

    .la-estado--err {
      background: var(--red-pale, #fbeceb);
      color: var(--red, #ad4d46);
    }

    .la-estado--pend {
      background: var(--amber-pale, var(--amber-pale));
      color: var(--amber, #aa6a11);
    }

    .la-fila-acciones {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: 3px;
    }

    .la-mini {
      display: inline-flex;
      align-items: center;
      gap: 3px;
      padding: 4px 6px;
      border: 1px solid var(--line, #e6ebef);
      border-radius: 6px;
      background: var(--paper);
      color: var(--ink-2, #33475b);
      font: inherit;
      font-size: 11.5px;
      cursor: pointer;
    }

    .la-mini:hover {
      border-color: var(--blue, #2455a2);
      color: var(--blue, #2455a2);
    }

    .la-mini--quitar:hover {
      border-color: var(--red, #ad4d46);
      color: var(--red, #ad4d46);
    }

    .la-subpanel {
      grid-column: 2 / -1;
      display: flex;
      flex-direction: column;
      gap: 6px;
      margin-top: 6px;
      padding: 8px;
      border: 1px solid var(--line, #e6ebef);
      border-radius: 8px;
      background: var(--canvas, #f5f7f8);
    }

    .la-agregar {
      align-self: flex-start;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 6px 10px;
      border: 1px dashed var(--line, #e6ebef);
      border-radius: 8px;
      background: transparent;
      color: var(--ink-2, #33475b);
      font: inherit;
      font-size: 12.5px;
      font-weight: 600;
      cursor: pointer;
    }

    .la-agregar:hover {
      border-color: var(--blue, #2455a2);
      color: var(--blue, #2455a2);
    }

    .la-foot-info {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      font-size: 12px;
      color: var(--muted, #5d6d7c);
    }

    .la-foot-botones {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    @media (max-width: 720px) {
      .la-lista-head {
        display: none;
      }

      .la-fila {
        grid-template-columns: 28px minmax(0, 1fr);
      }

      .la-estado-col {
        grid-column: 2;
      }

      .la-fila-acciones {
        grid-column: 2;
        justify-content: flex-start;
      }

      .la-subpanel {
        grid-column: 1 / -1;
      }

      app-modal-panel {
        --modal-panel-pie-direction: column;
        --modal-panel-pie-align: stretch;
      }

      .la-foot-botones {
        justify-content: flex-end;
      }
    }
  `,
})
export class ListaAsistenciaComponent implements OnInit {
  private readonly adjuntos = inject(AdjuntosService);
  private readonly servicio = inject(ResultadosService);
  private readonly http = inject(HttpClient);
  private readonly destruir = inject(DestroyRef);

  readonly cerrar = output<void>();
  /** Regiones del ámbito vigente para acotar las reuniones ofrecidas. */
  readonly regiones = input<readonly string[]>([]);
  /** Reunión preseleccionada (por ejemplo, desde el modal de reuniones). */
  readonly reunionInicial = input<ReunionResumen | null>(null);
  /** Alternativa a `reunionInicial`: id de la reunión a cargar. */
  readonly reunionId = input<string | null>(null);

  private readonly inputFoto = viewChild<ElementRef<HTMLInputElement>>('inputFoto');

  readonly paso = signal<Paso>('captura');
  readonly plegado = signal(false);
  /** Fila para la que se abrió el alta canónica de actor. */
  readonly filaAlta = signal<number | null>(null);

  readonly reunion = signal<ReunionResumen | null>(null);
  readonly reuniones = signal<ReunionResumen[]>([]);
  readonly cargandoReuniones = signal(false);
  readonly cargandoParticipantes = signal(false);
  readonly errorReunion = signal<string | null>(null);

  readonly filas = signal<Fila[]>([]);
  readonly sesiones = signal<string[]>([]);
  readonly actorEditando = signal<number | null>(null);
  readonly actorEditForm = signal<{
    nombre: string;
    cargo: string;
    organizacion: string;
    telefono: string;
    correo: string;
  } | null>(null);
  readonly guardandoActor = signal(false);
  readonly errorActor = signal<string | null>(null);
  readonly foto = signal<File | null>(null);
  readonly previewUrl = signal<string | null>(null);
  readonly errorFoto = signal<string | null>(null);
  readonly subiendo = signal(false);
  readonly extrayendo = signal(false);
  readonly adjunto = signal<Adjunto | null>(null);
  readonly extraccion = signal<Extraccion | null>(null);

  readonly errorEnvio = signal<string | null>(null);
  readonly confirmando = signal(false);
  readonly resultado = signal<Vinculacion | null>(null);

  readonly formatearFecha = formatearFecha;

  private secuencia = 0;
  private timerReunion: ReturnType<typeof setTimeout> | null = null;
  private readonly timersActor = new Map<number, ReturnType<typeof setTimeout>>();

  readonly conteoFilas = computed(() => this.filas().length);

  readonly resumenFilas = computed(() => {
    let listos = 0;
    let omitidos = 0;
    let sinActor = 0;
    for (const fila of this.filas()) {
      if (fila.omitido) {
        omitidos += 1;
        continue;
      }
      if (fila.actorId) listos += 1;
      else sinActor += 1;
    }
    return { listos, omitidos, sinActor, total: this.filas().length };
  });

  readonly puedeConfirmar = computed(
    () =>
      this.reunion() !== null &&
      this.resumenFilas().listos > 0 &&
      !this.confirmando() &&
      this.resultado() === null,
  );

  readonly nombreFoto = computed(() => this.foto()?.name ?? '');
  readonly tamanoFoto = computed(() => this.formatearTamano(this.foto()?.size ?? 0));

  readonly regionReunion = computed(() => this.reunion()?.region ?? '');
  readonly nombreFilaAlta = computed(() => {
    const id = this.filaAlta();
    return id === null ? '' : (this.fila(id)?.nombre ?? '');
  });
  readonly cargoFilaAlta = computed(() => {
    const id = this.filaAlta();
    return id === null ? '' : (this.fila(id)?.cargo ?? '');
  });

  constructor() {
    this.destruir.onDestroy(() => {
      if (this.timerReunion) clearTimeout(this.timerReunion);
      for (const timer of this.timersActor.values()) clearTimeout(timer);
      this.timersActor.clear();
      const url = this.previewUrl();
      if (url) URL.revokeObjectURL(url);
    });
  }

  ngOnInit(): void {
    const inicial = this.reunionInicial();
    const id = this.reunionId();
    if (inicial) {
      this.reunion.set(inicial);
      this.cargarParticipantesExistentes(inicial.id);
    } else if (id) {
      this.cargarParticipantesExistentes(id);
    } else {
      this.cargarReuniones('');
    }
  }

  /* ----------------------------- Reunión ----------------------------- */

  /**
   * Carga la reunión y sus participantes actuales para que el modal abra con
   * la lista editable y el conteo real. Si la reunión no trae resumen, el
   * propio endpoint de participantes devuelve la cabecera.
   */
  private cargarParticipantesExistentes(reunionId: string): void {
    this.cargandoParticipantes.set(true);
    this.errorReunion.set(null);
    this.servicio.listarParticipantes(reunionId).subscribe({
      next: ({ items, reunion }) => {
        this.cargandoParticipantes.set(false);
        if (reunion) this.reunion.set(reunion);
        this.filas.set(items.map((participante) => this.crearFilaExistente(participante)));
      },
      error: (fallo: unknown) => {
        this.cargandoParticipantes.set(false);
        this.errorReunion.set(
          aErrorApi(fallo, 'No se pudieron cargar los participantes de la reunión.').message,
        );
      },
    });
  }

  private crearFilaExistente(participante: ParticipanteReunion): Fila {
    this.secuencia += 1;
    return {
      id: this.secuencia,
      nombre: participante.nombre,
      cargo: participante.cargo ?? '',
      actorId: participante.actorId,
      actorEtiqueta: participante.nombre,
      estado: 'vinculado',
      origen: 'directorio',
      mensaje: null,
      omitido: false,
      consulta: participante.nombre,
      buscando: false,
      buscado: false,
      resultados: [],
      mostrandoBusqueda: false,
      asistencia: participante.asistencia,
      sesiones: [],
      estadoMatch: null,
      puntajeMatch: null,
    };
  }

  private cargarReuniones(q: string): void {
    this.cargandoReuniones.set(true);
    this.errorReunion.set(null);
    this.servicio.listarReuniones(q, 20, this.regiones()).subscribe({
      next: (reuniones) => {
        this.reuniones.set(reuniones);
        this.cargandoReuniones.set(false);
      },
      error: () => {
        this.reuniones.set([]);
        this.cargandoReuniones.set(false);
        this.errorReunion.set('No se pudieron cargar las reuniones.');
      },
    });
  }

  alBuscarReunion(evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    if (this.timerReunion) clearTimeout(this.timerReunion);
    this.timerReunion = setTimeout(() => {
      this.timerReunion = null;
      this.cargarReuniones(valor.trim());
    }, 250);
  }

  elegirReunion(reunion: ReunionResumen): void {
    this.reunion.set(reunion);
    this.errorReunion.set(null);
    this.filas.set([]);
    this.filaAlta.set(null);
    this.resultado.set(null);
    this.errorEnvio.set(null);
    this.adjunto.set(null);
    this.extraccion.set(null);
    this.cargarParticipantesExistentes(reunion.id);
  }

  cambiarReunion(): void {
    this.reunion.set(null);
    this.filas.set([]);
    this.filaAlta.set(null);
    this.resultado.set(null);
    this.errorEnvio.set(null);
    this.adjunto.set(null);
    this.extraccion.set(null);
    this.cargarReuniones('');
  }

  /* ------------------------------ Foto ------------------------------- */

  abrirCamara(): void {
    const input = this.inputFoto()?.nativeElement;
    if (!input) return;
    input.value = '';
    input.click();
  }

  alElegirFoto(evento: Event): void {
    const entrada = evento.target as HTMLInputElement;
    const archivo = entrada.files?.[0] ?? null;
    if (!archivo) return;

    if (!archivo.type.startsWith('image/')) {
      this.errorFoto.set('El archivo debe ser una imagen (JPG, PNG o WEBP).');
      entrada.value = '';
      return;
    }
    if (archivo.size > MAX_ADJUNTO_BYTES) {
      this.errorFoto.set('La imagen supera el máximo de 20 MB.');
      entrada.value = '';
      return;
    }
    if (archivo.size === 0) {
      this.errorFoto.set('La imagen está vacía.');
      entrada.value = '';
      return;
    }

    this.descartarPreview();
    this.foto.set(archivo);
    this.previewUrl.set(URL.createObjectURL(archivo));
    this.errorFoto.set(null);
  }

  reintentarFoto(): void {
    this.descartarPreview();
    this.foto.set(null);
    this.errorFoto.set(null);
    this.abrirCamara();
  }

  private descartarPreview(): void {
    const url = this.previewUrl();
    if (url) URL.revokeObjectURL(url);
    this.previewUrl.set(null);
  }

  usarFoto(): void {
    const reunion = this.reunion();
    const archivo = this.foto();
    if (!reunion) {
      this.errorFoto.set('Elige la reunión antes de guardar la foto.');
      return;
    }
    if (!archivo) {
      this.errorFoto.set('Toma o elige una foto primero.');
      return;
    }
    if (this.subiendo() || this.extrayendo()) return;

    this.errorFoto.set(null);
    this.subiendo.set(true);

    this.adjuntos
      .subir('reunion', reunion.id, archivo, 'Foto de la lista de asistencia')
      .subscribe({
        next: (adjunto) => {
          this.adjunto.set(adjunto);
          this.subiendo.set(false);
          this.procesar(adjunto.id);
        },
        error: (fallo: unknown) => {
          this.subiendo.set(false);
          this.errorFoto.set(aErrorApi(fallo).message);
        },
      });
  }

  private procesar(adjuntoId: string): void {
    const reunion = this.reunion();
    if (!reunion) return;

    this.extrayendo.set(true);
    this.http
      .post<unknown>(urlApi('/v1/resultados/extraccion'), {
        reunionId: reunion.id,
        adjuntoId,
      })
      .subscribe({
        next: (bruto) => {
          this.extrayendo.set(false);
          this.aplicarExtraccion(aExtraccionExt(bruto));
        },
        error: (fallo: unknown) => {
          this.extrayendo.set(false);
          this.extraccion.set({
            disponible: false,
            motor: null,
            asistentes: [],
            nota: aErrorApi(fallo).message,
          });
          this.paso.set('revision');
        },
      });
  }

  private aplicarExtraccion(extraccion: ExtraccionExt): void {
    this.extraccion.set(extraccion);
    const etiquetas = new Set<string>(this.sesiones());
    for (const sesion of extraccion.sesiones ?? []) {
      if (sesion.etiqueta.trim()) etiquetas.add(sesion.etiqueta.trim());
    }
    for (const propuesto of extraccion.asistentes) {
      for (const sesion of propuesto.sesiones ?? []) {
        if (sesion.etiqueta.trim()) etiquetas.add(sesion.etiqueta.trim());
      }
    }
    if (etiquetas.size > 0) this.sesiones.set([...etiquetas]);
    if (extraccion.asistentes.length > 0) {
      const nuevas = extraccion.asistentes.map((propuesto) => {
        const fila = this.crearFila(propuesto.nombre, propuesto.cargo, 'extraido');
        return {
          ...fila,
          asistencia: propuesto.asistencia ?? true,
          sesiones: propuesto.sesiones ?? [],
        };
      });
      this.filas.update((actuales) => [...actuales, ...nuevas]);
      // Verificación contra el Directorio con el patrón de coincidencia.
      for (const fila of nuevas.slice(0, 30)) {
        const termino = fila.nombre.trim();
        if (termino.length >= 2) this.buscarActor(fila.id, termino);
      }
    }
    this.paso.set('revision');
  }

  continuarSinFoto(): void {
    if (!this.reunion()) {
      this.errorFoto.set('Elige la reunión primero.');
      return;
    }
    this.extraccion.set({
      disponible: false,
      motor: null,
      asistentes: [],
      nota: 'Sin foto: la lista se escribe y revisa a mano.',
    });
    this.paso.set('revision');
  }

  /* ------------------------------ Filas ------------------------------ */

  private crearFila(nombre: string, cargo: string | null, origen: OrigenFila): Fila {
    this.secuencia += 1;
    return {
      id: this.secuencia,
      nombre,
      cargo: cargo ?? '',
      actorId: null,
      actorEtiqueta: null,
      estado: 'pendiente',
      origen,
      mensaje: null,
      omitido: false,
      consulta: nombre,
      buscando: false,
      buscado: false,
      resultados: [],
      mostrandoBusqueda: false,
      asistencia: true,
      sesiones: [],
      estadoMatch: null,
      puntajeMatch: null,
    };
  }

  private parchear(id: number, cambios: Partial<Fila>): void {
    this.filas.update((actuales) =>
      actuales.map((fila) => (fila.id === id ? { ...fila, ...cambios } : fila)),
    );
  }

  private fila(id: number): Fila | undefined {
    return this.filas().find((actual) => actual.id === id);
  }

  agregarFila(): void {
    this.filas.update((actuales) => [...actuales, this.crearFila('', null, 'manual')]);
  }

  actualizarNombre(id: number, evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    this.parchear(id, { nombre: valor });
  }

  actualizarCargo(id: number, evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    this.parchear(id, { cargo: valor });
  }

  alternarAsistencia(id: number, evento: Event): void {
    const asistencia = (evento.target as HTMLInputElement).checked;
    const fila = this.fila(id);
    const sesiones = (fila?.sesiones ?? []).map((sesion) => ({
      ...sesion,
      asistio: asistencia,
    }));
    this.parchear(id, { asistencia, sesiones });
  }

  alternarSesion(id: number, etiqueta: string, evento: Event): void {
    const asistio = (evento.target as HTMLInputElement).checked;
    const fila = this.fila(id);
    if (!fila) return;
    const sesiones = fila.sesiones.map((sesion) =>
      sesion.etiqueta === etiqueta ? { ...sesion, asistio } : sesion,
    );
    this.parchear(id, {
      sesiones,
      asistencia: sesiones.some((sesion) => sesion.asistio),
    });
  }

  actualizarSesiones(evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    const etiquetas = valor
      .split(',')
      .map((etiqueta) => etiqueta.trim())
      .filter(Boolean);
    this.sesiones.set(etiquetas);
    this.filas.update((actuales) =>
      actuales.map((fila) => {
        const previas = fila.sesiones;
        const sesiones = etiquetas.map((etiqueta) => {
          const existente = previas.find((sesion) => sesion.etiqueta === etiqueta);
          return existente ?? { etiqueta, fecha: null, asistio: fila.asistencia };
        });
        return {
          ...fila,
          sesiones,
          asistencia:
            sesiones.length > 0
              ? sesiones.some((sesion) => sesion.asistio)
              : fila.asistencia,
        };
      }),
    );
  }

  abrirEdicionActor(id: number): void {
    const fila = this.fila(id);
    if (!fila?.actorId) return;
    this.errorActor.set(null);
    this.actorEditando.set(id);
    this.actorEditForm.set({
      nombre: fila.nombre,
      cargo: fila.cargo,
      organizacion: '',
      telefono: '',
      correo: '',
    });
  }

  actualizarCampoActor(
    campo: 'nombre' | 'cargo' | 'organizacion' | 'telefono' | 'correo',
    evento: Event,
  ): void {
    const valor = (evento.target as HTMLInputElement).value;
    this.actorEditForm.update((form) => (form ? { ...form, [campo]: valor } : form));
  }

  cancelarEdicionActor(): void {
    this.actorEditando.set(null);
    this.actorEditForm.set(null);
    this.errorActor.set(null);
  }

  guardarEdicionActor(id: number): void {
    const fila = this.fila(id);
    const form = this.actorEditForm();
    if (!fila?.actorId || !form || this.guardandoActor()) return;
    const payload: Record<string, unknown> = {
      nombre: form.nombre.trim(),
      cargo: form.cargo.trim() || null,
    };
    if (form.organizacion.trim()) payload['organizacion'] = form.organizacion.trim();
    if (form.telefono.trim()) payload['telefono'] = form.telefono.trim();
    if (form.correo.trim()) payload['email'] = form.correo.trim();
    this.guardandoActor.set(true);
    this.errorActor.set(null);
    this.http
      .patch<unknown>(urlApi(`/v1/actors/${encodeURIComponent(fila.actorId)}`), payload)
      .subscribe({
        next: () => {
          this.guardandoActor.set(false);
          this.parchear(id, {
            nombre: form.nombre.trim(),
            cargo: form.cargo.trim(),
            actorEtiqueta: form.nombre.trim(),
          });
          this.cancelarEdicionActor();
        },
        error: (fallo: unknown) => {
          this.guardandoActor.set(false);
          this.errorActor.set(
            aErrorApi(fallo, 'No se pudo actualizar el actor.').message,
          );
        },
      });
  }

  abrirBusqueda(id: number): void {
    const actual = this.fila(id);
    const consulta = actual?.nombre ?? '';
    this.parchear(id, {
      mostrandoBusqueda: true,
      consulta,
      resultados: [],
      buscado: false,
      mensaje: null,
      estadoMatch: null,
      puntajeMatch: null,
    });
    if (consulta.trim().length >= 2) {
      this.buscarActor(id, consulta.trim());
    }
  }

  alBuscarActor(id: number, evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    this.parchear(id, { consulta: valor, buscado: false });

    const previo = this.timersActor.get(id);
    if (previo) clearTimeout(previo);

    const q = valor.trim();
    if (q.length < 2) {
      this.parchear(id, { resultados: [], buscando: false });
      return;
    }

    this.parchear(id, { buscando: true });
    const timer = setTimeout(() => {
      this.timersActor.delete(id);
      this.buscarActor(id, q);
    }, 300);
    this.timersActor.set(id, timer);
  }

  private buscarActor(id: number, q: string): void {
    if (!this.fila(id)) return;
    this.servicio.buscarActores(q).subscribe({
      next: (actores) => {
        const match =
          actores.length > 0
            ? mejorMatch(q, actores, (actor) => actor.nombre)
            : { estado: 'ninguno' as const, candidato: null, puntaje: 0 };
        const ordenados = [...actores].sort(
          (a, b) => similitudNombre(q, b.nombre) - similitudNombre(q, a.nombre),
        );
        this.parchear(id, {
          resultados: ordenados,
          buscando: false,
          buscado: true,
          estadoMatch: match.estado,
          puntajeMatch: match.puntaje,
        });
      },
      error: () => {
        this.parchear(id, {
          resultados: [],
          buscando: false,
          buscado: true,
          estadoMatch: null,
          puntajeMatch: null,
          mensaje: 'No se pudo consultar el directorio.',
        });
      },
    });
  }

  elegirActor(id: number, actor: ActorOpcion): void {
    const actual = this.fila(id);
    const nombre = actual && actual.nombre.trim() ? actual.nombre : actor.nombre;
    this.parchear(id, {
      actorId: actor.id,
      actorEtiqueta: actor.nombre,
      nombre,
      estado: 'vinculado',
      origen: 'directorio',
      mostrandoBusqueda: false,
      resultados: [],
      buscado: false,
      mensaje: null,
      estadoMatch: 'total',
      puntajeMatch: 1,
    });
  }

  abrirAlta(id: number): void {
    this.parchear(id, { mostrandoBusqueda: false, mensaje: null });
    this.filaAlta.set(id);
  }

  cerrarAlta(): void {
    this.filaAlta.set(null);
  }

  /** El alta canónica ya creó el actor; se vincula a la fila de la reunión. */
  alCrearActor(actor: ActorDirectorio): void {
    const id = this.filaAlta();
    this.filaAlta.set(null);
    if (id === null) return;
    const actual = this.fila(id);
    this.parchear(id, {
      actorId: actor.id,
      actorEtiqueta: actor.nombre,
      nombre: actor.nombre,
      cargo: actor.cargo ?? actual?.cargo ?? '',
      estado: 'creado',
      origen: 'alta',
      mensaje: null,
      estadoMatch: 'total',
      puntajeMatch: 1,
    });
  }

  alternarOmitir(id: number): void {
    const actual = this.fila(id);
    if (!actual) return;

    if (!actual.omitido) {
      this.parchear(id, {
        omitido: true,
        estado: 'omitido',
        mostrandoBusqueda: false,
      });
      return;
    }

    const estado: EstadoFila = actual.actorId
      ? actual.origen === 'alta'
        ? 'creado'
        : 'vinculado'
      : 'pendiente';
    this.parchear(id, { omitido: false, estado });
  }

  quitarFila(id: number): void {
    const timer = this.timersActor.get(id);
    if (timer) {
      clearTimeout(timer);
      this.timersActor.delete(id);
    }
    if (this.filaAlta() === id) this.filaAlta.set(null);
    this.filas.update((actuales) => actuales.filter((fila) => fila.id !== id));
  }

  vaciar(): void {
    for (const timer of this.timersActor.values()) clearTimeout(timer);
    this.timersActor.clear();
    this.filas.set([]);
    this.filaAlta.set(null);
    this.resultado.set(null);
    this.errorEnvio.set(null);
  }

  /* ---------------------------- Confirmar ---------------------------- */

  confirmar(): void {
    const reunion = this.reunion();
    if (!reunion || this.confirmando()) return;

    const filas = this.filas();
    const listos = filas.filter((fila) => !fila.omitido && fila.actorId);
    if (listos.length === 0) {
      this.errorEnvio.set('Vincula al menos un asistente del directorio antes de confirmar.');
      return;
    }

    const envio: AsistenteEnvioExt[] = filas.map((fila) => ({
      nombre: fila.actorEtiqueta ?? fila.nombre,
      cargo: fila.cargo.trim() || null,
      actorId: fila.omitido ? null : fila.actorId,
      omitido: fila.omitido || !fila.actorId,
      asistio: fila.asistencia,
      sesiones: fila.sesiones,
    }));

    this.confirmando.set(true);
    this.errorEnvio.set(null);

    this.servicio.vincular(reunion.id, envio).subscribe({
      next: (resultado) => {
        this.confirmando.set(false);
        this.resultado.set(resultado);
        this.filas.update((actuales) =>
          actuales.map((fila, indice) => {
            const item = resultado.items[indice];
            if (!item) return fila;
            const estado: EstadoFila =
              item.estado === 'vinculado'
                ? fila.origen === 'alta'
                  ? 'creado'
                  : 'vinculado'
                : item.estado === 'omitido'
                  ? 'omitido'
                  : 'error';
            return { ...fila, estado, mensaje: item.motivo };
          }),
        );
      },
      error: (fallo: unknown) => {
        this.confirmando.set(false);
        this.errorEnvio.set(aErrorApi(fallo).message);
      },
    });
  }

  /* ----------------------------- Estado ------------------------------ */

  claseEstado(fila: Fila): string {
    switch (fila.estado) {
      case 'vinculado':
        return 'la-estado--ok';
      case 'creado':
        return 'la-estado--info';
      case 'omitido':
        return 'la-estado--om';
      case 'error':
        return 'la-estado--err';
      default:
        return 'la-estado--pend';
    }
  }

  etiquetaEstado(fila: Fila): string {
    switch (fila.estado) {
      case 'vinculado':
        return 'Vinculado';
      case 'creado':
        return 'Creado y vinculado';
      case 'omitido':
        return 'Omitido';
      case 'error':
        return 'Error';
      default:
        return fila.actorId ? 'Por confirmar' : 'Sin actor';
    }
  }

  formatearTamano(bytes: number | null | undefined): string {
    if (bytes === null || bytes === undefined || !Number.isFinite(bytes) || bytes <= 0) {
      return '0 KB';
    }
    if (bytes < 1024 * 1024) {
      return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    }
    return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
  }

  /* ----------------------------- Ventana ----------------------------- */

  alternarPlegado(): void {
    this.plegado.update((valor) => !valor);
  }

  /** La animación de salida la resuelve `app-modal-panel`; aquí se limpia y se avisa. */
  cerrarModal(): void {
    this.descartarPreview();
    this.cerrar.emit();
  }
}
