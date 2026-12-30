import { Injector, runInInjectionContext, signal } from '@angular/core';
import { describe, expect, it } from 'vitest';

import { SesionStore } from '../auth/sesion.store';
import { CapacidadesService, ROL } from './capacidades.service';

/** Instancia el servicio con un doble mínimo de la sesión, sin TestBed. */
function servicioCon(rol?: string, roles: string[] = rol ? [rol] : []): CapacidadesService {
  const injector = Injector.create({
    providers: [
      {
        provide: SesionStore,
        useValue: { rolCodigo: signal(rol ?? ''), roles: signal(roles) },
      },
    ],
  });

  return runInInjectionContext(injector, () => new CapacidadesService());
}

describe('puedeEditar', () => {
  it.each([
    ROL.administrador,
    ROL.direccionOaipcs,
    ROL.sectorista,
    ROL.servicioAgente,
    ROL.analistaCualitativo,
    ROL.curadorPolitica,
  ])('habilita la escritura para %s', (rol) => {
    expect(servicioCon(rol).puedeEditar()).toBe(true);
  });

  it.each([ROL.consultaLectura, ROL.altaDireccion, ROL.auditor, ROL.externoPublico])(
    'niega la escritura a %s',
    (rol) => {
      expect(servicioCon(rol).puedeEditar()).toBe(false);
    },
  );

  it('niega la escritura sin roles o con un rol desconocido', () => {
    expect(servicioCon().puedeEditar()).toBe(false);
    expect(servicioCon('rol-inexistente').puedeEditar()).toBe(false);
  });
});

describe('puedeExtraer', () => {
  it('es un alias de puedeEditar', () => {
    expect(servicioCon(ROL.sectorista).puedeExtraer()).toBe(true);
    expect(servicioCon(ROL.consultaLectura).puedeExtraer()).toBe(false);
  });

  it('no suma permisos de otros roles presentes en la sesión', () => {
    const servicio = servicioCon(ROL.consultaLectura, [ROL.consultaLectura, ROL.sectorista]);
    expect(servicio.puedeExtraer()).toBe(false);
  });
});

describe('puedeEliminar', () => {
  it.each([ROL.administrador, ROL.sectorista])('habilita la anulación para %s', (rol) => {
    expect(servicioCon(rol).puedeEliminar()).toBe(true);
  });

  it.each([
    ROL.direccionOaipcs,
    ROL.altaDireccion,
    ROL.consultaLectura,
    ROL.servicioAgente,
    ROL.analistaCualitativo,
    ROL.curadorPolitica,
    ROL.auditor,
    ROL.externoPublico,
  ])('niega la anulación a %s', (rol) => {
    expect(servicioCon(rol).puedeEliminar()).toBe(false);
  });

  it('niega la anulación sin roles', () => {
    expect(servicioCon().puedeEliminar()).toBe(false);
  });
});

describe('permisos de Compromisos', () => {
  it('quien puede editar compromisos escribe los hitos', () => {
    expect(servicioCon(ROL.sectorista).puedeEscribirHitos()).toBe(true);
    expect(servicioCon(ROL.administrador).puedeEscribirHitos()).toBe(true);
    expect(servicioCon(ROL.direccionOaipcs).puedeEscribirHitos()).toBe(true);
    expect(servicioCon(ROL.altaDireccion).puedeEscribirHitos()).toBe(false);
  });

  it('el área técnica (consulta) puede adjuntar al compromiso sin editar hitos', () => {
    const consulta = servicioCon(ROL.consultaLectura);
    expect(consulta.puedeAdjuntarCompromiso()).toBe(true);
    expect(consulta.puedeEscribirHitos()).toBe(false);
    expect(servicioCon(ROL.altaDireccion).puedeAdjuntarCompromiso()).toBe(false);
  });
});

