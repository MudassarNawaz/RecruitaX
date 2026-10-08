#!/usr/bin/env bash
# RecruitaX AI Service — one-time setup (Linux / macOS / Git Bash)
#
#   bash setup.sh
#
# See setup.ps1 for why the venv uses --system-site-packages and pins numpy<2.3.
set -euo pipefail
cd "$(dirname "$0")"

echo "== RecruitaX AI Service setup =="

PY_BOOT="${PYTHON:-python3}"
command -v "$PY_BOOT" >/dev/null 2>&1 || PY_BOOT=python

if [ ! -d .venv ]; then
  echo "Creating virtual environment..."
  "$PY_BOOT" -m venv .venv --system-site-packages
fi

# Windows venvs put the interpreter in Scripts/, POSIX ones in bin/
if [ -x .venv/Scripts/python.exe ]; then
  PY=.venv/Scripts/python.exe
else
  PY=.venv/bin/python
fi

echo "Upgrading pip..."
"$PY" -m pip install --upgrade pip --quiet

echo "Installing requirements (this can take several minutes)..."
"$PY" -m pip install -r requirements.txt

echo
echo "Verifying imports..."
"$PY" verify_setup.py

echo
echo "Setup complete. Start the service with:"
echo "  $PY -m uvicorn app.main:app --host 127.0.0.1 --port 8100"
echo
echo "The first start downloads model weights (~1-2 GB) and needs internet."
