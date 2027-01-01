import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { urlApi } from '../../core/config/entorno';
import { consulta } from '../../core/http/consulta';
import { CapacidadesService } from '../../core/permisos/capacidades.service';
import { IconoComponent } from '../../shared/ui/icono.component';
import {
  CeldaTablaDirectiva,
  TablaComponent,
  type ColumnaTabla,
  type FilaTabla,
} from '../../shared/ui/tabla.component';
import { EtlInventarioComponent } from './etl-inventario.component';
import {
  aResumen,
  conteosPorClave,
  etiquetaDestinoIngesta,
  etiquetaEstadoIntegracion,
  etiquetaProtocolo,
  etiquetaSentido,
  formatearFechaDdMmAaaa,
  formatearFechaHoraDdMmAaaa,
  formatearNumero,
  tonoEstadoIntegracion,
  type FuenteIntegracion,
  type ResumenEtl,
} from './etl.mapeo';

export type PestanaEtl = 'fuentes' | 'catalogos' | 'diagnostico' | 'aplicaciones';

const PESTANAS: readonly { valor: PestanaEtl; etiqueta: string; icono: string }[] = [
  { valor: 'fuentes', etiqueta: 'Fuentes', icono: 'organizaciones' },
  { valor: 'catalogos', etiqueta: 'Catálogos', icono: 'cuadricula' },
  { valor: 'diagnostico', etiqueta: 'Diagnóstico', icono: 'actividad' },
  { valor: 'aplicaciones', etiqueta: 'Aplicaciones', icono: 'casos' },
];

/**
 * Configuración ETL · Fuentes, Catálogos, Diagnóstico y Aplicaciones.
 *
 * Es una vista de configuración y diagnóstico, no un motor de extracción. Se
 * muestran los datos reales que la base sí tiene —enlaces de
 * `core.integraciones`, conteos de `core`, `legacy` y `staging`, puntos de
 * ingesta y el estado de las tablas destino— y lo que no existe se declara con
 * su motivo.
 *
 * Las tablas que ya viven en Administración (lista blanca, catálogos de tipos
 * de documento y migraciones) no se duplican: se enlazan con `?tab=`. El
 * procesamiento de documentos se retiró del launcher: `/entrada/procesar`
 * redirige a `/entrada` y el inventario «Dónde aplica en AVISA» conserva su
 * contrato sin enlaces legados.
 *
 * Los botones sin backend («Editar», «Suspender») quedan deshabilitados con un
 * `title` que explica qué falta.
 */