describe('capacidades de seguimiento (migración 114)', () => {
  it('Alta Dirección es solo lectura pero ve el tablero político', () => {
    const alta = servicioCon(ROL.altaDireccion);
    expect(alta.esAltaDireccion()).toBe(true);
    expect(alta.puedeVerTableroPolitico()).toBe(true);
    expect(alta.puedeEscribirSeguimiento()).toBe(false);
    expect(alta.puedeActualizarSeguimiento()).toBe(false);
    expect(alta.puedeGestionarHitos()).toBe(false);
  });

  it('Dirección OAIPCS y sectorista escriben el seguimiento', () => {
    for (const rol of [ROL.direccionOaipcs, ROL.sectorista, ROL.administrador]) {
      const servicio = servicioCon(rol);
      expect(servicio.puedeEscribirSeguimiento()).toBe(true);
      expect(servicio.puedeGestionarHitos()).toBe(true);
      expect(servicio.puedeGestionarVinculos()).toBe(true);
      expect(servicio.puedeCrearEnlaceExterno()).toBe(true);
      expect(servicio.puedeConsolidarPropuesta()).toBe(true);
      expect(servicio.puedeResolverConflicto()).toBe(true);
      expect(servicio.puedeAplicarPropuestaIA()).toBe(true);
      expect(servicio.puedeRedactarMensajeRetorno()).toBe(true);
    }
  });

  it('analista cualitativo genera IA pero no la aplica ni consolida', () => {
    const analista = servicioCon(ROL.analistaCualitativo);
    expect(analista.puedeGenerarPropuestaIA()).toBe(true);
    expect(analista.puedeAplicarPropuestaIA()).toBe(false);
    expect(analista.puedeConsolidarPropuesta()).toBe(false);
    expect(analista.puedeEscribirSeguimiento()).toBe(false);
  });

  it('solo Dirección OAIPCS y Administrador reabren terminales', () => {
    expect(servicioCon(ROL.direccionOaipcs).puedeReabrirTerminal()).toBe(true);
    expect(servicioCon(ROL.administrador).puedeReabrirTerminal()).toBe(true);
    expect(servicioCon(ROL.sectorista).puedeReabrirTerminal()).toBe(false);
    expect(servicioCon(ROL.altaDireccion).puedeReabrirTerminal()).toBe(false);
  });

  it('consulta y externo no ven el tablero político', () => {
    expect(servicioCon(ROL.consultaLectura).puedeVerTableroPolitico()).toBe(false);
    expect(servicioCon(ROL.externoPublico).puedeVerTableroPolitico()).toBe(false);
    expect(servicioCon(ROL.externoPublico).puedeVerSeguimiento()).toBe(false);
  });
});

describe('puedeModificar por clasificación', () => {
  it('deja al administrador modificar cualquier clasificación', () => {
    const servicio = servicioCon(ROL.administrador);

    expect([1, 2, 3, 4].every((clasificacion) => servicio.puedeModificar(clasificacion))).toBe(
      true,
    );
    expect(servicio.puedeModificar(null)).toBe(true);
    expect(servicio.puedeModificar(undefined)).toBe(true);
  });

  it('limita al sectorista a la clasificación máxima de su rol', () => {
    const servicio = servicioCon(ROL.sectorista);

    expect(servicio.puedeModificar(1)).toBe(true);
    expect(servicio.puedeModificar(3)).toBe(true);
    expect(servicio.puedeModificar(4)).toBe(false);
  });

  it('trata la clasificación ausente como reservada (1)', () => {
    const servicio = servicioCon(ROL.curadorPolitica);

    expect(servicio.puedeModificar(null)).toBe(true);
    expect(servicio.puedeModificar(undefined)).toBe(true);
  });

  it('limita al curador de política a clasificación 2', () => {
    const servicio = servicioCon(ROL.curadorPolitica);

    expect(servicio.puedeModificar(1)).toBe(true);
    expect(servicio.puedeModificar(2)).toBe(true);
    expect(servicio.puedeModificar(3)).toBe(false);
  });

  it('niega modificar a quien no tiene escritura aunque su clasificación alcance', () => {
    expect(servicioCon(ROL.consultaLectura).puedeModificar(1)).toBe(false);
    expect(servicioCon(ROL.altaDireccion).puedeModificar(1)).toBe(false);
    expect(servicioCon(ROL.externoPublico).puedeModificar(1)).toBe(false);
  });

  it('evalúa sólo el rol único de la sesión (no suma permisos)', () => {
    const servicio = servicioCon(ROL.consultaLectura, [ROL.consultaLectura, ROL.curadorPolitica]);

    expect(servicio.puedeEditar()).toBe(false);
    expect(servicio.puedeModificar(1)).toBe(false);
    expect(servicio.maxClasificacion()).toBe(2);
  });

  it('usa clasificación 1 como máximo cuando no hay roles', () => {
    const servicio = servicioCon();

    expect(servicio.maxClasificacion()).toBe(1);
    expect(servicio.puedeModificar(1)).toBe(false);
  });
});

