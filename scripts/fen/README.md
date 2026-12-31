# Extracción de relatorías → propuestas de `core.compromisos`

Pipeline de dos pasos:

1. **OCR / extracción de texto** (`ocr_relatorias.py`): lee los PDFs de
   `scripts/relatorias/`, filtra los de agosto 2026 en adelante y excluye las
   relatorías de grupos de trabajo (`GRUPO DE TRABAJO` / `GT`). Escribe un
   `.txt` por PDF en `relatorias_txt/` con marcadores `--- página N ---`.
2. **Extracción con LLM** (`extraer_compromisos_llm.py`): envía cada `.txt` a
   OpenRouter (`deepseek/deepseek-v4.1-flash-1214`) con structured output,
   prompt caching y las reglas de `docs/09_patrones/PATRONES_LLM_EXTRACCION.md`.
   Escribe un JSON por relatoría en `extraccion_resultados/` con las propuestas,
   los campos faltantes por nivel HITL y los campos no parseados.

## Uso

```bash
# 1 · Extraer texto de los PDFs (usa el venv de scripts/fen)
scripts/fen/.venv/bin/python scripts/fen/ocr_relatorias.py

# 2 · Extraer propuestas con el LLM (lee AVISA_AI_KEY/AVISA_VLM/AVISA_API del .env)
scripts/fen/.venv/bin/python scripts/fen/extraer_compromisos_llm.py

# 3 · Escenarios extremos (inyección, duplicados, fechas ambiguas, documento largo…)
scripts/fen/.venv/bin/python scripts/fen/test_escenarios_llm.py

# 4 · Importar los resultados JSON como propuestas en borrador a Neon
node scripts/fen/importar_extraccion_compromisos.mjs --dry-run
node scripts/fen/importar_extraccion_compromisos.mjs --apply
```

El importador es idempotente: si ya existe un lote semilla para el mismo
archivo, lo salta. Crea (o reutiliza por hash) el documento de la relatoría en
`core.documentos` y deja las propuestas en `core.compromiso_ia_extracciones`
con `estado = 'borrador'`; nunca escribe en `core.compromisos`.

Opciones útiles de `extraer_compromisos_llm.py`:

- `--solo 06AGO` procesa sólo los `.txt` cuyo nombre contiene ese texto.
- `--provider PrimaLabs` fija el proveedor de OpenRouter (necesario para que la
  caché implícita acierte).
- `--max-tokens 16000` y `--reasoning-effort low` controlan tamaño y latencia.
- `--entrada` / `--salida` permiten cambiar directorios.

## Resultado de la corrida de diagnóstico (2026-12-31)

- 10 relatorías incluidas (17 excluidas: anteriores a agosto o de grupos de
  trabajo).
- 97 propuestas extraídas (56 de tabla «IV. COMPROMISOS», 20 de tablas de
  conclusiones, 21 de narrativa).
- 162 campos no parseados (montos, plazos cualitativos, demandas, nombres).
- Campos siempre inferidos: `nivel_gobierno`, `clima_social`,
  `riesgo_recurrencia`, `expectativa_confianza`, `percepcion_actores`,
  `legitimidad_territorial`.
- Campos siempre ausentes: `cadencia_meses`, `cadencia_dias`, `caso_texto`
  (el usuario debe completarlos; ver `PATRONES_HITL_CAMPOS_FALTANTES.md`).

## Relación con el backend

- El esquema canónico es `lib/ia/esquema-compromisos.json` (compartido entre
  Python y TypeScript).
- El backend expone `POST /api/v1/commitments/ia/extraer-pdf` (lote + una
  propuesta en borrador por compromiso), `GET` para listar y `PATCH` para
  descartar/aprobar. Nunca escribe `core.compromisos`.
- La migración `134_compromisos_ia_bulk_2026_12_31.sql` añade
  `core.compromiso_ia_lotes` y las columnas HITL en
  `core.compromiso_ia_extracciones`.
- La SPA muestra la extracción masiva en `/entrada/extraccion` (pestaña
  «Compromisos desde PDFs») y el panel HITL en `app-ia-alta` y en
  `app-compromisos-pdf`.
