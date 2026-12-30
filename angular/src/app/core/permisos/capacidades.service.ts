import { Injectable, computed, inject } from '@angular/core';

import { SesionStore } from '../auth/sesion.store';
import type { FormatoExportacion } from '../http/descargas';

/**
 * Roles de la base (`core.roles.codigo`).
 *
 * ADMIN acumula todos los códigos, así que las comprobaciones por pertenencia
 * funcionan sin una rama especial: "Admin tiene todos los privilegios".
 */
export const ROL = {
  sectorista: 'sectorista',
  administrador: 'administrador',
  consultaLectura: 'consulta_lectura',
  altaDireccion: 'alta_direccion',
  servicioAgente: 'servicio_agente',
  auditor: 'auditor',
  externoPublico: 'externo_publico',
  analistaCualitativo: 'analista_cualitativo',
  curadorPolitica: 'curador_politica',
  direccionOaipcs: 'direccion_oaipcs',
} as const;

/**
 * Quién crea y modifica registros.
 *
 * Réplica exacta de `core.roles.puede_editar` (migración 17). Alta Dirección
 * consulta: la base le niega la escritura, así que la UI no debe ofrecerla.
 * Si la matriz cambia en la base, este cuadro se cambia aquí y en ningún otro
 * sitio del cliente.
 */
const ESCRIBEN = new Set<string>([
  ROL.administrador,
  ROL.direccionOaipcs,
  ROL.sectorista,
  ROL.servicioAgente,
  ROL.analistaCualitativo,
  ROL.curadorPolitica,
]);

/**
 * Quién anula (borrado lógico) y restaura.
 *
 * Réplica de `core.roles.puede_eliminar = true` (parche 15 de la DDL): sólo
 * `sectorista` y `administrador`. `direccion_oaipcs` edita pero no borra, así
 * que la UI no debe ofrecerle una acción que la RLS le negaría.
 */
const ANULAN = new Set<string>([ROL.administrador, ROL.sectorista]);

/**
 * Quién ve DNI y teléfonos (descifrado habilitado).
 *
 * Decisión del usuario: todos los sectoristas y la dirección (incluida la alta
 * dirección) acceden a los datos personales. No es un permiso de escritura.
 */
const VEN_PII = new Set<string>([
  ROL.administrador,
  ROL.direccionOaipcs,
  ROL.altaDireccion,
  ROL.sectorista,
]);


/**
 * Quiénes componen la Dirección en la vista de alertas.
 *
 * Reúne al rol que aprueba (`direccion_oaipcs`), a la alta dirección —el
 * ministerio que recibe la alerta— y al administrador, que acumula todos los
 * códigos de `core.roles`. Es un cuadro de lectura de la UI, no de permisos:
 * aprobar, archivar o anular siguen exigiendo además `puedeEditar` y
 * `puedeEliminar`, que replican la matriz de la base. En particular,
 * `direccion_oaipcs` entra aquí para aprobar, pero no borra (`puede_eliminar =
 * false` en el parche 20), así que la vista no le ofrece «Anular».
 */
const DIRECCION = new Set<string>([ROL.administrador, ROL.direccionOaipcs, ROL.altaDireccion]);

/**
 * Quién opera el flujo nuevo de seguimiento (migración 114): actualiza con
 * corte idempotente, gestiona hitos y vínculos, consolida propuestas, resuelve
 * conflictos, crea enlaces externos y redacta el mensaje de retorno.
 *
 * Réplica de `ROLES_ESCRITURA_SEGUIMIENTO` en `lib/db/repos/commitments-reglas.ts`.
 * `alta_direccion` es solo lectura; `analista_cualitativo` puede generar
 * propuestas IA pero no aplicarlas ni consolidar.
 */
const ESCRIBEN_SEGUIMIENTO = new Set<string>([
  ROL.administrador,
  ROL.direccionOaipcs,
  ROL.sectorista,
]);

/** Quién puede generar propuestas IA (no aplicarlas). */
const GENERAN_IA = new Set<string>([
  ROL.administrador,
  ROL.direccionOaipcs,
  ROL.sectorista,
  ROL.analistaCualitativo,
]);

/** Quién ve el tablero político de compromisos y escalamientos. */
const VEN_TABLERO_POLITICO = new Set<string>([
  ROL.administrador,
  ROL.direccionOaipcs,
  ROL.altaDireccion,
  ROL.sectorista,
]);

/** Quién puede reabrir un estado terminal (cumplido/desestimado). */
const REABREN_TERMINAL = new Set<string>([ROL.administrador, ROL.direccionOaipcs]);

const FORMATOS_COMPLETOS: readonly FormatoExportacion[] = ['json', 'excel', 'pdf'];

/** El sectorista en campo descarga hoja y PDF; el JSON queda para Dirección. */
const FORMATOS_SECTORISTA: readonly FormatoExportacion[] = ['excel', 'pdf'];

