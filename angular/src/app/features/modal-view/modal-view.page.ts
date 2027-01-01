import { Location } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ViewEncapsulation,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, type Data } from '@angular/router';
import { catchError, forkJoin, map, of, type Observable } from 'rxjs';

import { urlApi } from '../../core/config/entorno';
import { aErrorApi } from '../../core/http/errores';
import { REGIONES_UBIGEO } from '../../core/territorio/ubigeo';
import { esRegistro } from '../../dominio/mapeo';
import {
  AlertaPanelComponent,
  type CasoOpcion as CasoOpcionAlerta,
} from '../alertas/alerta-panel.component';
import type {
  CampoFaltante,
  CampoNoParseado,
} from '../seguimiento/seguimiento.mapeo';
import type { AltaAlerta } from '../alertas/alerta.mapeo';
import { CasoPanelComponent, type CuerpoCasoAlta } from '../casos/caso-panel.component';
import {
  DemandaPanelComponent,
  type CuerpoDemanda,
  type OpcionTematicaDemanda,
} from '../casos/demanda-panel.component';
import {
  EventoPanelComponent,
  aTiposHecho,
  type CuerpoEvento,
  type OpcionTipoHecho,
} from '../casos/evento-panel.component';
import { ClimaSocialCrearComponent } from '../clima-social/clima-social-crear.component';
import {
  aDetalleReporte,
  type DocumentoClima,
} from '../clima-social/clima-social.mapeo';
import { CompromisoPanelComponent } from '../compromisos/compromiso-panel.component';
import { ActorPanelAltaComponent } from '../directorio/actor-panel-alta.component';
import { ActorPanelComponent } from '../directorio/actor-panel.component';
import { AutoridadModalComponent } from '../directorio/autoridad-modal.component';
import {
  aActorDirectorio,
  aCatalogosDirectorio,
  type ActorDirectorio,
  type OpcionCatalogo as OpcionCatalogoDirectorio,
} from '../directorio/directorio.mapeo';
import { InstitucionModalComponent } from '../directorio/institucion-modal.component';
import { LocalModalComponent } from '../directorio/local-modal.component';
import { DocumentoPanelComponent } from '../documentos/documento-panel.component';
import {
  aTiposDocumento,
  type OpcionCatalogo as OpcionCatalogoDocumento,
} from '../documentos/documento.mapeo';
import { SugerenciaFormComponent } from '../gobierno-sugerencias/sugerencia-form.component';
import {
  aOpcionesSugerencias,
  aRegiones,
  type OpcionRegion,
  type OpcionesSugerencias,
} from '../gobierno-sugerencias/sugerencia.mapeo';
import { MesaModalComponent } from '../mesas/mesa-modal.component';
import { ProductoModalComponent } from '../resultados/producto-modal.component';
import { ReunionModalComponent } from '../reuniones/reunion-modal.component';

/** Tipos de entidad que tienen un modal de creación/edición y una vista de página. */
export type EntidadModal =
  | 'documento'
  | 'compromiso'
  | 'alerta'
  | 'reunion'
  | 'mesa'
  | 'actor-alta'
  | 'organizacion'
  | 'actor'
  | 'clima'
  | 'caso'
  | 'demanda'
  | 'evento'
  | 'local'
  | 'autoridad'
  | 'institucion'
  | 'producto'
  | 'sugerencia';

const ENTIDADES_MODAL: readonly EntidadModal[] = [
  'documento',
  'compromiso',
  'alerta',
  'reunion',
  'mesa',
  'actor-alta',
  'organizacion',
  'actor',
  'clima',
  'caso',
  'demanda',
  'evento',
  'local',
  'autoridad',
  'institucion',
  'producto',
  'sugerencia',
];

