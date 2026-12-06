#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
VENV="$ROOT/scripts/.venv"
python3 -m venv "$VENV"
"$VENV/bin/pip" install --upgrade pip Pillow fpdf2
echo "Ticket generator venv ready: $VENV"