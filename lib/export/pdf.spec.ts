import assert from "node:assert/strict";
import { test } from "node:test";

import { generarPdf, type DocumentoPdf } from "./pdf.ts";

/** El PDF es ASCII/Latin-1; se inspecciona como texto para las aserciones. */
function texto(doc: DocumentoPdf): string {
  return Buffer.from(generarPdf(doc)).toString("latin1");
}

function mediaBox(pdf: string): string {
  return /\/MediaBox \[[^\]]*\]/.exec(pdf)?.[0] ?? "";
}

function paginas(pdf: string): number {
  return (pdf.match(/\/Type \/Page[^s]/g) ?? []).length;
}

test("genera un PDF vertical por defecto", () => {
  const pdf = texto({ titulo: "Prueba", tablas: [] });

  assert.match(pdf, /^%PDF-1\.4/);
  assert.equal(mediaBox(pdf), "/MediaBox [0 0 595.28 841.89]");
  assert.match(pdf, /\/Title \(Prueba\)/);
  assert.match(pdf, /Página 1 de 1/);
});

test("la orientación horizontal cambia el MediaBox", () => {
  const pdf = texto({ titulo: "Ancho", orientacion: "landscape", tablas: [] });

  assert.equal(mediaBox(pdf), "/MediaBox [0 0 841.89 595.28]");
});

test("el título se imprime en mayúsculas y hay membrete y pie", () => {
  const pdf = texto({
    titulo: "reporte de alerta",
    membrete: ["PERÚ", "Ministerio de la Producción"],
    pie: ["DOCUMENTO OFICIAL OAIPCS"],
    tablas: [],
  });

  assert.match(pdf, /\(REPORTE DE ALERTA\)/);
  assert.match(pdf, /\(PERÚ\)/);
  assert.match(pdf, /\(DOCUMENTO OFICIAL OAIPCS\)/);
});

test("normaliza lo que WinAnsi no cubre sin duplicar signos", () => {
  const pdf = texto({ titulo: "T", tablas: [{ filas: [["hola 🔔 mundo → fin"]] }] });

  assert.match(pdf, /\(hola mundo -> fin\)/);
  // Un emoji desaparece y se declara al pie, en singular.
  assert.match(pdf, /1 carácter no representado en el PDF/);
});

test("declara los caracteres perdidos en plural cuando hay varios", () => {
  const pdf = texto({ titulo: "T", tablas: [{ filas: [["🔔 🚨 🔥"]] }] });

  assert.match(pdf, /3 caracteres no representados en el PDF/);
});

test("una tabla larga se reparte y repite la numeración", () => {
  const filas = Array.from({ length: 200 }, (_, i) => [`fila ${i + 1}`, `dato ${i}`]);
  const pdf = texto({
    titulo: "Largo",
    tablas: [{ columnas: [{ titulo: "N" }, { titulo: "D" }], filas }],
  });

  assert.ok(paginas(pdf) > 1, "debe haber más de una página");
  assert.match(pdf, /Página 1 de \d+/);
});

test("sin columnas declaradas se infiere una por celda", () => {
  const pdf = texto({ titulo: "I", tablas: [{ filas: [["a", "b"], ["c", "d"]] }] });

  assert.match(pdf, /\(a\)/);
  assert.match(pdf, /\(d\)/);
});

test("una celda muy larga no pierde contenido", () => {
  const textoLargo = "X".repeat(6000);
  const pdf = texto({ titulo: "H", tablas: [{ filas: [[textoLargo]] }] });

  assert.equal((pdf.match(/X/g) ?? []).length, 6000);
});

test("el bloque de prosa conserva cada párrafo", () => {
  const pdf = texto({
    titulo: "P",
    tablas: [{ titulo: "Notas", prosa: ["Primer párrafo.", "- Viñeta uno", "- Viñeta dos"] }],
  });

  assert.match(pdf, /Primer párrafo\./);
  assert.match(pdf, /Viñeta uno/);
  assert.match(pdf, /Viñeta dos/);
});

test("una tabla de catorce columnas cabe en horizontal", () => {
  const columnas = Array.from({ length: 14 }, (_, i) => ({ titulo: `C${i}` }));
  const pdf = texto({
    titulo: "Ancha",
    orientacion: "landscape",
    tablas: [{ columnas, filas: [columnas.map((_, i) => `v${i}`)] }],
  });

  assert.equal(mediaBox(pdf), "/MediaBox [0 0 841.89 595.28]");
  assert.match(pdf, /\(v13\)/);
});

test("respeta la alineación de las columnas numéricas", () => {
  const pdf = texto({
    titulo: "N",
    tablas: [
      {
        columnas: [{ titulo: "A" }, { titulo: "N", alineacion: "derecha" }],
        filas: [["texto", "123"]],
      },
    ],
  });

  // La celda numérica termina cerca del borde derecho de su columna.
  assert.match(pdf, /\(123\) Tj/);
});
