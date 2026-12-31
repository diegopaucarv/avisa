import fs from 'node:fs';
import pg from 'pg';
import { execFileSync } from 'node:child_process';

const env = Object.fromEntries(
  fs.readFileSync('.env', 'utf8')
    .split(/\r?\n/)
    .filter((l) => l && !l.startsWith('#') && l.includes('='))
    .map((l) => {
      const i = l.indexOf('=');
      return [l.slice(0, i), l.slice(i + 1)];
    }),
);

// Leer Excel v5 con python (openpyxl) y volcar JSON a stdout
const py = `
import openpyxl, json, re
wb = openpyxl.load_workbook('/home/diego/Descargas/base_unificada_final_avisa-v5.xlsx', read_only=True, data_only=True)
def sheet(name):
    ws = wb[name]; rows = list(ws.iter_rows(values_only=True))
    hdr = [str(h) if h is not None else '' for h in rows[0]]
    return [dict(zip(hdr, r)) for r in rows[1:] if any(v not in (None,'') for v in r)]
def ids(rows, col):
    out=set()
    for r in rows:
        v=r.get(col)
        if v:
            for p in str(v).split('|'):
                p=p.strip()
                if p: out.add(p)
    return sorted(out)
A=sheet('actores'); O=sheet('organizaciones')
print(json.dumps({'actor_ids': ids(A,'id'), 'org_ids': ids(O,'id')}))
`;
const raw = execFileSync('python3', ['-c', py], { encoding: 'utf8' });
const { actor_ids, org_ids } = JSON.parse(raw);
const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const actorUuids = actor_ids.filter((x) => uuidRe.test(x));
const actorGold = actor_ids.filter((x) => x.startsWith('ACT_G'));
const orgUuids = org_ids.filter((x) => uuidRe.test(x));
const orgOspa = org_ids.filter((x) => x.startsWith('OSPA_'));

const client = new pg.Client({
  connectionString: env.NEON_OWNER_URL,
  ssl: { rejectUnauthorized: false },
});
await client.connect();
const q = async (sql, params) => (await client.query(sql, params)).rows;

const neonActors = await q(`select actor_uid::text uid, codigo_legado, naturaleza, nombre_actual from core.actores`);
const neonOrgs = await q(`select actor_uid::text uid, razon_social from core.organizaciones`);
const neonActorUids = new Set(neonActors.map((r) => r.uid));
const neonOrgUids = new Set(neonOrgs.map((r) => r.uid));

const actorUuidSet = new Set(actorUuids);
const orgUuidSet = new Set(orgUuids);

console.log('Excel actor ids:', actor_ids.length, 'uuids:', actorUuids.length, 'ACT_G:', actorGold.length);
console.log('Excel org ids:', org_ids.length, 'uuids:', orgUuids.length, 'OSPA:', orgOspa.length);
console.log('Neon actores:', neonActors.length, 'orgs:', neonOrgs.length);
console.log('Excel actor UUIDs en Neon:', actorUuids.filter((u) => neonActorUids.has(u)).length, '/', actorUuids.length);
console.log('Excel org UUIDs en Neon:', orgUuids.filter((u) => neonOrgUids.has(u)).length, '/', orgUuids.length);

const neonPersonNotInExcel = neonActors.filter((r) => r.naturaleza === 'persona' && !actorUuidSet.has(r.uid));
const neonOrgNotInExcel = neonActors.filter((r) => r.naturaleza === 'organizacion' && !orgUuidSet.has(r.uid));
console.log('Neon personas no en Excel:', neonPersonNotInExcel.length);
console.log('Neon orgs no en Excel:', neonOrgNotInExcel.length);
console.log('Neon orgs (organizaciones) no en Excel:', neonOrgs.filter((r) => !orgUuidSet.has(r.uid)).length);

// ¿Los UUIDs del Excel de actores coinciden con personas de Neon?
const actorUuidNeonNaturaleza = await q(
  `select naturaleza, count(*)::int n from core.actores where actor_uid = any($1::uuid[]) group by 1`,
  [actorUuids],
);
console.log('Naturaleza de UUIDs actor Excel en Neon:', actorUuidNeonNaturaleza);
const orgUuidNeonNaturaleza = await q(
  `select naturaleza, count(*)::int n from core.actores where actor_uid = any($1::uuid[]) group by 1`,
  [orgUuids],
);
console.log('Naturaleza de UUIDs org Excel en Neon:', orgUuidNeonNaturaleza);

