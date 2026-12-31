// Importa los resultados JSON de `scripts/fen/extraccion_resultados/` como
// propuestas en borrador en `core.compromiso_ia_lotes` y
// `core.compromiso_ia_extracciones`.
//
// Uso:
//   node scripts/fen/importar_extraccion_compromisos.mjs --dry-run
//   node scripts/fen/importar_extraccion_compromisos.mjs --apply
//
// - Idempotente: si ya existe un lote semilla para el mismo archivo, lo salta.
// - Crea (o reutiliza por hash) el documento de la relatoría en core.documentos.
// - Nunca escribe en core.compromisos: todo queda en borrador para revisión.
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from 'pg';

process.loadEnvFile('.env');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..', '..');
const RESULTADOS_DIR = path.join(__dirname, 'extraccion_resultados');
const RELATORIAS_DIR = path.join(REPO_ROOT, 'scripts', 'relatorias');

const args = new Set(process.argv.slice(2));
const aplicar = args.has('--apply');
const dryRun = !aplicar;

const url = process.env.NEON_OWNER_URL;
if (!url) {
  console.error('Falta NEON_OWNER_URL en .env');
  process.exit(1);
}

const TIPO_DOCUMENTO_POR_CODIGO = {
  relatoria: 'relatoria',
  ayuda_memoria: 'ayuda_memoria',
  acta: 'acta',
  oficio: 'otro',
  otro: 'otro',
};

function sha256(buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}

function claseDominante(compromisos) {
  const conteo = new Map();
  for (const c of compromisos) {
    const clase = c?.clase ?? 'compromiso';
    conteo.set(clase, (conteo.get(clase) ?? 0) + 1);
  }
  let mejor = 'compromiso';
  let max = 0;
  for (const [clase, n] of conteo) {
    if (n > max) {
      mejor = clase;
      max = n;
    }
  }
  return mejor;
}

function mapearUso(usage) {
  if (!usage || typeof usage !== 'object') return null;
  const cached = usage.prompt_tokens_details?.cached_tokens ?? 0;
  return {
    promptTokens: usage.prompt_tokens ?? 0,
    cachedTokens: cached,
    completionTokens: usage.completion_tokens ?? 0,
    cost: usage.cost ?? 0,
  };
}

function compromisoPropuesto(compromiso) {
  const copia = { ...compromiso };
  delete copia.faltantes;
  delete copia.solo_usuario;
  return copia;
}

async function siguienteCodigoDocumento(client) {
  const year = new Date().getFullYear();
  const prefix = `RED-${year}-`;
  const { rows } = await client.query(
    `select coalesce(max((regexp_match(codigo, '(\\d+)\\s*$'))[1]::int), 0) + 1 as next
       from core.documentos
      where codigo like $1`,
    [`${prefix}%`],
  );
  const next = rows[0]?.next ?? 1;
  return `${prefix}${String(next).padStart(3, '0')}`;
}

async function resolverTipoDocumento(client, tipoDocumento) {
  const codigo = TIPO_DOCUMENTO_POR_CODIGO[tipoDocumento] ?? 'otro';
  const { rows } = await client.query(
    `select id from core.cat_tipos_documento where codigo = $1 limit 1`,
    [codigo],
  );
  if (rows[0]?.id) return rows[0].id;
  const fallback = await client.query(
    `select id from core.cat_tipos_documento where codigo = 'otro' limit 1`,
  );
  return fallback.rows[0]?.id ?? 15;
}

