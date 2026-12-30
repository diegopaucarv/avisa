import assert from "node:assert/strict";
import { test } from "node:test";

import { esClavePreferencia } from "./preferencias-claves.ts";

test("acepta las claves fijas y las de lista por entidad", () => {
  for (const clave of [
    "tamanoPagina",
    "tema",
    "densidad",
    "zonaHoraria",
    "columnasCasos",
    "ordenCasos",
    "vistaCasos",
    "ordenDemandasSinCaso",
    "vistaClimaSocial",
  ]) {
    assert.equal(esClavePreferencia(clave), true, clave);
  }
});

test("rechaza claves desconocidas o mal formadas", () => {
  for (const clave of [
    "orden",
    "vista",
    "orden_casos",
    "vista-casos",
    "otraCosa",
    "",
  ]) {
    assert.equal(esClavePreferencia(clave), false, clave);
  }
});
