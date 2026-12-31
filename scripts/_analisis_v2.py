import os, re, openpyxl, psycopg2, collections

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
v5o = sheet('/home/diego/Descargas/base_unificada_final_avisa-v5.xlsx', 'organizaciones')
v5h4 = sheet('/home/diego/Descargas/base_unificada_final_avisa-v5.xlsx', 'Hoja4')
uuid_re = re.compile(r'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$', re.I)
def parts(v): return [p.strip() for p in re.split(r'[|;]', str(v)) if p.strip()] if v else []

# duplicate actor UUIDs (extra UUIDs in same row)
dup_actor = set()
for r in v2:
    us = [p for p in parts(r.get('id')) if uuid_re.match(p)]
    if len(us) > 1:
        dup_actor.update(us[1:])
print('dup actor UUIDs:', len(dup_actor), sorted(dup_actor))

# rows with multiple org UUIDs and OSPAs
multi_both = []
for r in v2:
    ps = parts(r.get('id_organizacion'))
    us = [p for p in ps if uuid_re.match(p)]
    os = [p for p in ps if p.startswith('OSPA_')]
    if len(us) > 1 and os:
        multi_both.append((r['N'], us, os))
print('rows con >1 org UUID y OSPA:', len(multi_both))
for x in multi_both[:10]: print('  ', x)

# OSPA -> v5 org data
v5_by_id = {}
for r in v5o:
    for p in parts(r.get('id')):
        v5_by_id[p] = r
for r in v5h4:
    for p in parts(r.get('id')):
        v5_by_id.setdefault(p, r)
ospas = sorted({p for r in v2 for p in parts(r.get('id_organizacion')) if p.startswith('OSPA_')})
print('OSPA total', len(ospas))
for o in ospas[:5]:
    r = v5_by_id.get(o, {})
    print(' ', o, '->', r.get('nombre'), '|', r.get('abreviatura'), '|', r.get('region'), '|', r.get('representante'))

# Neon org names for UUIDs
conn = psycopg2.connect(env['NEON_OWNER_URL'])
cur = conn.cursor()
cur.execute("select actor_uid::text, nombre_actual from core.actores where naturaleza='organizacion'")
neon_org = dict(cur.fetchall())
# check duplicate actor refs
if dup_actor:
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
    """, {'u': list(dup_actor)})
    print('refs dup actor:', [(t, n) for t, n in cur.fetchall() if n])
conn.close()
