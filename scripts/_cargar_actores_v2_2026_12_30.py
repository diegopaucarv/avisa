#!/usr/bin/env python3
"""Carga la base unificada de actores v2 (126 filas) en Neon.

El v2 es el estándar. El v5 solo se usa para crear las organizaciones OSPA_
que referencia el v2.

- Guarda la base actual de actores como versión legacy.
- Borra los actores/organizaciones de Neon que no hacen match con los UUID del v2.
- Fusiona los UUID duplicados de una misma fila del v2.
- Crea los actores solo-ACT_G y sin id.
- Crea las organizaciones OSPA_ sin UUID usando los datos del v5.
- Actualiza actores/organizaciones/membresías y PII (cifrada, nivel 2).
- Crea la tabla de mapeo de IDs.

Uso:
  python3 scripts/_cargar_actores_v2_2026_12_30.py            # dry-run (rollback)
  python3 scripts/_cargar_actores_v2_2026_12_30.py --apply    # aplica y hace commit
"""

from __future__ import annotations

import argparse
import difflib
import re
import unicodedata
import uuid
from datetime import datetime

import openpyxl
import psycopg2
from psycopg2.extras import execute_values

V2 = "/home/diego/Descargas/base_unificada_final_avisa_normalizada-v2.xlsx"
V5 = "/home/diego/Descargas/base_unificada_final_avisa-v5.xlsx"
SCHEMA = "legacy_actores_2026_12_30"
MIGRATION_KEY = "actores_v2_2026_12_30"
DUPLICATE_DNI_TO_CLEAR = {"30863471"}

UUID_RE = re.compile(
    r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$", re.I
)
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def load_env() -> dict[str, str]:
    env: dict[str, str] = {}
    for line in open(".env"):
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            k, v = line.split("=", 1)
            env[k] = v
    return env


def norm(value) -> str:
    if value is None:
        return ""
    text = unicodedata.normalize("NFKD", str(value))
    text = "".join(c for c in text if not unicodedata.combining(c))
    return re.sub(r"\s+", " ", text).strip().lower()


def sim(a, b) -> float:
    a, b = norm(a), norm(b)
    if not a or not b:
        return 0.0
    if a == b:
        return 1.0
    ta, tb = set(a.split()), set(b.split())
    jac = len(ta & tb) / max(1, len(ta | tb))
    seq = difflib.SequenceMatcher(None, a, b).ratio()
    return max(jac, seq)


def split_ids(value) -> list[str]:
    if not value:
        return []
    return [p.strip() for p in re.split(r"[|;]", str(value)) if p.strip()]


def is_uuid(value: str) -> bool:
    return bool(UUID_RE.match(value))


def is_gold(value: str) -> bool:
    return value.startswith("ACT_G")


def is_ospa(value: str) -> bool:
    return value.startswith("OSPA_")


def clean_dni(value) -> str | None:
    if value is None:
        return None
    digits = re.sub(r"\D", "", str(value))
    return digits if len(digits) == 8 else None


def clean_email(value) -> str | None:
    if not value:
        return None
    parts = [p.strip() for p in re.split(r"\s*/\s*|;|,", str(value)) if p.strip()]
    for part in parts:
        if EMAIL_RE.fullmatch(part):
            return part.lower()
    return None


def clean_phone(value) -> tuple[str | None, str | None]:
    if not value:
        return None, None
    raw = str(value).strip()
    parts = [p.strip() for p in re.split(r"\s*/\s*", raw) if p.strip()]
    first = parts[0] if parts else raw
    digits = re.sub(r"\D", "", first)
    if len(digits) == 11 and digits.startswith("51"):
        digits = digits[2:]
    if len(digits) == 9:
        return first, "+51" + digits
    return first, None


def first_region(value) -> str | None:
    if not value:
        return None
    return str(value).split(",")[0].strip() or None


def trim(value, limit: int | None = None) -> str | None:
    if value is None:
        return None
    text = str(value).strip()
    if not text:
        return None
    return text[:limit] if limit else text