async function asegurarDocumento(client, json) {
  const archivo = json.archivo;
  const pdfPath = path.join(RELATORIAS_DIR, archivo);
  let contenido = null;
  let hash = null;
  try {
    contenido = await readFile(pdfPath);
    hash = sha256(contenido);
  } catch {
    contenido = null;
    hash = null;
  }

  if (hash) {
    const existente = await client.query(
      `select id from core.documentos where hash_sha256 = $1 limit 1`,
      [hash],
    );
    if (existente.rows[0]?.id) {
      return { id: existente.rows[0].id, creado: false };
    }
  }

  const documento = json.documento ?? {};
  const tipoId = await resolverTipoDocumento(client, documento.tipo_documento);
  const codigo = await siguienteCodigoDocumento(client);
  const titulo = documento.titulo || archivo.replace(/\.pdf$/i, '');
  const fecha = documento.fecha_reunion || json.fecha_documento || null;
  const contenidoJson = {
    origen: 'semilla_relatorias',
    archivo,
    fecha_reunion: documento.fecha_reunion ?? null,
    lugar: documento.lugar ?? null,
    organizaciones_mencionadas: documento.organizaciones_mencionadas ?? [],
    autoridades_mencionadas: documento.autoridades_mencionadas ?? [],
  };

  if (dryRun) {
    return { id: null, creado: true, codigo, titulo };
  }

  const insert = await client.query(
    `insert into core.documentos
       (tipo_id, codigo, titulo, fecha, resumen_ejecutivo, estado,
        contenido_json, origen_dato, nivel_clasificacion, contenido, mime,
        tamano_bytes, hash_sha256)
     values ($1, $2, $3, coalesce($4::date, current_date), $5, 'Cargado',
             $6::jsonb, 'MANUAL', 2, $7, $8, $9, $10)
     returning id`,
    [
      tipoId,
      codigo,
      titulo,
      fecha,
      documento.titulo ?? null,
      JSON.stringify(contenidoJson),
      contenido,
      contenido ? 'application/pdf' : null,
      contenido ? contenido.length : null,
      hash,
    ],
  );
  return { id: insert.rows[0].id, creado: true, codigo, titulo };
}

