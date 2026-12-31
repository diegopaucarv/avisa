import os, re, openpyxl, psycopg2, collections, unicodedata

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
v2_uuids = {p for r in v2 for p in parts(r.get('id')) if uuid_re.match(p)}

conn = psycopg2.connect(env['NEON_OWNER_URL'])
cur = conn.cursor()
cur.execute("""
  select a.actor_uid::text, a.nombre_actual, d.dni_hmac
    from core.actores a
    left join core.actor_datos_personales d on d.actor_uid = a.actor_uid
   where a.naturaleza = 'persona'
""")
rows = cur.fetchall()
conn.close()

def norm(s):
    if s is None: return ''
    s = unicodedata.normalize('NFKD', str(s))
    s = ''.join(c for c in s if not unicodedata.combining(c))
    return re.sub(r'\s+', ' ', s).strip().lower()

by_dni = collections.Counter(r[2] for r in rows if r[2] is not None)
by_name = collections.Counter(norm(r[1]) for r in rows if norm(r[1]))
print('Neon personas:', len(rows))
print('DNI con >2:', [(k.hex()[:12], v) for k, v in by_dni.items() if v > 2])
print('Nombre con >2:', [(k, v) for k, v in by_name.items() if v > 2][:20], 'total', sum(1 for v in by_name.values() if v > 2))
# entre los 106 uuid del v2
v2rows = [r for r in rows if r[0] in v2_uuids]
print('v2 personas en Neon:', len(v2rows))
by_dni2 = collections.Counter(r[2] for r in v2rows if r[2] is not None)
by_name2 = collections.Counter(norm(r[1]) for r in v2rows if norm(r[1]))
print('v2 DNI con >2:', [(k.hex()[:12], v) for k, v in by_dni2.items() if v > 2])
print('v2 Nombre con >2:', [(k, v) for k, v in by_name2.items() if v > 2])
# actores con >2 por DNI o nombre (union)
dup_uids = set()
for r in rows:
    if r[2] is not None and by_dni[r[2]] > 2:
        dup_uids.add(r[0])
    if norm(r[1]) and by_name[norm(r[1])] > 2:
        dup_uids.add(r[0])
print('actores Neon con >2 (dni o nombre):', len(dup_uids))
print('de esos, en v2:', len(dup_uids & v2_uuids))