def read_sheet(wb, name: str) -> list[dict]:
    ws = wb[name]
    rows = list(ws.iter_rows(values_only=True))
    header = [str(h) if h is not None else "" for h in rows[0]]
    return [
        dict(zip(header, row))
        for row in rows[1:]
        if any(v not in (None, "") for v in row)
    ]


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--apply", action="store_true", help="Hace commit (si no, rollback)")
    args = parser.parse_args()

    env = load_env()
    wb2 = openpyxl.load_workbook(V2, read_only=True, data_only=True)
    v2 = read_sheet(wb2, "Base Normalizada")
    wb5 = openpyxl.load_workbook(V5, read_only=True, data_only=True)
    v5_orgs = read_sheet(wb5, "organizaciones")
    v5_h4 = read_sheet(wb5, "Hoja4")

    v5_by_id: dict[str, dict] = {}
    for row in v5_orgs:
        for ident in split_ids(row.get("id")):
            v5_by_id[ident] = row
    for row in v5_h4:
        for ident in split_ids(row.get("id")):
            v5_by_id.setdefault(ident, row)

    # --- Conexión -----------------------------------------------------------
    conn = psycopg2.connect(env["NEON_OWNER_URL"])
    conn.autocommit = False
    cur = conn.cursor()
    cur.execute(
        "select set_config('app.rol_codigo','administrador', true),"
        " set_config('app.ver_anulados','on', true),"
        " set_config('app.crypto_key', %s, true)",
        (env["APP_CRYPTO_KEY"],),
    )

    cur.execute("select id, nombre from core.regiones")
    region_map = {norm(nombre): ident for ident, nombre in cur.fetchall()}
    # Lima Metropolitana / Lima Provincias -> Lima
    region_map["lima metropolitana"] = region_map.get("lima")
    region_map["lima provincias"] = region_map.get("lima")

    cur.execute(
        "select actor_uid::text, codigo_legado, tipo_actor_id, abreviatura,"
        " nombre_actual, naturaleza, region_id from core.actores"
    )
    existing_actors = {
        row[0]: {
            "codigo_legado": row[1],
            "tipo_actor_id": row[2],
            "abreviatura": row[3],
            "nombre_actual": row[4],
            "naturaleza": row[5],
            "region_id": row[6],
        }
        for row in cur.fetchall()
    }
    cur.execute(
        "select actor_uid::text, ruc, razon_social, representante_uid::text,"
        " abreviatura, perfil, region_id from core.organizaciones"
    )
    existing_orgs = {
        row[0]: {
            "ruc": row[1],
            "razon_social": row[2],
            "representante_uid": row[3],
            "abreviatura": row[4],
            "perfil": row[5],
            "region_id": row[6],
        }
        for row in cur.fetchall()
    }
    existing_rucs = {v["ruc"] for v in existing_orgs.values() if v["ruc"]}

    # --- Actores v2 ---------------------------------------------------------
    actor_records: list[dict] = []
    actor_id_map: list[tuple[str, str, str, bool]] = []
    actor_name_to_uid: dict[str, str] = {}
    keep_uuids: set[str] = set()

    for row in v2:
        ids = split_ids(row.get("id"))
        uuids = [p for p in ids if is_uuid(p)]
        golds = [p for p in ids if is_gold(p)]
        canonical = uuids[0] if uuids else str(uuid.uuid4())
        for ident in ids:
            if is_uuid(ident):
                keep_uuids.add(ident)
                # No se fusionan UUIDs: cada UUID se mapea a sí mismo.
                actor_id_map.append((ident, ident, "actor", ident == canonical))
            else:
                actor_id_map.append((ident, canonical, "actor", False))

        estrategico = trim(row.get("ESTRATEGICO?")) or "Sin dato"
        if norm(estrategico) in ("si", "sí"):
            estrategico = "Sí"
        elif norm(estrategico) == "no":
            estrategico = "No"
        else:
            estrategico = "Sin dato"

        nombre = " ".join(
            p
            for p in [
                trim(row.get("NOMBRES")),
                trim(row.get("APELLIDO_PATERNO")),
                trim(row.get("APELLIDO_MATERNO")),
            ]
            if p
        )
        dni = clean_dni(row.get("DNI"))
        if dni in DUPLICATE_DNI_TO_CLEAR:
            dni = None
        email = clean_email(row.get("CORREO"))
        phone_raw, phone_norm = clean_phone(row.get("TELEFONO"))
        notas = trim(row.get("NOTAS"), 5000)
        if notas and norm(notas) == "ok":
            notas = None
        org_ids = split_ids(row.get("id_organizacion"))
        for ident in org_ids:
            if is_uuid(ident):
                keep_uuids.add(ident)

        rec = {
            "canonical": canonical,
            "ids": ids,
            "gold": golds[0] if golds else None,
            "nombre": nombre or None,
            "estrategico": estrategico,
            "dni": dni,
            "email": email,
            "phone_raw": phone_raw,
            "phone_norm": phone_norm,
            "cargo": trim(row.get("CARGO"), 150),
            "notas": notas,
            "region": first_region(row.get("REGION")),
            "org_ids": org_ids,
            "organizacion_texto": trim(row.get("ORGANIZACION")),
        }
        actor_records.append(rec)
        if nombre:
            actor_name_to_uid.setdefault(norm(nombre), canonical)

    # --- Organizaciones: emparejar OSPA con UUID ----------------------------
    all_ospa = sorted(
        {p for rec in actor_records for p in rec["org_ids"] if is_ospa(p)}
    )
    all_org_uuids = sorted(
        {p for rec in actor_records for p in rec["org_ids"] if is_uuid(p)}
    )
    ospa_to_uuid: dict[str, str] = {}
    for rec in actor_records:
        us = [p for p in rec["org_ids"] if is_uuid(p)]
        os = [p for p in rec["org_ids"] if is_ospa(p)]
        if not us or not os:
            continue
        pairs = []
        for o in os:
            oname = (v5_by_id.get(o) or {}).get("nombre") or ""
            for u in us:
                uname = existing_actors.get(u, {}).get("nombre_actual") or ""
                pairs.append((sim(oname, uname), o, u))
        pairs.sort(reverse=True)
        used_o, used_u = set(), set()
        for score, o, u in pairs:
            if o in used_o or u in used_u:
                continue
            if score < 0.35:
                continue
            used_o.add(o)
            used_u.add(u)
            ospa_to_uuid.setdefault(o, u)
        # Emparejar por orden los que queden
        rest_o = [o for o in os if o not in used_o and o not in ospa_to_uuid]
        rest_u = [u for u in us if u not in used_u]
        for o, u in zip(rest_o, rest_u):
            ospa_to_uuid.setdefault(o, u)

    ospa_only = [o for o in all_ospa if o not in ospa_to_uuid]

    # --- Registros de organizaciones ----------------------------------------
    final_person_uids = {rec["canonical"] for rec in actor_records}
    org_records: list[dict] = []
    org_id_map: list[tuple[str, str, str, bool]] = []
    org_uid_by_id: dict[str, str] = {}

    # UUIDs existentes
    for u in all_org_uuids:
        ospas = [o for o, uu in ospa_to_uuid.items() if uu == u]
        v5_row = v5_by_id.get(ospas[0]) if ospas else None
        existing = existing_actors.get(u, {})
        existing_org = existing_orgs.get(u, {})
        nombre = (
            trim((v5_row or {}).get("nombre"))
            or trim((v5_row or {}).get("otros_nombres"))
            or existing.get("nombre_actual")
            or existing_org.get("razon_social")
        )
        abreviatura = (
            trim((v5_row or {}).get("abreviatura"))
            or existing.get("abreviatura")
            or existing_org.get("abreviatura")
        )
        region = first_region((v5_row or {}).get("region"))
        region_id = region_map.get(norm(region)) if region else existing.get("region_id")
        ruc = trim((v5_row or {}).get("ruc"))
        if not (ruc and re.fullmatch(r"\d{11}", ruc)):
            ruc = existing_org.get("ruc")
        if ruc and ruc in existing_rucs and existing_org.get("ruc") != ruc:
            ruc = None
        representante = trim((v5_row or {}).get("representante"))
        representante_uid = (
            actor_name_to_uid.get(norm(representante))
            if representante
            else existing_org.get("representante_uid")
        )
        if representante_uid and representante_uid not in final_person_uids:
            representante_uid = None
        notas = trim((v5_row or {}).get("notas"), 5000) or existing_org.get("perfil")
        rec = {
            "canonical": u,
            "ospa": ospas[0] if ospas else existing.get("codigo_legado"),
            "nombre": nombre,
            "abreviatura": abreviatura,
            "region_id": region_id,
            "ruc": ruc,
            "representante_uid": representante_uid,
            "notas": notas,
            "placeholder": False,
        }
        org_records.append(rec)
        org_uid_by_id[u] = u
        for o in ospas:
            org_uid_by_id[o] = u
            org_id_map.append((o, u, "organizacion", False))
        org_id_map.append((u, u, "organizacion", True))

    # OSPA sin UUID -> crear desde v5
    for o in ospa_only:
        v5_row = v5_by_id.get(o) or {}
        nombre = (
            trim(v5_row.get("nombre"))
            or trim(v5_row.get("otros_nombres"))
            or trim(v5_row.get("abreviatura"))
        )
        if not nombre:
            for rec in actor_records:
                if o in rec["org_ids"] and rec.get("organizacion_texto"):
                    nombre = rec["organizacion_texto"]
                    break
        if not nombre:
            nombre = f"Organización {o}"
        region = first_region(v5_row.get("region"))
        if not region:
            for rec in actor_records:
                if o in rec["org_ids"]:
                    region = rec["region"]
                    break
        ruc = trim(v5_row.get("ruc"))
        if not (ruc and re.fullmatch(r"\d{11}", ruc)):
            ruc = None
        if ruc and ruc in existing_rucs:
            ruc = None
        representante = trim(v5_row.get("representante"))
        representante_uid = (
            actor_name_to_uid.get(norm(representante)) if representante else None
        )
        if representante_uid and representante_uid not in final_person_uids:
            representante_uid = None
        canonical = str(uuid.uuid4())
        rec = {
            "canonical": canonical,
            "ospa": o,
            "nombre": nombre,
            "abreviatura": trim(v5_row.get("abreviatura")),
            "region_id": region_map.get(norm(region)) if region else None,
            "ruc": ruc,
            "representante_uid": representante_uid,
            "notas": trim(v5_row.get("notas"), 5000),
            "placeholder": True,
        }
        org_records.append(rec)
        org_uid_by_id[o] = canonical
        org_id_map.append((o, canonical, "organizacion", True))

    # --- Backup legacy ------------------------------------------------------
    cur.execute(f"create schema if not exists {SCHEMA}")
    for table in [
        "actores",
        "organizaciones",
        "actor_membresia",
        "actor_datos_personales",
        "actor_alias",
        "actor_fusion",
        "casos_actores",
        "alertas_actores",
        "documento_actores",
        "demandas_actores",
        "capacitacion_participantes",
    ]:
        cur.execute(
            f"create table if not exists {SCHEMA}.{table} as table core.{table}"
        )
    cur.execute(
        f"create table if not exists {SCHEMA}.kag_actor_name_history as table kag.actor_name_history"
    )

    # --- Borrar actores que no están en el v2 -------------------------------
    delete_uids = [uid for uid in existing_actors if uid not in keep_uuids]
    print(f"Actores en Neon: {len(existing_actors)}")
    print(f"Actores a borrar (no v2): {len(delete_uids)}")
    print(f"Actores v2: {len(actor_records)}; orgs v2: {len(org_records)} (OSPA nuevos: {len(ospa_only)})")

    # --- Regla b: rol_actor_id = 1 si el actor está duplicado >2 veces en AVISA ---
    cur.execute(
        """
        select a.actor_uid::text, a.nombre_actual, d.dni_hmac
          from core.actores a
          left join core.actor_datos_personales d on d.actor_uid = a.actor_uid
         where a.naturaleza = 'persona'
        """
    )
    neon_persons = cur.fetchall()
    by_dni = {}
    by_name = {}
    for _uid, nombre, hmac in neon_persons:
        if hmac is not None:
            by_dni[hmac] = by_dni.get(hmac, 0) + 1
        clave = norm(nombre)
        if clave:
            by_name[clave] = by_name.get(clave, 0) + 1
    dup_role_uids = set()
    for uid, nombre, hmac in neon_persons:
        if (hmac is not None and by_dni.get(hmac, 0) > 2) or (
            norm(nombre) and by_name.get(norm(nombre), 0) > 2
        ):
            dup_role_uids.add(uid)
    print(f"Actores AVISA duplicados >2 veces (rol 1): {len(dup_role_uids)}")

    if delete_uids:
        cur.execute(
            "delete from core.casos_actores where actor_id = any(%s::uuid[])",
            (delete_uids,),
        )
        cur.execute(
            "delete from core.alertas_actores where actor_id = any(%s::uuid[])",
            (delete_uids,),
        )
        cur.execute(
            "delete from core.actor_membresia where persona_uid = any(%s::uuid[])"
            " or organizacion_uid = any(%s::uuid[])",
            (delete_uids, delete_uids),
        )
        cur.execute(
            "delete from core.documento_actores where actor_uid = any(%s::uuid[])",
            (delete_uids,),
        )
        cur.execute(
            "delete from core.demandas_actores where actor_id = any(%s::uuid[])",
            (delete_uids,),
        )
        cur.execute(
            "delete from core.capacitacion_participantes where actor_uid = any(%s::uuid[])",
            (delete_uids,),
        )
        cur.execute(
            "delete from core.actor_fusion where actor_origen_id = any(%s::uuid[])"
            " or actor_destino_id = any(%s::uuid[])",
            (delete_uids, delete_uids),
        )
        cur.execute(
            "delete from core.reunion_participantes where actor_uid = any(%s::uuid[])"
            " or institucion_uid = any(%s::uuid[])",
            (delete_uids, delete_uids),
        )
        cur.execute(
            "update core.organizaciones set representante_uid = null"
            " where representante_uid = any(%s::uuid[])",
            (delete_uids,),
        )
        cur.execute(
            "update core.actores set organizacion_ancla_uid = null"
            " where organizacion_ancla_uid = any(%s::uuid[])",
            (delete_uids,),
        )
        cur.execute(
            "delete from core.actores where actor_uid = any(%s::uuid[])",
            (delete_uids,),
        )

    # --- Upsert de actores (personas) --------------------------------------
    actor_rows = []
    for rec in actor_records:
        existing = existing_actors.get(rec["canonical"], {})
        nombre = rec["nombre"] or existing.get("nombre_actual") or "Sin nombre"
        tipo = existing.get("tipo_actor_id") or 2
        codigo = rec["gold"] or existing.get("codigo_legado")
        abreviatura = existing.get("abreviatura")
        region_id = region_map.get(norm(rec["region"])) if rec["region"] else None
        actor_rows.append(
            (
                rec["canonical"],
                nombre[:255],
                tipo,
                1
                if rec["estrategico"] == "Sí" or rec["canonical"] in dup_role_uids
                else 7,
                rec["email"],
                rec["cargo"],
                rec["estrategico"],
                rec["notas"],
                abreviatura,
                codigo,
                1 if rec["dni"] else 3,
                region_id,
                region_id is None,
                rec["dni"] is None,
            )
        )

    execute_values(
        cur,
        """
        insert into core.actores (
          actor_uid, nombre_actual, naturaleza, tipo_actor_id, rol_actor_id,
          origen_dato, confidence, es_validado_humano, nivel_clasificacion,
          email_contacto, cargo_actual, categoria, perfil_descripcion,
          abreviatura, codigo_legado, nivel_identificacion_id,
          region_id, region_heredada, activo, priorizado, priorizado_origen,
          por_completar, created_at, updated_at
        ) values %s
        on conflict (actor_uid) do update set
          nombre_actual = excluded.nombre_actual,
          naturaleza = excluded.naturaleza,
          tipo_actor_id = excluded.tipo_actor_id,
          rol_actor_id = excluded.rol_actor_id,
          origen_dato = excluded.origen_dato,
          confidence = excluded.confidence,
          es_validado_humano = excluded.es_validado_humano,
          nivel_clasificacion = excluded.nivel_clasificacion,
          email_contacto = excluded.email_contacto,
          cargo_actual = excluded.cargo_actual,
          categoria = excluded.categoria,
          perfil_descripcion = excluded.perfil_descripcion,
          abreviatura = excluded.abreviatura,
          codigo_legado = excluded.codigo_legado,
          nivel_identificacion_id = excluded.nivel_identificacion_id,
          region_id = excluded.region_id,
          region_heredada = excluded.region_heredada,
          activo = excluded.activo,
          priorizado = excluded.priorizado,
          priorizado_origen = excluded.priorizado_origen,
          por_completar = excluded.por_completar,
          updated_at = now()
        """,
        [
            (
                r[0],
                r[1],
                "persona",
                r[2],
                r[3],
                "MANUAL",
                1.00,
                True,
                2,
                r[4],
                r[5],
                r[6],
                r[7],
                r[8],
                r[9],
                r[10],
                r[11],
                r[12],
                True,
                False,
                "AUTOMATICO",
                r[13],
                datetime.now(),
                datetime.now(),
            )
            for r in actor_rows
        ],
        page_size=500,
    )

    # Los UUIDs duplicados de una misma fila que no son el canónico también
    # reciben rol 1 si están duplicados >2 veces en AVISA.
    extra_dup = sorted(dup_role_uids & keep_uuids)
    if extra_dup:
        cur.execute(
            "update core.actores set rol_actor_id = 1 where actor_uid = any(%s::uuid[])",
            (extra_dup,),
        )

    # --- Upsert de organizaciones (actor + detalle) -------------------------
    org_actor_rows = []
    org_detail_rows = []
    for rec in org_records:
        existing = existing_actors.get(rec["canonical"], {})
        existing_org = existing_orgs.get(rec["canonical"], {})
        nombre = rec["nombre"] or existing.get("nombre_actual") or "Organización sin nombre"
        tipo = existing.get("tipo_actor_id") or 2
        codigo = rec["ospa"] or existing.get("codigo_legado")
        abreviatura = rec["abreviatura"] or existing.get("abreviatura")
        region_id = rec["region_id"]
        org_actor_rows.append(
            (
                rec["canonical"],
                nombre[:255],
                tipo,
                abreviatura,
                codigo,
                region_id,
                region_id is None,
                rec["placeholder"] or not rec["nombre"],
                rec["notas"],
            )
        )
        org_detail_rows.append(
            (
                rec["canonical"],
                rec["ruc"],
                nombre[:255],
                rec["representante_uid"],
                rec["notas"],
                (abreviatura or "")[:50] or None,
                region_id,
            )
        )

    execute_values(
        cur,
        """
        insert into core.actores (
          actor_uid, nombre_actual, naturaleza, tipo_actor_id, rol_actor_id,
          origen_dato, confidence, es_validado_humano, nivel_clasificacion,
          abreviatura, codigo_legado, nivel_identificacion_id,
          region_id, region_heredada, activo, priorizado, priorizado_origen,
          por_completar, perfil_descripcion, created_at, updated_at
        ) values %s
        on conflict (actor_uid) do update set
          nombre_actual = excluded.nombre_actual,
          naturaleza = excluded.naturaleza,
          tipo_actor_id = excluded.tipo_actor_id,
          rol_actor_id = excluded.rol_actor_id,
          origen_dato = excluded.origen_dato,
          confidence = excluded.confidence,
          es_validado_humano = excluded.es_validado_humano,
          nivel_clasificacion = excluded.nivel_clasificacion,
          abreviatura = excluded.abreviatura,
          codigo_legado = excluded.codigo_legado,
          nivel_identificacion_id = excluded.nivel_identificacion_id,
          region_id = excluded.region_id,
          region_heredada = excluded.region_heredada,
          activo = excluded.activo,
          priorizado = excluded.priorizado,
          priorizado_origen = excluded.priorizado_origen,
          por_completar = excluded.por_completar,
          perfil_descripcion = excluded.perfil_descripcion,
          updated_at = now()
        """,
        [
            (
                r[0],
                r[1],
                "organizacion",
                r[2],
                7,
                "MANUAL",
                1.00,
                True,
                2,
                r[3],
                r[4],
                3,
                r[5],
                r[6],
                True,
                False,
                "AUTOMATICO",
                r[7],
                r[8],
                datetime.now(),
                datetime.now(),
            )
            for r in org_actor_rows
        ],
        page_size=500,
    )

    execute_values(
        cur,
        """
        insert into core.organizaciones (
          actor_uid, ruc, razon_social, representante_uid, numero_integrantes,
          expediente_ospa, estado_ospa, vigencia_desde, vigencia_hasta,
          fuente_sync, ultima_sync, direccion, fecha_constitucion,
          tipo_organizacion_id, inscripcion_sunarp, n_embarcaciones, n_armadores,
          foto_url, perfil, abreviatura, facebook_url, region_id
        ) values %s
        on conflict (actor_uid) do update set
          ruc = excluded.ruc,
          razon_social = excluded.razon_social,
          representante_uid = excluded.representante_uid,
          fuente_sync = excluded.fuente_sync,
          ultima_sync = excluded.ultima_sync,
          perfil = excluded.perfil,
          abreviatura = excluded.abreviatura,
          region_id = excluded.region_id
        """,
        [
            (
                r[0],
                r[1],
                r[2],
                r[3],
                None,
                None,
                None,
                None,
                None,
                "BASE_UNIFICADA_V2",
                datetime.now(),
                None,
                None,
                None,
                None,
                None,
                None,
                None,
                r[4],
                r[5],
                None,
                r[6],
            )
            for r in org_detail_rows
        ],
        page_size=500,
    )

    # --- Membresías ---------------------------------------------------------
    membership_rows = []
    seen = set()
    for rec in actor_records:
        for org_ident in rec["org_ids"]:
            org_uid = org_uid_by_id.get(org_ident)
            if not org_uid:
                continue
            key = (rec["canonical"], org_uid)
            if key in seen:
                continue
            seen.add(key)
            membership_rows.append((rec["canonical"], org_uid, rec["cargo"]))

    execute_values(
        cur,
        """
        insert into core.actor_membresia (persona_uid, organizacion_uid, cargo, valid_from)
        select v.persona_uid::uuid, v.organizacion_uid::uuid, v.cargo, null
          from (values %s) as v(persona_uid, organizacion_uid, cargo)
         where not exists (
           select 1 from core.actor_membresia m
            where m.persona_uid = v.persona_uid::uuid
              and m.organizacion_uid = v.organizacion_uid::uuid
              and m.valid_to is null
         )
        """,
        membership_rows,
        page_size=500,
    )

    # --- PII ----------------------------------------------------------------
    pii_rows = []
    pii_delete = []
    for rec in actor_records:
        if not (rec["dni"] or rec["email"] or rec["phone_raw"] or rec["phone_norm"]):
            pii_delete.append(rec["canonical"])
            continue
        phone_cipher = rec["phone_norm"] or rec["phone_raw"]
        pii_rows.append(
            (
                rec["canonical"],
                rec["phone_raw"],
                rec["phone_norm"],
                rec["dni"],
                rec["dni"],
                rec["dni"],
                rec["dni"],
                rec["email"],
                rec["email"],
                phone_cipher,
                phone_cipher,
            )
        )

    if pii_delete:
        cur.execute(
            "delete from core.actor_datos_personales where actor_uid = any(%s::uuid[])",
            (pii_delete,),
        )

    execute_values(
        cur,
        """
        insert into core.actor_datos_personales (
          actor_uid, dni, email, telefono_raw, telefono_contacto,
          dni_cifrado, dni_hmac, email_cifrado, telefono_cifrado,
          base_legal, base_legal_id, nivel_clasificacion, updated_at
        ) values %s
        on conflict (actor_uid) do update set
          dni = null,
          email = null,
          telefono_raw = excluded.telefono_raw,
          telefono_contacto = excluded.telefono_contacto,
          dni_cifrado = excluded.dni_cifrado,
          dni_hmac = excluded.dni_hmac,
          email_cifrado = excluded.email_cifrado,
          telefono_cifrado = excluded.telefono_cifrado,
          base_legal = excluded.base_legal,
          base_legal_id = excluded.base_legal_id,
          nivel_clasificacion = 2,
          updated_at = now()
        """,
        pii_rows,
        template=(
            "(%s, null, null, %s, %s,"
            " case when %s::text is null then null else public.pgp_sym_encrypt(%s::text,"
            " current_setting('app.crypto_key'), 'cipher-algo=aes256') end,"
            " case when %s::text is null then null else hmac(%s::text,"
            " current_setting('app.crypto_key'), 'sha256') end,"
            " case when %s::text is null then null else public.pgp_sym_encrypt(%s::text,"
            " current_setting('app.crypto_key'), 'cipher-algo=aes256') end,"
            " case when %s::text is null then null else public.pgp_sym_encrypt(%s::text,"
            " current_setting('app.crypto_key'), 'cipher-algo=aes256') end,"
            " 'LEGADO_AVISA_2026', 5, 2, now())"
        ),
        page_size=500,
    )

    cur.execute(
        "update core.actor_datos_personales set nivel_clasificacion = 2"
        " where nivel_clasificacion <> 2"
    )

    # --- Tabla de mapeo -----------------------------------------------------
    cur.execute(
        f"""
        create table if not exists {SCHEMA}.actor_id_map (
          source_id text not null,
          actor_uid uuid not null,
          kind text not null check (kind in ('actor','organizacion')),
          is_canonical boolean not null default false,
          created_at timestamptz not null default now(),
          primary key (source_id, kind)
        )
        """
    )
    execute_values(
        cur,
        f"""
        insert into {SCHEMA}.actor_id_map (source_id, actor_uid, kind, is_canonical)
        values %s
        on conflict (source_id, kind) do update set
          actor_uid = excluded.actor_uid,
          is_canonical = excluded.is_canonical
        """,
        actor_id_map + org_id_map,
        page_size=500,
    )

    # --- Registro -----------------------------------------------------------
    cur.execute(
        "insert into core.migracion_log (clave, aplicada_en) values (%s, now())"
        " on conflict (clave) do nothing",
        (MIGRATION_KEY,),
    )

    # --- Resumen ------------------------------------------------------------
    cur.execute("select count(*) from core.actores")
    total_actores = cur.fetchone()[0]
    cur.execute("select count(*) from core.actores where naturaleza='persona'")
    total_personas = cur.fetchone()[0]
    cur.execute("select count(*) from core.actores where naturaleza='organizacion'")
    total_orgs = cur.fetchone()[0]
    cur.execute("select count(*) from core.organizaciones")
    total_org_detalle = cur.fetchone()[0]
    cur.execute("select count(*) from core.actor_membresia")
    total_membresias = cur.fetchone()[0]
    cur.execute("select count(*) from core.actor_datos_personales")
    total_pii = cur.fetchone()[0]
    cur.execute(
        "select count(*) from core.actor_datos_personales where nivel_clasificacion <> 2"
    )
    pii_no_nivel2 = cur.fetchone()[0]
    print("--- Resultado ---")
    print(f"core.actores: {total_actores} (personas={total_personas}, orgs={total_orgs})")
    print(f"core.organizaciones: {total_org_detalle}")
    print(f"core.actor_membresia: {total_membresias}")
    print(f"core.actor_datos_personales: {total_pii} (nivel != 2: {pii_no_nivel2})")

    if args.apply:
        conn.commit()
        print("COMMIT aplicado.")
    else:
        conn.rollback()
        print("ROLLBACK (dry-run). Usa --apply para aplicar.")

    conn.close()


if __name__ == "__main__":
    main()
