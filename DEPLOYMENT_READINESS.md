# RecruitaX deployment readiness review

## Update: 23 September 2026

Admin AI Settings now persist supported Whisper model/language choices, semantic similarity share, minimum transcript length, and separate audio/video diagnostics. The page distinguishes unsaved model choices from the active model. Model changes require saving and restarting the AI service; readiness rejects a model mismatch. Settings apply to future analysis runs, not historical scores.

Generated references must be concrete example answers, not generic grading instructions. HR must review job-specific questions and examples before use. Missing/short or unsupported-language evidence is retained for manual review without manufacturing a zero score. Audio measurements and sampled-frame checks appear separately and never contribute to ranking; emotion/confidence inference is not enabled.

Latest verification: 14 AI-client checks, 22 isolated-database integration checks, 20 Python unit tests, backend security checks, frontend production build, and eight PDF margin checks passed. The live local service reports ready. Browser interaction/screenshot verification and a fresh end-to-end interview remain outstanding; these tests do not establish model accuracy.

Local workflow: run `npm.cmd run dev` in `backend`; in development, backend startup automatically launches the local AI service after database initialization. Wait for **Application startup complete**, then run `npm.cmd run check:ai`. Start the frontend separately with `npm.cmd run dev` in `frontend`. `npm.cmd run dev:ai` remains available for manual AI startup; use `-- --offline` only when the model is already cached. Review a new job's generated questions and example answers, explicitly invite a candidate, complete the interview, and inspect transcripts and diagnostics before judging the score. The earlier 3.8 result was not recalculated in this update and is not validated evidence of candidate ability.

The earlier review below records the preceding baseline; its test counts are superseded by this update.

21 September 2026. **Improved development baseline; not yet approved for industry hiring.**

The proposal and the current authentication, storage, notifications, question-bank access, analysis pipeline and report paths were inspected. This is not an exhaustive penetration test, legal review or browser/end-to-end production certification.

## Implemented in this pass

- Removed public static serving of candidate CVs, photos and interview recordings. The authenticated media API issues five-minute exact-file tickets; downloads re-check current account status/version and owner/HR/admin authorization. Video Range requests are supported. The primary session token is not placed in media URLs.
- Candidate/HR pages request these tickets; CVs download as attachments. Profile images and video use private URLs. Tickets remain bearer capabilities until expiry: never log query strings, share tickets or permit proxy caching.
- Notification sockets must authenticate before subscription; a token cannot subscribe to another user ID. Session validity is rechecked before notification delivery. Frontend sockets close on session changes.
- Candidates cannot request question-bank model answers. Existing candidate report redaction and job ownership checks remain.
- Added bounded authentication-request throttling and bounded login-failure state. Database/authentication outages return service errors instead of pretending every session is invalid.
- Production Node startup now listens; invalid security configuration or migration failure stops startup. Vercel serverless backend deployment is rejected because this architecture relies on persistent files, WebSockets and detached analysis. Static frontend hosting remains possible.
- Remote PostgreSQL connections verify TLS certificates. Local loopback database development remains supported. Review any `sslmode` URL options so they do not override verification; use `NODE_EXTRA_CA_CERTS` for a private CA.
- AI API has shared-key protection when configured, rejects non-loopback requests without a key, and requires a key/root in production. Path checks reject sibling-directory traversal. Media parsing is bounded and restricted to local file/pipe protocols.
- New scoring is content-only and explicit about missing evidence and unvalidated relevance. See MODEL_VALIDATION.md. Inference concurrency is bounded within a Python process; this is not a durable work queue.
- External transcript summaries require explicit opt-in. Private uploads, artifacts and Python virtual environments are ignored by git. Existing historical Git content, if any, is not removed by `.gitignore`.
- Installed compatible dependency security updates with lifecycle scripts disabled; no forced major upgrades.

## Verified locally

- `backend`: `npm.cmd run test:reports` — 21 integration checks, isolated temporary PostgreSQL schema, no real emails or real model calls. Covers authentication/Google signature checks, private files, socket identity, report scopes, HR decisions, content-only aggregation and AI-outage start/retry safeguards.
- `backend`: `npm.cmd run test:ai-client` — 11 checks for readiness, connection failures, timeouts, service-key mismatch and incompatible/invalid AI responses.
- Live local recovery: all five saved responses in the failed `worker` interview were transcribed/scored using the cached models, analysis completed with no error, and the application remained under HR review. This demonstrates pipeline operation, not score accuracy. See `AI_ANALYSIS_TROUBLESHOOTING.md`.
- `backend`: `npm.cmd run test:security` — rate-limit boundaries/expiry/capacity, media path checks and fail-closed production startup.
- `ai-service`: `.\.venv\Scripts\python.exe -m unittest test_safety test_evaluate -v` — 11 tests; no model download/inference. Covers missing/NaN evidence, path confinement, service authentication, ASR prompting, metrics and data leakage checks.
- `frontend`: `npm.cmd run build` — TypeScript and Vite production build pass.
- PDF layout regression: eight generated fixtures pass text-within-margin checks, including long transcripts and multipage reports.
- Dependency audit after compatible fixes: backend reports zero advisories; frontend retains two moderate findings for `react-router`/`react-router-dom`. npm's recommended fix requires Router 7; project instructions currently require Router 6. This needs an explicitly approved migration and route/auth regression checks. Do not use `audit fix --force` blindly.

