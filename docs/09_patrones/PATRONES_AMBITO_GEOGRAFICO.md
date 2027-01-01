# Patrón de ámbito geográfico

**Fecha:** 2026-12-31
**Alcance:** todos los modales y formularios que declaran un ámbito geográfico
(región, provincia, distrito o cobertura nacional). Toma como referencia el
modal de alerta temprana (`app-alerta-panel`) y lo extrae a un módulo y
componente compartidos.

---

## 1. Principio

> **Un solo campo de territorios; las columnas simples se derivan.**

El usuario busca y agrega regiones, provincias o distritos como chips. El
sistema deriva de ellos las columnas que cada entidad guarda (`alcance`,
`region`, `provincia`, `distrito`, `distritoId`). **Sin territorios = Nacional.**

Esto evita:

- selects de región + buscador de distrito + campos de provincia duplicados;
- que la región, la provincia y el distrito queden incoherentes entre sí;
- que cada modal invente su propia forma de representar «Nacional».

---

## 2. Piezas compartidas

### 2.1 Módulo puro `core/territorio/ambito.ts`

Sin Angular ni HTTP. Exporta:

| Símbolo | Uso |
|---|---|
| `TerritorioSeleccion` | `{ nivel: 'region' \| 'provincia' \| 'distrito', id, nombre, region?, regionId?, provincia?, provinciaId?, ubigeo? }` |
| `AmbitoGeografico` | `{ territorios, alcance, region, provincia, distrito, distritoId }` |
| `territorioPrincipal(territorios)` | El más específico: distrito > provincia > región. |
| `derivarAmbito(territorios)` | Devuelve el contrato `AmbitoGeografico` completo. |
| `territoriosDeColumnas(columnas)` | Sintetiza territorios desde `region/provincia/distrito/distritoId`. |
| `territoriosDeInicial(inicial)` | Usa `territorios` si existe; si no, sintetiza desde columnas. |
| `regionesDeTerritorios(territorios)` | Nombres únicos de región que cubren los territorios. |
| `distritoPrincipal(territorios)` | Primer territorio de nivel distrito. |
| `territorioDesdeOpcion(opcion)` | Convierte un distrito del buscador al modelo. |
| `resumenTerritorios(territorios)` | «Nacional» o la ruta del territorio principal. |
| `partesDeRuta`, `claveProvincia`, `etiquetaNivel` | Utilidades de apoyo. |

### 2.2 Componente `app-ambito-geografico`

`angular/src/app/shared/ui/ambito-geografico.component.ts`.

Envuelve `app-territorio-multiple` (búsqueda con debounce, chips, teclado,
accesibilidad) y añade:

- resumen legible del ámbito (`Ámbito: Loreto · Maynas · Iquitos` o `Nacional`);
- aviso cuando la región del ámbito difiere de la región del caso (`regionCaso`).

**Inputs:** `etiqueta`, `marcador`, `inicial`, `compacto`, `mostrarResumen`,
`regionCaso`, `sujetoAviso`, `mostrarAvisoRegion`.
**Output:** `cambiado` con `AmbitoGeografico`.

```html
<app-ambito-geografico
  etiqueta="Ámbito geográfico"
  [inicial]="territoriosIniciales()"
  [regionCaso]="regionCaso()"
  sujetoAviso="del actor"
  (cambiado)="alCambiarAmbito($event)"
/>
```

---

## 3. Adaptación por entidad

Cada entidad conserva su contrato de escritura; el componente sólo cambia la
forma de elegir y derivar el ámbito.

