#!/usr/bin/env python3
"""Extrae el texto de las relatorías (PDF) a archivos .txt.

Uso:
    scripts/fen/.venv/bin/python scripts/fen/ocr_relatorias.py
    scripts/fen/.venv/bin/python scripts/fen/ocr_relatorias.py --desde 2026-08-01

Reglas de selección:
  * Sólo PDFs cuya fecha (DDMMMYYYY en el nombre) sea >= --desde (por defecto
    2026-08-01).
  * Se excluyen las relatorías de grupos de trabajo: el nombre contiene
    "GRUPO DE TRABAJO" o el token "GT" (p. ej. "INSTALACIÓN GT CERCO").

El texto se extrae con `pdfplumber` (ya instalado en `scripts/fen/.venv`).
Cada página se separa con un marcador `--- página N ---` para conservar la
trazabilidad de las citas. Se escribe un `.txt` por PDF en `relatorias_txt/`
y un `manifiesto.json` con el resultado de cada archivo.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from datetime import date
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
REPO_ROOT = BASE_DIR.parent.parent
RELATORIAS_DIR = REPO_ROOT / "scripts" / "relatorias"
SALIDA_DIR = BASE_DIR / "relatorias_txt"

MESES = {
    "ENE": 1, "ENERO": 1,
    "FEB": 2, "FEBRERO": 2,
    "MAR": 3, "MARZO": 3,
    "ABR": 4, "ABRIL": 4,
    "MAY": 5, "MAYO": 5,
    "JUN": 6, "JUNIO": 6,
    "JUL": 7, "JULIO": 7,
    "AGO": 8, "AGOSTO": 8,
    "SET": 9, "SEP": 9, "SETIEMBRE": 9, "SEPTIEMBRE": 9,
    "OCT": 10, "OCTUBRE": 10,
    "NOV": 11, "NOVIEMBRE": 11,
    "DIC": 12, "DICIEMBRE": 12,
}

FECHA_RE = re.compile(r"^(\d{1,2})([A-Z]{3,})(\d{4})", re.IGNORECASE)
GT_RE = re.compile(r"\bGRUPO\s+DE\s+TRABAJO\b|\bGT\b", re.IGNORECASE)


def parsear_fecha(nombre: str) -> date | None:
    match = FECHA_RE.match(nombre.strip())
    if not match:
        return None
    dia, mes_txt, anio = match.groups()
    mes = MESES.get(mes_txt.upper())
    if not mes:
        return None
    try:
        return date(int(anio), mes, int(dia))
    except ValueError:
        return None


def es_grupo_de_trabajo(nombre: str) -> bool:
    return bool(GT_RE.search(nombre))


def extraer_texto(pdf_path: Path) -> tuple[str, int]:
    import pdfplumber

    partes: list[str] = []
    with pdfplumber.open(str(pdf_path)) as pdf:
        total = len(pdf.pages)
        for indice, pagina in enumerate(pdf.pages, start=1):
            texto = pagina.extract_text() or ""
            partes.append(f"--- página {indice} ---\n{texto.strip()}")
    return "\n\n".join(partes).strip(), total


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--desde",
        default="2026-08-01",
        help="Fecha mínima (AAAA-MM-DD) para incluir una relatoría.",
    )
    parser.add_argument(
        "--salida",
        default=str(SALIDA_DIR),
        help="Directorio de salida para los .txt.",
    )
    parser.add_argument(
        "--relatorias",
        default=str(RELATORIAS_DIR),
        help="Directorio con los PDFs de relatorías.",
    )
    args = parser.parse_args()

    desde = date.fromisoformat(args.desde)
    origen = Path(args.relatorias)
    salida = Path(args.salida)
    salida.mkdir(parents=True, exist_ok=True)

    manifiesto: list[dict] = []
    incluidos = 0
    excluidos = 0

    for pdf_path in sorted(origen.glob("*.pdf")):
        nombre = pdf_path.name
        fecha = parsear_fecha(nombre)
        motivo = None
        if fecha is None:
            motivo = "sin_fecha_en_nombre"
        elif fecha < desde:
            motivo = f"anterior_a_{desde.isoformat()}"
        elif es_grupo_de_trabajo(nombre):
            motivo = "grupo_de_trabajo"

        if motivo:
            excluidos += 1
            manifiesto.append(
                {
                    "archivo": nombre,
                    "fecha": fecha.isoformat() if fecha else None,
                    "incluido": False,
                    "motivo": motivo,
                }
            )
            continue

        try:
            texto, paginas = extraer_texto(pdf_path)
        except Exception as exc:  # noqa: BLE001
            manifiesto.append(
                {
                    "archivo": nombre,
                    "fecha": fecha.isoformat(),
                    "incluido": False,
                    "motivo": f"error_extraccion: {exc!r}",
                }
            )
            excluidos += 1
            continue

        destino = salida / f"{pdf_path.stem}.txt"
        cabecera = (
            f"# Fuente: {nombre}\n"
            f"# Fecha: {fecha.isoformat()}\n"
            f"# Páginas: {paginas}\n"
            f"# Caracteres: {len(texto)}\n\n"
        )
        destino.write_text(cabecera + texto, encoding="utf-8")
        incluidos += 1
        manifiesto.append(
            {
                "archivo": nombre,
                "fecha": fecha.isoformat(),
                "incluido": True,
                "paginas": paginas,
                "caracteres": len(texto),
                "txt": str(destino.relative_to(REPO_ROOT)),
            }
        )
        print(f"OK  {nombre} -> {destino.name} ({paginas} págs, {len(texto)} chars)")

    (salida / "manifiesto.json").write_text(
        json.dumps(manifiesto, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(f"\nIncluidos: {incluidos} · Excluidos: {excluidos}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