/** Alias aceptados en `data.entidad` (selectores, plurales y nombres cortos). */
const ALIAS_ENTIDAD: Readonly<Record<string, EntidadModal>> = {
  'documento-panel': 'documento',
  documentos: 'documento',
  'compromiso-panel': 'compromiso',
  compromisos: 'compromiso',
  'alerta-panel': 'alerta',
  alertas: 'alerta',
  'reunion-modal': 'reunion',
  reuniones: 'reunion',
  'mesa-modal': 'mesa',
  mesas: 'mesa',
  'actor-panel-alta': 'actor-alta',
  'actor-alta-panel': 'actor-alta',
  organizacion: 'organizacion',
  organizaciones: 'organizacion',
  'organizacion-alta': 'organizacion',
  'actor-organizacion': 'organizacion',
  'actor-panel': 'actor',
  actores: 'actor',
  clima: 'clima',
  'clima-social': 'clima',
  clima_social: 'clima',
  climas: 'clima',
  'caso-panel': 'caso',
  casos: 'caso',
  'demanda-panel': 'demanda',
  demandas: 'demanda',
  'evento-panel': 'evento',
  eventos: 'evento',
  'local-modal': 'local',
  locales: 'local',
  'autoridad-modal': 'autoridad',
  autoridades: 'autoridad',
  'institucion-modal': 'institucion',
  instituciones: 'institucion',
  'producto-modal': 'producto',
  productos: 'producto',
  'sugerencia-form': 'sugerencia',
  sugerencias: 'sugerencia',
};

function textoDe(datos: Record<string, unknown>, clave: string): string {
  const valor = datos[clave];
  return typeof valor === 'string' ? valor : '';
}

function listaDe(datos: Record<string, unknown>, clave: string): string[] {
  const valor = datos[clave];
  return Array.isArray(valor)
    ? valor.filter((item): item is string => typeof item === 'string')
    : [];
}

function codigoDeCasoCreado(bruto: unknown): string | null {
  const registro = esRegistro(bruto) ? bruto : {};
  const detalle = registro['caso'] ?? registro['case'];
  const fila = esRegistro(detalle) ? detalle : registro;
  const codigo = fila['codigo'] ?? fila['code'] ?? fila['codigoCaso'];
  return typeof codigo === 'string' && codigo.trim() ? codigo.trim() : null;
}

function normalizarEntidad(valor: string): EntidadModal | null {
  const clave = valor.trim().toLowerCase();
  if (ENTIDADES_MODAL.includes(clave as EntidadModal)) return clave as EntidadModal;
  return ALIAS_ENTIDAD[clave] ?? null;
}

/** `GET /api/v1/catalogs` → temáticas con su `id` numérico. */
function aTematicasDemanda(bruto: unknown): readonly OpcionTematicaDemanda[] {
  const registro = esRegistro(bruto) ? bruto : {};
  const crudo = registro['catalogs'] ?? registro['catalogos'];
  const catalogo = esRegistro(crudo) ? crudo : {};
  const filas = catalogo['tematicas'];
  if (!Array.isArray(filas)) return [];

  const opciones: OpcionTematicaDemanda[] = [];
  for (const fila of filas) {
    if (!esRegistro(fila)) continue;
    const idBruto = fila['id'];
    const id = typeof idBruto === 'number' ? idBruto : Number(idBruto);
    const nombreBruto = fila['etiqueta'] ?? fila['codigo'] ?? fila['nombre'];
    if (Number.isFinite(id) && typeof nombreBruto === 'string' && nombreBruto.trim()) {
      opciones.push({ id, nombre: nombreBruto.trim() });
    }
  }
  return opciones;
}

/**
 * Vista de página completa para los modales de creación/edición.
 *
 * Reutiliza el componente modal existente (no lo reimplementa) y lo presenta
 * como contenido de la página en lugar de como capa superpuesta. El tipo de
 * entidad llega por `data.entidad` de la ruta; `data.titulo` alimenta la
 * cabecera y `data.volver` indica a dónde regresar al cerrar o guardar.
 *
 * Los formularios que delegan la escritura en su contenedor (`caso`, `demanda`,
 * `evento` y `alerta`) se persisten aquí contra la misma API que usan sus
 * vistas de origen. El resto de modales ya conoce su contrato HTTP y sólo
 * emite el aviso de cierre o de guardado.
 */
@Component({
  selector: 'app-modal-view',
  imports: [
    DocumentoPanelComponent,
    CompromisoPanelComponent,
    AlertaPanelComponent,
    ReunionModalComponent,
    MesaModalComponent,
    ActorPanelAltaComponent,
    ActorPanelComponent,
    ClimaSocialCrearComponent,
    CasoPanelComponent,
    DemandaPanelComponent,
    EventoPanelComponent,
    LocalModalComponent,
    AutoridadModalComponent,
    InstitucionModalComponent,
    ProductoModalComponent,
    SugerenciaFormComponent,
  ],
  templateUrl: './modal-view.page.html',
  styleUrl: './modal-view.page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
})
export class ModalViewPage {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly http = inject(HttpClient);
  private readonly destruccion = inject(DestroyRef);