| Modal / entidad | Modelo de destino | Adaptación |
|---|---|---|
| **Alerta temprana** (`alerta-panel`) | `territorios_json` + `alcance/region/provincia/distrito_id` | Referencia. `alCambiarTerritorios` guarda `territorios` y deriva las columnas. |
| **Caso** (`caso-panel`) | `regiones: string[]` + `distrito_principal_id` + `lugar_id` | El ámbito deriva `regiones` (Nacional = todo el catálogo, como exige la API). Se conserva el buscador «Ubicación principal (distrito o lugar)» para `lugar_id` y para fijar el distrito principal. |
| **Compromiso / espacio** (`compromiso-panel`) | `region/provincia/distrito/distrito_id` | El ámbito deriva las columnas simples. El select `alcance` (Norte/Centro/Sur/Oriente/Nacional) se conserva: es un eje macro-regional distinto de la granularidad territorial. |
| **Actor** (`actor-panel-alta`, `actor-panel`) | `region/distrito_id/provincia` | El ámbito deriva `region`, `provincia`, `distrito_id` y `distrito_nombre`. Se conservan los signals para el payload. |
| **Local** (`local-modal`) | `region/provincia/distrito/distrito_id` | El ámbito deriva las columnas; el payload envía también `distritoId`. |
| **Mesa** (`mesa-modal`) | `ambito` (texto) + `es_nacional` | El ámbito deriva `esNacional` (vacío) y `ambito` (región principal o resumen). |
| **Clima social** (`clima-social-crear`) | `contenido_json.region` + `contenido_json.ambito` | El ámbito deriva `region`; el texto libre `ambito` (cuenca, foco) se conserva como detalle opcional. |
| **Sugerencia** (`sugerencia-form`) | `region_id` + `territorio_texto` | El ámbito deriva `regionId` (por nombre contra el catálogo) y `territorioTexto` (resumen). |
| **Autoridad** (`autoridad-modal`) | `region` | El ámbito deriva la región principal. |
| **Reunión** (`reunion-modal`) | `region` derivada del `local` | No se añade un campo redundante: la región se deduce del local y el modal de local ya usa el patrón. |

---

## 4. Reglas

1. **Un solo campo de ámbito.** No se duplican selects de región + buscador de
   distrito + provincia en el mismo formulario.
2. **Vacío = Nacional.** El componente lo indica en su ayuda y en el resumen.
3. **Las columnas simples se derivan**, nunca se piden por separado.
4. **El contrato de escritura no cambia.** Cada modal sigue enviando los campos
   que su API espera (`regiones`, `distritoPrincipalId`, `region`, `ambito`,
   `regionId`, etc.).
5. **El aviso de región divergente** lo muestra el componente compartido cuando
   se le pasa `regionCaso`; no se duplica en cada modal.
6. **Los textos libres que no son catálogo** (p. ej. «Cuenca del Chira» en clima
   social) se conservan como campo de detalle opcional.
7. **Las pruebas existentes de los modales se mantienen** conservando los
   signals que alimentan el payload.

---

## 5. Checklist para un nuevo modal

- [ ] Importar `AmbitoGeograficoComponent` y los helpers de `core/territorio/ambito.ts`.
- [ ] Calcular `territoriosIniciales` con `territoriosDeColumnas` o `territoriosDeInicial`.
- [ ] Implementar `alCambiarAmbito(ambito: AmbitoGeografico)` que actualice el
      estado del formulario con las columnas derivadas.
- [ ] Pasar `[regionCaso]` y `sujetoAviso` si el modal tiene un caso de contexto.
- [ ] Mantener el payload existente (no inventar campos nuevos salvo que la API
      los acepte).
- [ ] Probar: vacío = Nacional; agregar región/provincia/distrito; quitar chips;
      edición con datos precargados; aviso de región divergente.

---

## 6. Validación

- `npm --prefix angular run typecheck` ✅
- `npm --prefix angular run test:ci` → 128 archivos, 1358 pruebas ✅
- `npm --prefix angular run build` (SPA) ✅
- `./node_modules/.bin/tsc --noEmit -p tsconfig.json` ✅
- Pruebas nuevas: `core/territorio/ambito.spec.ts` (8) y
  `shared/ui/ambito-geografico.component.spec.ts` (5).