/**
 * Clasificación de información máxima por rol (1 reservado … 3 confidencial).
 *
 * Réplica de `core.roles.max_clasificacion`. El nivel 3 es el que exige
 * `core.actor_datos_personales_descifrar`, de modo que sectoristas, dirección y
 * alta dirección pueden ver DNI y teléfonos (decisión del usuario), mientras
 * consulta y externo no.
 */
const MAX_CLASIFICACION: Record<string, number> = {
  [ROL.administrador]: 3,
  [ROL.direccionOaipcs]: 3,
  [ROL.altaDireccion]: 3,
  [ROL.sectorista]: 3,
  [ROL.analistaCualitativo]: 3,
  [ROL.curadorPolitica]: 2,
  [ROL.servicioAgente]: 3,
  [ROL.consultaLectura]: 2,
  [ROL.auditor]: 3,
  [ROL.externoPublico]: 1,
};

@Injectable({ providedIn: 'root' })
export class CapacidadesService {
  private readonly sesion = inject(SesionStore);

  private readonly roles = this.sesion.roles;

  /**
   * Rol único con el que opera la sesión (decisión D-05).
   *
   * La base fija `app.rol_codigo` con el rol de mayor jerarquía y no suma
   * permisos entre roles. Se prefiere el código explícito de la sesión y se cae
   * al primer rol de `roles` (ya ordenado por jerarquía) para no romper dobles
   * de prueba que sólo exponen `roles`.
   */
  private readonly rol = computed(() => {
    const codigo = this.sesion.rolCodigo?.();
    return codigo || this.roles()[0] || '';
  });

  readonly esAdmin = computed(() => this.rol() === ROL.administrador);

  /**
   * Códigos de rol crudos (`core.roles.codigo`), para las matrices que la UI
   * replica del backend —hoy el circuito de alertas—.
   *
   * Con un rol por sesión la lista tiene a lo sumo un elemento. Los permisos se
   * preguntan con los métodos de arriba; esto es la salida de escape para
   * comparar contra una tabla de transiciones sin inventar un método por arista.
   */
  readonly codigosRoles = computed<readonly string[]>(() => {
    const rol = this.rol();
    return rol ? [rol] : [];
  });

  /** Perfiles de dirección (ver el cuadro `DIRECCION`). */
  readonly esDireccion = computed(() => DIRECCION.has(this.rol()));

  /**
   * Alias de `esDireccion` con el nombre que usa la vista de alertas («Edith» y
   * la Dirección OAIPCS comparten rol). Apunta a la misma señal: no hay dos
   * cuadros de roles que puedan desincronizarse.
   */
  readonly esDirectora = this.esDireccion;

  readonly puedeEditar = computed(() => ESCRIBEN.has(this.rol()));

  /** Alias de `puedeEditar` para la vista de extracción de mensajes. */
  readonly puedeExtraer = this.puedeEditar;

  readonly puedeEliminar = computed(() => ANULAN.has(this.rol()));

  /**
   * Los hitos los escribe quien puede operar el seguimiento (sectorista,
   * Dirección OAIPCS o Administrador). La RLS de `core.hitos_compromiso` sigue
   * siendo la última barrera.
   */
  readonly puedeEscribirHitos = computed(() => ESCRIBEN_SEGUIMIENTO.has(this.rol()));

  /**
   * El área técnica (punto focal) puede adjuntar archivos al compromiso sin
   * editar el estado de sus hitos. En la matriz de roles actual ese perfil
   * corresponde a `consulta_lectura`; los roles con escritura también adjuntan.
   */
  readonly puedeAdjuntarCompromiso = computed(
    () => this.puedeEditar() || this.rol() === ROL.consultaLectura,
  );

  /**
   * Anulación de alertas: la matriz de roles se la niega a `direccion_oaipcs`
   * (`puede_eliminar = false`), pero la baja de una alerta es una acción de su
   * flujo y la base la admite desde la migración 78 (`core.exigir_anulacion` con
   * la tabla como argumento). Cualquier otra entidad sigue exigiendo
   * `puedeEliminar`.
   */
  readonly puedeAnularAlertas = computed(
    () => this.puedeEliminar() || this.rol() === ROL.direccionOaipcs,
  );

  /* ------------------------------------------------------------------ */
  /* Seguimiento de tres clases (migración 114)                          */
  /* ------------------------------------------------------------------ */

  /** Alta Dirección: solo lectura, pero ve el tablero político. */
  readonly esAltaDireccion = computed(() => this.rol() === ROL.altaDireccion);

  /**
   * Acceso de lectura a las vistas de seguimiento. Todos los roles internos
   * leen; `externo_publico` solo entra por token al formulario público.
   */
  readonly puedeVerSeguimiento = computed(() => {
    const rol = this.rol();
    return rol !== '' && rol !== ROL.externoPublico;
  });

