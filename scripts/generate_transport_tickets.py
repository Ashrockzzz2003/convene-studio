#!/usr/bin/env python3
"""Draw synthetic travel tickets (PNG + PDF) for transport import testing.

Requires the project venv: scripts/.venv (see scripts/setup-ticketgen.sh).

  node scripts/export-registrations.mjs --limit 50   # needs CONVENE_SESSION
  python3 scripts/generate_transport_tickets.py --limit 50
"""
from __future__ import annotations

import argparse
import csv
import json
import random
import re
from dataclasses import dataclass
from datetime import datetime, timedelta
from pathlib import Path
from typing import Literal

from fpdf import FPDF
from fpdf.enums import XPos, YPos
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_IN = ROOT / "fixtures" / "registrations.json"
DEFAULT_OUT = ROOT / "fixtures" / "synthetic-tickets"

ScenarioKind = Literal["pickup", "drop", "both", "unclear"]

AIRPORTS = [
    ("Kochi (COK)", "AIRPORT"),
    ("Coimbatore (CJB)", "AIRPORT"),
    ("Chennai (MAA)", "AIRPORT"),
]
STATIONS = [
    ("Ernakulam Junction", "RAILWAY_STATION"),
    ("Thrissur", "RAILWAY_STATION"),
    ("Coimbatore North", "RAILWAY_STATION"),
]

TRAIN_NOS = ["12623", "12624", "16308", "16309", "22645", "22646"]
FLIGHT_NOS = ["AI 950", "6E 7285", "UK 868", "QP 1543", "SG 3081"]


@dataclass
class Traveller:
    name: str
    email: str
    affiliation: str
    category: str


@dataclass
class TicketContent:
    scenario: ScenarioKind
    format: Literal["png", "pdf"]
    carrier_line: str
    pnr: str
    lines: list[tuple[str, str]]
    footnote: str
    desk_hint: str


def slug_email(email: str) -> str:
    local = email.split("@", 1)[0].lower()
    local = re.sub(r"[^a-z0-9]+", "-", local).strip("-")
    return local[:40] or "guest"


def load_travellers_from_csv(path: Path, limit: int) -> list[Traveller]:
    seen: dict[str, Traveller] = {}
    with path.open(newline="", encoding="utf-8-sig") as handle:
        for row in csv.DictReader(handle):
            email = (row.get("email") or "").strip().lower()
            name = (row.get("name") or "").strip()
            if not email or not name:
                continue
            purpose = (row.get("purpose") or "").strip().lower()
            candidate = Traveller(
                name=name,
                email=email,
                affiliation=(row.get("affiliation") or "").strip(),
                category=(row.get("category") or "Registrant").strip(),
            )
            existing = seen.get(email)
            if existing is None or purpose == "registration":
                seen[email] = candidate
    travellers = list(seen.values())
    travellers.sort(key=lambda person: person.name.casefold())
    return travellers[:limit]


def load_travellers(path: Path, limit: int) -> list[Traveller]:
    raw = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(raw, list):
        raise SystemExit(f"{path} must contain a JSON array.")
    travellers: list[Traveller] = []
    for row in raw:
        if not isinstance(row, dict):
            continue
        name = str(row.get("name") or "").strip()
        email = str(row.get("email") or "").strip().lower()
        if not name or not email:
            continue
        travellers.append(
            Traveller(
                name=name,
                email=email,
                affiliation=str(row.get("affiliation") or "").strip(),
                category=str(row.get("category") or "Registrant").strip(),
            )
        )
        if len(travellers) >= limit:
            break
    if not travellers:
        raise SystemExit(f"No usable rows in {path}.")
    return travellers


