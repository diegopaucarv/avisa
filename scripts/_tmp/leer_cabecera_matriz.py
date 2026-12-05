"""Temporal: lee la cabecera real del Excel de la matriz (brecha 5)."""

from openpyxl import load_workbook

RUTA = "docs/05_datos/23NOV2026 MATRIZ DE CONFLICTOS SOCIALES (2) (1).xlsx"

wb = load_workbook(RUTA, read_only=True, data_only=True)
print("HOJAS:", wb.sheetnames)

hoja = wb[wb.sheetnames[0]]
print("HOJA 1:", hoja.title, "dims:", hoja.max_row, "x", hoja.max_column)

# Busca la primera fila con contenido no vacío (la cabecera no siempre es la 1).
for indice, fila in enumerate(hoja.iter_rows(min_row=1, max_row=10), start=1):
    valores = [c.value for c in fila]
    if any(v not in (None, "") for v in valores):
        print(f"FILA {indice}:")
        for col, valor in enumerate(valores, start=1):
            print(f"  [{col:>2}] {valor!r}")
