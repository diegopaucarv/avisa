import assert from "node:assert/strict";
import { test } from "node:test";

import {
  ConfigAutomaticaError,
  calcularProximaEjecucion,
  configAutomaticaPorDefecto,
  debeEjecutarAhora,
  dividirLotes,
  mapearMensajesWaha,
  normalizarGrupos,
  propuestasDeMensaje,
  resolverRango,
  validarConfigAutomatica,
  validarTipos,
} from "./automatica.ts";

test("calcularProximaEjecucion suma cadaHoras y tolera nulos/inválidos", () => {
  assert.equal(calcularProximaEjecucion(null, 6), null);
  assert.equal(calcularProximaEjecucion("no-es-fecha", 6), null);

  const proxima = calcularProximaEjecucion("2026-12-30T10:00:00.000Z", 6);
  assert.equal(proxima?.toISOString(), "2026-12-30T16:00:00.000Z");

  const conCero = calcularProximaEjecucion("2026-12-30T10:00:00.000Z", 0);
  assert.equal(conCero?.toISOString(), "2026-12-30T11:00:00.000Z");
});

test("debeEjecutarAhora respeta activo, cadencia, cron y forzar", () => {
  const ahora = new Date("2026-12-30T12:00:00.000Z");

  assert.equal(
    debeEjecutarAhora(
      { activo: false, cadaHoras: 6, ultimaEjecucion: null },
      ahora,
      { esCron: true },
    ).ejecutar,
    false,
  );

  assert.equal(
    debeEjecutarAhora(
      { activo: true, cadaHoras: 6, ultimaEjecucion: null },
      ahora,
      { esCron: true },
    ).ejecutar,
    true,
  );

  assert.equal(
    debeEjecutarAhora(
      {
        activo: true,
        cadaHoras: 6,
        ultimaEjecucion: "2026-12-30T10:00:00.000Z",
      },
      ahora,
      { esCron: true },
    ).ejecutar,
    false,
  );

  assert.equal(
    debeEjecutarAhora(
      {
        activo: true,
        cadaHoras: 6,
        ultimaEjecucion: "2026-12-30T05:00:00.000Z",
      },
      ahora,
      { esCron: true },
    ).ejecutar,
    true,
  );

  assert.equal(
    debeEjecutarAhora(
      { activo: false, cadaHoras: 6, ultimaEjecucion: null },
      ahora,
      { esCron: true, forzar: true },
    ).ejecutar,
    true,
  );

  assert.equal(
    debeEjecutarAhora(
      { activo: false, cadaHoras: 6, ultimaEjecucion: null },
      ahora,
      { esCron: false },
    ).ejecutar,
    true,
  );
});

test("normalizarGrupos acepta strings y objetos, deduplica y añade @g.us", () => {
  const grupos = normalizarGrupos([
    "1203630",
    { id: "1203630@g.us", nombre: "Mesa Piura" },
    { id: "1203631@g.us", nombre: "Mesa Lima" },
  ]);
  assert.deepEqual(grupos, [
    { id: "1203630@g.us", nombre: "1203630" },
    { id: "1203631@g.us", nombre: "Mesa Lima" },
  ]);

  assert.throws(
    () => normalizarGrupos([{ id: "con espacio" }]),
    (error: unknown) => {
      assert.ok(error instanceof ConfigAutomaticaError);
      assert.equal(error.status, 422);
      return true;
    },
  );
  assert.throws(() => normalizarGrupos("no-lista"), ConfigAutomaticaError);
});

test("validarTipos acepta sólo los tipos conocidos y deduplica", () => {
  assert.deepEqual(validarTipos(["actas", "compromisos", "actas"]), [
    "actas",
    "compromisos",
  ]);
  assert.throws(() => validarTipos(["otro"]), ConfigAutomaticaError);
  assert.throws(() => validarTipos("actas"), ConfigAutomaticaError);
});

test("validarConfigAutomatica conserva lo omitido y valida el rango", () => {
  const actual = {
    ...configAutomaticaPorDefecto(),
    activo: true,
    cadaHoras: 6,
    grupos: [{ id: "1203630@g.us", nombre: "Mesa" }],
    tipos: ["actas" as const],
  };

  const efectiva = validarConfigAutomatica(
    { cadaHoras: 12, desde: "2026-12-01", hasta: "2026-12-31" },
    actual,
  );
  assert.equal(efectiva.activo, true);
  assert.equal(efectiva.cadaHoras, 12);
  assert.deepEqual(efectiva.grupos, actual.grupos);
  assert.deepEqual(efectiva.tipos, ["actas"]);
  assert.equal(efectiva.desde, "2026-12-01");
  assert.equal(efectiva.hasta, "2026-12-31");

  assert.throws(
    () => validarConfigAutomatica({ cadaHoras: 0 }, actual),
    ConfigAutomaticaError,
  );
  assert.throws(
    () => validarConfigAutomatica({ cadaHoras: 169 }, actual),
    ConfigAutomaticaError,
  );
  assert.throws(
    () =>
      validarConfigAutomatica(
        { desde: "2026-12-31", hasta: "2026-12-01" },
        actual,
      ),
    ConfigAutomaticaError,
  );
  assert.throws(
    () => validarConfigAutomatica({ activo: "si" }, actual),
    ConfigAutomaticaError,
  );
});

