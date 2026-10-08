# Interview evidence and session observations

## Implemented on 2026-09-24

- Existing job-specific answer/transcript analysis remains advisory. HR records selection or rejection; no automatic decision was added.
- Existing audio/video diagnostics remain separate from the content score: detected word rate, pauses, pitch, signal level/clipping, sampled video decoding/brightness. The pause/filler heuristic is explicitly experimental, not a validated ability rating. A measured zero is now distinct from missing fluency data.
- New browser observations record page visibility, optional Fullscreen API changes, camera/microphone track interruptions and on/off switches, and observation start/stop. The pre-interview notice explains the collection.
- Candidate feedback and HR Candidate Review show the same authorized timeline, including when AI scoring fails. The completion screen offers a link to saved evidence even if analysis is incomplete.
- Admin Dashboard's System Monitor button now uses `ROUTES.ADMIN_MONITOR` (`/admin/monitor`).

## Start and manually check

1. Restart the backend with `npm run dev` in `backend`. Startup creates `interview_session_events` if it does not exist and automatically launches the local AI service in development. Wait for **Application startup complete**, restart the frontend dev server, and refresh the browser. No new model or dataset is required.
2. In Admin > AI Settings, enable audio and video recording diagnostics if desired, then save. These settings apply to new analysis runs, not historical results automatically.
3. In Admin Dashboard, click **System Monitor**. Verify the URL is `/admin/monitor` and the monitor page loads.
4. Use an HR-approved new interview. Read the recording notice and start. Switch tabs and return. Use **Toggle fullscreen**, then exit fullscreen. Toggle camera/microphone off and back on. Hardware disconnection should generate a track-ended event if the browser emits it.
5. Finish the interview. In candidate feedback and HR Candidate Review, verify **Session observations — not scored**, timestamps and matching event labels. Check the per-answer recording diagnostics and transcript.
6. Confirm the application awaits HR review until HR explicitly selects or rejects it. No page or camera event changes the answer-content score.
7. Check an older interview: it should say **No saved observations**, not invent historical events. If scoring fails, use **View saved answers and session observations** from the completion screen.

## Boundaries and reliability

- No emotion inference, RAVDESS integration, confidence/anxiety labels, gaze tracking or automatic cheating verdicts.
- Only the candidate owning an active session may append events. The owning candidate, job's HR manager and admins may read them. Responses never expose session tokens.
- Batch validation accepts only allowlisted events, UUID identifiers and elapsed milliseconds. At most 20 events per request and 1,000 per interview; retries are idempotent and writes are transactional.
- No other tab contents/URLs, keystrokes or biometric attributes are collected. Client-reported elapsed time and server receipt time are clearly distinguished.
- Events are best effort, not tamper-proof evidence. Abrupt browser closure, offline operation, browser throttling and device differences can cause missing/delayed events. Lack of events is not proof of continuous attention or recording.
- Browser F11/window fullscreen may not trigger the Fullscreen API. The provided optional button uses that API. Fullscreen is never required.
- Event upload failure does not block answer upload/completion. A warning is shown; retry is attempted while the interview is open. A completed interview cannot be modified through the event endpoint.
- The timeline is shown on review pages, not added to PDF reports or scoring inputs. Existing candidate recordings/results are not rewritten or backfilled.

## Verification

### Re-analysis troubleshooting (2026-09-24)

An `AI service is unreachable or still starting` error is not a selection-status restriction. Re-analysis requires a completed interview, the owning HR/admin account, and a ready AI service. To restart the local service, open a separate terminal in `backend`, run `npm run dev:ai -- --offline` (for already cached models), and keep it running. Wait for `Application startup complete`; `npm run check:ai` in another terminal verifies models, FFmpeg and service compatibility. If the models are not cached, use `npm run dev:ai` with internet access instead.

HR and candidate result pages now continue polling a queued/running re-analysis even when an older score exists. The older result is explicitly labelled while re-analysis runs or if it fails. The retry button is disabled during the active run. In local development, backend startup and AI readiness checks automatically recover the local AI service; use `npm run dev:ai -- --offline` only for manual startup with cached models. Two UI-state regression tests and 15 AI-client tests passed; frontend build passed. Live browser verification remains manual. No historical candidate scores or HR decisions were changed by this fix. Re-analysis cannot reconstruct old session events.

- Frontend TypeScript/production build passed.
- 23 backend unit checks passed (AI client, fluency and new session events).
- 23 PostgreSQL/HTTP integration checks passed in an isolated generated test schema, including event ownership, malformed requests, retry deduplication, finalized-session rejection, score independence and zero/null fluency.
- 25 Python AI-service regression tests passed without model downloads.
- Live browser/device verification and a visual screenshot were not available in this tool session; perform the manual checks above. Existing dark-theme tokens and shared UI primitives were retained.

Commands: `node --test test-session-events.js test-analysis-client.js test-fluency.js` and `npm run test:reports` in `backend`; `npm run build` in `frontend`; `.\.venv\Scripts\python.exe -m unittest test_configuration test_diagnostics_pitch test_safety test_evaluate` in `ai-service`.
