// Diagnóstico de solo lectura. Se ejecuta con `node scripts/_tmp/diagnostico.mjs`.
// No escribe nada en la base.
import fs from "node:fs";
import path from "node:path";
import pg from "pg";

function leerEnv() {
  const texto = fs.readFileSync(path.join(process.cwd(), ".env"), "utf8");
  const env = {};
  for (const linea of texto.split(/\r?\n/)) {
    const limpio = linea.trim();
    if (!limpio || limpio.startsWith("#")) continue;
    const i = limpio.indexOf("=");
    if (i < 0) continue;
    const clave = limpio.slice(0, i).trim();
    let valor = limpio.slice(i + 1).trim();
    if (
      (valor.startsWith('"') && valor.endsWith('"')) ||
      (valor.startsWith("'") && valor.endsWith("'"))
    ) {
      valor = valor.slice(1, -1);
    }
    env[clave] = valor;
  }
  return env;
}

const env = leerEnv();
const url = env.NEON_OWNER_URL || env.DATABASE_URL;
if (!url) {
  console.error("Falta NEON_OWNER_URL / DATABASE_URL en .env");
  process.exit(1);
}

const pool = new pg.Pool({
  connectionString: url,
  ssl: /sslmode=/.test(url) ? undefined : { rejectUnauthorized: false },
  max: 3,
});

const TABLAS = [
  "casos",
  "alertas_tempranas",
  "demandas",
  "documentos",
  "actores",
  "organizaciones",
  "migracion_log",
];

const { rows: columnas } = await pool.query(
  `select table_name, column_name, data_type
     from information_schema.columns
    where table_schema = 'core'
      and table_name = any($1::text[])
    order by table_name, ordinal_position`,
  [TABLAS],
);

const salida = { tablas: {}, migracionLog: null };
for (const fila of columnas) {
  salida.tablas[fila.table_name] ??= [];
  salida.tablas[fila.table_name].push(`${fila.column_name}:${fila.data_type}`);
}

try {
  const { rows } = await pool.query(
    "select * from core.migracion_log order by 1 desc limit 12",
  );
  salida.migracionLog = rows;
} catch (error) {
  salida.migracionLog = { error: String(error.message) };
}

console.log(JSON.stringify(salida, null, 1));
await pool.end();
