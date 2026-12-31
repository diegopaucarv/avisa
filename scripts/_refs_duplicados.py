import os, re, openpyxl, psycopg2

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
A = sheet('actores'); O = sheet('organizaciones')
uuid_re = re.compile(r'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$', re.I)
def parts(v): return [p.strip() for p in re.split(r'[|;]', str(v)) if p.strip()] if v else []
dup = set()
for rows in (A, O):
    for r in rows:
        us = [p for p in parts(r['id']) if uuid_re.match(p)]
        dup.update(us[1:])
print('dups', len(dup))

conn = psycopg2.connect(env['NEON_OWNER_URL'])
cur = conn.cursor()
cur.execute("""
  select conrelid::regclass::text as tabla, conname, pg_get_constraintdef(oid) as def
    from pg_constraint
   where contype='f' and confrelid='core.actores'::regclass
   order by 1
""")
fks = cur.fetchall()
for tabla, conname, definition in fks:
    m = re.search(r'FOREIGN KEY \(([^)]+)\)', definition)
    cols = [c.strip() for c in m.group(1).split(',')] if m else []
    for col in cols:
        try:
            cur.execute(f'select count(*) from {tabla} where {col} = any(%s::uuid[])', (list(dup),))
            n = cur.fetchone()[0]
            if n:
                print(f'{tabla}.{col}: {n}  ({definition})')
        except Exception as e:
            conn.rollback()
            print('ERR', tabla, col, e)
conn.close()