Not verified: live applicant model accuracy, real Google consent screens, email deliverability, multi-instance operation, restore drills, browser interaction/screenshots of all roles, or an industry pilot. Tests do not prove freedom from vulnerabilities. Python dependencies/model artifacts still need a separate advisory/license review.

## Restart together after this update

Stop the existing frontend and backend terminals with Ctrl+C, then restart them. Backend development startup launches the local AI service automatically; wait for its startup-complete message before checking readiness. Do not kill unrelated processes or launch duplicate listeners.

```powershell
# Terminal 1, from the repository root
cd backend
npm.cmd run dev

# Terminal 2, from the repository root
cd frontend
npm.cmd run dev
```

Leave `NODE_ENV=development` locally. Development AI may run without a service key only on loopback. The backend's local supervisor uses the shared launcher, which reads `backend/.env` and passes the service key and uploads root to Python. The `ai-service/start.ps1` / `start.sh` scripts and `backend` command `npm.cmd run dev:ai` remain available for manual startup. Direct `uvicorn` invocation requires setting those variables yourself. No actual secret values were changed. See `AI_ANALYSIS_TROUBLESHOOTING.md` for setup and recovery.

## Before a hosted staging environment

1. Choose a persistent Node host and persistent AI worker, not the existing backend serverless recipe. Keep the AI port private. Use one shared persistent uploads volume with correct path mapping, or implement authenticated object storage for separate hosts. `UPLOAD_DIR` controls Node's root; Python's `ALLOWED_MEDIA_ROOT` must resolve the same recordings.
2. Set Node `NODE_ENV=production`, HTTPS `FRONTEND_URL`, secure `JWT_SECRET`, `SEED_DEMO_DATA=false`, `ANALYSIS_SERVICE_URL` and a random `ANALYSIS_API_KEY` of at least 32 characters. Set the same key, `APP_ENV=production` and `ALLOWED_MEDIA_ROOT` on Python. Store these in the hosting secret manager, never frontend `VITE_*` variables.
3. Serve HTTPS/WSS, restrict CORS to the deployed frontend, set `VITE_API_URL`/`VITE_WS_URL`, and configure Google's exact deployed origins. Keep Google's client secret, if any, private; the public client ID is not a secret.
4. Configure the exact reverse proxy addresses in `TRUST_PROXY`. Add a shared edge/database rate limiter before scaling replicas. Current per-process limits reset on restart and are not distributed protection.
5. Rotate all keys/passwords previously exposed in screenshots, logs or commits. Deactivate demo/test identities; set up a real admin email and stronger administrator authentication. Audit repository history separately.
6. Back up PostgreSQL and uploads, test restoration, apply migrations in staging first, and avoid concurrent startup migrations from multiple replicas. Use a least-privilege runtime DB account with a separate migration process before production.
7. Restart dev processes after dependency updates. The frontend install reported a locked Windows native-library cleanup warning; the subsequent fresh build passed. Do not delete broad directories or kill unrelated processes to address that warning.

## Remaining launch gates

- Obtain role-specific validation evidence and supervisor approval of revised methodology. Do not combine legacy multimodal results with new content-only results in hiring comparisons. Reassessment requires an explicit, auditable plan; no historical decisions were changed here.
- Resolve the remaining Router advisories and audit Python/model dependencies. Pin model revisions, review licenses, and document provenance. A clean Node audit is not a whole-system security assessment.
- Implement a durable bounded analysis worker queue, retries/backoff, crash recovery and idempotent processing for production concurrency. The current detached in-process runner and per-process inference lock are a development architecture, not an industry-scale queue.
- Add file-content validation, malware scanning/quarantine, upload/storage quotas and robust orphan cleanup/retention. MIME/extensions and size limits are not malware protection. Review applicant CV snapshots so future CV edits do not silently change historical application evidence.
- Version/freeze approved interview questions and reference rubrics. Review company onboarding/tenant isolation: the current default-company association is not a complete multi-company enterprise model.
- Add privacy notices, retention/deletion workflows, consent records, access audit logs, administrator MFA, incident procedures and candidate correction/appeal paths. Have appropriate specialists assess your deployment jurisdiction and use case.
- Review session design: current client-stored JWTs and local logout are not equivalent to centrally revoking every session. Password changes/deactivation revoke versions; implement explicit session/revocation policy before production.
- Perform manual browser QA (CV upload/view/download, photo preview, full interview video seek, socket reconnect, Google login and logout), accessibility checks, load tests, backup recovery and an independent security review.

Do not describe the platform as “industry-ready,” “bias-free” or a particular percent accurate until the relevant evidence exists.
