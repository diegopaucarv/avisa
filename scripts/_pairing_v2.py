import os, re, openpyxl, psycopg2, unicodedata, difflib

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

def norm(s):
    if s is None: return ''
    s = unicodedata.normalize('NFKD', str(s))
    s = ''.join(c for c in s if not unicodedata.combining(c))
    return re.sub(r'\s+', ' ', s).strip().lower()

def sim(a, b):
    a, b = norm(a), norm(b)
    if not a or not b: return 0.0
    if a == b: return 1.0
    ta, tb = set(a.split()), set(b.split())
    jac = len(ta & tb) / max(1, len(ta | tb))
    seq = difflib.SequenceMatcher(None, a, b).ratio()
    return max(jac, seq)

v2 = sheet('/home/diego/Descargas/base_unificada_final_avisa_normalizada-v2.xlsx', 'Base Normalizada')
v5o = sheet('/home/diego/Descargas/base_unificada_final_avisa-v5.xlsx', 'organizaciones')
v5h4 = sheet('/home/diego/Descargas/base_unificada_final_avisa-v5.xlsx', 'Hoja4')
uuid_re = re.compile(r'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$', re.I)
def parts(v): return [p.strip() for p in re.split(r'[|;]', str(v)) if p.strip()] if v else []

v5_by_id = {}
for r in v5o:
    for p in parts(r.get('id')): v5_by_id[p] = r
for r in v5h4:
    for p in parts(r.get('id')): v5_by_id.setdefault(p, r)

conn = psycopg2.connect(env['NEON_OWNER_URL'])
cur = conn.cursor()
cur.execute("select actor_uid::text, nombre_actual from core.actores where naturaleza='organizacion'")
neon_org = dict(cur.fetchall())
conn.close()

ospa_to_uuid = {}
unmatched = []
for r in v2:
    ps = parts(r.get('id_organizacion'))
    us = [p for p in ps if uuid_re.match(p)]
    os = [p for p in ps if p.startswith('OSPA_')]
    if not us or not os:
        continue
    # greedy matching by similarity
    pairs = []
    for o in os:
        oname = (v5_by_id.get(o) or {}).get('nombre') or ''
        for u in us:
            uname = neon_org.get(u, '')
            pairs.append((sim(oname, uname), o, u, oname, uname))
    pairs.sort(reverse=True)
    used_o, used_u = set(), set()
    for score, o, u, oname, uname in pairs:
        if o in used_o or u in used_u:
            continue
        if score < 0.35:
            continue
        used_o.add(o); used_u.add(u)
        ospa_to_uuid.setdefault(o, u)
    for o in os:
        if o not in used_o and o not in ospa_to_uuid:
            unmatched.append((r['N'], o, (v5_by_id.get(o) or {}).get('nombre'), us, [neon_org.get(u) for u in us]))

print('OSPA paired:', len(ospa_to_uuid))
print('OSPA unmatched:', len(unmatched))
for x in unmatched[:30]:
    print('  ', x)
