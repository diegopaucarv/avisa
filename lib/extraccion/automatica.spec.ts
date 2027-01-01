import assert from "node:assert/strict";
import { test } from "node:test";

import {
  CATEGORIAS_POR_DEFECTO,
  ConfigAutomaticaError,
  EMOJIS_POR_DEFECTO,
  PALABRAS_CLAVE_POR_DEFECTO,
  calcularProximaEjecucion,
  configAutomaticaPorDefecto,
  debeEjecutarAhora,
  dividirLotes,
  mapearMensajesWaha,
  normalizarGrupos,
  parsearReporte,
  propuestasDeMensaje,
  resolverRango,
  validarCategorias,
  validarConfigAutomatica,
  validarEmojis,
  validarPalabrasClave,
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
      "🔔 Paro en la caleta\nAlerta por conflicto social, compromiso de reunión con acta, lista de asistencia y decreto supremo",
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
  assert.equal(alerta.pasoActual, 3);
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

test("propuestasDeMensaje sin tipos extrae todos los mensajes como documento", () => {
  const grupo = { id: "1203630@g.us", nombre: "Mesa Piura" };
  const propuestas = propuestasDeMensaje(
    {
      id: "msg-1",
      fecha: "2026-12-30T12:00:00.000Z",
      autor: "Ana",
      texto: "Ok gracias",
      tieneAdjuntos: false,
      payload: {},
    },
    grupo,
    [],
  );
  assert.equal(propuestas.length, 1);
  assert.equal(propuestas[0].punto, "documento");
  assert.equal(propuestas[0].tablaDestino, "core.documentos");
  assert.equal(propuestas[0].datosJson.tipoExtraccion, "mensajes");
  assert.equal(propuestas[0].datosJson.titulo, "Ok gracias");
});

test("propuestasDeMensaje usa las palabras clave configuradas", () => {
  const grupo = { id: "1203630@g.us", nombre: "Mesa Piura" };
  const mensaje = {
    id: "msg-1",
    fecha: "2026-12-30T12:00:00.000Z",
    autor: "Ana",
    texto: "🔔 Se registró una movilización en la plaza principal de la ciudad",
    tieneAdjuntos: false,
    payload: {},
  };
  const conDefecto = propuestasDeMensaje(mensaje, grupo, ["alertas_tempranas"]);
  assert.equal(conDefecto.length, 1);
  const conOtras = propuestasDeMensaje(mensaje, grupo, ["alertas_tempranas"], {
    alertas_tempranas: ["palabra que no aparece"],
  });
  assert.equal(conOtras.length, 0);
  // El emoji marcador es un AND: sin 🔔 no hay propuesta.
  const sinCampana = propuestasDeMensaje(
    { ...mensaje, texto: "Se registró una movilización en la plaza principal de la ciudad" },
    grupo,
    ["alertas_tempranas"],
  );
  assert.equal(sinCampana.length, 0);
  // Si se configura otro emoji, se usa ese.
  const conOtroEmoji = propuestasDeMensaje(
    { ...mensaje, texto: "🚨 Se registró una movilización en la plaza" },
    grupo,
    ["alertas_tempranas"],
    {},
    { alertas_tempranas: ["🚨"] },
  );
  assert.equal(conOtroEmoji.length, 1);
});

test("un emoji dentro de las palabras clave se combina con AND", () => {
  const grupo = { id: "1203630@g.us", nombre: "Mesa Piura" };
  const mensaje = {
    id: "msg-1",
    fecha: "2026-12-30T12:00:00.000Z",
    autor: "Ana",
    texto: "Se registró una movilización en la plaza principal de la ciudad",
    tieneAdjuntos: false,
    payload: {},
  };
  const sinEmoji = propuestasDeMensaje(mensaje, grupo, ["alertas_tempranas"], {
    alertas_tempranas: ["🔔", "movilización"],
  });
  assert.equal(sinEmoji.length, 0);
  const conEmoji = propuestasDeMensaje(
    { ...mensaje, texto: "🔔 Se registró una movilización en la plaza" },
    grupo,
    ["alertas_tempranas"],
    { alertas_tempranas: ["🔔", "movilización"] },
  );
  assert.equal(conEmoji.length, 1);
});

test("validarPalabrasClave conserva lo omitido y normaliza listas", () => {
  const resultado = validarPalabrasClave(
    { alertas_tempranas: ["  Alerta Temprana ", "alerta temprana", "", "Paro"] },
    PALABRAS_CLAVE_POR_DEFECTO,
  );
  assert.deepEqual(resultado.alertas_tempranas, ["Alerta Temprana", "Paro"]);
  assert.deepEqual(resultado.climas_sociales, PALABRAS_CLAVE_POR_DEFECTO.climas_sociales);
  assert.throws(
    () => validarPalabrasClave({ desconocido: ["x"] }, PALABRAS_CLAVE_POR_DEFECTO),
    ConfigAutomaticaError,
  );
});

test("validarEmojis conserva lo omitido y deduplica", () => {
  const resultado = validarEmojis(
    { alertas_tempranas: ["🔔", " 🔔 ", "🚨"] },
    EMOJIS_POR_DEFECTO,
  );
  assert.deepEqual(resultado.alertas_tempranas, ["🔔", "🚨"]);
  assert.deepEqual(resultado.climas_sociales, EMOJIS_POR_DEFECTO.climas_sociales);
});

test("validarCategorias conserva lo omitido y valida tabla y traducción", () => {
  const resultado = validarCategorias(
    {
      alertas_tempranas: {
        nombre: "Alertas",
        tablaDestino: "core.documentos",
        traduccion: { titulo: "titulo", resumen: "resumen" },
      },
    },
    CATEGORIAS_POR_DEFECTO,
  );
  assert.equal(resultado.alertas_tempranas.nombre, "Alertas");
  assert.equal(resultado.alertas_tempranas.tablaDestino, "core.documentos");
  assert.deepEqual(resultado.alertas_tempranas.traduccion, {
    titulo: "titulo",
    resumen: "resumen",
  });
  assert.equal(
    resultado.climas_sociales.tablaDestino,
    CATEGORIAS_POR_DEFECTO.climas_sociales.tablaDestino,
  );
  assert.throws(
    () =>
      validarCategorias(
        { alertas_tempranas: { tablaDestino: "core.invalida" } },
        CATEGORIAS_POR_DEFECTO,
      ),
    ConfigAutomaticaError,
  );
});

test("propuestasDeMensaje aplica tabla destino y traducción de la categoría", () => {
  const grupo = { id: "1203630@g.us", nombre: "Mesa Piura" };
  const mensaje = {
    id: "msg-1",
    fecha: "2026-12-30T12:00:00.000Z",
    autor: "Ana",
    texto:
      "🔔 ALERTA TEMPRANA – OAIPCS | TITULO DE PRUEBA\n\nFecha: 01DIC2026\nÁmbito: Arequipa\n\n1. RESUMEN EJECUTIVO\nResumen de prueba",
    tieneAdjuntos: false,
    payload: {},
  };
  const propuestas = propuestasDeMensaje(
    mensaje,
    grupo,
    ["alertas_tempranas"],
    {},
    {},
    {
      alertas_tempranas: {
        nombre: "Alertas",
        tablaDestino: "core.documentos",
        traduccion: { titulo: "titulo", resumen: "resumen" },
      },
    },
  );
  assert.equal(propuestas.length, 1);
  assert.equal(propuestas[0].punto, "documento");
  assert.equal(propuestas[0].tablaDestino, "core.documentos");
  assert.equal(propuestas[0].datosJson.titulo, "TITULO DE PRUEBA");
  assert.equal(propuestas[0].datosJson.resumen, "Resumen de prueba");
});

test("parsearReporte reconoce alerta temprana y clima social", () => {
  const alerta = parsearReporte(
    [
      "🔔 ALERTA TEMPRANA – OAIPCS | ESCALAMIENTO DE CONFLICTIVIDAD POR COMPROMISOS PENDIENTES",
      "",
      "Fecha: 01DIC2026",
      "Ámbito: Arequipa, Moquegua y Tacna.",
      "",
      "🔍 1. RESUMEN EJECUTIVO",
      "Se advierte un RIESGO MUY ALTO DE CONFLICTIVIDAD.",
      "",
      "👥 2. ACTORES CLAVE",
      "- Edgard Jiménez – Federación Macro Sur.",
      "",
      "🏗️ 3. HECHOS RELEVANTES",
      "- 04SEP2026: Reunión con el SM.",
      "",
      "📣 4. PRINCIPALES DEMANDAS",
      "1. Reglamentación de la Ley N.° 31749.",
    ].join("\n"),
  );
  assert.equal(alerta.tipo, "alertas_tempranas");
  assert.equal(
    alerta.titulo,
    "ESCALAMIENTO DE CONFLICTIVIDAD POR COMPROMISOS PENDIENTES",
  );
  assert.equal(alerta.fecha, "2026-12-01");
  assert.equal(alerta.ambito, "Arequipa, Moquegua y Tacna");
  assert.equal(alerta.region, "Arequipa");
  assert.equal(alerta.riesgo, "Alto");
  assert.match(alerta.resumen ?? "", /RIESGO MUY ALTO/);
  assert.match(alerta.actores ?? "", /Edgard Jiménez/);
  assert.match(alerta.hechos ?? "", /04SEP2026/);
  assert.match(alerta.demandas ?? "", /Ley N\.° 31749/);

  const clima = parsearReporte(
    [
      "🔔 *REPORTE DE CLIMA SOCIAL – VISITA MINISTERIAL A PUNO | OAIPCS*",
      "",
      "📅 *Fecha: 25NOV2026 | Ámbito: Región Puno*",
      "",
      "🔍 *1. RESUMEN EJECUTIVO*",
      "La visita presenta un nivel de riesgo social BAJO.",
      "",
      "👥 *2. ACTORES RELEVANTES*",
      "- Wilman Mendoza – DIREPRO Puno.",
      "",
      "📋 *3. PRINCIPALES TEMAS Y DEMANDAS IDENTIFICADAS*",
      "🎣 *3.1. Pesca y acuicultura*",
      "- Acuicultores afectados en el lago Titicaca.",
      "",
      "🟢 *4. EVALUACIÓN DE RIESGO SOCIAL: BAJO*",
      "Sin convocatorias a medidas de fuerza.",
    ].join("\n"),
  );
  assert.equal(clima.tipo, "climas_sociales");
  assert.equal(clima.titulo, "VISITA MINISTERIAL A PUNO");
  assert.equal(clima.fecha, "2026-11-25");
  assert.equal(clima.ambito, "Región Puno");
  assert.equal(clima.region, "Puno");
  assert.equal(clima.riesgo, "Bajo");
  assert.match(clima.resumen ?? "", /riesgo social BAJO/);
  assert.match(clima.demandas ?? "", /Acuicultores afectados/);
});

test("parsearReporte toma el título de la línea siguiente si el encabezado es solo la etiqueta", () => {
  const reporte = parsearReporte(
    [
      "🔔 *REPORTE DE ALERTA TEMPRANA*",
      "Convocatoria a plantón nacional en rechazo al Acuerdo de Alta Mar",
      "",
      "📅 *Fecha:* 01DIC2026",
      "🌍 *Ámbito:* Nacional — Lima Metropolitana",
    ].join("\n"),
  );
  assert.equal(reporte.tipo, "alertas_tempranas");
  assert.equal(
    reporte.titulo,
    "Convocatoria a plantón nacional en rechazo al Acuerdo de Alta Mar",
  );
  assert.equal(reporte.fecha, "2026-12-01");
  assert.equal(reporte.ambito, "Nacional — Lima Metropolitana");
});

test("parsearReporte reconoce el formato con SITUACIÓN ACTUAL, fecha con puntos y riesgo con dos puntos", () => {
  const reporte = parsearReporte(
    [
      "🔔 REPORTE DE ALERTA TEMPRANA",
      "AMENAZA DE ENCADENAMIENTO CON BALÓN DE GAS EN LA SEDE DE PRODUCE – LIMA",
      "📅 Fecha de emisión: 18.DIC.2026",
      "🌍 Ámbito: Local - Lima",
      "🔍 1. SITUACIÓN ACTUAL",
      "El Sr. José Paiva Bayona ha anunciado que se encadenará en las puertas de PRODUCE.",
      "🏗️ 2. ANTECEDENTES, HECHOS RECIENTES Y ACCIONES EN CURSO",
      "•\t23MAY2019: En Bahía de Tumbes se decomisa la red de cerco.",
      "👥 3. ACTORES CLAVE",
      "•\tJosé Paiva Bayona - Administrado sancionado.",
      "📌 4. DEMANDAS INMEDIATAS",
      "•\tAtención directa del caso por la Alta Dirección de PRODUCE.",
      "⚠️ RIESGO: ALTO",
      "•\tEncadenamiento con balón de gas en la vía pública.",
      "🧭 ACCIONES SUGERIDAS",
      "De considerarlo pertinente, se sugiere:",
      "•\tInformar a la Oficina de Seguridad de PRODUCE.",
      "📡 OAIPCS: continúa monitoreando.",
    ].join("\n"),
  );
  assert.equal(reporte.tipo, "alertas_tempranas");
  assert.equal(
    reporte.titulo,
    "AMENAZA DE ENCADENAMIENTO CON BALÓN DE GAS EN LA SEDE DE PRODUCE – LIMA",
  );
  assert.equal(reporte.fecha, "2026-12-18");
  assert.equal(reporte.ambito, "Local - Lima");
  assert.equal(reporte.region, "Lima");
  assert.equal(reporte.riesgo, "Alto");
  assert.match(reporte.situacion ?? "", /se encadenará/);
  assert.match(reporte.hechos ?? "", /23MAY2019/);
  assert.match(reporte.actores ?? "", /José Paiva/);
  assert.match(reporte.demandas ?? "", /Atención directa/);
  assert.match(reporte.acciones ?? "", /Informar a la Oficina/);
  assert.match(reporte.riesgoTexto ?? "", /Encadenamiento con balón/);
});

test("la propuesta de alerta separa situación, hechos, actores, demandas y acciones", () => {
  const grupo = { id: "1203630@g.us", nombre: "Mesa Piura" };
  const mensaje = {
    id: "msg-1",
    fecha: "2026-12-18T12:00:00.000Z",
    autor: "Ana",
    texto: [
      "🔔 REPORTE DE ALERTA TEMPRANA",
      "AMENAZA DE ENCADENAMIENTO – LIMA",
      "📅 Fecha de emisión: 18.DIC.2026",
      "🌍 Ámbito: Local - Lima",
      "🔍 1. SITUACIÓN ACTUAL",
      "Situación de prueba.",
      "🏗️ 2. ANTECEDENTES, HECHOS RECIENTES Y ACCIONES EN CURSO",
      "•\t23MAY2019: Hecho de prueba.",
      "👥 3. ACTORES CLAVE",
      "•\tActor de prueba.",
      "📌 4. DEMANDAS INMEDIATAS",
      "•\tDemanda de prueba.",
      "⚠️ RIESGO: ALTO",
      "•\tRiesgo de prueba.",
      "🧭 ACCIONES SUGERIDAS",
      "•\tAcción de prueba.",
    ].join("\n"),
    tieneAdjuntos: false,
    payload: {},
  };
  const propuestas = propuestasDeMensaje(mensaje, grupo, ["alertas_tempranas"]);
  assert.equal(propuestas.length, 1);
  const datos = propuestas[0].datosJson;
  assert.equal(datos.titulo, "AMENAZA DE ENCADENAMIENTO – LIMA");
  assert.equal(datos.fechaReporte, "2026-12-18");
  assert.equal(datos.situacionActual, "Situación de prueba.");
  assert.match(String(datos.hechosRecientes), /Hecho de prueba/);
  assert.deepEqual(datos.actoresClave, ["Actor de prueba."]);
  assert.deepEqual(datos.demandasInmediatas, ["Demanda de prueba."]);
  assert.deepEqual(datos.accionesSugeridas, ["Acción de prueba."]);
  assert.match(String(datos.descripcionRiesgo), /Riesgo de prueba/);
  assert.equal(datos.riesgo, "Alto");
  assert.equal(datos.pasoActual, 3);
});

test("parsearReporte limpia la región del ámbito", () => {
  const casos: [string, string][] = [
    ["Nacional — Lima Metropolitana (frontis del Congreso de la República)", "Lima"],
    ["Local - Lima", "Lima"],
    ["Huaraz – Región Áncash", "Áncash"],
    ["Arequipa, Moquegua y Tacna.", "Arequipa"],
    ["Región Puno", "Puno"],
  ];
  for (const [ambito, esperado] of casos) {
    const reporte = parsearReporte(
      `🔔 REPORTE DE ALERTA TEMPRANA\nTITULO\n📅 Fecha: 01DIC2026\n🌍 Ámbito: ${ambito}`,
    );
    assert.equal(reporte.region, esperado, ambito);
  }
});

const REPORTE_RAPIDO_EJEMPLO = [
  "Para revisión:",
  "",
  "🔔 *REPORTE RÁPIDO | OAIPCS - Reunión de articulación — Concurso para la administración de DPA en Piura*",
  "",
  "🗓️ *Fecha*: 28.10.2026 | Hora: [HH:MM]",
  "📍 *Lugar:* [Lugar o modalidad]",
  "",
  "🔍 *Resumen*",
  "Reunión convocada por la DIREPRO Piura para tratar la convocatoria del concurso para la administración del DPA [nombre-DPA], solicitada por las OSPA ante el cierre de la gestión regional. PRODUCE participó para dar seguimiento y orientar el proceso. Siguientes pasos: resolución ejecutiva regional que conforma el comité de selección (próxima semana); luego, elaboración de bases y convocatoria (fecha por confirmar). La DIREPRO proyecta concluir el proceso antes de la segunda semana de diciembre.",
  "",
  "👥 *Participantes*",
  "- PRODUCE - OAIPCS: Edith Bautista / Directora",
  "- PRODUCE - OAIPCS: Peggy Contreras / Especialista",
  "- PCM - SGSD: Jaime Rocío",
  "- GORE Piura - DIREPRO: [Nombre por confirmar] / Director Regional de la Producción",
  "- GORE Piura - DIREPRO: Pablo Espinoza / Dirección de Pesca Artesanal",
  "- GORE Piura - Gerencia Regional de Desarrollo Económico: Elena Peña / Asesoría legal",
  "- OSPA Cabo Blanco: [Nombre por confirmar]",
  "- OSPA Lobitos: [Nombre por confirmar]",
  "- OSPA Máncora: [Nombre por confirmar]",
  "- OSPA Talara: [Nombre por confirmar]",
  "- OSPA Yacila: [Nombre por confirmar]",
  "- OSPA El Ñuro: [Nombre por confirmar]",
  "",
  "📋 *Desarrollo de la reunión*",
  "- PRODUCE recomendó dos medidas para evitar que las OSPA sean descalificadas del concurso: una lista de verificación con los requisitos documentales que exigen las bases y un punto focal en la DIREPRO para absolver consultas durante la elaboración de los expedientes.",
  "- Cabo Blanco: el convenio de administración del DPA tiene visaciones pendientes y la DIREPRO prevé culminarlas la próxima semana. Luego pasa a FONDEPES (Lima) para revisión legal. La DIREPRO coordinará el levantamiento directo de observaciones para evitar demoras.",
  "- ⚠️ Riesgo: las OSPA temen que el concurso no concluya antes del fin de la gestión regional. En la convocatoria anterior, la OSPA de Lobitos fue descalificada por no presentar su padrón de socios legalizado en la primera y última hoja, y por entregar el expediente fuera de horario. La DIREPRO precisó que el cronograma de las bases no se modificará.",
  "- Las OSPA que operan DPA sin convenio de administración no cuentan con un documento que las acredite ante terceros. Ejemplo: en Lobitos robaron el cableado del sistema de iluminación solar del muelle y la Fiscalía no admitió la denuncia porque la OSPA no acreditó ser administradora del DPA.",
  "- Ante El Niño, las OSPA reportaron daños por lluvias y pidieron enrocado de defensa en los muelles. La DIREPRO informó que elaboró fichas técnicas de protección para los DPA y que hay techados en ejecución en Talara y Yacila. PRODUCE informó que un decreto supremo aprueba 12 proyectos de infraestructura pesquera priorizados ante El Niño; en Piura incluye los DPA de Máncora, Los Órganos, Talara y Parachique.",
  "- Ante el paro convocado para el sábado y lunes, el subprefecto de Talara actuó como actor puente y canalizó el reclamo por las vías del diálogo.",
  "",
  "✅ *Conclusiones y acuerdos alcanzados*",
  "- Acuerdo 1: PRODUCE (OAIPCS) dará seguimiento al concurso y a los convenios, compartirá el decreto supremo de los 12 proyectos priorizados y mantendrá comunicación permanente con las OSPA.",
  "- Acuerdo 2: El GORE emitirá la resolución ejecutiva regional que conforma el comité de selección (próxima semana). El comité elaborará las bases y convocará el concurso (fecha por confirmar; cierre proyectado antes de la segunda semana de diciembre).",
  "- Acuerdo 3: La DIREPRO gestionará la firma conjunta de los tres convenios de administración pendientes: Cabo Blanco, [DPA por confirmar] y [DPA por confirmar].",
  "- Acuerdo 4: Las OSPA que postularán al concurso (Lobitos, Máncora y Talara, por confirmar) prepararán sus expedientes en paralelo y los entregarán a la DIREPRO 2 a 3 días antes del plazo para revisión previa.",
  "- Acuerdo 5: La DIREPRO evaluará emitir un acta de custodia a las OSPA que operan DPA sin convenio, para acreditarlas en gestiones de mantenimiento, denuncias y financiamiento. Plazo: [por confirmar].",
  "- Aclaración: el cumplimiento de requisitos y plazos corresponde a las OSPA; el Estado promueve y orienta el proceso.",
  "",
  "📡 *Seguimiento*",
  "OAIPCS realizará seguimiento a las acciones y acuerdos tomados. Se mantendrá coordinación con la PCM - SGSD y la DIREPRO Piura.",
].join("\n");

test("parsearReporte reconoce el reporte rápido y normaliza la fecha dd.mm.yyyy", () => {
  const reporte = parsearReporte(REPORTE_RAPIDO_EJEMPLO);
  assert.equal(reporte.tipo, "reportes_rapidos");
  assert.equal(
    reporte.titulo,
    "Reunión de articulación — Concurso para la administración de DPA en Piura",
  );
  assert.equal(reporte.fecha, "2026-10-28");
  assert.equal(reporte.hora, "[HH:MM]");
  assert.equal(reporte.lugar, "[Lugar o modalidad]");
  assert.match(reporte.resumen ?? "", /Reunión convocada por la DIREPRO Piura/);
  assert.match(reporte.participantes ?? "", /Edith Bautista/);
  assert.match(reporte.participantes ?? "", /OSPA El Ñuro/);
  assert.match(reporte.desarrollo ?? "", /Cabo Blanco/);
  assert.match(reporte.desarrollo ?? "", /Riesgo: las OSPA temen/);
  assert.match(reporte.conclusiones ?? "", /Acuerdo 5/);
  assert.match(reporte.conclusiones ?? "", /Aclaración/);
  assert.match(reporte.seguimiento ?? "", /OAIPCS realizará seguimiento/);

  const conBarras = parsearReporte(
    [
      "🔔 REPORTE RÁPIDO | OAIPCS - Prueba",
      "Fecha: 28/10/2026 | Hora: 09:30",
      "Lugar: Piura",
    ].join("\n"),
  );
  assert.equal(conBarras.fecha, "2026-10-28");
  assert.equal(conBarras.hora, "09:30");
  assert.equal(conBarras.lugar, "Piura");
});

test("propuestasDeMensaje extrae el reporte rápido como documento reporte_rapido", () => {
  const grupo = { id: "1203630@g.us", nombre: "Mesa Piura" };
  const mensaje = {
    id: "msg-rr",
    fecha: "2026-10-28T15:00:00.000Z",
    autor: "Ana",
    texto: REPORTE_RAPIDO_EJEMPLO,
    tieneAdjuntos: false,
    payload: {},
  };
  const propuestas = propuestasDeMensaje(mensaje, grupo, ["reportes_rapidos"]);
  assert.equal(propuestas.length, 1);
  assert.equal(propuestas[0].punto, "documento");
  assert.equal(propuestas[0].tablaDestino, "core.documentos");
  const datos = propuestas[0].datosJson;
  assert.equal(datos.tipo, "reporte_rapido");
  assert.equal(datos.origenDato, "WHATSAPP");
  assert.equal(
    datos.titulo,
    "Reunión de articulación — Concurso para la administración de DPA en Piura",
  );
  assert.equal(datos.fecha, "2026-10-28");
  assert.match(String(datos.resumen), /Reunión convocada por la DIREPRO Piura/);
  const contenido = datos.contenido as Record<string, unknown>;
  assert.equal(contenido.hora, "[HH:MM]");
  assert.equal(contenido.lugar, "[Lugar o modalidad]");
  assert.ok(Array.isArray(contenido.participantes));
  assert.match(String(contenido.desarrollo), /Cabo Blanco/);
  assert.match(String(contenido.conclusiones), /Acuerdo 5/);
  assert.match(String(contenido.seguimiento), /OAIPCS realizará seguimiento/);
});

test("reportes rápidos tiene palabras clave, emoji y categoría por defecto", () => {
  assert.ok(PALABRAS_CLAVE_POR_DEFECTO.reportes_rapidos.includes("reporte rapido"));
  assert.ok(PALABRAS_CLAVE_POR_DEFECTO.reportes_rapidos.includes("para revision"));
  assert.ok(
    PALABRAS_CLAVE_POR_DEFECTO.reportes_rapidos.includes("conclusiones y acuerdos"),
  );
  assert.deepEqual(EMOJIS_POR_DEFECTO.reportes_rapidos, ["🔔"]);
  assert.equal(CATEGORIAS_POR_DEFECTO.reportes_rapidos.tablaDestino, "core.documentos");
  assert.equal(CATEGORIAS_POR_DEFECTO.reportes_rapidos.traduccion.titulo, "titulo");
});

test("un reporte de clima social no se propone como alerta temprana", () => {
  const grupo = { id: "1203630@g.us", nombre: "Mesa Piura" };
  const mensaje = {
    id: "msg-clima",
    fecha: "2026-12-01T18:10:23.000Z",
    autor: "Ana",
    texto: [
      "🔔 REPORTE DE CLIMA SOCIAL – VISITA MINISTERIAL A HUARAZ | OAIPCS",
      "📅 Fecha: 01DIC2026 | Ámbito: Huaraz – Región Áncash",
      "",
      "🔍 1. RESUMEN EJECUTIVO",
      "Se advierte un riesgo social BAJO, sin conflicto social relevante.",
    ].join("\n"),
    tieneAdjuntos: false,
    payload: {},
  };
  const comoAlerta = propuestasDeMensaje(mensaje, grupo, ["alertas_tempranas"]);
  assert.equal(comoAlerta.length, 0);
  const comoClima = propuestasDeMensaje(mensaje, grupo, ["climas_sociales"]);
  assert.equal(comoClima.length, 1);
  assert.equal(comoClima[0].punto, "documento");
  assert.equal(comoClima[0].datosJson.tipo, "clima_social_general");
  assert.equal(comoClima[0].datosJson.titulo, "VISITA MINISTERIAL A HUARAZ");
});