async function main() {
  const archivos = (await readdir(RESULTADOS_DIR))
    .filter((nombre) => nombre.endsWith('.json') && nombre !== '_resumen.json')
    .sort();

  if (archivos.length === 0) {
    console.error('No hay resultados JSON en', RESULTADOS_DIR);
    process.exit(1);
  }

  const client = new Client({ connectionString: url });
  await client.connect();
  console.log(`Destino: ${new URL(url).hostname} · ${dryRun ? 'DRY-RUN' : 'APPLY'}`);

  let lotesCreados = 0;
  let lotesSaltados = 0;
  let extraccionesCreadas = 0;
  let documentosCreados = 0;

  try {
    await client.query('begin');
    await client.query(
      "select set_config('app.rol_codigo','administrador',true), set_config('app.ver_anulados','on',true)",
    );

    for (const nombre of archivos) {
      const json = JSON.parse(await readFile(path.join(RESULTADOS_DIR, nombre), 'utf8'));
      const archivo = json.archivo ?? nombre.replace(/\.json$/i, '.pdf');
      const compromisos = Array.isArray(json.compromisos) ? json.compromisos : [];

      const existente = await client.query(
        `select id from core.compromiso_ia_lotes
          where metadatos->>'origen' = 'semilla_relatorias'
            and metadatos->>'archivo' = $1
          limit 1`,
        [archivo],
      );
      if (existente.rows[0]?.id) {
        lotesSaltados += 1;
        console.log(`= ${archivo}: ya existe lote ${existente.rows[0].id}`);
        continue;
      }

      const documento = await asegurarDocumento(client, json);
      if (documento.creado) documentosCreados += 1;

      const clase = claseDominante(compromisos);
      const meta = json.meta ?? {};
      const uso = mapearUso(meta.usage);
      const metadatos = {
        origen: 'semilla_relatorias',
        archivo,
        documento_id: documento.id,
        fecha: json.documento?.fecha_reunion ?? json.fecha_documento ?? null,
        resultados: compromisos.length,
      };

      let loteId = null;
      if (!dryRun) {
        const lote = await client.query(
          `insert into core.compromiso_ia_lotes
             (clase, instruccion, modelo, version_modelo, proveedor, estado,
              metadatos, uso, creado_por, nivel_clasificacion)
           values ($1, $2, $3, $4, $5, 'borrador', $6::jsonb, $7::jsonb,
                   null, 2)
           returning id`,
          [
            clase,
            'Lote semilla de relatorías (importación de resultados JSON)',
            meta.modelo ?? null,
            null,
            meta.provider ?? null,
            JSON.stringify(metadatos),
            JSON.stringify(uso),
          ],
        );
        loteId = lote.rows[0].id;
        await client.query(
          `insert into audit.cambios
             (tabla, registro_id, accion, usuario_id, rol_codigo, datos_despues)
           values ('core.compromiso_ia_lotes', $1, 'INSERT', null, 'administrador', $2::jsonb)`,
          [loteId, JSON.stringify({ id: loteId, ...metadatos })],
        );
      }
      lotesCreados += 1;

      const tituloDoc = json.documento?.titulo ?? archivo;
      const fechaDoc = json.documento?.fecha_reunion ?? json.fecha_documento ?? null;
      const camposNoParseados = json.campos_no_parseados ?? [];
      const advertencias = json.advertencias ?? [];

      for (let i = 0; i < compromisos.length; i += 1) {
        const compromiso = compromisos[i];
        const propuesta = {
          orden: i + 1,
          compromiso: compromisoPropuesto(compromiso),
          faltantes: compromiso.faltantes ?? [],
          camposInferidos: compromiso.campos_inferidos ?? [],
          camposNoParseados,
          advertencias,
          confianza: compromiso.confianza ?? 'media',
          origen: compromiso.origen ?? 'otro',
        };
        const entrada = {
          clase: compromiso.clase ?? clase,
          instruccion: null,
          documento: {
            documentoId: documento.id,
            titulo: tituloDoc,
            fecha: fechaDoc,
            tipo_documento: json.documento?.tipo_documento ?? null,
            lugar: json.documento?.lugar ?? null,
            organizaciones_mencionadas: json.documento?.organizaciones_mencionadas ?? [],
            autoridades_mencionadas: json.documento?.autoridades_mencionadas ?? [],
            caracteres: null,
          },
        };
        const fuentes = compromiso.cita
          ? [
              {
                texto: compromiso.cita,
                fuente: tituloDoc,
                documentoId: documento.id,
                offset: null,
              },
            ]
          : [];

        if (dryRun) {
          extraccionesCreadas += 1;
          continue;
        }

        const inserted = await client.query(
          `insert into core.compromiso_ia_extracciones
             (clase, entrada, propuesta, fuentes, modelo, version_modelo,
              estado, creado_por, nivel_clasificacion, lote_id, documento_id,
              orden, faltantes, campos_no_parseados, advertencias,
              campos_inferidos, confianza, origen, compromiso_propuesto)
           values ($1, $2::jsonb, $3::jsonb, $4::jsonb, $5, $6,
                   'borrador', null, 2, $7::uuid, $8::uuid,
                   $9, $10::jsonb, $11::jsonb, $12::jsonb,
                   $13::jsonb, $14, $15, $16::jsonb)
           returning id`,
          [
            propuesta.compromiso.clase ?? clase,
            JSON.stringify(entrada),
            JSON.stringify(propuesta),
            JSON.stringify(fuentes),
            meta.modelo ?? null,
            null,
            loteId,
            documento.id,
            i + 1,
            JSON.stringify(propuesta.faltantes),
            JSON.stringify(camposNoParseados),
            JSON.stringify(advertencias),
            JSON.stringify(propuesta.camposInferidos),
            propuesta.confianza,
            propuesta.origen,
            JSON.stringify(propuesta.compromiso),
          ],
        );
        await client.query(
          `insert into audit.cambios
             (tabla, registro_id, accion, usuario_id, rol_codigo, datos_despues)
           values ('core.compromiso_ia_extracciones', $1, 'INSERT', null, 'administrador', $2::jsonb)`,
          [inserted.rows[0].id, JSON.stringify({ id: inserted.rows[0].id, lote_id: loteId })],
        );
        extraccionesCreadas += 1;
      }

      console.log(
        `+ ${archivo}: lote ${loteId ?? '(dry-run)'} · ${compromisos.length} propuesta(s) · documento ${documento.id ?? '(dry-run)'}`,
      );
    }

    if (dryRun) {
      await client.query('rollback');
      console.log('\nDRY-RUN: no se escribió nada. Use --apply para importar.');
    } else {
      await client.query('commit');
      console.log('\nImportación aplicada.');
    }
  } catch (error) {
    try {
      await client.query('rollback');
    } catch {
      /* la conexión pudo quedar inutilizable */
    }
    console.error('ERROR:', error.message);
    process.exitCode = 1;
  } finally {
    await client.end();
  }

  console.log(
    `\nResumen: lotes creados=${lotesCreados}, saltados=${lotesSaltados}, ` +
      `propuestas=${extraccionesCreadas}, documentos nuevos=${documentosCreados}`,
  );
}

await main();
