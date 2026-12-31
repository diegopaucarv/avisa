import os, re, collections, openpyxl, psycopg2

env = {}
for l in open('.env'):
    l = l.strip()
    if l and not l.startswith('#') and '=' in l:
        k, v = l.split('=', 1)
        env[k] = v

wb = openpyxl.load_workbook('/home/diego/Descargas/base_unificada_final_avisa-v5.xlsx', read_only=True, data_only=True)
def sheet(name):
    ws = wb[name]
    rows = list(ws.iter_rows(values_only=True))
    hdr = [str(h) if h is not None else '' for h in rows[0]]
    return [dict(zip(hdr, r)) for r in rows[1:] if any(v not in (None, '') for v in r)]

A = sheet('actores')
O = sheet('organizaciones')
uuid_re = re.compile(r'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$', re.I)
def parts(v):
    return [p.strip() for p in re.split(r'[|;]', str(v)) if p.strip()] if v else []

# canonical = first uuid; duplicates = rest
dup_actor = set()
canon_actor = set()
for r in A:
    us = [p for p in parts(r['id']) if uuid_re.match(p)]
    if us:
        canon_actor.add(us[0])
        dup_actor.update(us[1:])
dup_org = set()
canon_org = set()
for r in O:
    us = [p for p in parts(r['id']) if uuid_re.match(p)]
    if us:
        canon_org.add(us[0])
        dup_org.update(us[1:])

print('canon actor', len(canon_actor), 'dup actor', len(dup_actor))
print('canon org', len(canon_org), 'dup org', len(dup_org))

conn = psycopg2.connect(env['NEON_OWNER_URL'])
cur = conn.cursor()

