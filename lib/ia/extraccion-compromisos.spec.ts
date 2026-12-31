import assert from "node:assert/strict";
import { test } from "node:test";

import {
  calcularFaltantes,
  extraerCompromisosDocumentoIa,
  mapearPropuestasCampo,
  normalizarFecha,
  type CompromisoPropuesto,
} from "./extraccion-compromisos.ts";
import { completarIa, leerConfigProveedorIa } from "./proveedor.ts";

function compromisoBase(
  overrides: Partial<CompromisoPropuesto> = {},
): CompromisoPropuesto {
  return {
    clase: "compromiso",
    accion_compromiso: "Entregar el informe técnico",
    titulo: "Informe técnico",
    descripcion_inicial: "Acuerdo de la reunión",
    fecha_inicio: "2026-08-06",
    fecha_vencimiento: null,
    tipo_compromiso: "Articulación y gestión",
    cadencia_meses: null,
    cadencia_dias: null,
    nivel_gobierno: "Nacional",
    estado_seguimiento: "sin_informacion",
    clasificacion_alcance: "entendimiento_operativo",
    formal_verbal: "verbal",
    madurez_probatoria: "verbal",
    clima_social: "alineado",
    fuente_tipo: "relatoria",
    respaldo_directivo: "ninguno",
    riesgo_recurrencia: "bajo",
    expectativa_confianza: "media",
    percepcion_actores: "neutra",
    legitimidad_territorial: "media",
    atiende_brecha_genero: false,
    asumido_ministro: false,
    priorizado: false,
    clima_social_nota: null,
    fuente_actualizacion: "Relatoría (2026-08-06)",
    causa_raiz: null,
    medida_preventiva: null,
    resultados_intangibles: null,
    evidencia_recepcion_social: null,
    percepcion_actores_nota: null,
    punto_focal_texto: null,
    requerimiento_oficio: null,
    requerimiento_fecha: null,
    requerimiento_destinatario: null,
    proxima_revision_recurrencia: null,
    evidencia_cumplimiento_uri: null,
    criterios_smart: null,
    unidad_responsable_texto: "FONDEPES",
    caso_texto: null,
    reunion_texto: "Mesa de trabajo",
    mesa_texto: null,
    documento_fuente_texto: "Relatoría",
    origen: "tabla_compromisos",
    campos_inferidos: ["clima_social"],
    cita: "Entregar el informe técnico",
    confianza: "alta",
    notas: null,
    ...overrides,
  };
}

test("normalizarFecha acepta ISO, dd/mm/aaaa y texto en español", () => {
  assert.equal(normalizarFecha("2026-08-06"), "2026-08-06");
  assert.equal(normalizarFecha("06/08/2026"), "2026-08-06");
  assert.equal(normalizarFecha("6 de agosto de 2026"), "2026-08-06");
  assert.equal(normalizarFecha("sin fecha"), null);
  assert.equal(normalizarFecha(null), null);
});

test("calcularFaltantes marca FKs como bloqueantes con sugerencia y excluye generados", () => {
  const faltantes = calcularFaltantes(compromisoBase());
  const bloqueantes = faltantes.filter((f) => f.nivel === "bloqueante");
  const campos = bloqueantes.map((f) => f.campo);
  assert.ok(campos.includes("caso_id"));
  assert.ok(campos.includes("unidad_responsable_id"));
  assert.ok(campos.includes("cadencia_meses"));
  const unidad = bloqueantes.find((f) => f.campo === "unidad_responsable_id");
  assert.equal(unidad?.sugerencia, "FONDEPES");
  // Los campos generados nunca aparecen como faltantes.
  assert.equal(faltantes.some((f) => f.campo === "id"), false);
  assert.equal(faltantes.some((f) => f.campo === "codigo_compromiso"), false);
  // Recomendados y opcionales sí aparecen.
  assert.ok(faltantes.some((f) => f.nivel === "recomendado"));
  assert.ok(faltantes.some((f) => f.nivel === "opcional"));
});