def load_font(size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    for candidate in (
        "/System/Library/Fonts/Supplemental/Arial.ttf",
        "/Library/Fonts/Arial.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    ):
        path = Path(candidate)
        if path.exists():
            return ImageFont.truetype(str(path), size=size)
    return ImageFont.load_default()


def scenario_for_index(index: int) -> ScenarioKind:
    return ("pickup", "drop", "both", "unclear")[index % 4]


def output_format_for_index(index: int) -> Literal["png", "pdf"]:
    return "pdf" if index % 3 == 1 else "png"


def build_ticket_content(person: Traveller, index: int, rng: random.Random) -> TicketContent:
    scenario = scenario_for_index(index)
    fmt = output_format_for_index(index)
    use_flight = rng.random() > 0.45
    place, location = rng.choice(AIRPORTS if use_flight else STATIONS)
    carrier = rng.choice(FLIGHT_NOS if use_flight else TRAIN_NOS)
    mode = "Flight" if use_flight else "Train"
    pnr = f"{rng.choice('ABCDEFGHJKMNPQRSTUVWXYZ')}{rng.randint(10, 99)}{rng.choice('ABCDEFGHJKMNPQRSTUVWXYZ')}{rng.randint(100, 999)}"
    carrier_line = f"{mode} {carrier}"

    base = datetime(2026, 12, 2, 6, 0) + timedelta(hours=(index * 5) % 40)
    arrival = base
    departure = base + timedelta(days=3, hours=4)

    common_head = [
        ("Passenger", person.name),
        ("Email", person.email if scenario != "unclear" or index % 8 != 0 else "—"),
        ("Affiliation", person.affiliation or "—"),
        ("Category", person.category),
        ("PNR / ref", pnr),
        ("Carrier", carrier_line),
    ]

    footnote = ""
    desk_hint = ""

    if scenario == "pickup":
        lines = [
            *common_head,
            ("Journey leg", "ARRIVAL"),
            ("Transport need", "Pickup → campus"),
            ("Location (desk)", location),
            ("Place", place),
            ("Expected pickup", arrival.strftime("%d %b %Y · %I:%M %p")),
            ("Campus", "Amrita · Coimbatore"),
        ]
        desk_hint = f"PICKUP at {location}"
    elif scenario == "drop":
        lines = [
            *common_head,
            ("Journey leg", "DEPARTURE"),
            ("Transport need", "Campus → drop-off"),
            ("Location (desk)", location),
            ("Place", place),
            ("Expected drop", departure.strftime("%d %b %Y · %I:%M %p")),
            ("Campus", "Amrita · Coimbatore"),
        ]
        desk_hint = f"DROP at {location}"
    elif scenario == "both":
        lines = [
            *common_head,
            ("Ticket type", "Round trip (single document)"),
            ("Inbound leg", "ARRIVAL"),
            ("Inbound place", place),
            ("Inbound location (desk)", location),
            ("Inbound time", arrival.strftime("%d %b %Y · %I:%M %p")),
            ("Outbound leg", "DEPARTURE"),
            ("Outbound place", place),
            ("Outbound location (desk)", location),
            ("Outbound time", departure.strftime("%d %b %Y · %I:%M %p")),
            ("Campus", "Amrita · Coimbatore"),
        ]
        desk_hint = f"PICKUP + DROP ({location})"
    else:
        vague_place = place.split("(")[0].strip() if rng.random() > 0.5 else "Kerala"
        lines = [
            *common_head,
            ("Journey", "General travel"),
            ("Notes", "See carrier app for gate — desk token omitted on purpose"),
            ("Place (informal)", vague_place),
            ("When", "TBD / confirm with traveller"),
            ("Possible", "Arrival or departure — unclear on this scan"),
        ]
        if index % 7 == 3:
            lines.append(("Location hint", "near airport"))
            footnote = "No AIRPORT / RAILWAY_STATION token."
        else:
            footnote = "Time not parseable; leg ambiguous."

    return TicketContent(
        scenario=scenario,
        format=fmt,
        carrier_line=carrier_line,
        pnr=pnr,
        lines=lines,
        footnote=footnote,
        desk_hint=desk_hint,
    )


def draw_ticket_png(content: TicketContent, index: int, rng: random.Random) -> Image.Image:
    width, height = 920, 1280
    img = Image.new("RGB", (width, height), "#f4f1ea")
    draw = ImageDraw.Draw(img)

    title_font = load_font(40)
    body_font = load_font(24)
    mono_font = load_font(22)
    small_font = load_font(18)

    accent = {"pickup": "#0b3d5c", "drop": "#234332", "both": "#4a2d6e", "unclear": "#6b4a2a"}[content.scenario]
    draw.rectangle([0, 0, width, 120], fill=accent)
    draw.text((36, 32), "COMPUTE '26 · TRAVEL TICKET", fill="#ffffff", font=title_font)
    draw.text((36, 82), f"Scenario: {content.scenario.upper()} · PNG fixture", fill="#d7e8f2", font=small_font)

    draw.rounded_rectangle([32, 132, width - 32, height - 48], radius=24, outline="#c9c1b4", width=2, fill="#fffdf8")

    y = 150
    for label, value in content.lines:
        draw.text((56, y), label.upper(), fill="#6a645a", font=small_font)
        draw.text((56, y + 22), value, fill="#1f1a14", font=body_font if label != "Email" else mono_font)
        y += 68 if label in {"Affiliation", "Outbound place", "Place", "Place (informal)"} else 58
        if y > height - 280:
            break

    if content.footnote:
        draw.text((56, height - 250), content.footnote, fill="#8b4513", font=small_font)

    draw.line([56, height - 200, width - 56, height - 200], fill="#d8d0c4", width=2)
    for bar_x in range(56, width - 56, 7):
        if rng.random() > 0.35:
            h = rng.randint(50, 110)
            draw.rectangle([bar_x, height - 150, bar_x + 4, height - 150 + h], fill="#222")

    draw.text((56, height - 32), f"Fixture {index + 1:02d} · {content.scenario}", fill="#6a645a", font=small_font)
    return img


def write_ticket_pdf(content: TicketContent, path: Path) -> None:
    pdf = FPDF(orientation="P", unit="mm", format="A4")
    pdf.set_auto_page_break(auto=True, margin=14)
    pdf.add_page()
    pdf.set_font("Helvetica", "B", 16)
    pdf.cell(0, 10, "COMPUTE '26 - TRAVEL TICKET", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
    pdf.set_font("Helvetica", "", 11)
    pdf.cell(0, 7, f"Scenario: {content.scenario.upper()} - PDF fixture", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
    pdf.ln(4)

    pdf.set_font("Helvetica", "B", 10)
    for label, value in content.lines:
        pdf.set_text_color(100, 95, 85)
        pdf.cell(0, 5, label.upper(), new_x=XPos.LMARGIN, new_y=YPos.NEXT)
        pdf.set_text_color(30, 25, 15)
        pdf.set_font("Helvetica", "", 11)
        safe = value.encode("latin-1", errors="replace").decode("latin-1")
        pdf.multi_cell(0, 5, safe)
        pdf.ln(2)
        pdf.set_font("Helvetica", "B", 10)

    if content.footnote:
        pdf.ln(3)
        pdf.set_text_color(130, 70, 30)
        pdf.set_font("Helvetica", "I", 10)
        pdf.multi_cell(0, 5, content.footnote)

    pdf.output(str(path))


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate synthetic ticket PNG/PDF fixtures for agent import tests.")
    parser.add_argument("--registrations", type=Path, default=DEFAULT_IN, help="JSON array from export-registrations.mjs")
    parser.add_argument("--csv", type=Path, help="Earnings or registrations CSV (name,email,affiliation,category)")
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT, help="Output directory")
    parser.add_argument("--limit", type=int, default=50, help="Number of tickets")
    parser.add_argument("--seed", type=int, default=26, help="RNG seed")
    parser.add_argument("--clean", action="store_true", help="Remove existing PNG/PDF/manifest in output dir first")
    args = parser.parse_args()

    if args.csv:
        if not args.csv.exists():
            raise SystemExit(f"CSV not found: {args.csv}")
        travellers = load_travellers_from_csv(args.csv, args.limit)
        fixture = ROOT / "fixtures" / "registrations.json"
        fixture.parent.mkdir(parents=True, exist_ok=True)
        fixture.write_text(
            json.dumps(
                [
                    {
                        "name": person.name,
                        "email": person.email,
                        "affiliation": person.affiliation,
                        "category": person.category,
                        "status": "done",
                    }
                    for person in travellers
                ],
                indent=2,
            )
            + "\n",
            encoding="utf-8",
        )
    else:
        if not args.registrations.exists():
            raise SystemExit(
                f"Missing {args.registrations}. Pass --csv or run:\n"
                "  CONVENE_SESSION=… node scripts/export-registrations.mjs --limit 50"
            )
        travellers = load_travellers(args.registrations, args.limit)

    args.out.mkdir(parents=True, exist_ok=True)
    if args.clean:
        for pattern in ("*.png", "*.pdf", "manifest.json"):
            for path in args.out.glob(pattern):
                path.unlink()

    manifest = []
    rng = random.Random(args.seed)
    counts = {"pickup": 0, "drop": 0, "both": 0, "unclear": 0, "png": 0, "pdf": 0}

    for index, person in enumerate(travellers):
        content = build_ticket_content(person, index, rng)
        ext = content.format
        filename = f"{index + 1:02d}-{slug_email(person.email)}.{ext}"
        path = args.out / filename

        if ext == "png":
            image = draw_ticket_png(content, index, rng)
            image.save(path, format="PNG", optimize=True)
        else:
            write_ticket_pdf(content, path)

        counts[content.scenario] += 1
        counts[ext] += 1
        manifest.append(
            {
                "file": filename,
                "format": ext,
                "scenario": content.scenario,
                "desk_hint": content.desk_hint or content.footnote,
                "name": person.name,
                "email": person.email,
                "affiliation": person.affiliation,
                "category": person.category,
            }
        )

    summary = {
        "generated_at": datetime.now().isoformat(timespec="seconds"),
        "count": len(manifest),
        "by_scenario": {k: counts[k] for k in ("pickup", "drop", "both", "unclear")},
        "by_format": {"png": counts["png"], "pdf": counts["pdf"]},
        "tickets": manifest,
    }
    (args.out / "manifest.json").write_text(json.dumps(summary, indent=2) + "\n", encoding="utf-8")
    print(
        f"Wrote {len(manifest)} tickets to {args.out} "
        f"(png {counts['png']}, pdf {counts['pdf']}; "
        f"pickup {counts['pickup']}, drop {counts['drop']}, both {counts['both']}, unclear {counts['unclear']})"
    )


if __name__ == "__main__":
    main()