# RecruitaX AI Service — start the analysis API (Windows PowerShell)
#
#   powershell -ExecutionPolicy Bypass -File start.ps1
#
# Uses the shared launcher so backend/.env supplies the same service key,
# port and uploads root. Pass --offline for previously downloaded models.

$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

& node (Join-Path $PSScriptRoot "..\backend\start-ai.js") @args
exit $LASTEXITCODE
