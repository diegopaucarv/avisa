/**
 * Repositorio de la extracción automática de WhatsApp.
 *
 * No lee `WAHA_*` directamente: reutiliza `leerConfiguracionWhatsapp` (BD >
 * entorno) y el cliente `lib/extraccion/waha.ts`. Los mensajes se importan con
 * `importarMensajes`, que deduplica por `(ambito, origen_id)`.
 */

import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";

import {
  CATEGORIAS_POR_DEFECTO,
  ConfigAutomaticaError,
  EMOJIS_POR_DEFECTO,
  PALABRAS_CLAVE_POR_DEFECTO,
  calcularProximaEjecucion,
  clonarCategorias,
  clonarPalabrasClave,
  configAutomaticaPorDefecto,
  dividirLotes,
  mapearMensajesWaha,
  normalizarGrupos,
  propuestasDeMensaje,
  resolverRango,
  validarCategorias,
  validarConfigAutomatica,
  validarEmojis,
  validarPalabrasClave,
  validarTipos,
  type CategoriaExtraccion,
  type ConfigAutomatica,
  type GrupoAutomatico,
  type PropuestaWhatsapp,
  type TipoExtraccion,
} from "../../extraccion/automatica.ts";
import {
  listarMensajes,
  WahaError,
  type FetchLike,
} from "../../extraccion/waha.ts";
import { auditChange } from "../audit";
import { ApiError } from "../errors";
import {
  actualizarCorrida,
  actualizarProgresoCorrida,
  crearCorrida,
  crearPropuestas,
  type EtlCorrida,
} from "./etl-corridas";
import { withSession } from "../tenant";
import {
  importarMensajes,
  leerConfiguracionWhatsapp,
} from "./extraccion";

type ConfigRow = {
  activo: boolean;
  cada_horas: number;
  grupos: unknown;
  tipos: unknown;
  palabras_clave: unknown;
  emojis: unknown;
  categorias: unknown;
  desde: string | null;
  hasta: string | null;
  ultima_ejecucion: Date | string | null;
  actualizado_por: string | null;
  actualizado_en: Date | string | null;
};

function aIso(valor: Date | string): string {
  return valor instanceof Date
    ? valor.toISOString()
    : new Date(valor).toISOString();
}

function aIsoOpcional(valor: Date | string | null): string | null {
  return valor === null ? null : aIso(valor);
}

function fechaDeBd(valor: string | null): string | null {
  return valor === null ? null : valor.slice(0, 10);
}

function gruposDeBd(valor: unknown): GrupoAutomatico[] {
  try {
    return normalizarGrupos(valor);
  } catch {
    return [];
  }
}

function tiposDeBd(valor: unknown): TipoExtraccion[] {
  try {
    return validarTipos(valor);
  } catch {
    return [];
  }
}

function palabrasClaveDeBd(
  valor: unknown,
): Record<TipoExtraccion, string[]> {
  try {
    return validarPalabrasClave(valor, PALABRAS_CLAVE_POR_DEFECTO);
  } catch {
    return clonarPalabrasClave(PALABRAS_CLAVE_POR_DEFECTO);
  }
}

function emojisDeBd(valor: unknown): Record<TipoExtraccion, string[]> {
  try {
    return validarEmojis(valor, EMOJIS_POR_DEFECTO);
  } catch {
    return clonarPalabrasClave(EMOJIS_POR_DEFECTO);
  }
}

function categoriasDeBd(
  valor: unknown,
): Record<TipoExtraccion, CategoriaExtraccion> {
  try {
    return validarCategorias(valor, CATEGORIAS_POR_DEFECTO);
  } catch {
    return clonarCategorias(CATEGORIAS_POR_DEFECTO);
  }
}

function convertirRegla(error: unknown): never {
  if (error instanceof ConfigAutomaticaError) {
    throw new ApiError(error.status, error.message, error.code);
  }
  throw error;
}