  private readonly snapshot = this.route.snapshot;
  private readonly query = this.snapshot?.queryParamMap;
  private readonly params = this.snapshot?.paramMap;

  private readonly datosRuta = toSignal(
    (this.route.data as Observable<Data> | undefined) ?? of(this.snapshot?.data ?? {}),
    { initialValue: this.snapshot?.data ?? {} },
  );

  readonly entidad = computed<EntidadModal | null>(() => {
    const datos = this.datosRuta();
    const bruto = datos['entidad'] ?? datos['tipoEntidad'] ?? datos['modal'] ?? datos['tipo'];
    if (typeof bruto !== 'string') return null;
    return normalizarEntidad(bruto);
  });

  readonly titulo = computed(() => {
    const valor = this.datosRuta()['titulo'];
    return typeof valor === 'string' && valor.trim() ? valor.trim() : 'Formulario';
  });

  readonly volverRuta = computed(() => {
    const query = this.query?.get('volver')?.trim();
    if (query) return query;
    const valor = this.datosRuta()['volver'];
    return typeof valor === 'string' && valor.trim() ? valor.trim() : null;
  });

  /* ------------------------- Contexto de la ruta ------------------------- */

  readonly caso = computed(() => this.query?.get('caso')?.trim() || null);
  readonly region = computed(() => this.query?.get('region')?.trim() ?? '');
  readonly reunion = computed(() => this.query?.get('reunion')?.trim() || null);
  readonly organizacion = computed(() => this.query?.get('organizacion')?.trim() || null);
  readonly tipo = computed(() => this.query?.get('tipo')?.trim() ?? '');
  readonly nombre = computed(() => this.query?.get('nombre')?.trim() ?? '');
  readonly cargo = computed(() => this.query?.get('cargo')?.trim() ?? '');

  readonly naturaleza = computed<'persona' | 'organizacion'>(() => {
    const valor = (this.query?.get('naturaleza') ?? '').trim().toLowerCase();
    return valor === 'organizacion' || valor === 'organización' ? 'organizacion' : 'persona';
  });

  readonly reunionId = computed(() => {
    const id = this.params?.get('id') ?? this.query?.get('id');
    return id?.trim() || null;
  });

  readonly actorId = computed(() => {
    const id = this.params?.get('id') ?? this.query?.get('id');
    return id?.trim() || null;
  });

  readonly climaId = computed(() => {
    const id = this.params?.get('id') ?? this.query?.get('id');
    return id?.trim() || null;
  });

  /** Propuesta ETL que prellena el formulario (`?propuesta=<id>`). */
  readonly propuestaId = computed(() => this.query?.get('propuesta')?.trim() || null);
  readonly datosPropuesta = signal<Record<string, unknown> | null>(null);

  /** Propuesta de extracción masiva de compromisos (`?extraccion=<id>`). */
  readonly extraccionId = computed(() => this.query?.get('extraccion')?.trim() || null);
  readonly borradorIa = signal<{
    extraccionId: string;
    compromiso: Record<string, unknown>;
    documentoId?: string | null;
    faltantes?: readonly CampoFaltante[];
    camposInferidos?: readonly string[];
    camposNoParseados?: readonly CampoNoParseado[];
    advertencias?: readonly string[];
  } | null>(null);

  readonly borradorAlerta = computed(() => {
    const datos = this.datosPropuesta();
    if (!datos) return null;
    return {
      titulo: textoDe(datos, 'titulo'),
      fechaReporte: textoDe(datos, 'fechaReporte'),
      riesgo: textoDe(datos, 'riesgo'),
      prioridad: textoDe(datos, 'prioridad'),
      alcance: textoDe(datos, 'alcance'),
      region: textoDe(datos, 'region'),
      provincia: textoDe(datos, 'provincia'),
      casoCode: textoDe(datos, 'casoCode'),
      situacionActual: textoDe(datos, 'situacionActual'),
      hechosRecientes: textoDe(datos, 'hechosRecientes'),
      descripcionRiesgo: textoDe(datos, 'descripcionRiesgo'),
      actoresClave: listaDe(datos, 'actoresClave'),
      demandasInmediatas: listaDe(datos, 'demandasInmediatas'),
      accionesSugeridas: listaDe(datos, 'accionesSugeridas'),
    };
  });