@Component({
  selector: 'app-etl-page',
  imports: [
    IconoComponent,
    RouterLink,
    TablaComponent,
    CeldaTablaDirectiva,
    EtlInventarioComponent,
  ],
  templateUrl: './etl.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }

    .view-body {
      display: flex;
      flex-direction: column;
      gap: 14px;
      width: 100%;
      max-width: 1420px;
      margin: 0 auto;
      padding: 27px 34px 50px;
      box-sizing: border-box;
    }

    .view-head {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      justify-content: space-between;
      gap: 16px;
    }

    .etl-panel {
      display: flex;
      flex-direction: column;
      gap: 14px;
    }

    .etl-panel:focus-visible {
      outline: 3px solid var(--blue);
      outline-offset: 3px;
    }

    /* ── tarjetas ─────────────────────────────────────────────────────── */

    .etl-card {
      padding: 16px 18px 18px;
    }

    .etl-card-head {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
      margin-bottom: 14px;
    }

    .etl-card-title {
      margin: 0;
      color: var(--ink);
      font: 700 14.5px var(--font-display);
      letter-spacing: -0.15px;
    }

    .etl-card-sub {
      max-width: 720px;
      margin: 5px 0 0;
      color: var(--muted);
      font-size: 12.5px;
      line-height: 1.55;
    }

    .etl-tag {
      display: inline-flex;
      align-items: center;
      padding: 2px 8px;
      border: 1px solid var(--line);
      border-radius: 11px;
      background: var(--canvas);
      color: var(--ink-2);
      font-size: 11px;
      font-weight: 600;
      white-space: nowrap;
    }

    .etl-tag.off {
      border-style: dashed;
      color: var(--muted);
      background: transparent;
    }

    /* ── avisos y notas ───────────────────────────────────────────────── */

    .etl-banner {
      display: flex;
      gap: 10px;
      padding: 11px 14px;
      border: 1px solid var(--amber);
      border-left-width: 4px;
      border-radius: 7px;
      background: var(--amber-pale);
      color: var(--ink-2);
      font-size: 12.5px;
      line-height: 1.55;
    }

    .etl-banner .mk {
      color: var(--amber);
      font-weight: 700;
    }

    .etl-banner b {
      color: var(--ink);
    }

    .etl-callout {
      margin: 10px 0 0;
      padding: 9px 12px;
      border-left: 3px solid var(--red);
      border-radius: 0 6px 6px 0;
      background: var(--red-pale);
      color: var(--ink-2);
      font-size: 12px;
      line-height: 1.55;
    }

    .etl-hint {
      display: block;
      margin: 6px 0 0;
      color: var(--muted);
      font-size: 11.5px;
      line-height: 1.55;
    }

    .etl-empty {
      margin: 0;
      padding: 22px 14px;
      border: 1px dashed var(--line);
      border-radius: 7px;
      background: var(--canvas);
      color: var(--muted);
      font-size: 12.5px;
      line-height: 1.6;
      text-align: center;
    }

    .etl-error {
      margin: 0;
      color: var(--red);
      font-size: 12.5px;
    }

    /* ── botones y enlaces ────────────────────────────────────────────── */

    .etl-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 9px;
      margin-top: 14px;
    }

    .etl-row .button-secondary {
      padding: 7px 13px;
      border-radius: 6px;
      font: 600 12.5px var(--font-sans);
    }

    .etl-row .button-secondary:disabled,
    .etl-mini:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }

    .etl-mini {
      padding: 4px 9px;
      border: 1px solid var(--line);
      border-radius: 5px;
      background: var(--paper);
      color: var(--ink-2);
      font: 600 11.5px var(--font-sans);
    }

    .etl-mini:not(:disabled):hover {
      background: var(--canvas);
    }

    .etl-enlace-boton {
      text-decoration: none;
    }

    /* ── tablas ───────────────────────────────────────────────────────── */

    .etl-celda-texto {
      min-width: 150px;
      white-space: normal;
      line-height: 1.5;
    }

    .etl-codigo {
      padding: 1px 4px;
      border-radius: 4px;
      background: var(--canvas);
      color: var(--ink-2);
      font:
        500 11.5px ui-monospace,
        SFMono-Regular,
        Menlo,
        monospace;
      overflow-wrap: anywhere;
    }

    .etl-acciones {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      white-space: nowrap;
    }

    .etl-nodato {
      color: var(--muted);
    }

    /* ── distintivos de estado ────────────────────────────────────────── */

    .etl-st {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2px 8px;
      border-radius: 10px;
      font-size: 11px;
      font-weight: 700;
      white-space: nowrap;
    }

    .etl-st.ok {
      background: var(--green-pale);
      color: var(--green);
    }

    .etl-st.warn {
      background: var(--amber-pale);
      color: var(--amber);
    }

    .etl-st.bad {
      background: var(--red-pale);
      color: var(--red);
    }

    .etl-st.nodata {
      border: 1px solid var(--line);
      background: var(--canvas);
      color: var(--muted);
    }

    /* ── enlaces a Administración ─────────────────────────────────────── */

    .etl-enlaces {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 14px;
      align-items: start;
    }

    /* ── métricas ─────────────────────────────────────────────────────── */

    .etl-metricas {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 14px;
    }

    .etl-metrica {
      padding: 14px 16px;
    }

    .etl-metrica .k {
      display: block;
      color: var(--muted);
      font-size: 11.5px;
      font-weight: 700;
      letter-spacing: 0.4px;
      text-transform: uppercase;
    }

    .etl-metrica .v {
      margin: 6px 0 0;
      color: var(--ink);
      font: 700 23px/1.1 var(--font-display);
      letter-spacing: -0.5px;
    }

    .etl-metrica .s {
      margin: 6px 0 0;
      color: var(--muted);
      font-size: 11.5px;
      line-height: 1.5;
    }

    /* ── conteos por esquema ──────────────────────────────────────────── */

    .etl-esquemas {
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin-top: 12px;
    }

    .etl-esquema {
      border: 1px solid var(--line);
      border-radius: 7px;
      background: var(--paper);
    }

    .etl-esquema summary {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 9px 12px;
      cursor: pointer;
      color: var(--ink-2);
      font-size: 12.5px;
      font-weight: 600;
      list-style: none;
    }

    .etl-esquema summary::-webkit-details-marker {
      display: none;
    }

    .etl-esquema summary:hover {
      background: var(--canvas);
    }

    .etl-esquema-listas {
      max-height: 320px;
      overflow: auto;
      border-top: 1px solid var(--line);
    }

    .etl-esquema-listas table {
      width: 100%;
      border-collapse: collapse;
    }

    .etl-esquema-listas td {
      padding: 5px 12px;
      border-bottom: 1px solid var(--line);
      color: var(--ink-2);
      font-size: 12px;
    }

    .etl-esquema-listas tr:last-child td {
      border-bottom: 0;
    }

    .etl-esquema-listas td:last-child {
      text-align: right;
      font-variant-numeric: tabular-nums;
    }

    .etl-esquema-listas tr.etl-vacia td {
      color: var(--muted);
    }

    /* ── pie ──────────────────────────────────────────────────────────── */

    .etl-pie {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 10px;
      color: var(--muted);
      font-size: 11.5px;
      line-height: 1.5;
    }

    @media (max-width: 1180px) {
      .etl-enlaces {
        grid-template-columns: minmax(0, 1fr);
      }
    }

    @media (max-width: 760px) {
      .view-body {
        padding: 18px 16px 40px;
      }

      .etl-metricas {
        grid-template-columns: minmax(0, 1fr);
      }

      .etl-pairs {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
})
export class EtlPage {
  readonly capacidades = inject(CapacidadesService);