export async function leerConfigAutomatica(
  client: PoolClient,
): Promise<ConfigAutomatica> {
  const result = await client.query<ConfigRow>(
    `select activo,
            cada_horas,
            grupos,
            tipos,
            palabras_clave,
            emojis,
            categorias,
            to_char(desde, 'YYYY-MM-DD') as desde,
            to_char(hasta, 'YYYY-MM-DD') as hasta,
            ultima_ejecucion,
            actualizado_por::text as actualizado_por,
            actualizado_en
       from avisa.extraccion_automatica
      where id = 1`,
  );
  const row = result.rows[0];
  if (!row) return configAutomaticaPorDefecto();

  const ultimaEjecucion = aIsoOpcional(row.ultima_ejecucion);
  const cadaHoras = Number(row.cada_horas);
  const proxima = calcularProximaEjecucion(ultimaEjecucion, cadaHoras);

  return {
    activo: row.activo,
    cadaHoras,
    grupos: gruposDeBd(row.grupos),
    tipos: tiposDeBd(row.tipos),
    palabrasClave: palabrasClaveDeBd(row.palabras_clave),
    emojis: emojisDeBd(row.emojis),
    categorias: categoriasDeBd(row.categorias),
    desde: fechaDeBd(row.desde),
    hasta: fechaDeBd(row.hasta),
    ultimaEjecucion,
    actualizadoPor: row.actualizado_por,
    actualizadoEn: aIsoOpcional(row.actualizado_en),
    proximaEjecucion: proxima ? proxima.toISOString() : null,
  };
}

export async function guardarConfigAutomatica(
  client: PoolClient,
  session: { usuarioId: string; rolCodigo: string },
  input: unknown,
): Promise<ConfigAutomatica> {
  const actual = await leerConfigAutomatica(client);

  let datos: ReturnType<typeof validarConfigAutomatica>;
  try {
    datos = validarConfigAutomatica(input, actual);
  } catch (error) {
    convertirRegla(error);
  }

  await client.query(
    `insert into avisa.extraccion_automatica
       (id, activo, cada_horas, grupos, tipos, palabras_clave, emojis, categorias,
        desde, hasta, actualizado_por, actualizado_en)
     values (1, $1, $2, $3::jsonb, $4::jsonb, $5::jsonb, $6::jsonb, $7::jsonb,
             $8::date, $9::date, $10::uuid, now())
     on conflict (id) do update
       set activo = excluded.activo,
           cada_horas = excluded.cada_horas,
           grupos = excluded.grupos,
           tipos = excluded.tipos,
           palabras_clave = excluded.palabras_clave,
           emojis = excluded.emojis,
           categorias = excluded.categorias,
           desde = excluded.desde,
           hasta = excluded.hasta,
           actualizado_por = excluded.actualizado_por,
           actualizado_en = now()`,
    [
      datos.activo,
      datos.cadaHoras,
      JSON.stringify(datos.grupos),
      JSON.stringify(datos.tipos),
      JSON.stringify(datos.palabrasClave),
      JSON.stringify(datos.emojis),
      JSON.stringify(datos.categorias),
      datos.desde,
      datos.hasta,
      session.usuarioId,
    ],
  );

  const guardada = await leerConfigAutomatica(client);
  await auditChange(client, {
    tabla: "avisa.extraccion_automatica",
    registroId: "1",
    accion: actual.actualizadoEn ? "UPDATE" : "INSERT",
    usuarioId: session.usuarioId,
    rolCodigo: session.rolCodigo,
    antes: actual as unknown as Record<string, unknown>,
    despues: guardada as unknown as Record<string, unknown>,
  });
  return guardada;
}


export type DetalleGrupoWhatsapp = {
  id: string;
  nombre: string;
  mensajes: number;
  propuestas: number;
  filtrados: number;
  duplicados: number;
  truncado: boolean;
};

export type ErrorGrupoWhatsapp = {
  grupoId: string;
  grupoNombre: string;
  mensaje: string;
};

export type ResumenExtraccionWhatsapp = {
  corridaId: string;
  origen: "cron" | "manual";
  grupos: number;
  mensajes: number;
  propuestas: number;
  filtrados: number;
  duplicados: number;
  tipos: TipoExtraccion[];
  desde: string;
  hasta: string;
  errores: ErrorGrupoWhatsapp[];
  detalleGrupos: DetalleGrupoWhatsapp[];
  cancelada: boolean;
};

/** Progreso visible de una corrida (`payload_json.progreso`). */
export type ProgresoExtraccion = {
  fase: "descargando" | "importando" | "propuestas" | "cerrando";
  actual: number;
  total: number;
  mensaje: string;
};

/**
 * Escribe el progreso en una transacción propia para que el polling de la SPA
 * lo vea mientras la transacción principal de importación sigue abierta.
 */