test("resolverRango usa el mes actual en Lima y respeta overrides", () => {
  const ahora = new Date("2026-12-30T15:00:00.000Z"); // 10:00 en Lima
  assert.deepEqual(resolverRango({ desde: null, hasta: null }, ahora), {
    desde: "2026-12-01",
    hasta: "2026-12-30",
  });
  assert.deepEqual(
    resolverRango({ desde: "2026-11-15", hasta: "2026-11-30" }, ahora),
    { desde: "2026-11-15", hasta: "2026-11-30" },
  );
  assert.throws(
    () => resolverRango({ desde: "2026-12-31", hasta: "2026-12-01" }, ahora),
    ConfigAutomaticaError,
  );
});

test("mapearMensajesWaha conserva metadatos y arma el payload", () => {
  const mensajes = mapearMensajesWaha(
    [
      {
        id: "msg-1",
        fecha: "2026-12-30T12:00:00.000Z",
        autor: "Ana",
        autorId: "51999@c.us",
        texto: "Hola",
        tieneMedia: false,
        tipo: "chat",
      },
    ],
    { id: "1203630@g.us", nombre: "Mesa Piura" },
  );
  assert.deepEqual(mensajes, [
    {
      id: "msg-1",
      fecha: "2026-12-30T12:00:00.000Z",
      autor: "Ana",
      texto: "Hola",
      tieneAdjuntos: false,
      payload: {
        origen: "waha",
        tipo: "chat",
        autorId: "51999@c.us",
        tieneMedia: false,
        grupoId: "1203630@g.us",
        grupoNombre: "Mesa Piura",
      },
    },
  ]);
});

test("dividirLotes parte en bloques del tamaño pedido", () => {
  assert.deepEqual(dividirLotes([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
  assert.deepEqual(dividirLotes([], 2), []);
  assert.deepEqual(dividirLotes([1, 2], 0), [[1], [2]]);
});

test("propuestasDeMensaje mapea cada tipo a su punto ETL y tabla destino", () => {
  const mensaje = {
    id: "msg-1",
    fecha: "2026-12-30T12:00:00.000Z",
    autor: "Ana",
    texto:
      "Paro en la caleta\nAlerta por conflicto social, compromiso de reunión con acta, lista de asistencia y decreto supremo",
    tieneAdjuntos: false,
    payload: {},
  };
  const grupo = { id: "1203630@g.us", nombre: "Mesa Piura" };
  const propuestas = propuestasDeMensaje(mensaje, grupo, [
    "alertas_tempranas",
    "climas_sociales",
    "compromisos",
    "actas",
    "listas_asistencia",
    "normativas",
  ]);

  assert.equal(propuestas.length, 6);
  assert.deepEqual(
    propuestas.map((p) => [p.punto, p.tablaDestino]),
    [
      ["alerta", "core.alertas_tempranas"],
      ["documento", "core.documentos"],
      ["compromiso", "core.compromisos"],
      ["acta", "core.reuniones_dialogo"],
      ["actor", "core.actores"],
      ["documento", "core.documentos"],
    ],
  );
  const alerta = propuestas[0].datosJson;
  assert.equal(alerta.tipoExtraccion, "alertas_tempranas");
  assert.equal(alerta.mensajeId, "msg-1");
  assert.equal(alerta.titulo, "Paro en la caleta");
  assert.equal(alerta.situacionActual, mensaje.texto);
  assert.equal(alerta.grupoNombre, "Mesa Piura");
  assert.equal(propuestas[1].datosJson.tipo, "clima_social_general");
  assert.equal(propuestas[5].datosJson.tipo, "otro");
});

test("propuestasDeMensaje descarta ruido y mensajes sin señal del tipo", () => {
  const grupo = { id: "1203630@g.us", nombre: "Mesa Piura" };
  const ruido = ["Ok gracias", "🚨", "[media: chat]", "Hola"];
  for (const texto of ruido) {
    const propuestas = propuestasDeMensaje(
      {
        id: `msg-${texto}`,
        fecha: "2026-12-30T12:00:00.000Z",
        autor: "Ana",
        texto,
        tieneAdjuntos: false,
        payload: {},
      },
      grupo,
      ["alertas_tempranas"],
    );
    assert.equal(propuestas.length, 0, texto);
  }

  const sinSenal = propuestasDeMensaje(
    {
      id: "msg-2",
      fecha: "2026-12-30T12:00:00.000Z",
      autor: "Ana",
      texto: "A partir de la reunión de hoy, creo que para un buen análisis y planteamiento de fortalecimiento de capacidades en nuestra oficina",
      tieneAdjuntos: false,
      payload: {},
    },
    grupo,
    ["alertas_tempranas"],
  );
  assert.equal(sinSenal.length, 0);
});