  readonly pestanas = PESTANAS;
  readonly pestana = signal<PestanaEtl>('fuentes');

  private readonly resumenConsulta = consulta({
    fuente: () => urlApi('/v1/etl/resumen'),
    esquema: (bruto) => aResumen(bruto),
  });

  readonly resumen = this.resumenConsulta.valor;
  readonly estadoResumen = this.resumenConsulta.estado;
  readonly errorResumen = this.resumenConsulta.error;

  readonly conteos = computed(() => conteosPorClave(this.resumen()));

  readonly columnasFuentes: readonly ColumnaTabla[] = [
    { clave: 'sistema', titulo: 'Origen', ancho: '170px' },
    { clave: 'sentido', titulo: 'Sentido' },
    { clave: 'protocolo', titulo: 'Protocolo' },
    { clave: 'ultimaSincronizacion', titulo: 'Última sincronización' },
    { clave: 'estado', titulo: 'Estado' },
    {
      clave: 'enlaces',
      titulo: 'Enlaces',
      alineacion: 'derecha',
      formato: (valor) => formatearNumero(valor as number),
    },
    { clave: 'acciones', titulo: 'Acciones' },
  ];

  readonly columnasPuntosIngesta: readonly ColumnaTabla[] = [
    { clave: 'codigo', titulo: 'Código', ancho: '160px' },
    { clave: 'descripcion', titulo: 'Descripción' },
    { clave: 'destino', titulo: 'Destino', ancho: '120px' },
  ];

  readonly columnasEsquemas: readonly ColumnaTabla[] = [
    { clave: 'esquema', titulo: 'Esquema', ancho: '160px' },
    {
      clave: 'totalTablas',
      titulo: 'Tablas',
      alineacion: 'derecha',
      formato: (valor) => formatearNumero(valor as number),
    },
    {
      clave: 'totalFilas',
      titulo: 'Filas',
      alineacion: 'derecha',
      formato: (valor) => formatearNumero(valor as number),
    },
  ];

  readonly filasFuentes = computed<readonly FilaTabla[]>(() =>
    (this.resumen()?.fuentesIntegracion ?? []).map((fuente) => ({
      sistema: fuente.sistema,
      sentido: this.unirSentidos(fuente),
      protocolo: this.unirProtocolos(fuente),
      ultimaSincronizacion: fuente.ultimaSincronizacion,
      estados: fuente.estados,
      enlaces: fuente.enlaces,
    })),
  );

  readonly filasPuntosIngesta = computed<readonly FilaTabla[]>(() =>
    (this.resumen()?.catalogos.puntosIngesta ?? []).map((punto) => ({
      codigo: punto.codigo,
      descripcion: punto.descripcion || 'sin dato',
      destino: etiquetaDestinoIngesta(punto.destino),
    })),
  );