test("calcularFaltantes de acción sensible exige cadencia_dias", () => {
  const faltantes = calcularFaltantes(
    compromisoBase({ clase: "accion_sensible" }),
  );
  const bloqueantes = faltantes
    .filter((f) => f.nivel === "bloqueante")
    .map((f) => f.campo);
  assert.ok(bloqueantes.includes("cadencia_dias"));
  assert.equal(bloqueantes.includes("cadencia_meses"), false);
});

test("mapearPropuestasCampo traduce snake_case a camelCase y adjunta cita", () => {
  const resultado = {
    clase: "compromiso" as const,
    documento: {
      documentoId: null,
      titulo: "Relatoría",
      fecha_reunion: "2026-08-06",
      tipo_documento: "relatoria",
      lugar: null,
      organizaciones_mencionadas: [],
      autoridades_mencionadas: [],
    },
    propuestas: [
      {
        orden: 1,
        compromiso: compromisoBase(),
        faltantes: [],
        camposInferidos: ["clima_social"],
        camposNoParseados: [],
        advertencias: [],
        confianza: "alta" as const,
        origen: "tabla_compromisos",
      },
    ],
    camposNoParseados: [],
    advertencias: [],
    modelo: "modelo-x",
    versionModelo: null,
    proveedor: "PrimaLabs",
    uso: null,
    generadoEn: "2026-12-31T00:00:00.000Z",
  };
  const propuestas = mapearPropuestasCampo(resultado, "compromiso");
  const accion = propuestas.find((p) => p.campo === "accion");
  assert.ok(accion);
  assert.equal(accion.valorPropuesto, "Entregar el informe técnico");
  assert.equal(accion.citas[0]?.texto, "Entregar el informe técnico");
  assert.ok(propuestas.some((p) => p.campo === "unidad"));
  assert.ok(propuestas.some((p) => p.campo === "cadenciaMeses") === false);
});

