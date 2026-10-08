# Running and recovering interview analysis

## What failed on 21 September 2026

The latest completed `worker` interview had five saved recordings, but every AI
request failed with `fetch failed`. A direct connection check confirmed
`ECONNREFUSED` on port 8100: the Python AI service was not running. This was not
a missing dataset, HR permission problem, or a need for model training.

After loading the existing cached models, the five saved recordings were analyzed
locally and a content-only score was stored. No re-recording, external transcript
summary, or HR selection/rejection was needed. A successful inference run does
not establish model accuracy; see `MODEL_VALIDATION.md` for that separate work.

## Start services locally

In development, the backend automatically launches the local Python AI service
after database initialization. Start the backend and frontend from the project
root:

```powershell
# Terminal 1: backend
cd backend
npm.cmd run dev

# Terminal 2: frontend
cd frontend
npm.cmd run dev
```

Keep both terminals running and wait for **Application startup complete** in the
backend terminal before testing. On a fresh machine, install the AI environment
with `ai-service/setup.ps1`; the first backend start may download model weights.
To manually launch the AI service separately, use `npm.cmd run dev:ai -- --offline`
from `backend` when models are already cached, or omit `--offline` to download
them.

In another backend terminal, run:

```powershell
npm.cmd run check:ai
```

It must say `AI ready: content-v2`. A listening port or `/health` alone is not
enough: transcription, the content model, and FFmpeg must be ready.

The local AI launcher loads `backend/.env`, shares `ANALYSIS_API_KEY` and
`UPLOAD_DIR` with Python, and uses the port in `ANALYSIS_SERVICE_URL`. It will
not start a duplicate if a compatible service is already running. The existing
`ai-service/start.ps1` and `start.sh` commands use the same launcher.

## Retry a previously failed interview

1. Check AI readiness as above.
2. Sign in as the HR owner, open the candidate review for the correct job, and
   use **Run analysis again** / **Re-run AI analysis** (administrators can also use the authorized API).
3. Wait for analysis to finish; CPU inference can take minutes. Refresh candidate
   feedback after completion. Saved recordings are reused.
4. HR reviews the evidence and explicitly selects or rejects the application.

Do not retry an interview already queued/running. Do not generate replacement
scores for missing recordings, inaudible speech, missing reference answers, or
model errors. Those cases need correction or human review.

## New safeguards

- Interview start checks ownership/HR invitation first, then AI readiness, before
  creating a recording session. A failed check leaves the invitation unchanged.
- HR retry checks completed status, ownership and readiness before resetting work.
- The analysis runner checks readiness again, since the service could stop after
  recording starts. Uploaded recordings are retained on failure.
- Connection, timeout, key-mismatch, unready and incompatible-service errors are
  distinguishable. Candidate start and completion screens show the useful error.
- A failed completion screen keeps polling so it detects an HR retry even if
  the notification socket disconnects.

## Verification for this fix

- Eleven AI-client tests cover readiness, connection refusal, timeouts (including
  response-body timeout), service authentication, invalid responses and old models.
- Twenty-one isolated-database integration checks pass, including start/retry
  authorization, no mutation on AI outage, private media, reports and HR decisions.
- Backend security checks and frontend TypeScript/production build pass.
- Live local inference recovered all five saved answers, with completed analysis,
  100% progress, no analysis error, and the application still under HR review.
- This pass did not include an interactive browser recording test or establish
  hiring-score accuracy.

## Deployment

The local launcher is not a production supervisor. Host Python as a persistent,
private service with restart-on-failure, matching service credentials and access
to the same recordings volume. Keep Node running too. Restarting the backend
alone does not start Python. A durable worker queue/crash recovery is still a
deployment requirement; see `DEPLOYMENT_READINESS.md`.
