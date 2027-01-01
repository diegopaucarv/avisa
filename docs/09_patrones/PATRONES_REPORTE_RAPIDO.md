# Patrón de «reporte rápido» (WhatsApp → `core.documentos`)

**Fecha:** 2026-12-31
**Alcance:** extracción automática de WhatsApp, propuestas ETL y alta/revisión
en la SPA. Complementa `PATRONES_LLM_EXTRACCION.md` y `PATRONES_PROPUESTAS.md`.

---

## 1. Regla de oro

> **El parser propone, la persona dispone.** El mensaje de WhatsApp se parsea a
> campos estructurados y se muestra como propuesta o formulario editable. Nunca
> se guarda solo: el alta canónica ocurre cuando la persona revisa y pulsa
> «Guardar».

---

## 2. Formato reconocido

El formato de OAIPCS en WhatsApp es:

```text
Para revisión:

🔔 *REPORTE RÁPIDO | OAIPCS - Reunión de articulación — Concurso para la administración de DPA en Piura*

🗓️ *Fecha*: 28.10.2026 | Hora: [HH:MM]
📍 *Lugar:* [Lugar o modalidad]

🔍 *Resumen*
…

👥 *Participantes*
- PRODUCE - OAIPCS: Edith Bautista / Directora
…

📋 *Desarrollo de la reunión*
- …

✅ *Conclusiones y acuerdos alcanzados*
- Acuerdo 1: …
- Aclaración: …

📡 *Seguimiento*
…
```

El parser (`lib/extraccion/automatica.ts` → `parsearReporte`) reconoce:

- Encabezado `REPORTE RÁPIDO | OAIPCS - <título>` aunque venga precedido por
  «Para revisión:».
- `Fecha: dd.mm.aaaa` (también `dd/mm/aaaa`, `dd MON aaaa` y `aaaa-mm-dd`) y
  `Hora: …` en la misma línea.
- `Lugar: …`.
- Secciones `Resumen`, `Participantes`, `Desarrollo de la reunión`,
  `Conclusiones y acuerdos alcanzados` y `Seguimiento`.
- Una viñeta `⚠️ Riesgo: …` dentro de «Desarrollo» se conserva como contenido,
  no como encabezado de sección.

Campos de `ReporteParseado` añadidos: `hora`, `lugar`, `participantes`,
`desarrollo`, `conclusiones`, `seguimiento` y `tipo: "reportes_rapidos"`.

---

## 3. Tipo de extracción y valores por defecto

| Elemento | Valor |
|---|---|
| Tipo | `reportes_rapidos` |
| Palabras clave | `reporte rapido`, `reporte rápido`, `reporte rapido \| oaipcs`, `para revision`, `para revisión`, `reunion de articulacion`, `reunión de articulación`, `conclusiones y acuerdos`, `conclusiones y acuerdos alcanzados`, `acuerdos alcanzados`, `desarrollo de la reunion`, `desarrollo de la reunión`, `seguimiento`, `participantes` |
| Emoji marcador | `🔔` (se combina con AND con las palabras clave) |
| Categoría | `Reportes rápidos` |
| Tabla destino | `core.documentos` |
| Punto ETL | `documento` |

La traducción por defecto de la categoría mapea `titulo`, `fecha`, `resumen`,
`region`, `hora`, `lugar`, `participantes`, `desarrollo`, `conclusiones` y
`seguimiento`.

---

## 4. Propuesta y aplicación

`datosDePropuesta` genera una propuesta con:

```json
{
  "tipo": "reporte_rapido",
  "titulo": "…",
  "fecha": "2026-10-28",
  "resumen": "…",
  "origenDato": "WHATSAPP",
  "contenido": {
    "hora": "09:30",
    "lugar": "Piura",
    "participantes": ["…"],
    "desarrollo": "…",
    "conclusiones": "…",
    "seguimiento": "…",
    "region": ""
  }
}
```

`aplicarPropuestas` (`lib/db/repos/etl-corridas.ts`) usa el punto `documento` y
llama a `createDocument` (`lib/db/repos/documents.ts`). El catálogo
`core.cat_tipos_documento` ya contiene el código `reporte_rapido`, así que el
documento se crea con `tipo_id` de `reporte_rapido`, `titulo`, `fecha`,
`resumen_ejecutivo` y `contenido_json` (columna `contenido_json`).

**Acuerdos y compromisos:** el parser conserva los acuerdos dentro de
`contenido.conclusiones`. No se crean automáticamente filas en
`core.compromisos`; hacerlo exigiría resolver responsables, fechas y vínculos
que el mensaje no siempre trae. Si en el futuro se automatiza, debe hacerse
como propuestas separadas de punto `compromiso` y no como efecto colateral de
aplicar el documento.

---

## 5. SPA

- Ruta: `/productos/reporte-rapido` → `ReporteRapidoPage`
  (`angular/src/app/features/resultados/reporte-rapido.page.ts`).
- Parser de cliente: `reporte-rapido.parser.ts` (misma lectura que el backend).
- Entrada: botón «Reporte rápido» en la cabecera de Resultados y tarjeta
  «Reportes rápidos» en «Salidas por caso de uso». La pestaña
  `reporte_rapido` lista los documentos ya guardados.
- El formulario tiene el textarea «Pegar reporte rápido», el botón «Analizar
  reporte» y los campos editables: título, fecha, hora, lugar, resumen,
  participantes, desarrollo, conclusiones/acuerdos y seguimiento. El guardado
  es explícito y usa `POST /api/v1/documents` con `tipo: "reporte_rapido"` y
  `contenido`.
- `ProductoModalComponent` incluye `reporte_rapido` como tipo para editar
  metadatos de un documento existente.

---

## 6. Pruebas

- Backend: `lib/extraccion/automatica.spec.ts` cubre palabras clave, parsing
  del ejemplo completo, normalización de fechas y la propuesta
  `reporte_rapido`.
- SPA: `reporte-rapido.parser.spec.ts` y `reporte-rapido.page.spec.ts` cubren
  el parser de cliente y el guardado como documento.