describe('rol único por sesión', () => {
  it('sólo el rol vigente decide las capacidades', () => {
    const servicio = servicioCon(ROL.consultaLectura, [ROL.consultaLectura, ROL.administrador]);

    expect(servicio.esAdmin()).toBe(false);
    expect(servicio.puedeEditar()).toBe(false);
    expect(servicio.puedeEliminar()).toBe(false);
    expect(servicio.codigosRoles()).toEqual([ROL.consultaLectura]);
    expect(servicio.etiquetasRoles()).toEqual(['Consulta']);
  });

  it('direccion_oaipcs conserva la anulación de alertas sin ser administrador', () => {
    const direccion = servicioCon(ROL.direccionOaipcs);

    expect(direccion.esAdmin()).toBe(false);
    expect(direccion.puedeEliminar()).toBe(false);
    expect(direccion.puedeAnularAlertas()).toBe(true);
    expect(servicioCon(ROL.sectorista).puedeAnularAlertas()).toBe(true);
    expect(servicioCon(ROL.administrador).puedeAnularAlertas()).toBe(true);
    expect(servicioCon(ROL.consultaLectura).puedeAnularAlertas()).toBe(false);
    expect(servicioCon(ROL.altaDireccion).puedeAnularAlertas()).toBe(false);
  });

  it('la auditoría sigue el cuadro de core.puede_auditar()', () => {
    expect(servicioCon(ROL.administrador).puedeVerAuditoria()).toBe(true);
    expect(servicioCon(ROL.auditor).puedeVerAuditoria()).toBe(true);
    expect(servicioCon(ROL.altaDireccion).puedeVerAuditoria()).toBe(true);
    expect(servicioCon(ROL.direccionOaipcs).puedeVerAuditoria()).toBe(false);
    expect(servicioCon(ROL.sectorista).puedeVerAuditoria()).toBe(false);
    expect(servicioCon(ROL.consultaLectura).puedeVerAuditoria()).toBe(false);
    expect(servicioCon(ROL.externoPublico).puedeVerAuditoria()).toBe(false);
  });

  it('envíos: los roles internos leen y los que escriben registran', () => {
    expect(servicioCon(ROL.consultaLectura).puedeVerEnvios()).toBe(true);
    expect(servicioCon(ROL.altaDireccion).puedeVerEnvios()).toBe(true);
    expect(servicioCon(ROL.externoPublico).puedeVerEnvios()).toBe(false);
    expect(servicioCon().puedeVerEnvios()).toBe(false);

    expect(servicioCon(ROL.sectorista).puedeRegistrarEnvios()).toBe(true);
    expect(servicioCon(ROL.direccionOaipcs).puedeRegistrarEnvios()).toBe(true);
    expect(servicioCon(ROL.administrador).puedeRegistrarEnvios()).toBe(true);
    expect(servicioCon(ROL.consultaLectura).puedeRegistrarEnvios()).toBe(false);
    expect(servicioCon(ROL.altaDireccion).puedeRegistrarEnvios()).toBe(false);
  });

  it('exportaciones y clasificación usan el rol único', () => {
    expect(servicioCon(ROL.sectorista).formatosExportacion()).toEqual(['excel', 'pdf']);
    expect(servicioCon(ROL.direccionOaipcs).formatosExportacion()).toEqual([
      'json',
      'excel',
      'pdf',
    ]);
    expect(servicioCon(ROL.sectorista).maxClasificacion()).toBe(3);
    expect(servicioCon(ROL.consultaLectura).maxClasificacion()).toBe(2);
    expect(servicioCon(ROL.externoPublico).maxClasificacion()).toBe(1);
  });
});
