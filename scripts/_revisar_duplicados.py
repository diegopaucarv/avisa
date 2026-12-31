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

conn = psycopg2.connect(env['NEON_OWNER_URL'])
cur = conn.cursor()

print('=== filas v2 con >1 UUID ===')
for r in v2:
    us = [p for p in parts(r.get('id')) if uuid_re.match(p)]
    if len(us) > 1:
        print('N=', r['N'], 'nombre=', r['NOMBRES'], r['APELLIDO_PATERNO'], r['APELLIDO_MATERNO'], 'ids=', r['id'])
        for u in us:
            cur.execute("select actor_uid::text, nombre_actual, codigo_legado, rol_actor_id, updated_at, created_at from core.actores where actor_uid=%s", (u,))
            print('   ', u, cur.fetchone())

print('=== Fidel / Edgar ===')
cur.execute("""
  select a.actor_uid::text, a.nombre_actual, a.naturaleza, a.codigo_legado, a.rol_actor_id,
         (o.actor_uid is not null) tiene_org
    from core.actores a
    left join core.organizaciones o on o.actor_uid=a.actor_uid
   where a.nombre_actual ilike '%periche%' or a.nombre_actual ilike '%jimenez%' or a.nombre_actual ilike '%jiménez%'
   order by a.nombre_actual
""")
for row in cur.fetchall():
    print('  ', row)

print('=== refs de los UUIDs duplicados ===')
dup = set()
for r in v2:
    us = [p for p in parts(r.get('id')) if uuid_re.match(p)]
    if len(us) > 1:
        dup.update(us[1:])
print('dups:', len(dup))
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
""", {'u': list(dup)})
print([(t, n) for t, n in cur.fetchall() if n])
conn.close()
