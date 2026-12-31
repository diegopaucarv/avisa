#!/usr/bin/env python3
"""Limpieza v2: elimina UUIDs duplicados y las organizaciones de Fidel/Edgar.

- En cada fila del v2 con varios UUIDs, conserva el que tiene Gold (ACT_G) y,
  si hay varios, el de `updated_at` más reciente. Los demás se eliminan
  reasignando sus referencias al conservado.
- Elimina las filas de `core.organizaciones` de Fidel Periche y Edgar Jiménez
  (son personas, no organizaciones).
- Actualiza `legacy_actores_2026_12_30.actor_id_map` para que los UUIDs
  eliminados apunten al actor conservado.

Uso:
  python3 scripts/_limpiar_duplicados_v2_2026_12_31.py            # dry-run
  python3 scripts/_limpiar_duplicados_v2_2026_12_31.py --apply    # aplica
"""

from __future__ import annotations

import argparse
import re

import openpyxl
import psycopg2

V2 = "/home/diego/Descargas/base_unificada_final_avisa_normalizada-v2.xlsx"
SCHEMA = "legacy_actores_2026_12_30"
UUID_RE = re.compile(
    r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$", re.I
)
ORG_ROWS_TO_DELETE = [
    "060ce2e9-a21f-4081-9d8d-de8930ac65b5",  # Fidel Periche (persona)
    "6813ea8b-7a42-4a4d-870e-8266758e91f3",  # Edgar Jiménez Caipa (persona)
]


def load_env() -> dict[str, str]:
    env: dict[str, str] = {}
    for line in open(".env"):
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            k, v = line.split("=", 1)
            env[k] = v
    return env


def split_ids(value) -> list[str]:
    if not value:
        return []
    return [p.strip() for p in re.split(r"[|;]", str(value)) if p.strip()]