// Referencias de los actores a borrar
const borrar = [...neonPersonNotInExcel, ...neonOrgNotInExcel].map((r) => r.uid);
console.log('Total actores a borrar (no en Excel):', borrar.length);
if (borrar.length) {
  const refs = await q(
    `select 'casos_actores' t, count(*)::int n from core.casos_actores where actor_id = any($1::uuid[])
     union all select 'alertas_actores', count(*)::int from core.alertas_actores where actor_id = any($1::uuid[])
     union all select 'actor_membresia', count(*)::int from core.actor_membresia where persona_uid = any($1::uuid[]) or organizacion_uid = any($1::uuid[])
     union all select 'actor_datos_personales', count(*)::int from core.actor_datos_personales where actor_uid = any($1::uuid[])
     union all select 'documento_actores', count(*)::int from core.documento_actores where actor_uid = any($1::uuid[])
     union all select 'evento_asistencia', count(*)::int from core.evento_asistencia where actor_uid = any($1::uuid[])
     union all select 'reunion_participantes', count(*)::int from core.reunion_participantes where actor_uid = any($1::uuid[])
     union all select 'demandas_actores', count(*)::int from core.demandas_actores where actor_id = any($1::uuid[])
     union all select 'compromiso_actor_vinculo', count(*)::int from core.compromiso_actor_vinculo where actor_id = any($1::uuid[])
     union all select 'organizaciones', count(*)::int from core.organizaciones where actor_uid = any($1::uuid[]) or representante_uid = any($1::uuid[])
     union all select 'actor_alias', count(*)::int from core.actor_alias where actor_uid = any($1::uuid[])
     union all select 'kag_actor_profile', count(*)::int from kag.actor_profile where actor_uid = any($1::uuid[])
     union all select 'kag_actor_name_history', count(*)::int from kag.actor_name_history where actor_uid = any($1::uuid[])
     union all select 'territorio_lugar_actores', count(*)::int from territorio.lugar_actores where actor_uid = any($1::uuid[])
     union all select 'mesa_miembros', count(*)::int from core.mesa_miembros where actor_uid = any($1::uuid[])
     union all select 'capacitacion_participantes', count(*)::int from core.capacitacion_participantes where actor_uid = any($1::uuid[])
     union all select 'consulta_reniec', count(*)::int from core.consulta_reniec where actor_uid = any($1::uuid[])
     union all select 'caso_cronologia', count(*)::int from core.caso_cronologia where actor_uid = any($1::uuid[])
     union all select 'plan_acciones', count(*)::int from core.plan_acciones where responsable_uid = any($1::uuid[])
     union all select 'acuerdo_ospa_sni', count(*)::int from core.acuerdo_ospa_sni where ospa_actor_uid = any($1::uuid[]) or planta_actor_uid = any($1::uuid[])
     union all select 'chat_repositorio', count(*)::int from chat.repositorio where sujeto_actor_uid = any($1::uuid[])
     union all select 'consultation_actores', count(*)::int from consultation.actores where actor_id = any($1::uuid[])
     union all select 'domain_artefacto', count(*)::int from domain.artefacto where sujeto_actor_uid = any($1::uuid[])
     union all select 'impact_encuestas', count(*)::int from impact.encuestas_post_resolucion where actor_id = any($1::uuid[])
     union all select 'impact_indicadores', count(*)::int from impact.indicadores_bienestar where actor_id = any($1::uuid[])
     union all select 'mype_ejecucion', count(*)::int from mype.ejecucion_nec where mype_actor_uid = any($1::uuid[])
     union all select 'pesca_licencia', count(*)::int from pesca.licencia_cites_denp where exportador_actor_uid = any($1::uuid[])
     union all select 'proteccion_registro', count(*)::int from proteccion.registro_parametrico where actor_uid = any($1::uuid[])
     union all select 'qda_mapeo', count(*)::int from qda.mapeo_pseudonimo where actor_uid = any($1::uuid[])
     union all select 'territorio_lugares', count(*)::int from territorio.lugares where administrador_uid = any($1::uuid[])
     union all select 'actor_fusion', count(*)::int from core.actor_fusion where actor_origen_id = any($1::uuid[]) or actor_destino_id = any($1::uuid[])
     union all select 'compromiso_colaboradores', count(*)::int from core.compromiso_colaboradores where actor_uid = any($1::uuid[])
     union all select 'compromiso_devoluciones', count(*)::int from core.compromiso_devoluciones where actor_id = any($1::uuid[])
     union all select 'compromiso_percepciones', count(*)::int from core.compromiso_percepciones where actor_id = any($1::uuid[])
     union all select 'kag_entity_merge_log', count(*)::int from kag.entity_merge_log where resultante_uid = any($1::uuid[])
     union all select 'kag_entity_merge_members', count(*)::int from kag.entity_merge_members where actor_uid = any($1::uuid[])`,
    [borrar],
  );
  console.log('Referencias a actores a borrar:', refs.filter((r) => r.n > 0));
}

await client.end();
