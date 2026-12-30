import assert from "node:assert/strict";
import { test } from "node:test";

import {
  ReglaEtlError,
  validarAplicarInput,
  validarCorridaInput,
  validarFragmentosInput,
  validarFuenteInput,
  validarPropuestaPatch,
  validarPropuestasInput,
  validarUuid,
} from "./reglas.ts";

function esperaRegla(fn: () => void, code = "CAMPO_INVALIDO"): void {
  assert.throws(fn, (error: unknown) => {
    assert.ok(error instanceof ReglaEtlError);
    assert.equal(error.status, 422);
    assert.equal(error.code, code);
    return true;
  });
}

test("validarFuenteInput valida alta y parche", () => {
  const alta = validarFuenteInput(
    {
      origen: "  Repositorio OAIPCS ",
      tipo: "repositorio",
      formatos: ["pdf", "PDF", "docx"],
    },
    { parcial: false },
  );
  assert.deepEqual(alta, {
    origen: "Repositorio OAIPCS",
    tipo: "repositorio",
    formatos: ["pdf", "docx"],
    estado: "activa",
  });

  const parche = validarFuenteInput(
    { estado: "suspendida" },
    { parcial: true },
  );
  assert.deepEqual(parche, { estado: "suspendida" });

  esperaRegla(() =>
    validarFuenteInput({ origen: "x", tipo: "ftp" }, { parcial: false }),
  );
  esperaRegla(() =>
    validarFuenteInput({ origen: "", tipo: "manual" }, { parcial: false }),
  );
  esperaRegla(() =>
    validarFuenteInput(
      { origen: "x", tipo: "manual", formatos: "pdf" },
      { parcial: false },
    ),
  );
});

test("validarCorridaInput valida alta y parche", () => {
  const alta = validarCorridaInput(
    { punto: "whatsapp", payloadJson: { grupos: ["a"] } },
    { parcial: false },
  );
  assert.deepEqual(alta, {
    punto: "whatsapp",
    origen: "manual",
    payloadJson: { grupos: ["a"] },
  });

  const parche = validarCorridaInput(
    { estado: "completada", propuestas: 3, aceptadas: 2 },
    { parcial: true },
  );
  assert.deepEqual(parche, {
    estado: "completada",
    propuestas: 3,
    aceptadas: 2,
  });

  esperaRegla(() =>
    validarCorridaInput({ punto: "x", estado: "raro" }, { parcial: false }),
  );
  esperaRegla(() =>
    validarCorridaInput({ punto: "x", propuestas: -1 }, { parcial: false }),
  );
  esperaRegla(() =>
    validarCorridaInput({ punto: "x", payloadJson: [] }, { parcial: false }),
  );
});

test("validarPropuestasInput valida lote y confianza", () => {
  const lote = validarPropuestasInput({
    corridaId: "00000000-0000-0000-0000-000000000001",
    propuestas: [
      {
        punto: "alerta",
        tablaDestino: "core.alertas_tempranas",
        datosJson: { titulo: "Alerta" },
        confianza: 0.8765,
      },
    ],
  });
  assert.equal(lote.propuestas[0].confianza, 0.877);
  assert.equal(lote.propuestas[0].punto, "alerta");

  esperaRegla(() =>
    validarPropuestasInput({
      corridaId: "no-uuid",
      propuestas: [],
    }),
  );
  esperaRegla(() =>
    validarPropuestasInput({
      corridaId: "00000000-0000-0000-0000-000000000001",
      propuestas: [
        { punto: "alerta", tablaDestino: "core.alertas_tempranas", confianza: 2 },
      ],
    }),
  );
});

test("validarPropuestaPatch acepta estado, resultado y confianza", () => {
  const patch = validarPropuestaPatch({
    estado: "aceptada",
    resultado: "ok",
    confianza: 0.5,
  });
  assert.deepEqual(patch, {
    estado: "aceptada",
    resultado: "ok",
    confianza: 0.5,
  });
  esperaRegla(() => validarPropuestaPatch({ estado: "otro" }));
});

test("validarFragmentosInput exige offsets coherentes", () => {
  const lote = validarFragmentosInput({
    documentoId: "00000000-0000-0000-0000-000000000001",
    fragmentos: [
      {
        pagina: 1,
        offsetInicio: 0,
        offsetFin: 10,
        texto: "Hola mundo",
        hash: "abc",
      },
    ],
  });
  assert.equal(lote.fragmentos[0].offsetFin, 10);

  esperaRegla(() =>
    validarFragmentosInput({
      documentoId: "00000000-0000-0000-0000-000000000001",
      fragmentos: [
        { offsetInicio: 10, offsetFin: 5, texto: "x" },
      ],
    }),
  );
  esperaRegla(() =>
    validarFragmentosInput({
      documentoId: "00000000-0000-0000-0000-000000000001",
      fragmentos: [{ offsetInicio: 0, offsetFin: 5, texto: "" }],
    }),
  );
});

test("validarAplicarInput exige ids o corridaId", () => {
  assert.deepEqual(
    validarAplicarInput({
      corridaId: "00000000-0000-0000-0000-000000000001",
    }),
    { corridaId: "00000000-0000-0000-0000-000000000001" },
  );
  assert.deepEqual(
    validarAplicarInput({
      ids: ["00000000-0000-0000-0000-000000000002"],
    }),
    { ids: ["00000000-0000-0000-0000-000000000002"] },
  );
  esperaRegla(() => validarAplicarInput({}));
  esperaRegla(() => validarAplicarInput({ ids: [] }));
});

test("validarUuid rechaza textos que no son UUID", () => {
  assert.equal(
    validarUuid("00000000-0000-0000-0000-000000000001", "El id"),
    "00000000-0000-0000-0000-000000000001",
  );
  esperaRegla(() => validarUuid("123", "El id"));
});
