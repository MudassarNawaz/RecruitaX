#!/usr/bin/env bash
# RecruitaX AI Service — start the analysis API (Linux / macOS / Git Bash)
#
#   bash start.sh
#
# Shared launcher loads the backend service key, port and uploads root.
# Pass --offline only after the models have been downloaded.
set -euo pipefail
cd "$(dirname "$0")"

exec node ../backend/start-ai.js "$@"