export async function registrarProgresoCorrida(
  session: { usuarioId: string; rolCodigo: string },
  corridaId: string,
  progreso: ProgresoExtraccion,
): Promise<void> {
  try {
    await withSession(session, (client) =>
      actualizarProgresoCorrida(client, corridaId, progreso),
    );
  } catch {
    // El progreso es best-effort: no debe tumbar la extracción.
  }
}

export async function corridaCancelada(
  client: PoolClient,
  corridaId: string,
): Promise<boolean> {
  const result = await client.query<{ estado: string }>(
    `select estado from core.etl_corrida where id = $1::uuid`,
    [corridaId],
  );
  return result.rows[0]?.estado === "cancelada";
}

export type PreparacionExtraccionWhatsapp = {
  config: ConfigAutomatica;
  rango: { desde: string; hasta: string };
  wahaConfig: { baseUrl: string; session: string; apiKey: string };
};

export type GrupoExtraido = {
  grupo: GrupoAutomatico;
  mensajes: ReturnType<typeof mapearMensajesWaha>;
  truncado: boolean;
};

export type ExtraccionWhatsappPreparada = {
  grupos: GrupoExtraido[];
  errores: ErrorGrupoWhatsapp[];
};

/**
 * Lee la configuración y resuelve el rango y el acceso a WAHA.
 *
 * Debe llamarse en una transacción **corta**: la descarga de mensajes se hace
 * fuera de la transacción (`obtenerMensajesWhatsapp`) para que el pooler de
 * Neon no corte la conexión mientras la transacción está inactiva.
 */
export async function prepararExtraccionWhatsapp(
  client: PoolClient,
  config: ConfigAutomatica,
  opciones: { ahora?: Date } = {},
): Promise<PreparacionExtraccionWhatsapp> {
  if (config.grupos.length === 0) {
    throw new ApiError(
      422,
      "No hay grupos de WhatsApp configurados para la extracción automática.",
      "SIN_GRUPOS",
    );
  }

  const ahora = opciones.ahora ?? new Date();
  let rango: { desde: string; hasta: string };
  try {
    rango = resolverRango(config, ahora);
  } catch (error) {
    convertirRegla(error);
  }

  const waha = await leerConfiguracionWhatsapp(client);
  if (!waha.configurado || !waha.baseUrl || !waha.apiKey) {
    throw new ApiError(
      503,
      `La extracción de WhatsApp no está configurada (${waha.faltantes.join(", ")}).`,
      "EXTRACCION_NO_CONFIGURADA",
    );
  }

  return {
    config,
    rango,
    wahaConfig: {
      baseUrl: waha.baseUrl,
      session: waha.session,
      apiKey: waha.apiKey,
    },
  };
}

/**
 * Descarga los mensajes de WAHA **fuera** de cualquier transacción de base de
 * datos. Un grupo que falle se registra en `errores` y no corta a los demás.
 */
export async function obtenerMensajesWhatsapp(
  preparacion: PreparacionExtraccionWhatsapp,
  opciones: {
    fetchImpl?: FetchLike;
    limitePorGrupo?: number;
    onProgreso?: (progreso: ProgresoExtraccion) => Promise<void> | void;
    /** Consulta si la corrida fue cancelada; se evalúa antes de cada grupo. */
    esCancelada?: () => Promise<boolean> | boolean;
  } = {},
): Promise<ExtraccionWhatsappPreparada> {
  const grupos: GrupoExtraido[] = [];
  const errores: ErrorGrupoWhatsapp[] = [];
  const total = preparacion.config.grupos.length;

  for (let i = 0; i < total; i += 1) {
    if (await opciones.esCancelada?.()) break;
    const grupo = preparacion.config.grupos[i];
    await opciones.onProgreso?.({
      fase: "descargando",
      actual: i,
      total,
      mensaje: `Descargando mensajes de ${grupo.nombre}…`,
    });
    try {
      const resultado = await listarMensajes(
        preparacion.wahaConfig,
        {
          grupoId: grupo.id,
          desde: preparacion.rango.desde,
          hasta: preparacion.rango.hasta,
          limite: opciones.limitePorGrupo ?? 500,
          orden: "asc",
          grupoNombre: grupo.nombre,
        },
        opciones.fetchImpl,
      );
      grupos.push({
        grupo,
        mensajes: mapearMensajesWaha(resultado.mensajes, grupo),
        truncado: resultado.truncado,
      });
    } catch (error) {
      const mensaje =
        error instanceof WahaError
          ? error.message
          : error instanceof ApiError
            ? error.message
            : error instanceof Error
              ? error.message
              : "Error desconocido al extraer el grupo.";
      errores.push({
        grupoId: grupo.id,
        grupoNombre: grupo.nombre,
        mensaje,
      });
    }
    await opciones.onProgreso?.({
      fase: "descargando",
      actual: i + 1,
      total,
      mensaje: `Descargados ${i + 1} de ${total} grupo(s).`,
    });
  }

  return { grupos, errores };
}

