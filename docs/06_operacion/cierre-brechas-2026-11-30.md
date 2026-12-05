# Cierre de brechas — 2026-11-30

Estado de las 19 brechas detectadas el 2026-11-30. Se excluyen la **11**
(`test:lib` dentro de `npm test`) y la **19** (pasada visual del mapa).

## Reglas

1. Los flujos de importación **nunca crean duplicados** (dedupe por clave
   natural) y **nunca importan códigos**: el código AVISA se genera.
2. Las migraciones sólo agregan; se numeran desde `93`.
3. Gate: `npm run typecheck` + `npm test` + `npm run test:lib` +
   `npx next build`. No existe `lint`.

## Matriz de brechas

| # | Brecha | Estado |
|---|---|---|
| 1 | Botón de matriz nunca se habilita; falta `POST /api/v1/matriz/apply` | en curso |
| 2 | `matriz/export` no reimportable → import genera códigos y deduplica | en curso |
| 3 | Caso + demandas no atómico en `importar_matriz.py` | en curso |
| 4 | Sin dedupe contra la BD en la importación | en curso |
| 5 | CSV sólo UTF-8; Excel real de 25 columnas fuera de los alias A..W | en curso |
| 6 | `CAMPO_OBLIGATORIO` cita letras desfasadas (N→M, T→S, S→R) | en curso |
| 7 | Sin PDF en `/api/v1/export/alertas` | en curso |
| 8 | `entidad=reportes` no admite `id` | en curso |
| 9 | `/api/v1/export/anexo-16` imprime `region` en «Sector» y «Departamento» | en curso |
| 10 | 5 columnas vacías en `matriz/export` | en curso |
| 12 | 22 DVPA excluidas | pendiente (dry-run) |
| 13 | Dedupe: 32 actores / 3 organizaciones / 9 documentos | pendiente (dry-run) |
| 14 | Limpieza CS-2022-0001 ↔ CS-2025-0001 | **requiere confirmación** |
| 15 | `CS-2026-0002` anulado con 7 alertas vigentes | pendiente |
| 16 | 78 documentos sin caso (`core.documento_vinculo`, migración 93) | pendiente |
| 17 | `POST /v1/actors/pii` no descifra correo | en curso |
| 18 | No existe `locales.page.spec.ts` | en curso |

## Hechos verificados sobre los datos

- `CS-2022-0001` = SANIPES Sechura («La Paradita»). `CS-2025-0001` = AAMEC,
  Parque Industrial Ancón. Son **dos conflictos distintos**.
- En `CS-2022-0001` hay material ajeno: `AT-2026-25`, `AT-2026-43`, y las
  demandas `DEM-2026-0066/0122/0141/0142/0143` (todas de AAMEC), más sus PDF.
- Duplicado de alerta: `AT-2026-25` ≡ `AT-2026-87` (mismo título). La correcta
  es `AT-2026-87` (ya en el caso AAMEC).
- Última migración aplicada: **92**.

## Decisiones

- La dirección pedida («mover CS-2025-0001 a CS-2022-0001») invertiría los dos
  conflictos; se implementa el script en la dirección correcta y **se pide
  confirmación antes de ejecutarlo**.
- Las fusiones de 32 actores / 3 organizaciones / 9 documentos se ejecutan con
  respaldo previo y `--dry-run` revisado.
