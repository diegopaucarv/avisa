#!/usr/bin/env python3
"""Carga la base unificada de actores v5 en Neon.

- Guarda la base actual de actores como versión legacy.
- Borra los actores/organizaciones de Neon que no hacen match con los IDs del Excel.
- Fusiona UUIDs duplicados dentro de una misma fila del Excel.
- Crea actores (solo ACT_G) y organizaciones (solo OSPA_) que falten.
- Crea organizaciones placeholder para OSPA_ referenciados y no listados.
- Actualiza actores/organizaciones/membresías y PII (cifrada, nivel 2).
- Crea la tabla de mapeo de IDs.

Uso:
  python3 scripts/_cargar_actores_v5_2026_12_30.py            # dry-run (rollback)
  python3 scripts/_cargar_actores_v5_2026_12_30.py --apply    # aplica y hace commit
"""

from __future__ import annotations

import argparse
import collections
import re
import sys
import unicodedata
import uuid
from datetime import datetime

import openpyxl
import psycopg2
from psycopg2.extras import execute_values

XLSX = "/home/diego/Descargas/base_unificada_final_avisa-v5.xlsx"
SCHEMA = "legacy_actores_2026_12_30"
MIGRATION_KEY = "actores_v5_2026_12_30"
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
    wb = openpyxl.load_workbook(XLSX, read_only=True, data_only=True)
    actores_raw = read_sheet(wb, "actores")
    orgs_raw = read_sheet(wb, "organizaciones")
    hoja3_raw = read_sheet(wb, "Hoja3")
    hoja4_raw = read_sheet(wb, "Hoja4")

    # --- Índices auxiliares -------------------------------------------------
    h3_estrategico: dict[str, str] = {}
    h3_ospa_names: dict[str, str] = {}
    for row in hoja3_raw:
        est = trim(row.get("ESTRATEGICO?")) or "Sin dato"
        if norm(est) in ("si", "sí"):
            est = "Sí"
        elif norm(est) == "no":
            est = "No"
        else:
            est = "Sin dato"
        for ident in split_ids(row.get("id")):
            h3_estrategico[ident] = est
            if row.get("ospas_nombres_completos"):
                h3_ospa_names[ident] = str(row["ospas_nombres_completos"])

    h4_by_id: dict[str, dict] = {}
    for row in hoja4_raw:
        for ident in split_ids(row.get("id")):
            h4_by_id[ident] = row

    org_by_id: dict[str, dict] = {}
    for row in orgs_raw:
        for ident in split_ids(row.get("id")):
            org_by_id[ident] = row

    # --- Actores ------------------------------------------------------------
    actor_records: list[dict] = []
    actor_id_map: list[tuple[str, str, str, bool]] = []
    actor_name_to_uid: dict[str, str] = {}
    dup_actor_map: dict[str, str] = {}
    excel_actor_uuids: set[str] = set()

    for row in actores_raw:
        ids = split_ids(row.get("id"))
        uuids = [p for p in ids if is_uuid(p)]
        golds = [p for p in ids if is_gold(p)]
        canonical = uuids[0] if uuids else str(uuid.uuid4())
        dups = uuids[1:]
        for dup in dups:
            dup_actor_map[dup] = canonical
        for ident in ids:
            if is_uuid(ident):
                excel_actor_uuids.add(ident)
            actor_id_map.append((ident, canonical, "actor", ident == canonical))

        estrategico = "Sin dato"
        for ident in ids:
            if ident in h3_estrategico:
                estrategico = h3_estrategico[ident]
                break

        nombre = " ".join(
            p
            for p in [
                trim(row.get("nombres")),
                trim(row.get("apellido_paterno")),
                trim(row.get("apellido_materno")),
            ]
            if p
        )
        dni = clean_dni(row.get("dni"))
        if dni in DUPLICATE_DNI_TO_CLEAR:
            dni = None
        email = clean_email(row.get("correo"))
        phone_raw, phone_norm = clean_phone(row.get("telefono"))
        org_ids = split_ids(row.get("id_organizacion"))
        actor_institucional = norm(row.get("actor_institucional")) == "si"
        alta_participacion = trim(row.get("alta_participacion"))
        datos_faltan = str(row.get("datos_faltan") or "0").strip() == "1"

        rec = {
            "canonical": canonical,
            "dups": dups,
            "ids": ids,
            "gold": golds[0] if golds else None,
            "nombre": nombre or None,
            "estrategico": estrategico,
            "dni": dni,
            "email": email,
            "phone_raw": phone_raw,
            "phone_norm": phone_norm,
            "cargo": trim(row.get("cargo"), 150),
            "notas": trim(row.get("notas"), 5000),
            "alta_participacion": alta_participacion,
            "datos_faltan": datos_faltan,
            "region": first_region(row.get("region")),
            "org_ids": org_ids,
            "actor_institucional": actor_institucional,
        }
        actor_records.append(rec)
        if nombre:
            actor_name_to_uid.setdefault(norm(nombre), canonical)

    # --- Organizaciones -----------------------------------------------------
    org_records: list[dict] = []
    org_id_map: list[tuple[str, str, str, bool]] = []
    org_uid_by_id: dict[str, str] = {}
    dup_org_map: dict[str, str] = {}
    excel_org_uuids: set[str] = set()

    for row in orgs_raw:
        ids = split_ids(row.get("id"))
        uuids = [p for p in ids if is_uuid(p)]
        ospas = [p for p in ids if is_ospa(p)]
        canonical = uuids[0] if uuids else str(uuid.uuid4())
        dups = uuids[1:]
        for dup in dups:
            dup_org_map[dup] = canonical
        for ident in ids:
            if is_uuid(ident):
                excel_org_uuids.add(ident)
            org_uid_by_id[ident] = canonical
            org_id_map.append((ident, canonical, "organizacion", ident == canonical))

        nombre = (
            trim(row.get("nombre"))
            or trim(row.get("otros_nombres"))
            or trim(row.get("abreviatura"))
        )
        if not nombre:
            for ident in ids:
                if ident in h4_by_id and h4_by_id[ident].get("nombre"):
                    nombre = trim(h4_by_id[ident]["nombre"])
                    break
        ruc = trim(row.get("ruc"))
        if not (ruc and re.fullmatch(r"\d{11}", ruc)):
            ruc = None
        representante = trim(row.get("representante"))
        rec = {
            "canonical": canonical,
            "dups": dups,
            "ids": ids,
            "ospa": ospas[0] if ospas else None,
            "nombre": nombre,
            "abreviatura": trim(row.get("abreviatura")),
            "region": first_region(row.get("region")),
            "ruc": ruc,
            "representante": representante,
            "notas": trim(row.get("notas"), 5000),
            "placeholder": False,
        }
        org_records.append(rec)

    # --- OSPA referenciados y no listados en la hoja organizaciones ---------
    org_ids_all = set(org_uid_by_id.keys())
    placeholder_orgs: dict[str, dict] = {}
    for rec in actor_records:
        for ident in rec["org_ids"]:
            if is_ospa(ident) and ident not in org_ids_all:
                if ident in placeholder_orgs:
                    continue
                nombre = None
                for actor_ident in rec["ids"]:
                    if actor_ident in h3_ospa_names:
                        nombre = trim(h3_ospa_names[actor_ident])
                        break
                placeholder_orgs[ident] = {
                    "canonical": str(uuid.uuid4()),
                    "dups": [],
                    "ids": [ident],
                    "ospa": ident,
                    "nombre": None,
                    "abreviatura": None,
                    "region": rec["region"],
                    "ruc": None,
                    "representante": None,
                    "notas": None,
                    "placeholder": True,
                }
    # Nombre de placeholder: primer organizacion_institucion del actor que lo referencia
    for rec, row in zip(actor_records, actores_raw):
        for ident in rec["org_ids"]:
            if ident in placeholder_orgs and not placeholder_orgs[ident]["nombre"]:
                nombre = trim(row.get("organizacion_institucion"))
                if nombre:
                    placeholder_orgs[ident]["nombre"] = nombre
    for ident, rec in placeholder_orgs.items():
        if not rec["nombre"]:
            rec["nombre"] = f"Organización {ident}"
        org_records.append(rec)
        org_uid_by_id[ident] = rec["canonical"]
        org_id_map.append((ident, rec["canonical"], "organizacion", True))

    # UUIDs referenciados en id_organizacion que no están en la hoja de orgs
    ref_org_uuids = {
        ident
        for rec in actor_records
        for ident in rec["org_ids"]
        if is_uuid(ident)
    }
    for ident in ref_org_uuids:
        if ident not in org_uid_by_id:
            org_uid_by_id[ident] = ident
            org_id_map.append((ident, ident, "organizacion", True))
            excel_org_uuids.add(ident)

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

    # --- Regiones -----------------------------------------------------------
    cur.execute("select id, nombre from core.regiones")
    region_map = {norm(nombre): ident for ident, nombre in cur.fetchall()}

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

    # --- Estado actual de Neon ---------------------------------------------
    cur.execute(
        "select actor_uid::text, codigo_legado, tipo_actor_id, abreviatura,"
        " nombre_actual, naturaleza from core.actores"
    )
    existing_actors = {
        row[0]: {
            "codigo_legado": row[1],
            "tipo_actor_id": row[2],
            "abreviatura": row[3],
            "nombre_actual": row[4],
            "naturaleza": row[5],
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

    # --- Conjuntos a borrar / fusionar --------------------------------------
    excel_all_uuids = excel_actor_uuids | excel_org_uuids | ref_org_uuids
    delete_uids = [
        uid for uid in existing_actors if uid not in excel_all_uuids
    ]
    print(f"Actores en Neon: {len(existing_actors)}")
    print(f"Actores a borrar (no Excel): {len(delete_uids)}")
    print(f"UUIDs duplicados a fusionar: actores={len(dup_actor_map)} orgs={len(dup_org_map)}")
    print(f"Actores Excel: {len(actor_records)}; orgs Excel: {len(org_records)}")

    # --- Borrar actores que no están en el Excel ----------------------------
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

    # --- Fusionar UUIDs duplicados ------------------------------------------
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
        cur.execute(
            "delete from kag.actor_name_history where actor_uid=%s",
            (dup,),
        )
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

    for dup, canon in {**dup_actor_map, **dup_org_map}.items():
        merge_actor(dup, canon)

    # --- Upsert de actores (personas) --------------------------------------
    actor_rows = []
    for rec in actor_records:
        existing = existing_actors.get(rec["canonical"], {})
        nombre = rec["nombre"] or existing.get("nombre_actual") or "Sin nombre"
        tipo = existing.get("tipo_actor_id") or (1 if rec["actor_institucional"] else 2)
        codigo = rec["gold"] or existing.get("codigo_legado")
        abreviatura = existing.get("abreviatura")
        region_id = region_map.get(norm(rec["region"])) if rec["region"] else None
        actor_rows.append(
            (
                rec["canonical"],
                nombre[:255],
                tipo,
                1 if rec["estrategico"] == "Sí" else 7,
                rec["email"],
                rec["cargo"],
                rec["alta_participacion"],
                rec["notas"],
                abreviatura,
                codigo,
                1 if rec["dni"] else 3,
                region_id,
                region_id is None,
                rec["datos_faltan"],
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
        region_id = region_map.get(norm(rec["region"])) if rec["region"] else None
        representante_uid = (
            actor_name_to_uid.get(norm(rec["representante"]))
            if rec["representante"]
            else None
        )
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
                representante_uid,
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
                "BASE_UNIFICADA_V5",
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

    # --- Organizaciones existentes referenciadas (UUID) sin detalle ---------
    for ident in ref_org_uuids:
        if ident not in existing_orgs:
            existing = existing_actors.get(ident, {})
            cur.execute(
                """
                insert into core.organizaciones (actor_uid, razon_social, fuente_sync, ultima_sync)
                values (%s, %s, 'BASE_UNIFICADA_V5', now())
                on conflict (actor_uid) do nothing
                """,
                (ident, existing.get("nombre_actual") or "Organización sin nombre"),
            )

    # --- Membresías ---------------------------------------------------------
    membership_rows = []
    seen_memberships = set()
    for rec in actor_records:
        for org_ident in rec["org_ids"]:
            org_uid = org_uid_by_id.get(org_ident)
            if not org_uid:
                continue
            key = (rec["canonical"], org_uid)
            if key in seen_memberships:
                continue
            seen_memberships.add(key)
            membership_rows.append((rec["canonical"], org_uid, rec["cargo"]))

    execute_values(
        cur,
        """
        insert into core.actor_membresia (persona_uid, organizacion_uid, cargo, valid_from)
        select v.persona_uid::uuid, v.organizacion_uid::uuid, v.cargo, null
          from (values %s) as v(persona_uid, organizacion_uid, cargo)
         where not exists (
           select 1 from core.actor_membresia m
            where m.persona_uid = v.persona_uid
              and m.organizacion_uid = v.organizacion_uid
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

    # --- Nivel de clasificación 2 para toda la PII restante -----------------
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
    all_map = actor_id_map + org_id_map
    execute_values(
        cur,
        f"""
        insert into {SCHEMA}.actor_id_map (source_id, actor_uid, kind, is_canonical)
        values %s
        on conflict (source_id, kind) do update set
          actor_uid = excluded.actor_uid,
          is_canonical = excluded.is_canonical
        """,
        all_map,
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