  /** Crear/editar canónico y actualizar con corte idempotente. */
  readonly puedeEscribirSeguimiento = computed(() => ESCRIBEN_SEGUIMIENTO.has(this.rol()));

  /** Alias de `puedeEscribirSeguimiento` para el formulario de actualización. */
  readonly puedeActualizarSeguimiento = this.puedeEscribirSeguimiento;

  readonly puedeGestionarHitos = computed(() => this.puedeEscribirSeguimiento());

  readonly puedeGestionarVinculos = computed(() => this.puedeEscribirSeguimiento());

  readonly puedeCrearEnlaceExterno = computed(() => this.puedeEscribirSeguimiento());

  readonly puedeConsolidarPropuesta = computed(() => this.puedeEscribirSeguimiento());

  readonly puedeResolverConflicto = computed(() => this.puedeEscribirSeguimiento());

  readonly puedeAplicarPropuestaIA = computed(() => this.puedeEscribirSeguimiento());

  readonly puedeRedactarMensajeRetorno = computed(() => this.puedeEscribirSeguimiento());

  readonly puedeGenerarPropuestaIA = computed(() => GENERAN_IA.has(this.rol()));

  readonly puedeVerTableroPolitico = computed(() => VEN_TABLERO_POLITICO.has(this.rol()));

  readonly puedeReabrirTerminal = computed(() => REABREN_TERMINAL.has(this.rol()));

  readonly puedeMarcarPriorizado = computed(() => REABREN_TERMINAL.has(this.rol()));

  /** El sectorista opera el inbox de acciones sensibles y consolida diff. */
  readonly puedeOperarInboxAccionesSensibles = computed(() =>
    this.puedeEscribirSeguimiento(),
  );

  // Protección de PII desactivada temporalmente (migración 101): todos los
  // perfiles ven los datos personales. Se restaurará cuando se configure bien.
  // Decisión D-04: queda como deuda, no se reactiva en este refactor.
  readonly puedeVerPii = computed(() => true);

  /* ------------------------------------------------------------------ */
  /* Transversales (Slice 7)                                             */
  /* ------------------------------------------------------------------ */

  /**
   * Bitácora de accesos y descargas (AUD-01).
   *
   * Espejo de `core.puede_auditar()`: administrador, auditor y alta dirección.
   * La RLS de `audit.datos_personales_acceso` y `audit.descargas` aplica el
   * mismo cuadro; la UI no debe ofrecer la pantalla a un rol que la base niega.
   */
  readonly puedeVerAuditoria = computed(() => {
    const rol = this.rol();
    return (
      rol === ROL.administrador || rol === ROL.auditor || rol === ROL.altaDireccion
    );
  });

  /** Envíos y comunicaciones (PAN-09): todos los roles internos leen. */
  readonly puedeVerEnvios = computed(() => {
    const rol = this.rol();
    return rol !== '' && rol !== ROL.externoPublico;
  });

  /** Registrar envíos: los mismos perfiles que escriben en la aplicación. */
  readonly puedeRegistrarEnvios = computed(() => ESCRIBEN.has(this.rol()));

  /**
   * Salidas de exportación que ofrece el perfil (item 107).
   *
   * El recorte alcanza al sectorista que no acumula un perfil de dirección: un
   * usuario con ambos papeles se queda con el conjunto amplio, porque el ADMIN
   * de la base acumula todos los códigos y no debe perder salidas.
   */
  readonly formatosExportacion = computed<readonly FormatoExportacion[]>(() =>
    this.rol() === ROL.sectorista ? FORMATOS_SECTORISTA : FORMATOS_COMPLETOS,
  );

  readonly maxClasificacion = computed(() => MAX_CLASIFICACION[this.rol()] ?? 1);

  /** Permiso de escritura sobre un registro concreto según su clasificación. */
  puedeModificar(clasificacion: number | null | undefined): boolean {
    if (!this.puedeEditar()) return false;
    if (this.esAdmin()) return true;
    return (clasificacion ?? 1) <= this.maxClasificacion();
  }

  /** Etiquetas legibles de los roles, para la ficha de perfil. */
  etiquetasRoles(): string[] {
    const MAPA: Record<string, string> = {
      [ROL.administrador]: 'Administrador',
      [ROL.direccionOaipcs]: 'Dirección OAIPCS',
      [ROL.altaDireccion]: 'Alta Dirección',
      [ROL.sectorista]: 'Sectorista',
      [ROL.consultaLectura]: 'Consulta',
      [ROL.analistaCualitativo]: 'Analista cualitativo',
      [ROL.curadorPolitica]: 'Curador de política',
      [ROL.servicioAgente]: 'Servicio de agente',
      [ROL.auditor]: 'Auditor',
      [ROL.externoPublico]: 'Externo',
    };
    const rol = this.rol();
    return rol ? [MAPA[rol] ?? rol] : [];
  }
}