  readonly contenidoClima = computed(() => {
    const datos = this.datosPropuesta();
    if (!datos) return null;
    return {
      titulo: textoDe(datos, 'titulo'),
      fecha: textoDe(datos, 'fecha'),
      resumen: textoDe(datos, 'resumen'),
      region: textoDe(datos, 'region'),
      ambito: textoDe(datos, 'ambito'),
      nivelRiesgo: textoDe(datos, 'nivelRiesgo').toLowerCase(),
    };
  });

  readonly borradorDocumento = computed(() => {
    const datos = this.datosPropuesta();
    if (!datos) return null;
    return {
      titulo: textoDe(datos, 'titulo'),
      tipo: textoDe(datos, 'tipo'),
      fecha: textoDe(datos, 'fecha'),
      resumen: textoDe(datos, 'resumen'),
    };
  });

  /* --------------------------- Catálogos y estado ------------------------ */

  readonly tiposDocumento = signal<readonly OpcionCatalogoDocumento[]>([]);
  readonly regionesDirectorio = signal<readonly OpcionCatalogoDirectorio[]>([]);
  readonly tiposHecho = signal<readonly OpcionTipoHecho[]>([]);
  readonly tematicasDemanda = signal<readonly OpcionTematicaDemanda[]>([]);
  readonly opcionesSugerencia = signal<OpcionesSugerencias | null>(null);
  readonly regionesSugerencia = signal<readonly OpcionRegion[]>([]);

  readonly actorCargado = signal<ActorDirectorio | null>(null);
  readonly cargandoActor = signal(false);
  readonly errorActor = signal<string | null>(null);

  readonly casosAlerta = signal<readonly CasoOpcionAlerta[]>([]);

  readonly regionesClima = REGIONES_UBIGEO.map((region) => region.nombre);
  readonly climaCargado = signal<DocumentoClima | null>(null);
  readonly climaContenido = signal<Record<string, unknown> | null>(null);
  readonly cargandoClima = signal(false);
  readonly errorClima = signal<string | null>(null);

  readonly guardando = signal(false);
  readonly errorGuardado = signal<string | null>(null);
  readonly aviso = signal<string | null>(null);

  constructor() {
    this.cargarContexto();
  }

