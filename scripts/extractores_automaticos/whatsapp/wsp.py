"""CLI de extracción y envío de mensajes de WhatsApp vía WAHA.

Este script es el único lector de `WAHA_URL`, `WAHA_SESSION` y `WAHA_API_KEY`
fuera de la API. En la API, la lectura de esas variables vive en
`lib/extraccion/config.ts` (respaldo de entorno; la tabla
`avisa.extraccion_config` tiene prioridad). No agregues otra lectura de
entorno en el backend: reutiliza `leerConfiguracionWhatsapp` /
`resolverConfiguracion`.

La API y el cron (`/api/v1/extraccion/whatsapp/sincronizar`) usan la
configuración de la base y el cliente `lib/extraccion/waha.ts`; este CLI sirve
para operar WAHA a mano desde la terminal.
"""

import argparse
import csv
import json
import os
import sys
import time
from datetime import date, datetime
from pathlib import Path

import requests


def get_headers(api_key: str) -> dict:
    return {
        "X-Api-Key": api_key,
        "Content-Type": "application/json",
    }


def parse_ddmmyy(value: str) -> date:
    """Parses a DDMMYY string (e.g., '301126') into a date object."""
    try:
        return datetime.strptime(value, "%d%m%y").date()
    except ValueError:
        raise argparse.ArgumentTypeError(
            f"Invalid date '{value}'. Use DDMMYY format (e.g., 301126 for Nov 30, 2026)."
        )


def parse_date_or_all(value: str) -> date | str:
    if value.lower() == "all":
        return "all"
    return parse_ddmmyy(value)


def list_groups(base_url: str, session: str, api_key: str) -> None:
    """Lists all WhatsApp groups and their @g.us IDs."""
    url = f"{base_url}/{session}/groups"
    resp = requests.get(url, headers=get_headers(api_key), timeout=15)
    resp.raise_for_status()
    groups = resp.json()

    if not groups:
        print("No groups found.")
        return

    print(f"{'GROUP ID':<30} | GROUP NAME")
    print("-" * 70)
    for g in groups:
        gid = g.get("id", "N/A")
        name = g.get("name") or g.get("subject") or "Unnamed"
        print(f"{gid:<30} | {name}")


def extract_messages(
    base_url: str,
    session: str,
    api_key: str,
    group_id: str,
    from_date: date | None,
    to_date: date | None,
    limit: int,
    output_file: str | None,
) -> None:
    """Fetches group messages filtered by optional start/end dates and prints or saves them."""
    url = f"{base_url}/{session}/chats/{group_id + '@g.us'}/messages"
    params = {"limit": limit, "downloadMedia": "false"}

    resp = requests.get(url, headers=get_headers(api_key), params=params, timeout=20)
    resp.raise_for_status()
    raw_messages = resp.json()

    records = []
    for m in raw_messages:
        ts = m.get("timestamp")
        if not ts:
            continue

        dt = datetime.fromtimestamp(ts)
        msg_date = dt.date()

        if from_date and msg_date < from_date:
            continue
        if to_date and msg_date > to_date:
            continue

        records.append(
            {
                "id": m.get("id", ""),
                "date": dt.strftime("%d/%m/%Y"),
                "time": dt.strftime("%H:%M:%S"),
                "author": m.get("participant") or m.get("from") or "",
                "text": m.get("body", ""),
                "has_media": m.get("hasMedia", False),
            }
        )

    # Sort chronologically (oldest first)
    records.reverse()

    if from_date and to_date and from_date == to_date:
        label = f"date {from_date.strftime('%d%m%y')}"
    elif from_date or to_date:
        start_lbl = from_date.strftime("%d%m%y") if from_date else "earliest"
        end_lbl = to_date.strftime("%d%m%y") if to_date else "latest"
        label = f"range {start_lbl} -> {end_lbl}"
    else:
        label = f"all within last {limit} fetched"

    print(f"Extracted {len(records)} messages ({label}):\n")

    for r in records:
        print(f"[{r['date']} {r['time']}] {r['author']}: {r['text']}")

    if output_file:
        out_path = Path(output_file)
        if out_path.suffix.lower() == ".csv":
            with out_path.open("w", newline="", encoding="utf-8-sig") as f:
                writer = csv.DictWriter(
                    f, fieldnames=["id", "date", "time", "author", "text", "has_media"]
                )
                writer.writeheader()
                writer.writerows(records)
        else:
            with out_path.open("w", encoding="utf-8") as f:
                json.dump(records, f, ensure_ascii=False, indent=2)
        print(f"\nSaved to: {out_path.resolve()}")


