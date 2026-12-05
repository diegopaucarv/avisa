import assert from "node:assert/strict";
import { test } from "node:test";

import {
  CAMPOS_OCULTOS_PDF,
  anchoDeColumna,
  etiquetaDeCampo,
  ordenarColumnas,
} from "./columnas-documento.ts";

/**
 * Claves reales que devuelve `listCases` (`lib/db/repos/cases.ts`). Si el
 * mapeo del repositorio cambia, este test debe actualizarse: el PDF no
 * reetiqueta los datos, así que una clave inventada imprime la columna en
 * inglés al final de la tabla.
 */
const CLAVES_CASOS = [
  "id",
  "code",
  "title",
  "summary",
  "descripcionRiesgo",
  "enlaceAnalisis",
  "demandas",
  "progress",
  "updated",
  "updatedAt",
  "region",
  "geografia",
  "estado",
  "risk",
  "riskSource",
  "riskDerived",
  "prioridad",
  "alcance",
  "priorizado",
  "nivelConflicto",
  "stage",
  "tematica",
  "naturaleza",
  "subsector",
  "unidadResponsable",
  "sectoristaUsuarioId",
  "sectorista",
  "origen",
  "clasificacion",
  "fechaInicio",
  "anuladoEn",
  "motivoAnulacion",
  "anuladoPor",
  "anuladoPorNombre",
  "anulacionId",
];

const CLAVES_ALERTAS = [
  "id",
  "codigo",
  "titulo",
  "casoId",
  "casoCode",
  "casoTitulo",
  "casoResumen",
  "casoActores",
  "casoDemandas",
  "riesgo",
  "alcance",
  "region",
  "provincia",
  "prioridad",
  "fechaReporte",
  "fechaValidacion",
  "fechaAprobacion",
  "ultimoRevisor",
  "ultimaModificacion",
  "historial",
  "descripcionRiesgo",
  "hechosRecientes",
  "situacionActual",
  "accionesOaipcs",
  "riesgos",
  "accionesSugeridas",
  "actoresClave",
  "demandasInmediatas",
  "plantillaWhatsapp",
  "fuenteUrl",
  "distrito",
  "sectorista",
  "estado",
  "anuladoEn",
  "motivoAnulacion",
];

test("los casos empiezan con las columnas operativas y no con claves en inglés", () => {
  const columnas = ordenarColumnas(CLAVES_CASOS, "casos").slice(0, 9);

  assert.deepEqual(columnas, [
    "code",
    "title",
    "estado",
    "risk",
    "prioridad",
    "nivelConflicto",
    "stage",
    "region",
    "fechaInicio",
  ]);
});

test("las cabeceras de casos son legibles en español", () => {
  const columnas = ordenarColumnas(CLAVES_CASOS, "casos").slice(0, 9);

  assert.deepEqual(columnas.map(etiquetaDeCampo), [
    "Código",
    "Título",
    "Estado",
    "Riesgo",
    "Prioridad",
    "Nivel de conflictividad",
    "Etapa",
    "Región",
    "Inicio",
  ]);
});

test("las alertas priorizan sus campos propios y no los heredados del caso", () => {
  const columnas = ordenarColumnas(CLAVES_ALERTAS, "alertas").slice(0, 9);

  assert.deepEqual(columnas, [
    "codigo",
    "titulo",
    "estado",
    "riesgo",
    "region",
    "provincia",
    "distrito",
    "fechaReporte",
    "casoCode",
  ]);
});

test("los campos internos y los objetos anidados nunca llegan al PDF", () => {
  const columnas = ordenarColumnas(CLAVES_CASOS, "casos");

  for (const oculto of ["id", "geografia", "updatedAt", "riskSource"]) {
    assert.ok(!columnas.includes(oculto), `${oculto} no debe imprimirse`);
  }
  assert.ok(CAMPOS_OCULTOS_PDF.has("geografia"));
});

test("las columnas de código se imprimen más angostas", () => {
  assert.equal(anchoDeColumna("code"), 1.2);
  assert.equal(anchoDeColumna("casoCode"), 1.2);
  assert.equal(anchoDeColumna("title"), undefined);
});

test("las palabras compuestas se etiquetan con acentos", () => {
  assert.equal(etiquetaDeCampo("fechaInicio"), "Inicio");
  assert.equal(etiquetaDeCampo("nivelConflicto"), "Nivel de conflictividad");
  assert.equal(etiquetaDeCampo("organizacionAncla"), "Organización");
  assert.equal(etiquetaDeCampo("accion"), "Acción / compromiso");
  assert.equal(etiquetaDeCampo("fechaVencimiento"), "Fecha de vencimiento");
});