  private cargarContexto(): void {
    const entidad = this.entidad();
    if (!entidad) return;

    const propuestaId = this.propuestaId();
    if (propuestaId) {
      this.http
        .get<{ propuesta?: { datosJson?: Record<string, unknown> } }>(
          urlApi(`/v1/etl/propuestas/${encodeURIComponent(propuestaId)}`),
        )
        .pipe(takeUntilDestroyed(this.destruccion))
        .subscribe({
          next: (bruto) => {
            const datos = bruto?.propuesta?.datosJson;
            if (datos && typeof datos === 'object' && !Array.isArray(datos)) {
              this.datosPropuesta.set(datos);
            }
          },
          error: () => undefined,
        });
    }

    const extraccionId = this.extraccionId();
    if (extraccionId) {
      this.http
        .get<{ items?: unknown[] }>(urlApi('/v1/commitments/ia/extraer-pdf'), {
          params: { extraccionId },
        })
        .pipe(takeUntilDestroyed(this.destruccion))
        .subscribe({
          next: (bruto) => {
            const items = Array.isArray(bruto?.items) ? bruto.items : [];
            const item = items[0] as Record<string, unknown> | undefined;
            if (!item) return;
            const propuesta = item['propuesta'] as Record<string, unknown> | undefined;
            const compromiso = propuesta?.['compromiso'];
            if (compromiso && typeof compromiso === 'object' && !Array.isArray(compromiso)) {
              const documento = propuesta?.['documento'] as Record<string, unknown> | undefined;
              this.borradorIa.set({
                extraccionId,
                compromiso: compromiso as Record<string, unknown>,
                documentoId:
                  (item['documentoId'] as string | null | undefined) ??
                  (documento?.['documentoId'] as string | null | undefined) ??
                  null,
                faltantes: Array.isArray(propuesta?.['faltantes'])
                  ? (propuesta?.['faltantes'] as CampoFaltante[])
                  : [],
                camposInferidos: Array.isArray(propuesta?.['camposInferidos'])
                  ? (propuesta?.['camposInferidos'] as string[])
                  : [],
                camposNoParseados: Array.isArray(propuesta?.['camposNoParseados'])
                  ? (propuesta?.['camposNoParseados'] as CampoNoParseado[])
                  : [],
                advertencias: Array.isArray(propuesta?.['advertencias'])
                  ? (propuesta?.['advertencias'] as string[])
                  : [],
              });
            }
          },
          error: () => undefined,
        });
    }

    if (
      entidad === 'documento' ||
      entidad === 'actor' ||
      entidad === 'demanda' ||
      entidad === 'evento'
    ) {
      this.http
        .get<unknown>(urlApi('/v1/catalogs'))
        .pipe(takeUntilDestroyed(this.destruccion))
        .subscribe({
          next: (bruto) => {
            if (entidad === 'documento') this.tiposDocumento.set(aTiposDocumento(bruto));
            if (entidad === 'actor') {
              this.regionesDirectorio.set(aCatalogosDirectorio(bruto).regiones);
            }
            if (entidad === 'demanda') this.tematicasDemanda.set(aTematicasDemanda(bruto));
            if (entidad === 'evento') this.tiposHecho.set(aTiposHecho(bruto));
          },
          // Sin catálogo el formulario sigue siendo usable; los selects quedan vacíos.
          error: () => undefined,
        });
    }

    if (entidad === 'alerta') {
      this.http
        .get<unknown>(urlApi('/v1/cases'), {
          params: { pagina: 1, tamano: 200 },
        })
        .pipe(takeUntilDestroyed(this.destruccion))
        .subscribe({
          next: (bruto) => {
            const items = Array.isArray((bruto as { items?: unknown })?.items)
              ? ((bruto as { items: unknown[] }).items ?? [])
              : [];
            const casos: CasoOpcionAlerta[] = [];
            for (const item of items) {
              if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
              const registro = item as Record<string, unknown>;
              const codigo = typeof registro['codigo'] === 'string' ? registro['codigo'] : '';
              if (!codigo) continue;
              casos.push({
                codigo,
                titulo: typeof registro['titulo'] === 'string' ? registro['titulo'] : '',
                subsector:
                  typeof registro['subsector'] === 'string' ? registro['subsector'] : null,
                region: typeof registro['region'] === 'string' ? registro['region'] : null,
              });
            }
            this.casosAlerta.set(casos);
          },
          error: () => undefined,
        });
    }

    if (entidad === 'sugerencia') {
      this.http
        .get<unknown>(urlApi('/v1/sugerencias/opciones'))
        .pipe(takeUntilDestroyed(this.destruccion))
        .subscribe({
          next: (bruto) => this.opcionesSugerencia.set(aOpcionesSugerencias(bruto)),
          error: () => undefined,
        });
      this.http
        .get<unknown>(urlApi('/v1/catalogs'))
        .pipe(takeUntilDestroyed(this.destruccion))
        .subscribe({
          next: (bruto) => this.regionesSugerencia.set(aRegiones(bruto)),
          error: () => undefined,
        });
    }

    if (entidad === 'actor') {
      const id = this.actorId();
      if (!id) return;
      this.cargandoActor.set(true);
      this.errorActor.set(null);
      this.http
        .get<unknown>(urlApi(`/v1/actors/${encodeURIComponent(id)}`))
        .pipe(takeUntilDestroyed(this.destruccion))
        .subscribe({
          next: (bruto) => {
            this.cargandoActor.set(false);
            this.actorCargado.set(aActorDirectorio(bruto));
          },
          error: (fallo: unknown) => {
            this.cargandoActor.set(false);
            this.errorActor.set(aErrorApi(fallo, 'No se pudo cargar el actor.').message);
          },
        });
    }

    if (entidad === 'clima') {
      const id = this.climaId();
      if (!id) return;
      this.cargandoClima.set(true);
      this.errorClima.set(null);
      this.http
        .get<unknown>(urlApi(`/v1/documents/${encodeURIComponent(id)}`))
        .pipe(takeUntilDestroyed(this.destruccion))
        .subscribe({
          next: (bruto) => {
            this.cargandoClima.set(false);
            const detalle = aDetalleReporte(bruto);
            this.climaCargado.set(detalle.documento);
            this.climaContenido.set(detalle.contenido);
          },
          error: (fallo: unknown) => {
            this.cargandoClima.set(false);
            this.errorClima.set(
              aErrorApi(fallo, 'No se pudo cargar el reporte de clima social.').message,
            );
          },
        });
    }
  }

  /* ------------------------------ Navegación ----------------------------- */

  volver(): void {
    const destino = this.volverRuta();
    if (destino) {
      void this.router.navigateByUrl(destino);
      return;
    }
    if (typeof window !== 'undefined' && window.history.length > 1) {
      this.location.back();
      return;
    }
    void this.router.navigateByUrl('/');
  }