def send_message(
    base_url: str,
    session: str,
    api_key: str,
    group_id: str,
    text: str,
    typing_seconds: float,
) -> None:
    """Simulates typing and sends a text message to the target group."""
    headers = get_headers(api_key)

    if typing_seconds > 0:
        typing_payload = {"chatId": group_id + "@g.us", "session": session}
        requests.post(
            f"{base_url}/startTyping", json=typing_payload, headers=headers, timeout=10
        )
        time.sleep(typing_seconds)
        requests.post(
            f"{base_url}/stopTyping", json=typing_payload, headers=headers, timeout=10
        )

    msg_payload = {
        "chatId": group_id + "@g.us",
        "text": text,
        "session": session,
    }
    resp = requests.post(
        f"{base_url}/sendText", json=msg_payload, headers=headers, timeout=15
    )
    resp.raise_for_status()
    print("Message sent successfully.")


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="CLI to extract messages and publish updates to a WhatsApp group via WAHA."
    )
    parser.add_argument(
        "--url",
        default=os.getenv("WAHA_URL", "http://localhost:3000/api"),
        help="WAHA API base URL (default: http://localhost:3000/api or WAHA_URL env var)",
    )
    parser.add_argument(
        "--session",
        default=os.getenv("WAHA_SESSION", "default"),
        help="WAHA session name (default: default)",
    )
    parser.add_argument(
        "--api-key",
        default=os.getenv("WAHA_API_KEY", ""),
        help="WAHA API key (or set WAHA_API_KEY env var)",
    )
    parser.add_argument(
        "--group-id",
        default=os.getenv("WAHA_GROUP_ID", ""),
        help="Target group JID, e.g., 120363XXXXXXXXXX@g.us (or set WAHA_GROUP_ID env var)",
    )

    sub_common = argparse.ArgumentParser(add_help=False)
    sub_common.add_argument("--url", default=argparse.SUPPRESS)
    sub_common.add_argument("--session", default=argparse.SUPPRESS)
    sub_common.add_argument("--api-key", default=argparse.SUPPRESS)
    sub_common.add_argument("--group-id", default=argparse.SUPPRESS)

    subparsers = parser.add_subparsers(dest="command", required=True)

    # Subcommand: groups
    subparsers.add_parser(
        "groups", parents=[sub_common], help="List available groups and their IDs"
    )

    # Subcommand: extract
    p_extract = subparsers.add_parser(
        "extract", parents=[sub_common], help="Extract messages from the group"
    )
    p_extract.add_argument(
        "--date",
        type=parse_date_or_all,
        default=None,
        help="Single date in DDMMYY format (e.g., 301126), or 'all'. Defaults to today if no range is given.",
    )
    p_extract.add_argument(
        "--from-date",
        type=parse_ddmmyy,
        default=None,
        help="Extract messages from this date onward in DDMMYY format (inclusive).",
    )
    p_extract.add_argument(
        "--to-date",
        type=parse_ddmmyy,
        default=None,
        help="Extract messages up to this date in DDMMYY format (inclusive).",
    )
    p_extract.add_argument(
        "--limit",
        type=int,
        default=200,
        help="Max recent messages to fetch from WAHA before filtering (default: 200)",
    )
    p_extract.add_argument(
        "-o",
        "--output",
        help="Export results to a .json or .csv file (e.g., reporte.csv)",
    )

    # Subcommand: send
    p_send = subparsers.add_parser(
        "send", parents=[sub_common], help="Send a message to the group"
    )
    msg_group = p_send.add_mutually_exclusive_group(required=True)
    msg_group.add_argument("-t", "--text", help="Message text to publish")
    msg_group.add_argument(
        "-f", "--file", help="Path to a UTF-8 .txt/.md file containing the message"
    )
    p_send.add_argument(
        "--typing",
        type=float,
        default=3.0,
        help="Seconds to simulate typing before sending (default: 3.0, 0 to disable)",
    )

    return parser


def main() -> None:
    parser = build_parser()
    args = parser.parse_args()

    if not args.api_key:
        parser.error(
            "Missing API key. Pass --api-key or set the WAHA_API_KEY environment variable."
        )

    try:
        if args.command == "groups":
            list_groups(args.url, args.session, args.api_key)

        elif args.command == "extract":
            if not args.group_id:
                parser.error("Missing group ID. Pass --group-id or set WAHA_GROUP_ID.")

            if args.date is not None and (
                args.from_date is not None or args.to_date is not None
            ):
                parser.error("Cannot combine --date with --from-date or --to-date.")

            if args.date == "all":
                from_d, to_d = None, None
            elif args.date is not None:
                from_d, to_d = args.date, args.date
            elif args.from_date is not None or args.to_date is not None:
                from_d, to_d = args.from_date, args.to_date
            else:
                today = datetime.now().date()
                from_d, to_d = today, today

            extract_messages(
                base_url=args.url,
                session=args.session,
                api_key=args.api_key,
                group_id=args.group_id,
                from_date=from_d,
                to_date=to_d,
                limit=args.limit,
                output_file=args.output,
            )

        elif args.command == "send":
            if not args.group_id:
                parser.error("Missing group ID. Pass --group-id or set WAHA_GROUP_ID.")
            body = (
                Path(args.file).read_text(encoding="utf-8").strip()
                if args.file
                else args.text
            )
            if not body:
                parser.error("Message text cannot be empty.")
            send_message(
                base_url=args.url,
                session=args.session,
                api_key=args.api_key,
                group_id=args.group_id,
                text=body,
                typing_seconds=args.typing,
            )

    except requests.HTTPError as e:
        print(
            f"HTTP Error {e.response.status_code}: {e.response.text}", file=sys.stderr
        )
        sys.exit(1)
    except requests.RequestException as e:
        print(f"Connection Error: {e}", file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
