// Diagnóstico dirigido (solo lectura).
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
    let valor = limpio.slice(i + 1).trim();
    if (
      (valor.startsWith('"') && valor.endsWith('"')) ||
      (valor.startsWith("'") && valor.endsWith("'"))
    ) {
      valor = valor.slice(1, -1);
    }
    env[limpio.slice(0, i).trim()] = valor;
  }
  return env;
}

const env = leerEnv();
const url = env.NEON_OWNER_URL || env.DATABASE_URL;
const pool = new pg.Pool({
  connectionString: url,
  ssl: /sslmode=/.test(url) ? undefined : { rejectUnauthorized: false },
  max: 3,
});
const q = async (sql, params) => (await pool.query(sql, params)).rows;

const salida = {};

salida.casos = await q(
  `select c.codigo_caso, c.nombre_caso, c.fecha_inicio, c.created_at::date as creado,
          c.anulado_en::date as anulado, c.origen_dato, c.codigo_legado,
          c.fuente_original,
          (select count(*) from core.alertas_tempranas a where a.caso_id = c.id) as alertas,
          (select count(*) from core.demandas d where d.caso_id = c.id) as demandas,
          (select count(*) from core.documentos d where d.caso_id = c.id) as documentos
     from core.casos c
    where c.codigo_caso in ('CS-2022-0001','CS-2025-0001')
    order by c.codigo_caso`,
);

salida.todosLosCasos = await q(
  `select codigo_caso, nombre_caso, fecha_inicio, sub.alertas
     from core.casos c
     left join lateral (
       select count(*) as alertas from core.alertas_tempranas a where a.caso_id = c.id
     ) sub on true
    order by codigo_caso`,
);

salida.alertasDelCaso = await q(
  `select c.codigo_caso, a.codigo_alerta, a.titulo, a.fecha_reporte,
          a.codigo_legado, a.created_at::date as creado,
          left(coalesce(a.situacion_actual,''), 90) as situacion,
          (a.hechos_recientes ilike '%CS-2022-0001%' or a.situacion_actual ilike '%CS-2022-0001%'
           or coalesce(a.descripcion_riesgo,'') ilike '%CS-2022-0001%') as cita_2022,
          (a.hechos_recientes ilike '%CS-2025-0001%' or a.situacion_actual ilike '%CS-2025-0001%'
           or coalesce(a.descripcion_riesgo,'') ilike '%CS-2025-0001%') as cita_2025
     from core.alertas_tempranas a
     join core.casos c on c.id = a.caso_id
    where c.codigo_caso in ('CS-2022-0001','CS-2025-0001')
    order by c.codigo_caso, a.fecha_reporte, a.codigo_alerta`,
);

salida.duplicadosAlertaMismoTitulo = await q(
  `select lower(btrim(coalesce(a.titulo,''))) as titulo,
          count(*) as n,
          array_agg(distinct c.codigo_caso) as casos,
          array_agg(a.codigo_alerta order by a.codigo_alerta) as codigos
     from core.alertas_tempranas a
     left join core.casos c on c.id = a.caso_id
    where a.anulado_en is null
      and coalesce(btrim(a.titulo),'') <> ''
    group by 1
   having count(*) > 1
    order by n desc, 1
    limit 40`,
);

salida.duplicadosAlertaTituloFecha = await q(
  `select c.codigo_caso, lower(btrim(a.titulo)) as titulo, a.fecha_reporte,
          count(*) as n, array_agg(a.codigo_alerta order by a.codigo_alerta) as codigos
     from core.alertas_tempranas a
     left join core.casos c on c.id = a.caso_id
    where a.anulado_en is null
      and coalesce(btrim(a.titulo),'') <> ''
      and a.caso_id is not null
    group by 1,2,3
   having count(*) > 1
    order by n desc
    limit 40`,
);

salida.demandasDelCaso = await q(
  `select c.codigo_caso, left(coalesce(d.descripcion_demanda,''), 100) as demanda,
          d.fecha_registro, d.codigo_legado, d.origen_dato
     from core.demandas d
     join core.casos c on c.id = d.caso_id
    where c.codigo_caso in ('CS-2022-0001','CS-2025-0001')
    order by c.codigo_caso, d.fecha_registro`,
);

salida.documentosDelCaso = await q(
  `select c.codigo_caso, d.codigo, left(d.titulo, 80) as titulo, d.fecha,
          d.estado, d.codigo_legado, d.url_pdf is not null as tiene_pdf
     from core.documentos d
     join core.casos c on c.id = d.caso_id
    where c.codigo_caso in ('CS-2022-0001','CS-2025-0001')
    order by c.codigo_caso, d.fecha`,
);

salida.documentosSinCaso = await q(
  `select count(*)::int as total from core.documentos where caso_id is null and anulado_en is null`,
);

salida.duplicadosActor = await q(
  `select lower(btrim(nombre_actual)) as nombre, count(*) as n,
          array_agg(actor_uid::text order by created_at) as uids,
          array_agg(distinct coalesce(codigo_legado,'—')) as codigos
     from core.actores
    where activo
    group by 1
   having count(*) > 1
    order by n desc, 1
    limit 60`,
);

salida.duplicadosOrganizacion = await q(
  `select lower(btrim(coalesce(o.razon_social, a.nombre_actual))) as nombre,
          count(*) as n,
          array_agg(a.actor_uid::text) as uids
     from core.organizaciones o
     join core.actores a on a.actor_uid = o.actor_uid
    where a.activo
    group by 1
   having count(*) > 1
    order by n desc
    limit 60`,
);

salida.duplicadosDocumento = await q(
  `select coalesce(d.hash_sha256, '') as hash,
          lower(btrim(coalesce(d.titulo,''))) as titulo, count(*) as n,
          array_agg(d.codigo order by d.codigo) as codigos
     from core.documentos d
    where d.anulado_en is null
    group by 1,2
   having count(*) > 1
    order by n desc
    limit 60`,
);

salida.clavesHuerfanas = await q(
  `select clave, aplicada_en from core.migracion_log
    where clave like '71%' or clave like '72%' or clave like '66%'
    order by clave`,
);

salida.hechosTabla = await q(
  `select to_regclass('core.alerta_hechos') is not null as existe`,
);

console.log(JSON.stringify(salida, null, 1));
await pool.end();