  readonly filasEsquemas = computed<readonly FilaTabla[]>(() =>
    (this.resumen()?.esquemas ?? []).map((esquema) => ({
      esquema: esquema.esquema,
      totalTablas: esquema.totalTablas,
      totalFilas: esquema.totalFilas,
    })),
  );

  readonly core = computed(() => this.resumen()?.esquemas.find((e) => e.esquema === 'core'));

  readonly staging = computed(() => {
    const staging = this.resumen()?.esquemas.find((e) => e.esquema === 'staging');
    const filasDe = (tabla: string): number | null =>
      staging?.tablas.find((item) => item.tabla === tabla)?.filas ?? null;
    return { lotes: filasDe('lote'), registros: filasDe('registro') };
  });

  readonly tablasConDatos = computed(
    () => (this.core()?.tablas ?? []).filter((tabla) => tabla.filas > 0).length,
  );

  /** `core.documento_fragmento` sólo aparece si existe en la base. */
  readonly fragmentoCore = computed(() => this.conteos().get('core.documento_fragmento') ?? null);

  readonly fragmentoCoreExiste = computed(() => this.conteos().has('core.documento_fragmento'));

  readonly tablasOmitidas = computed(() => this.resumen()?.tablasOmitidas ?? 0);

  readonly fuentesTotal = computed(() => this.resumen()?.fuentesIntegracion.length ?? 0);

  readonly formatosTotal = computed(() => this.resumen()?.catalogos.formatos.length ?? 0);

  readonly tiposDocumentoTotal = computed(
    () => this.resumen()?.catalogos.tiposDocumento.length ?? 0,
  );

  readonly migracionesTotal = computed(() => this.resumen()?.migraciones.aplicadas ?? 0);

  readonly ultimaMigracion = computed(() => this.resumen()?.migraciones.ultima ?? null);

  readonly generadoEn = computed(() => this.resumen()?.generadoEn ?? null);

  readonly formatearNumero = formatearNumero;
  readonly formatearFechaDdMmAaaa = formatearFechaDdMmAaaa;
  readonly formatearFechaHoraDdMmAaaa = formatearFechaHoraDdMmAaaa;
  readonly etiquetaEstadoIntegracion = etiquetaEstadoIntegracion;
  readonly tonoEstadoIntegracion = tonoEstadoIntegracion;

  seleccionarPestana(pestana: PestanaEtl): void {
    this.pestana.set(pestana);
  }

  alTeclaPestana(evento: KeyboardEvent): void {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(evento.key)) return;
    evento.preventDefault();

    const contenedor = (evento.currentTarget as HTMLElement | null)?.parentElement;
    if (!contenedor) return;

    const botones = Array.from(contenedor.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
    const actual = botones.indexOf(evento.currentTarget as HTMLButtonElement);
    if (actual < 0) return;

    let siguiente = actual;
    if (evento.key === 'ArrowLeft') siguiente = (actual - 1 + botones.length) % botones.length;
    else if (evento.key === 'ArrowRight') siguiente = (actual + 1) % botones.length;
    else if (evento.key === 'Home') siguiente = 0;
    else if (evento.key === 'End') siguiente = botones.length - 1;

    const boton = botones[siguiente];
    const valor = boton?.getAttribute('data-tab');
    if (!boton || !valor || !PESTANAS.some((pestana) => pestana.valor === valor)) return;

    this.seleccionarPestana(valor as PestanaEtl);
    boton.focus();
  }

  recargar(): void {
    this.resumenConsulta.recargar();
  }

  /** Sentidos de un enlace, ya traducidos y unidos por coma. */
  unirSentidos(fuente: FuenteIntegracion): string {
    return fuente.tipos.map(etiquetaSentido).join(', ');
  }

  /** Protocolos de un enlace, ya traducidos y unidos por coma. */
  unirProtocolos(fuente: FuenteIntegracion): string {
    return fuente.protocolos.map(etiquetaProtocolo).join(', ');
  }

  resumenEsquema(esquema: ResumenEtl['esquemas'][number]): string {
    return `${formatearNumero(esquema.totalTablas)} tablas · ${formatearNumero(
      esquema.totalFilas,
    )} filas`;
  }

  estadosDeFila(fila: FilaTabla): readonly string[] {
    const estados = fila['estados'];
    return Array.isArray(estados)
      ? estados.filter((estado): estado is string => typeof estado === 'string')
      : [];
  }
}
