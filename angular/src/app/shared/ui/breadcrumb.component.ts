import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

export type Migaja = { etiqueta: string; ruta?: string };

const ETIQUETAS: Record<string, string> = {
  entrada: 'Entrada',
  repositorios: 'Repositorios',
  analisis: 'Análisis',
  productos: 'Productos',
  reuniones: 'Reuniones',
  documentos: 'Documentos',
  compromisos: 'Compromisos PRODUCE',
  'compromisos-multisectoriales': 'Seguimiento multisectorial',
  'acciones-sensibles': 'Acciones sensibles',
  extraccion: 'Extracción de mensajes',
  extractores: 'Extractores automáticos',
  casos: 'Casos',
  'sin-caso': 'Demandas sin caso',
  mesas: 'Mesas de diálogo',
  directorio: 'Directorios',
  personas: 'Actores',
  organizaciones: 'Organizaciones',
  instituciones: 'Instituciones',
  autoridades: 'Autoridades y agentes',
  locales: 'Locales',
  resultados: 'Productos del diálogo',
  'matriz-conflictividad': 'Matriz de conflictividad',
  anexos: 'Anexos',
  eventos: 'Eventos',
  mapa: 'Gestión territorial',
  dashboard: 'Dashboard analítico',
  direccion: 'Resumen de Dirección',
  resumen: 'Resumen operativo',
  'red-radar': 'Bandeja RED-RADAR',
  alertas: 'Alertas tempranas',
  'clima-social': 'Clima Social',
  reportes: 'Reportes',
  exportaciones: 'Exportaciones',
  busqueda: 'Búsqueda',
  auditoria: 'Auditoría',
  envios: 'Envíos',
  bandeja: 'Bandeja de trabajo',
  archivo: 'Archivo',
  notificaciones: 'Notificaciones',
  administracion: 'Administración',
  etl: 'Configuración ETL',
  procesar: 'Procesar documentos',
  'gobierno-sugerencias': 'Archivo de sugerencias',
  preferencias: 'Preferencias',
  ayuda: 'Ayuda',
  nuevo: 'Nuevo',
  nueva: 'Nueva',
  demandas: 'Demandas',
};

/**
 * Construye las migajas a partir de la URL activa.
 *
 * Inicio → modo → subsección → detalle. Las rutas conocidas usan su etiqueta
 * canónica; los identificadores (UUID/numéricos) usan el título de la ruta.
 */
export function construirMigajas(url: string, titulo?: string): Migaja[] {
  const limpia = url.split('?')[0].split('#')[0];
  const segmentos = limpia.split('/').filter(Boolean);
  if (segmentos.length === 0) return [{ etiqueta: 'Inicio' }];

  const migajas: Migaja[] = [{ etiqueta: 'Inicio', ruta: '/' }];
  let acumulado = '';
  for (let i = 0; i < segmentos.length; i++) {
    const seg = segmentos[i];
    acumulado += `/${seg}`;
    const esUltimo = i === segmentos.length - 1;
    const esId = /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(seg) || /^\d+$/.test(seg);
    const etiqueta = ETIQUETAS[seg] ?? (esUltimo && esId && titulo ? titulo : seg);
    migajas.push({ etiqueta, ruta: esUltimo ? undefined : acumulado });
  }
  return migajas;
}

/**
 * Migas de pan reutilizables: texto con enlaces y separador «>».
 * Se muestra en el shell para todas las vistas principales.
 */
@Component({
  selector: 'app-breadcrumb',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nav class="breadcrumb" aria-label="Ruta de navegación">
      <ol>
        @for (item of items(); track $index; let last = $last) {
          <li>
            @if (!last && item.ruta) {
              <a [routerLink]="item.ruta">{{ item.etiqueta }}</a>
            } @else {
              <span aria-current="page">{{ item.etiqueta }}</span>
            }
            @if (!last) {
              <span class="breadcrumb-sep" aria-hidden="true">&gt;</span>
            }
          </li>
        }
      </ol>
    </nav>
  `,
  styles: `
    :host {
      display: block;
    }

    .breadcrumb {
      width: 100%;
      max-width: 1420px;
      margin: 0 auto;
      padding: 12px 34px 0;
      box-sizing: border-box;
    }

    .breadcrumb ol {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .breadcrumb li {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      font-size: 15px;
      line-height: 1.3;
    }

    .breadcrumb a {
      color: var(--blue);
      font-weight: 600;
      text-decoration: none;
    }

    .breadcrumb a:hover,
    .breadcrumb a:focus-visible {
      text-decoration: underline;
    }

    .breadcrumb span[aria-current='page'] {
      color: var(--ink);
      font-weight: 700;
    }

    .breadcrumb-sep {
      color: var(--muted);
      font-weight: 700;
    }

    @media (max-width: 720px) {
      .breadcrumb {
        padding: 10px 16px 0;
      }

      .breadcrumb li {
        font-size: 14px;
      }
    }
  `,
})
export class BreadcrumbComponent {
  readonly items = input.required<readonly Migaja[]>();
}
