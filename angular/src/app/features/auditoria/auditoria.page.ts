import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';

import { urlApi } from '../../core/config/entorno';
import { TAMANO_PAGINA, paramsDePagina, urlConParametros } from '../../core/http/coleccion';
import { consulta } from '../../core/http/consulta';
import { CapacidadesService } from '../../core/permisos/capacidades.service';
import { IconoComponent } from '../../shared/ui/icono.component';
import { PaginacionComponent } from '../../shared/ui/paginacion.component';
import {
  TablaComponent,
  type ColumnaTabla,
  type FilaTabla,
} from '../../shared/ui/tabla.component';
import {
  OPERACIONES_PII,
  aColeccionAccesos,
  aColeccionDescargas,
  etiquetaOperacion,
  fechaHora,
  formatearJson,
  type AccesoPii,
} from './auditoria.mapeo';

type PestanaAuditoria = 'accesos' | 'descargas';

type FiltrosAuditoria = {
  pagina: number;
  tamano: number;
  operacion: string;
  entidad: string;
  formato: string;
  usuario: string;
  desde: string;
  hasta: string;
  q: string;
};

const FILTROS_INICIALES: FiltrosAuditoria = {
  pagina: 1,
  tamano: TAMANO_PAGINA,
  operacion: '',
  entidad: '',
  formato: '',
  usuario: '',
  desde: '',
  hasta: '',
  q: '',
};

/**
 * Bitácora de accesos y auditoría (AUD-01).
 *
 * Sólo lectura sobre `audit.datos_personales_acceso` y `audit.descargas`. La
 * pantalla no escribe nada: los registros los producen los triggers y el
 * helper de descargas. El acceso se gatea con `puedeVerAuditoria`, espejo de
 * `core.puede_auditar()`; la RLS de las tablas es la última barrera.
 */