def read_v2() -> list[dict]:
    wb = openpyxl.load_workbook(V2, read_only=True, data_only=True)
    ws = wb["Base Normalizada"]
    rows = list(ws.iter_rows(values_only=True))
    header = [str(h) if h is not None else "" for h in rows[0]]
    return [
        dict(zip(header, row))
        for row in rows[1:]
        if any(v not in (None, "") for v in row)
    ]


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--apply", action="store_true")
    args = parser.parse_args()

    env = load_env()
    v2 = read_v2()
    conn = psycopg2.connect(env["NEON_OWNER_URL"])
    conn.autocommit = False
    cur = conn.cursor()
    cur.execute(
        "select set_config('app.rol_codigo','administrador', true),"
        " set_config('app.ver_anulados','on', true)"
    )

    # --- 1 · Organizaciones de Fidel y Edgar --------------------------------
    cur.execute(
        "delete from core.organizaciones where actor_uid = any(%s::uuid[])",
        (ORG_ROWS_TO_DELETE,),
    )
    print(f"core.organizaciones eliminadas (Fidel/Edgar): {cur.rowcount}")

    # --- 2 · UUIDs duplicados ----------------------------------------------
    def merge_actor(dup: str, canon: str) -> None:
        cur.execute(
            "delete from core.casos_actores d where d.actor_id=%s and exists"
            " (select 1 from core.casos_actores c where c.caso_id=d.caso_id and c.actor_id=%s)",
            (dup, canon),
        )
        cur.execute(
            "update core.casos_actores set actor_id=%s where actor_id=%s",
            (canon, dup),
        )
        cur.execute(
            "delete from core.alertas_actores d where d.actor_id=%s and exists"
            " (select 1 from core.alertas_actores c where c.alerta_id=d.alerta_id and c.actor_id=%s)",
            (dup, canon),
        )
        cur.execute(
            "update core.alertas_actores set actor_id=%s where actor_id=%s",
            (canon, dup),
        )
        cur.execute(
            "delete from core.actor_membresia d where (d.persona_uid=%s or d.organizacion_uid=%s)"
            " and exists (select 1 from core.actor_membresia c"
            " where c.persona_uid = case when d.persona_uid=%s then %s else d.persona_uid end"
            " and c.organizacion_uid = case when d.organizacion_uid=%s then %s else d.organizacion_uid end"
            " and c.id <> d.id)",
            (dup, dup, dup, canon, dup, canon),
        )
        cur.execute(
            "update core.actor_membresia set"
            " persona_uid = case when persona_uid=%s then %s else persona_uid end,"
            " organizacion_uid = case when organizacion_uid=%s then %s else organizacion_uid end"
            " where persona_uid=%s or organizacion_uid=%s",
            (dup, canon, dup, canon, dup, dup),
        )
        cur.execute(
            "delete from core.actor_datos_personales d where d.actor_uid=%s and exists"
            " (select 1 from core.actor_datos_personales c where c.actor_uid=%s)",
            (dup, canon),
        )
        cur.execute(
            "update core.actor_datos_personales set actor_uid=%s where actor_uid=%s",
            (canon, dup),
        )
        cur.execute(
            "delete from core.documento_actores d where d.actor_uid=%s and exists"
            " (select 1 from core.documento_actores c where c.documento_id=d.documento_id and c.actor_uid=%s)",
            (dup, canon),
        )
        cur.execute(
            "update core.documento_actores set actor_uid=%s where actor_uid=%s",
            (canon, dup),
        )
        cur.execute(
            "delete from core.demandas_actores d where d.actor_id=%s and exists"
            " (select 1 from core.demandas_actores c where c.demanda_id=d.demanda_id and c.actor_id=%s)",
            (dup, canon),
        )
        cur.execute(
            "update core.demandas_actores set actor_id=%s where actor_id=%s",
            (canon, dup),
        )
        cur.execute(
            "delete from core.organizaciones d where d.actor_uid=%s and exists"
            " (select 1 from core.organizaciones c where c.actor_uid=%s)",
            (dup, canon),
        )
        cur.execute(
            "update core.organizaciones set actor_uid=%s where actor_uid=%s",
            (canon, dup),
        )
        cur.execute(
            "update core.organizaciones set representante_uid=%s where representante_uid=%s",
            (canon, dup),
        )
        cur.execute(
            "delete from core.actor_alias d where d.actor_uid=%s and exists"
            " (select 1 from core.actor_alias c where c.actor_uid=%s and c.alias=d.alias)",
            (dup, canon),
        )
        cur.execute(
            "update core.actor_alias set actor_uid=%s where actor_uid=%s",
            (canon, dup),
        )
        cur.execute("delete from kag.actor_name_history where actor_uid=%s", (dup,))
        cur.execute(
            "delete from core.actor_fusion where"
            " (actor_origen_id=%s and actor_destino_id=%s)"
            " or (actor_origen_id=%s and actor_destino_id=%s)"
            " or (actor_origen_id=%s and actor_destino_id=%s)",
            (dup, canon, canon, dup, dup, dup),
        )
        cur.execute(
            "update core.actor_fusion set actor_origen_id=%s where actor_origen_id=%s",
            (canon, dup),
        )
        cur.execute(
            "update core.actor_fusion set actor_destino_id=%s where actor_destino_id=%s",
            (canon, dup),
        )
        cur.execute(
            "delete from core.actor_fusion where actor_origen_id=actor_destino_id"
        )
        cur.execute(
            "update core.actores set organizacion_ancla_uid=%s where organizacion_ancla_uid=%s",
            (canon, dup),
        )
        cur.execute(
            "update core.reunion_participantes set institucion_uid=%s where institucion_uid=%s",
            (canon, dup),
        )
        cur.execute(
            "update core.reunion_participantes set actor_uid=%s where actor_uid=%s",
            (canon, dup),
        )
        cur.execute("delete from core.actores where actor_uid=%s", (dup,))

    deleted_map: dict[str, str] = {}
    for row in v2:
        uuids = [p for p in split_ids(row.get("id")) if UUID_RE.match(p)]
        if len(uuids) <= 1:
            continue
        cur.execute(
            "select actor_uid::text, codigo_legado, updated_at"
            " from core.actores where actor_uid = any(%s::uuid[])",
            (uuids,),
        )
        info = cur.fetchall()
        if not info:
            continue
        # Conservar el que tiene Gold (ACT_G); si hay varios, el más reciente.
        con_gold = [r for r in info if (r[1] or "").startswith("ACT_G")]
        candidatos = con_gold or info
        candidatos.sort(key=lambda r: (r[2] is not None, r[2]), reverse=True)
        keep = candidatos[0][0]
        for uid, _codigo, _updated in info:
            if uid == keep:
                continue
            merge_actor(uid, keep)
            deleted_map[uid] = keep
            print(f"N={row.get('N')}: elimina {uid} -> conserva {keep}")

    # --- 3 · Tabla de mapeo ------------------------------------------------
    for dup, keep in deleted_map.items():
        cur.execute(
            f"update {SCHEMA}.actor_id_map set actor_uid=%s"
            " where source_id=%s and kind='actor'",
            (keep, dup),
        )

    # --- Resumen -----------------------------------------------------------
    cur.execute("select count(*) from core.actores")
    total = cur.fetchone()[0]
    cur.execute("select count(*) from core.actores where naturaleza='persona'")
    personas = cur.fetchone()[0]
    cur.execute("select count(*) from core.actores where naturaleza='organizacion'")
    orgs = cur.fetchone()[0]
    cur.execute("select count(*) from core.organizaciones")
    org_det = cur.fetchone()[0]
    cur.execute("select count(*) from core.actor_datos_personales")
    pii = cur.fetchone()[0]
    cur.execute("select count(*) from core.actor_membresia")
    mem = cur.fetchone()[0]
    print("--- Resultado ---")
    print(f"core.actores: {total} (personas={personas}, orgs={orgs})")
    print(f"core.organizaciones: {org_det}")
    print(f"core.actor_datos_personales: {pii}")
    print(f"core.actor_membresia: {mem}")
    print(f"UUIDs eliminados: {len(deleted_map)}")

    if args.apply:
        conn.commit()
        print("COMMIT aplicado.")
    else:
        conn.rollback()
        print("ROLLBACK (dry-run). Usa --apply para aplicar.")
    conn.close()


if __name__ == "__main__":
    main()