test("extraerCompromisosDocumentoIa usa structured output, caché y proveedor fijado", async () => {
  let capturado: Record<string, unknown> | null = null;
  const fetchImpl = (async (_url: string, init?: RequestInit) => {
    capturado = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
    return new Response(
      JSON.stringify({
        model: "deepseek/deepseek-v4.1-flash-1214",
        provider: "PrimaLabs",
        choices: [
          {
            message: {
              content: JSON.stringify({
                documento: {
                  titulo: "Relatoría de prueba",
                  fecha_reunion: "2026-08-06",
                  tipo_documento: "relatoria",
                  lugar: "Pucusana",
                  organizaciones_mencionadas: ["FONDEPES"],
                  autoridades_mencionadas: [],
                },
                compromisos: [
                  {
                    clase: "compromiso",
                    accion_compromiso: "Entregar el informe técnico",
                    titulo: "Informe técnico",
                    descripcion_inicial: "Acuerdo",
                    fecha_inicio: "2026-08-06",
                    fecha_vencimiento: null,
                    tipo_compromiso: "Articulación y gestión",
                    cadencia_meses: null,
                    cadencia_dias: null,
                    nivel_gobierno: "Nacional",
                    estado_seguimiento: "sin_informacion",
                    clasificacion_alcance: "entendimiento_operativo",
                    formal_verbal: "verbal",
                    madurez_probatoria: "verbal",
                    clima_social: "alineado",
                    fuente_tipo: "relatoria",
                    respaldo_directivo: "ninguno",
                    riesgo_recurrencia: "bajo",
                    expectativa_confianza: "media",
                    percepcion_actores: "neutra",
                    legitimidad_territorial: "media",
                    atiende_brecha_genero: false,
                    asumido_ministro: false,
                    priorizado: false,
                    clima_social_nota: null,
                    fuente_actualizacion: null,
                    causa_raiz: null,
                    medida_preventiva: null,
                    resultados_intangibles: null,
                    evidencia_recepcion_social: null,
                    percepcion_actores_nota: null,
                    punto_focal_texto: null,
                    requerimiento_oficio: null,
                    requerimiento_fecha: null,
                    requerimiento_destinatario: null,
                    proxima_revision_recurrencia: null,
                    evidencia_cumplimiento_uri: null,
                    criterios_smart: null,
                    unidad_responsable_texto: "FONDEPES",
                    caso_texto: null,
                    reunion_texto: "Mesa de trabajo",
                    mesa_texto: null,
                    documento_fuente_texto: "Relatoría",
                    origen: "tabla_compromisos",
                    campos_inferidos: ["clima_social"],
                    cita: "Entregar el informe técnico",
                    confianza: "alta",
                    notas: null,
                  },
                ],
                campos_no_parseados: [
                  {
                    texto: "S/ 34 millones",
                    campo_sugerido: null,
                    motivo: "Monto sin campo",
                  },
                ],
                advertencias: ["Sin fechas de vencimiento"],
              }),
            },
          },
        ],
        usage: {
          prompt_tokens: 1000,
          completion_tokens: 500,
          cost: 0.001,
          prompt_tokens_details: { cached_tokens: 800 },
        },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  }) as unknown as typeof fetch;

  const resultado = await extraerCompromisosDocumentoIa(
    {
      clase: "compromiso",
      documento: {
        titulo: "Relatoría de prueba",
        texto: "Entregar el informe técnico",
        fecha: "2026-08-06",
        documentoId: null,
      },
    },
    {
      env: {
        AVISA_AI_KEY: "clave-prueba",
        AVISA_VLM: "deepseek/deepseek-v4.1-flash-1214",
        AVISA_API: "https://openrouter.ai/api/v1",
      },
      fetchImpl,
    },
  );

  assert.ok(resultado);
  assert.equal(resultado.propuestas.length, 1);
  assert.equal(resultado.propuestas[0].compromiso.accion_compromiso, "Entregar el informe técnico");
  assert.equal(resultado.propuestas[0].compromiso.fuente_actualizacion, "Relatoría de prueba (2026-08-06)");
  assert.equal(resultado.camposNoParseados.length, 1);
  assert.equal(resultado.propuestas[0].camposInferidos[0], "clima_social");
  assert.equal(resultado.uso?.cachedTokens, 800);
  assert.equal(resultado.proveedor, "PrimaLabs");

  // Verifica el contrato de la petición.
  assert.ok(capturado);
  const body = capturado as Record<string, any>;
  assert.equal(body.response_format.type, "json_schema");
  assert.equal(body.response_format.json_schema.strict, true);
  assert.equal(body.provider.order[0], "PrimaLabs");
  assert.equal(body.reasoning_effort, "low");
  assert.equal(body.temperature, 0);
  const system = body.messages[0];
  assert.equal(system.role, "system");
  assert.equal(system.content[0].cache_control.type, "ephemeral");
  assert.match(system.content[0].text, /^# TAREA/);
  assert.match(body.messages[1].content, /## DOCUMENTO/);
});

test("proveedor lee AVISA_AI_KEY/AVISA_VLM/AVISA_API y completa con uso", async () => {
  const config = leerConfigProveedorIa({
    AVISA_AI_KEY: "sk-or-v1-prueba",
    AVISA_VLM: "deepseek/deepseek-v4.1-flash-1214",
    AVISA_API: "https://openrouter.ai/api/v1/",
  });
  assert.ok(config);
  assert.equal(config.modelo, "deepseek/deepseek-v4.1-flash-1214");
  assert.equal(config.baseUrl, "https://openrouter.ai/api/v1");
  assert.equal(config.proveedorOrden, "PrimaLabs");
  assert.equal(config.reasoningEffort, "low");

  const fetchImpl = (async () =>
    new Response(
      JSON.stringify({
        model: "deepseek/deepseek-v4.1-flash-1214",
        provider: "PrimaLabs",
        choices: [{ message: { content: '{"ok":true}' } }],
        usage: {
          prompt_tokens: 10,
          completion_tokens: 2,
          cost: 0.0001,
          prompt_tokens_details: { cached_tokens: 8 },
        },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    )) as unknown as typeof fetch;

  const resultado = await completarIa("hola", {
    env: {
      AVISA_AI_KEY: "clave",
      AVISA_VLM: "modelo-x",
      AVISA_API: "https://openrouter.ai/api/v1",
    },
    fetchImpl,
  });
  assert.ok(resultado);
  assert.equal(resultado.texto, '{"ok":true}');
  assert.equal(resultado.proveedor, "PrimaLabs");
  assert.equal(resultado.uso?.cachedTokens, 8);
});