def refs(uids):
    if not uids:
        return []
    cur.execute("""
      select 'casos_actores' t, count(*) from core.casos_actores where actor_id = any(%(u)s::uuid[])
      union all select 'alertas_actores', count(*) from core.alertas_actores where actor_id = any(%(u)s::uuid[])
      union all select 'actor_membresia', count(*) from core.actor_membresia where persona_uid = any(%(u)s::uuid[]) or organizacion_uid = any(%(u)s::uuid[])
      union all select 'actor_datos_personales', count(*) from core.actor_datos_personales where actor_uid = any(%(u)s::uuid[])
      union all select 'documento_actores', count(*) from core.documento_actores where actor_uid = any(%(u)s::uuid[])
      union all select 'evento_asistencia', count(*) from core.evento_asistencia where actor_uid = any(%(u)s::uuid[])
      union all select 'reunion_participantes', count(*) from core.reunion_participantes where actor_uid = any(%(u)s::uuid[])
      union all select 'demandas_actores', count(*) from core.demandas_actores where actor_id = any(%(u)s::uuid[])
      union all select 'compromiso_actor_vinculo', count(*) from core.compromiso_actor_vinculo where actor_id = any(%(u)s::uuid[])
      union all select 'organizaciones', count(*) from core.organizaciones where actor_uid = any(%(u)s::uuid[]) or representante_uid = any(%(u)s::uuid[])
      union all select 'actor_alias', count(*) from core.actor_alias where actor_uid = any(%(u)s::uuid[])
      union all select 'kag_actor_profile', count(*) from kag.actor_profile where actor_uid = any(%(u)s::uuid[])
      union all select 'kag_actor_name_history', count(*) from kag.actor_name_history where actor_uid = any(%(u)s::uuid[])
      union all select 'territorio_lugar_actores', count(*) from territorio.lugar_actores where actor_uid = any(%(u)s::uuid[])
      union all select 'mesa_miembros', count(*) from core.mesa_miembros where actor_uid = any(%(u)s::uuid[])
      union all select 'capacitacion_participantes', count(*) from core.capacitacion_participantes where actor_uid = any(%(u)s::uuid[])
      union all select 'consulta_reniec', count(*) from core.consulta_reniec where actor_uid = any(%(u)s::uuid[])
      union all select 'caso_cronologia', count(*) from core.caso_cronologia where actor_uid = any(%(u)s::uuid[])
      union all select 'plan_acciones', count(*) from core.plan_acciones where responsable_uid = any(%(u)s::uuid[])
      union all select 'acuerdo_ospa_sni', count(*) from core.acuerdo_ospa_sni where ospa_actor_uid = any(%(u)s::uuid[]) or planta_actor_uid = any(%(u)s::uuid[])
      union all select 'chat_repositorio', count(*) from chat.repositorio where sujeto_actor_uid = any(%(u)s::uuid[])
      union all select 'consultation_actores', count(*) from consultation.actores where actor_id = any(%(u)s::uuid[])
      union all select 'domain_artefacto', count(*) from domain.artefacto where sujeto_actor_uid = any(%(u)s::uuid[])
      union all select 'impact_encuestas', count(*) from impact.encuestas_post_resolucion where actor_id = any(%(u)s::uuid[])
      union all select 'impact_indicadores', count(*) from impact.indicadores_bienestar where actor_id = any(%(u)s::uuid[])
      union all select 'mype_ejecucion', count(*) from mype.ejecucion_nec where mype_actor_uid = any(%(u)s::uuid[])
      union all select 'pesca_licencia', count(*) from pesca.licencia_cites_denp where exportador_actor_uid = any(%(u)s::uuid[])
      union all select 'proteccion_registro', count(*) from proteccion.registro_parametrico where actor_uid = any(%(u)s::uuid[])
      union all select 'qda_mapeo', count(*) from qda.mapeo_pseudonimo where actor_uid = any(%(u)s::uuid[])
      union all select 'territorio_lugares', count(*) from territorio.lugares where administrador_uid = any(%(u)s::uuid[])
      union all select 'actor_fusion', count(*) from core.actor_fusion where actor_origen_id = any(%(u)s::uuid[]) or actor_destino_id = any(%(u)s::uuid[])
      union all select 'compromiso_colaboradores', count(*) from core.compromiso_colaboradores where actor_uid = any(%(u)s::uuid[])
      union all select 'compromiso_devoluciones', count(*) from core.compromiso_devoluciones where actor_id = any(%(u)s::uuid[])
      union all select 'compromiso_percepciones', count(*) from core.compromiso_percepciones where actor_id = any(%(u)s::uuid[])
      union all select 'kag_entity_merge_log', count(*) from kag.entity_merge_log where resultante_uid = any(%(u)s::uuid[])
      union all select 'kag_entity_merge_members', count(*) from kag.entity_merge_members where actor_uid = any(%(u)s::uuid[])
    """, {'u': list(uids)})
    return [(t, n) for t, n in cur.fetchall() if n]

print('refs dup actor:', refs(dup_actor))
print('refs dup org:', refs(dup_org))

# 9 uuid refs not in O sheet
O_ids = set(p for r in O for p in parts(r['id']))
ref_u = set()
for r in A:
    for p in parts(r['id_organizacion']):
        if uuid_re.match(p) and p not in O_ids:
            ref_u.add(p)
cur.execute("select actor_uid::text, naturaleza, nombre_actual from core.actores where actor_uid = any(%s::uuid[])", [list(ref_u)])
print('9 uuid refs en Neon:', cur.fetchall())

# 8 org uuid in actores but not in organizaciones
cur.execute("""
  select a.actor_uid::text, a.nombre_actual
    from core.actores a
    left join core.organizaciones o on o.actor_uid = a.actor_uid
   where a.actor_uid = any(%s::uuid[]) and o.actor_uid is null
""", [list(canon_org)])
print('org uuid sin fila organizaciones:', cur.fetchall())

# 242 OSPA refs not in O sheet: sample names from actores
O_ids_all = set(p for r in O for p in parts(r['id']))
ref_ospa = set()
ospa_names = {}
for r in A:
    for p in parts(r['id_organizacion']):
        if p.startswith('OSPA_') and p not in O_ids_all:
            ref_ospa.add(p)
            if p not in ospa_names:
                ospa_names[p] = (r.get('organizacion_institucion'), r.get('region'))
print('OSPA refs no en O sheet:', len(ref_ospa))
print('muestra:', list(ospa_names.items())[:10])

conn.close()