  alGuardar(): void {
    this.volver();
  }

  /* ------------------------- Persistencia delegada ----------------------- */

  registrarCaso(cuerpo: CuerpoCasoAlta): void {
    if (this.guardando()) return;
    this.guardando.set(true);
    this.errorGuardado.set(null);
    this.aviso.set(null);
    this.http
      .post<unknown>(urlApi('/v1/cases'), cuerpo)
      .pipe(takeUntilDestroyed(this.destruccion))
      .subscribe({
        next: (bruto) => {
          const codigo = codigoDeCasoCreado(bruto);
          const peticiones =
            codigo && cuerpo.vinculos
              ? this.peticionesVinculos(codigo, cuerpo.vinculos)
              : [];
          if (peticiones.length === 0) {
            this.guardando.set(false);
            this.alGuardar();
            return;
          }
          forkJoin(peticiones).subscribe((resultados) => {
            const fallo = resultados.find(
              (resultado): resultado is string => resultado !== null,
            );
            this.guardando.set(false);
            if (fallo) {
              this.errorGuardado.set(
                `Caso ${codigo} registrado, pero no se guardaron todos los vínculos: ${fallo}`,
              );
              return;
            }
            this.alGuardar();
          });
        },
        error: (fallo: unknown) => {
          this.guardando.set(false);
          this.errorGuardado.set(
            aErrorApi(fallo, 'No se pudo registrar el caso.').message,
          );
        },
      });
  }

  private peticionesVinculos(
    codigo: string,
    vinculos: NonNullable<CuerpoCasoAlta['vinculos']>,
  ): Observable<string | null>[] {
    const peticiones: Observable<string | null>[] = [];
    if (vinculos.mesaCodigo) {
      peticiones.push(
        this.capturarPeticion(
          this.http.patch<unknown>(
            urlApi(`/v1/mesas/${encodeURIComponent(vinculos.mesaCodigo)}`),
            { casoCodigo: codigo },
          ),
        ),
      );
    }
    if (vinculos.reunionId) {
      peticiones.push(
        this.capturarPeticion(
          this.http.patch<unknown>(
            urlApi(`/v1/reuniones/${encodeURIComponent(vinculos.reunionId)}`),
            { casoCodigo: codigo },
          ),
        ),
      );
    }
    if (vinculos.compromisoId) {
      peticiones.push(
        this.capturarPeticion(
          this.http.patch<unknown>(
            urlApi(`/v1/commitments/${encodeURIComponent(vinculos.compromisoId)}`),
            { casoCode: codigo },
          ),
        ),
      );
    }
    return peticiones;
  }

  private capturarPeticion(peticion: Observable<unknown>): Observable<string | null> {
    return peticion.pipe(
      map(() => null),
      catchError((fallo: unknown) => of(aErrorApi(fallo).message)),
    );
  }

  guardarDemanda(cuerpo: CuerpoDemanda): void {
    if (this.guardando()) return;
    const codigoCaso = this.caso();
    const cuerpoFinal =
      codigoCaso && !cuerpo.casoCode ? { ...cuerpo, casoCode: codigoCaso } : cuerpo;
    this.enviar('/v1/demandas', cuerpoFinal, 'No se pudo guardar la demanda.');
  }

  guardarEvento(cuerpo: CuerpoEvento): void {
    if (this.guardando()) return;
    const codigo = this.caso();
    if (!codigo) {
      this.errorGuardado.set('Falta el caso para registrar el hecho.');
      return;
    }
    this.enviar(
      `/v1/cases/${encodeURIComponent(codigo)}/events`,
      cuerpo,
      'No se pudo guardar el hecho.',
    );
  }

  registrarAlerta(cuerpo: AltaAlerta): void {
    if (this.guardando()) return;
    this.enviar('/v1/alerts', cuerpo, 'No se pudo registrar la alerta.');
  }

  private enviar(ruta: string, cuerpo: unknown, respaldo: string): void {
    this.guardando.set(true);
    this.errorGuardado.set(null);
    this.aviso.set(null);
    this.http
      .post<unknown>(urlApi(ruta), cuerpo)
      .pipe(takeUntilDestroyed(this.destruccion))
      .subscribe({
        next: () => {
          this.guardando.set(false);
          this.alGuardar();
        },
        error: (fallo: unknown) => {
          this.guardando.set(false);
          this.errorGuardado.set(aErrorApi(fallo, respaldo).message);
        },
      });
  }
}
