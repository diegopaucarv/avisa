/** Modelo de sesión: lo que la UI necesita saber de quién está dentro. */
export type Usuario = {
  dni: string;
  nombre: string;
  /** Etiqueta de rol para la interfaz (`Directora`, `Admin`, `Sectorista`…). */
  rol: string;
  /**
   * Código del rol único vigente de la sesión (`core.roles.codigo`).
   *
   * La base fija `app.rol_codigo` con el rol de mayor jerarquía y la sesión
   * opera con uno solo: no hay suma de permisos entre roles.
   */
  rolCodigo: string;
  /** Códigos de rol de la base (`direccion_oaipcs`, `sectorista`…). */
  roles: string[];
  id: string;
  area: string;
  cargo: string;
  regiones: string[];
};

/** Respuesta de `GET /api/v1/session`. */
export type ApiSesion = {
  user: {
    dni: string;
    nombre: string;
    rol: string;
    rolCodigo?: string;
    roles?: string[];
    id: string;
    area: string;
    cargo: string;
    regiones?: string[];
  };
  scope?: unknown;
  expiresAt?: string;
};

/** Respuesta de `POST /api/auth/login`. */
export type ApiLogin = {
  dni: string;
  nombre: string;
  rol: string;
  id: string;
  area: string;
  cargo: string;
  regiones?: string[];
  rolCodigo?: string;
  roles?: string[];
};

export function aUsuario(datos: ApiLogin | ApiSesion['user']): Usuario {
  const roles = 'roles' in datos && Array.isArray(datos.roles) ? datos.roles : [];
  // `POST /auth/login` publica `rolCodigo`; `GET /v1/session` publica `roles`
  // ya ordenados por jerarquía (el primero es el rol vigente). Se prefiere el
  // código explícito y se cae al primer rol cuando la respuesta no lo trae.
  const rolCodigo =
    'rolCodigo' in datos && typeof datos.rolCodigo === 'string' && datos.rolCodigo
      ? datos.rolCodigo
      : (roles[0] ?? '');
  return {
    dni: datos.dni,
    nombre: datos.nombre,
    rol: datos.rol,
    rolCodigo,
    roles,
    id: datos.id,
    area: datos.area,
    cargo: datos.cargo,
    regiones: Array.isArray(datos.regiones) ? datos.regiones : [],
  };
}