/**
 * Persiste una extracción ya descargada: crea la corrida, importa los mensajes
 * (dedup por `(ambito, origen_id)`), cierra la corrida y sella la última
 * ejecución. No hace llamadas HTTP.
 */
export async function importarExtraccionWhatsapp(
  client: PoolClient,
  session: { usuarioId: string; rolCodigo: string },
  preparacion: PreparacionExtraccionWhatsapp,
  extraido: ExtraccionWhatsappPreparada,
  opciones: {
    origen: "cron" | "manual";
    operadorId?: string | null;
    corrida?: EtlCorrida;
  },
): Promise<ResumenExtraccionWhatsapp> {
  const { config, rango } = preparacion;
  const corrida =
    opciones.corrida ??
    (await crearCorrida(
      client,
      session,
      {
        punto: "whatsapp",
        origen: opciones.origen,
        payloadJson: {
          grupos: config.grupos.map((grupo) => grupo.id),
          desde: rango.desde,
          hasta: rango.hasta,
          tipos: config.tipos,
        },
      },
      {
        operadorId:
          opciones.operadorId === undefined
            ? session.usuarioId
            : opciones.operadorId,
      },
    ));

  const loteId = randomUUID();
  let totalMensajes = 0;
  let totalPropuestas = 0;
  let totalFiltrados = 0;
  let totalDuplicados = 0;
  let totalMensajesImportados = 0;
  let totalMensajesDuplicados = 0;
  const errores: ErrorGrupoWhatsapp[] = [...extraido.errores];
  const detalleGrupos: DetalleGrupoWhatsapp[] = [];

  // Propuestas ya existentes (de cualquier corrida) para no duplicar el mismo
  // mensaje en el mismo punto al repetir la extracción.
  const existentes = await client.query<{ punto: string; mensaje_id: string }>(
    `select punto, datos_json->>'mensajeId' as mensaje_id
       from core.etl_propuesta
      where datos_json ? 'mensajeId'`,
  );
  const vistos = new Set(
    existentes.rows.map((fila) => `${fila.punto}:${fila.mensaje_id}`),
  );

  let cancelada = await corridaCancelada(client, corrida.id);
  const totalGrupos = extraido.grupos.length;
  for (let indice = 0; indice < totalGrupos && !cancelada; indice += 1) {
    const item = extraido.grupos[indice];
    if (await corridaCancelada(client, corrida.id)) {
      cancelada = true;
      break;
    }
    await actualizarProgresoCorrida(client, corrida.id, {
      fase: "importando",
      actual: indice,
      total: totalGrupos,
      mensaje: `Importando ${item.grupo.nombre}…`,
    });
    await client.query("savepoint sp_grupo_whatsapp");
    try {
      let importados = 0;
      let duplicadosMensajes = 0;
      for (const lote of dividirLotes(item.mensajes, 200)) {
        const res = await importarMensajes(
          client,
          { usuarioId: session.usuarioId },
          {
            ambito: "whatsapp",
            loteId,
            grupoId: item.grupo.id,
            grupoNombre: item.grupo.nombre,
            mensajes: lote,
          },
        );
        importados += res.importados;
        duplicadosMensajes += res.duplicados;
      }

      // Propuestas del grupo: una por mensaje candidato y tipo elegido, sin
      // repetir las que ya existen para el mismo punto y mensaje. Los mensajes
      // que no pasan el filtro de ruido/señales se cuentan como `filtrados`.
      const propuestasGrupo: PropuestaWhatsapp[] = [];
      let filtrados = 0;
      for (const mensaje of item.mensajes) {
        const delMensaje = propuestasDeMensaje(
          mensaje,
          item.grupo,
          config.tipos,
          config.palabrasClave,
          config.emojis,
          config.categorias,
        );
        if (delMensaje.length === 0) filtrados += 1;
        propuestasGrupo.push(...delMensaje);
      }
      const nuevas: PropuestaWhatsapp[] = [];
      let duplicadas = 0;
      for (const propuesta of propuestasGrupo) {
        const clave = `${propuesta.punto}:${String(propuesta.datosJson.mensajeId ?? "")}`;
        if (vistos.has(clave)) {
          duplicadas += 1;
          continue;
        }
        vistos.add(clave);
        nuevas.push(propuesta);
      }
      for (const lote of dividirLotes(nuevas, 500)) {
        if (await corridaCancelada(client, corrida.id)) {
          cancelada = true;
          break;
        }
        await crearPropuestas(client, session, {
          corridaId: corrida.id,
          propuestas: lote,
        });
      }
      await client.query("release savepoint sp_grupo_whatsapp");
      if (cancelada) break;

      totalMensajes += item.mensajes.length;
      totalPropuestas += nuevas.length;
      totalFiltrados += filtrados;
      totalDuplicados += duplicadas;
      totalMensajesImportados += importados;
      totalMensajesDuplicados += duplicadosMensajes;
      detalleGrupos.push({
        id: item.grupo.id,
        nombre: item.grupo.nombre,
        mensajes: item.mensajes.length,
        propuestas: nuevas.length,
        filtrados,
        duplicados: duplicadas,
        truncado: item.truncado,
      });
      await actualizarProgresoCorrida(client, corrida.id, {
        fase: "importando",
        actual: indice + 1,
        total: totalGrupos,
        mensaje: `Importado ${item.grupo.nombre}.`,
      });
    } catch (error) {
      await client.query("rollback to savepoint sp_grupo_whatsapp");
      const mensaje =
        error instanceof ApiError
          ? error.message
          : error instanceof Error
            ? error.message
            : "Error desconocido al importar el grupo.";
      errores.push({
        grupoId: item.grupo.id,
        grupoNombre: item.grupo.nombre,
        mensaje,
      });
      detalleGrupos.push({
        id: item.grupo.id,
        nombre: item.grupo.nombre,
        mensajes: 0,
        propuestas: 0,
        filtrados: 0,
        duplicados: 0,
        truncado: false,
      });
    }
  }

  for (const error of extraido.errores) {
    detalleGrupos.push({
      id: error.grupoId,
      nombre: error.grupoNombre,
      mensajes: 0,
      propuestas: 0,
      filtrados: 0,
      duplicados: 0,
      truncado: false,
    });
  }

  const estado = cancelada
    ? "cancelada"
    : errores.length > 0
      ? "fallida"
      : "completada";
  const errorCorrida = cancelada
    ? "Cancelada por el usuario."
    : errores.length > 0
      ? `${errores.length} grupo(s) con error: ${errores
          .map((item) => item.grupoNombre)
          .join(", ")}`
      : null;
  await actualizarProgresoCorrida(client, corrida.id, {
    fase: "cerrando",
    actual: totalGrupos,
    total: totalGrupos,
    mensaje: cancelada ? "Cancelando la corrida…" : "Cerrando la corrida…",
  });
  await actualizarCorrida(client, session, corrida.id, {
    estado,
    fin: new Date().toISOString(),
    error: errorCorrida,
    payloadJson: {
      ...corrida.payloadJson,
      resultado: {
        mensajes: totalMensajes,
        propuestas: totalPropuestas,
        filtrados: totalFiltrados,
        duplicados: totalDuplicados,
        mensajesImportados: totalMensajesImportados,
        mensajesDuplicados: totalMensajesDuplicados,
        errores: errores.length,
        cancelada,
      },
    },
  });

  await client.query(
    `update avisa.extraccion_automatica
        set ultima_ejecucion = now()
      where id = 1`,
  );
  await client.query(
    `update core.fuente_autorizada
        set ultima_ejecucion = now(),
            updated_at = now()
      where tipo = 'whatsapp'
        and estado = 'activa'`,
  );

  return {
    corridaId: corrida.id,
    origen: opciones.origen,
    grupos: config.grupos.length,
    mensajes: totalMensajes,
    propuestas: totalPropuestas,
    filtrados: totalFiltrados,
    duplicados: totalDuplicados,
    tipos: config.tipos,
    desde: rango.desde,
    hasta: rango.hasta,
    errores,
    detalleGrupos,
    cancelada,
  };
}
