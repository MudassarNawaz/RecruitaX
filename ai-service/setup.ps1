# RecruitaX AI Service — one-time setup (Windows PowerShell)
#
#   powershell -ExecutionPolicy Bypass -File setup.ps1
#
# Creates an isolated virtual environment and installs the ML stack. The venv is
# created with --system-site-packages so the ~3 GB of torch / tensorflow /
# transformers already installed globally are reused rather than downloaded again.
# numpy is pinned below 2.3 inside the venv only, because numba (a librosa
# dependency) does not support numpy 2.4 — the global environment is untouched.

$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

Write-Host "== RecruitaX AI Service setup ==" -ForegroundColor Cyan

if (-not (Test-Path ".venv")) {
    Write-Host "Creating virtual environment..." -ForegroundColor Yellow
    python -m venv .venv --system-site-packages
}

$py = Join-Path $PSScriptRoot ".venv\Scripts\python.exe"
if (-not (Test-Path $py)) { throw "Virtual environment was not created at $py" }

Write-Host "Upgrading pip..." -ForegroundColor Yellow
& $py -m pip install --upgrade pip --quiet

Write-Host "Installing requirements (this can take several minutes)..." -ForegroundColor Yellow
& $py -m pip install -r requirements.txt

Write-Host ""
Write-Host "Verifying imports..." -ForegroundColor Yellow
& $py verify_setup.py

Write-Host ""
Write-Host "Setup complete. Start the service with:" -ForegroundColor Green
Write-Host "  .\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8100"
Write-Host ""
Write-Host "The first start downloads model weights (~1-2 GB) and needs internet." -ForegroundColor DarkGray
