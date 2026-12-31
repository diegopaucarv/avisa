import os, re, openpyxl, psycopg2

env = {}
for l in open('.env'):
    l = l.strip()
    if l and not l.startswith('#') and '=' in l:
        k, v = l.split('=', 1)
        env[k] = v

def sheet(path, name):
    wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
    ws = wb[name]
    rows = list(ws.iter_rows(values_only=True))
    hdr = [str(h) if h is not None else '' for h in rows[0]]
    return [dict(zip(hdr, r)) for r in rows[1:] if any(v not in (None, '') for v in r)]

v2 = sheet('/home/diego/Descargas/base_unificada_final_avisa_normalizada-v2.xlsx', 'Base Normalizada')
uuid_re = re.compile(r'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$', re.I)
def parts(v): return [p.strip() for p in re.split(r'[|;]', str(v)) if p.strip()] if v else []
keep = set()
for r in v2:
    for p in parts(r.get('id')) + parts(r.get('id_organizacion')):
        if uuid_re.match(p):
            keep.add(p)

conn = psycopg2.connect(env['NEON_OWNER_URL'])
cur = conn.cursor()
cur.execute("select actor_uid::text from core.actores")
neon = {r[0] for r in cur.fetchall()}
delete = list(neon - keep)
print('keep', len(keep), 'neon', len(neon), 'delete', len(delete))

cur.execute("""
  select 'casos_actores' t, count(*) from core.casos_actores where actor_id = any(%(u)s::uuid[])
  union all select 'alertas_actores', count(*) from core.alertas_actores where actor_id = any(%(u)s::uuid[])
  union all select 'actor_membresia', count(*) from core.actor_membresia where persona_uid = any(%(u)s::uuid[]) or organizacion_uid = any(%(u)s::uuid[])
  union all select 'actor_datos_personales', count(*) from core.actor_datos_personales where actor_uid = any(%(u)s::uuid[])
  union all select 'documento_actores', count(*) from core.documento_actores where actor_uid = any(%(u)s::uuid[])
  union all select 'demandas_actores', count(*) from core.demandas_actores where actor_id = any(%(u)s::uuid[])
  union all select 'organizaciones', count(*) from core.organizaciones where actor_uid = any(%(u)s::uuid[]) or representante_uid = any(%(u)s::uuid[])
  union all select 'actor_alias', count(*) from core.actor_alias where actor_uid = any(%(u)s::uuid[])
  union all select 'kag_actor_name_history', count(*) from kag.actor_name_history where actor_uid = any(%(u)s::uuid[])
  union all select 'actor_fusion', count(*) from core.actor_fusion where actor_origen_id = any(%(u)s::uuid[]) or actor_destino_id = any(%(u)s::uuid[])
  union all select 'reunion_participantes', count(*) from core.reunion_participantes where actor_uid = any(%(u)s::uuid[]) or institucion_uid = any(%(u)s::uuid[])
  union all select 'evento_asistencia', count(*) from core.evento_asistencia where actor_uid = any(%(u)s::uuid[])
  union all select 'compromiso_actor_vinculo', count(*) from core.compromiso_actor_vinculo where actor_id = any(%(u)s::uuid[])
  union all select 'capacitacion_participantes', count(*) from core.capacitacion_participantes where actor_uid = any(%(u)s::uuid[])
  union all select 'mesa_miembros', count(*) from core.mesa_miembros where actor_uid = any(%(u)s::uuid[])
  union all select 'consulta_reniec', count(*) from core.consulta_reniec where actor_uid = any(%(u)s::uuid[])
  union all select 'caso_cronologia', count(*) from core.caso_cronologia where actor_uid = any(%(u)s::uuid[])
  union all select 'plan_acciones', count(*) from core.plan_acciones where responsable_uid = any(%(u)s::uuid[])
  union all select 'acuerdo_ospa_sni', count(*) from core.acuerdo_ospa_sni where ospa_actor_uid = any(%(u)s::uuid[]) or planta_actor_uid = any(%(u)s::uuid[])
  union all select 'territorio_lugar_actores', count(*) from territorio.lugar_actores where actor_uid = any(%(u)s::uuid[])
  union all select 'territorio_lugares', count(*) from territorio.lugares where administrador_uid = any(%(u)s::uuid[])
  union all select 'chat_repositorio', count(*) from chat.repositorio where sujeto_actor_uid = any(%(u)s::uuid[])
  union all select 'consultation_actores', count(*) from consultation.actores where actor_id = any(%(u)s::uuid[])
  union all select 'domain_artefacto', count(*) from domain.artefacto where sujeto_actor_uid = any(%(u)s::uuid[])
  union all select 'impact_encuestas', count(*) from impact.encuestas_post_resolucion where actor_id = any(%(u)s::uuid[])
  union all select 'impact_indicadores', count(*) from impact.indicadores_bienestar where actor_id = any(%(u)s::uuid[])
  union all select 'mype_ejecucion', count(*) from mype.ejecucion_nec where mype_actor_uid = any(%(u)s::uuid[])
  union all select 'pesca_licencia', count(*) from pesca.licencia_cites_denp where exportador_actor_uid = any(%(u)s::uuid[])
  union all select 'proteccion_registro', count(*) from proteccion.registro_parametrico where actor_uid = any(%(u)s::uuid[])
  union all select 'qda_mapeo', count(*) from qda.mapeo_pseudonimo where actor_uid = any(%(u)s::uuid[])
  union all select 'kag_entity_merge_log', count(*) from kag.entity_merge_log where resultante_uid = any(%(u)s::uuid[])
  union all select 'kag_entity_merge_members', count(*) from kag.entity_merge_members where actor_uid = any(%(u)s::uuid[])
  union all select 'compromiso_colaboradores', count(*) from core.compromiso_colaboradores where actor_uid = any(%(u)s::uuid[])
  union all select 'compromiso_devoluciones', count(*) from core.compromiso_devoluciones where actor_id = any(%(u)s::uuid[])
  union all select 'compromiso_percepciones', count(*) from core.compromiso_percepciones where actor_id = any(%(u)s::uuid[])
""", {'u': delete})
print([(t, n) for t, n in cur.fetchall() if n])
conn.close()