@Component({
  selector: 'app-auditoria-page',
  imports: [IconoComponent, PaginacionComponent, TablaComponent],
  templateUrl: './auditoria.page.html',
  styleUrl: './auditoria.page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuditoriaPage {
  private readonly capacidades = inject(CapacidadesService);

  readonly puedeVer = this.capacidades.puedeVerAuditoria;

  readonly pestana = signal<PestanaAuditoria>('accesos');
  readonly filtros = signal<FiltrosAuditoria>(FILTROS_INICIALES);
  readonly operaciones = OPERACIONES_PII;

  private readonly listadoAccesos = consulta({
    fuente: () => {
      if (!this.puedeVer() || this.pestana() !== 'accesos') return null;
      const f = this.filtros();
      return urlConParametros(urlApi('/v1/audit/accesos'), {
        ...paramsDePagina({ pagina: f.pagina, tamano: f.tamano }),
        operacion: f.operacion,
        usuario: f.usuario,
        desde: f.desde,
        hasta: f.hasta,
        q: f.q,
      });
    },
    esquema: aColeccionAccesos,
  });

  private readonly listadoDescargas = consulta({
    fuente: () => {
      if (!this.puedeVer() || this.pestana() !== 'descargas') return null;
      const f = this.filtros();
      return urlConParametros(urlApi('/v1/audit/descargas'), {
        ...paramsDePagina({ pagina: f.pagina, tamano: f.tamano }),
        entidad: f.entidad,
        formato: f.formato,
        usuario: f.usuario,
        desde: f.desde,
        hasta: f.hasta,
        q: f.q,
      });
    },
    esquema: aColeccionDescargas,
  });

  readonly accesos = computed(() => this.listadoAccesos.valor()?.elementos ?? []);
  readonly descargas = computed(() => this.listadoDescargas.valor()?.elementos ?? []);

  readonly total = computed(() =>
    this.pestana() === 'accesos'
      ? (this.listadoAccesos.valor()?.total ?? 0)
      : (this.listadoDescargas.valor()?.total ?? 0),
  );

  readonly cargando = computed(() => {
    const estado =
      this.pestana() === 'accesos'
        ? this.listadoAccesos.estado()
        : this.listadoDescargas.estado();
    return estado === 'cargando' || estado === 'inactivo';
  });

  readonly error = computed(() =>
    this.pestana() === 'accesos'
      ? this.listadoAccesos.error()
      : this.listadoDescargas.error(),
  );

  readonly columnasAccesos: readonly ColumnaTabla[] = [
    {
      clave: 'ocurridoEn',
      titulo: 'Fecha y hora',
      formato: (valor) => fechaHora(valor as string | null),
    },
    { clave: 'usuario', titulo: 'Usuario (BD)' },
    {
      clave: 'origen',
      titulo: 'Origen / usuario',
      acceso: (fila) => {
        const acceso = fila as unknown as AccesoPii;
        const origen = acceso.contexto['origen'];
        return typeof origen === 'string' ? origen : '—';
      },
    },
    {
      clave: 'operacion',
      titulo: 'Operación',
      formato: (valor) => etiquetaOperacion(valor as string | null),
    },
    { clave: 'actorUid', titulo: 'Actor (uid)' },
    { clave: 'motivo', titulo: 'Motivo' },
    { clave: 'filasAfectadas', titulo: 'Filas', alineacion: 'derecha' },
    {
      clave: 'contexto',
      titulo: 'Contexto',
      formato: (valor) => formatearJson(valor),
    },
  ];

  readonly columnasDescargas: readonly ColumnaTabla[] = [
    {
      clave: 'ocurridoEn',
      titulo: 'Fecha y hora',
      formato: (valor) => fechaHora(valor as string | null),
    },
    { clave: 'usuarioNombre', titulo: 'Usuario' },
    { clave: 'usuarioRol', titulo: 'Rol' },
    { clave: 'entidad', titulo: 'Entidad' },
    { clave: 'formato', titulo: 'Formato' },
    { clave: 'filas', titulo: 'Filas', alineacion: 'derecha' },
    {
      clave: 'filtros',
      titulo: 'Filtros',
      formato: (valor) => formatearJson(valor),
    },
    { clave: 'ip', titulo: 'IP' },
  ];

  readonly columnas = computed<readonly ColumnaTabla[]>(() =>
    this.pestana() === 'accesos' ? this.columnasAccesos : this.columnasDescargas,
  );

  readonly filas = computed<readonly FilaTabla[]>(() =>
    this.pestana() === 'accesos'
      ? this.accesos().map((item) => ({ ...item }))
      : this.descargas().map((item) => ({ ...item })),
  );

  readonly resumenTabla = computed(() => {
    const total = this.total();
    const filtro = this.filtros();
    const partes = [
      this.pestana() === 'accesos'
        ? 'Bitácora de accesos a datos personales'
        : 'Bitácora de descargas de datos',
      `Total: ${total}`,
    ];
    if (filtro.q) partes.push(`búsqueda: «${filtro.q}»`);
    if (filtro.desde || filtro.hasta) {
      partes.push(`rango: ${filtro.desde || '…'} a ${filtro.hasta || '…'}`);
    }
    return `${partes.join(' · ')}.`;
  });

  cambiarPestana(valor: PestanaAuditoria): void {
    if (valor === this.pestana()) return;
    this.pestana.set(valor);
    this.filtros.update((f) => ({ ...f, pagina: 1 }));
  }

  cambiarPagina(pagina: number): void {
    this.filtros.update((f) => ({ ...f, pagina }));
  }

  cambiarTamano(tamano: number): void {
    this.filtros.update((f) => ({ ...f, tamano, pagina: 1 }));
  }

  cambiarOperacion(evento: Event): void {
    this.actualizarFiltro({ operacion: this.valor(evento) });
  }

  cambiarEntidad(evento: Event): void {
    this.actualizarFiltro({ entidad: this.valor(evento) });
  }

  cambiarFormato(evento: Event): void {
    this.actualizarFiltro({ formato: this.valor(evento) });
  }

  cambiarUsuario(evento: Event): void {
    this.actualizarFiltro({ usuario: this.valor(evento) });
  }

  cambiarDesde(evento: Event): void {
    this.actualizarFiltro({ desde: this.valor(evento) });
  }

  cambiarHasta(evento: Event): void {
    this.actualizarFiltro({ hasta: this.valor(evento) });
  }

  cambiarQ(evento: Event): void {
    this.actualizarFiltro({ q: this.valor(evento) });
  }

  limpiar(): void {
    this.filtros.set({ ...FILTROS_INICIALES, tamano: this.filtros().tamano });
  }

  recargar(): void {
    if (this.pestana() === 'accesos') this.listadoAccesos.recargar();
    else this.listadoDescargas.recargar();
  }

  private actualizarFiltro(parcial: Partial<FiltrosAuditoria>): void {
    this.filtros.update((f) => ({ ...f, ...parcial, pagina: 1 }));
  }

  private valor(evento: Event): string {
    const elemento = evento.target as HTMLInputElement | HTMLSelectElement | null;
    return elemento?.value ?? '';
  }
}
