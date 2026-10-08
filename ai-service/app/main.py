"""Private RecruitaX answer-analysis API. HR remains the decision maker."""
from __future__ import annotations
import hmac
import logging
import os
import threading
import time
import base64
import binascii
import tempfile
from pathlib import Path
from contextlib import asynccontextmanager
from typing import Any, Literal

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field, ConfigDict
from . import config, fusion, media, nlp, speech, diagnostics

logging.basicConfig(level=os.environ.get("LOG_LEVEL", "INFO"))
log = logging.getLogger("recruitax.ai")
_started_at = time.time()
_inference_lock = threading.Lock()


@asynccontextmanager
async def lifespan(_: FastAPI):
    production = os.environ.get("NODE_ENV") == "production" or os.environ.get("APP_ENV") == "production"
    if production and (len(os.environ.get("ANALYSIS_API_KEY", "")) < 32 or not config.ALLOWED_MEDIA_ROOT):
        raise RuntimeError("Production requires ANALYSIS_API_KEY (32+ characters) and ALLOWED_MEDIA_ROOT.")
    for name, warm in (("whisper", speech.warmup), ("nlp", nlp.warmup)):
        began = time.time()
        warm()
        log.info("%s warmup completed in %.1fs", name, time.time() - began)
    yield


app = FastAPI(title="RecruitaX Answer Analysis", version=config.SERVICE_VERSION, lifespan=lifespan)


@app.middleware("http")
async def private_service(request: Request, call_next):
    if request.url.path != "/health":
        secret = os.environ.get("ANALYSIS_API_KEY", "")
        production = os.environ.get("NODE_ENV") == "production" or os.environ.get("APP_ENV") == "production"
        if secret:
            if not hmac.compare_digest(request.headers.get("x-analysis-key", ""), secret):
                return JSONResponse({"detail": "Service authentication required."}, status_code=401)
        elif production or not request.client or request.client.host not in ("127.0.0.1", "::1"):
            return JSONResponse({"detail": "Configure service authentication."}, status_code=503)
    return await call_next(request)


class Weights(BaseModel):
    nlp: float = Field(100, ge=0, le=100)
    emotion: float = Field(0, ge=0, le=100)
    voice: float = Field(0, ge=0, le=100)


class AnalysisOptions(BaseModel):
    model_config = ConfigDict(extra='forbid')
    speech_model: Literal['base'] = 'base'
    transcription_language: Literal['en', 'ur', 'auto'] = 'en'
    semantic_weight: int = Field(70, ge=50, le=100, strict=True)
    min_transcript_words: int = Field(5, ge=1, le=50, strict=True)
    audio_diagnostics: bool = Field(True, strict=True)
    video_diagnostics: bool = Field(True, strict=True)


class AnalyzeRequest(BaseModel):
    model_config = ConfigDict(protected_namespaces=())
    video_path: str = Field(..., max_length=2048)
    question: str = Field("", max_length=10000)
    model_answer: str = Field("", max_length=20000)
    response_id: str | None = None
    question_id: str | None = None
    interview_id: str | None = None
    weights: Weights = Field(default_factory=Weights)
    options: AnalysisOptions = Field(default_factory=AnalysisOptions)


class PracticeRequest(BaseModel):
    model_config = ConfigDict(protected_namespaces=())
    recording: str = Field(..., max_length=7_000_000)
    extension: Literal['.webm', '.mp4']
    question: str = Field(..., max_length=10000)
    model_answer: str = Field(..., max_length=20000)
    options: AnalysisOptions = Field(default_factory=AnalysisOptions)


@app.post('/analyze/practice')
def analyze_practice(payload: PracticeRequest) -> JSONResponse:
    try:
        recording = base64.b64decode(payload.recording, validate=True)
    except (ValueError, binascii.Error) as exc:
        raise HTTPException(status_code=422, detail='Invalid practice recording.') from exc
    if not recording or len(recording) > 5 * 1024 * 1024:
        raise HTTPException(status_code=413, detail='Practice recording must be at most 5 MB.')
    root = Path(config.ALLOWED_MEDIA_ROOT).resolve() if config.ALLOWED_MEDIA_ROOT else (Path(__file__).resolve().parents[2] / 'backend' / 'uploads').resolve()
    # FFmpeg needs a temporary file. The service owns its lifetime, including when
    # the browser disconnects. Nothing enters interview tables or media indexes.
    with tempfile.TemporaryDirectory(prefix='practice-', dir=root) as directory:
        source = Path(directory) / ('answer' + payload.extension)
        source.write_bytes(recording)
        return analyze_response(AnalyzeRequest(video_path=str(source), question=payload.question,
            model_answer=payload.model_answer, options=payload.options))


@app.get("/health")
def health() -> dict[str, Any]:
    return {"status": "ok", "service": config.SERVICE_NAME, "version": config.SERVICE_VERSION,
            "uptime_secs": round(time.time() - _started_at, 1)}


@app.get("/models/status")
def models_status() -> dict[str, Any]:
    detail = {"whisper": speech.status(), "sbert": nlp.status()["sbert"], "ffmpeg": media.probe_ffmpeg()}
    return {"ready": all(item.get("loaded", item.get("available", False)) for item in detail.values()),
            "scoring_version": fusion.SCORING_VERSION, "components": detail, "analysis_options_v1": True,
            "diagnostics_schema": "recording-v2-fluency",
            "disabled": ["facial_emotion", "vocal_confidence"], "requires_human_review": True}


@app.post("/analyze/response")
def analyze_response(payload: AnalyzeRequest) -> JSONResponse:
    if not _inference_lock.acquire(blocking=False):
        raise HTTPException(status_code=503, detail="Analysis service is busy; retry later.")
    began = time.time()
    extracted = None
    try:
        options = payload.options
        if options.speech_model != config.WHISPER_MODEL:
            raise HTTPException(status_code=409, detail='Selected Whisper model is not active. Restart the AI service with the selected model.')
        extracted = media.extract(payload.video_path, video_diagnostics=options.video_diagnostics)
        transcription = speech.transcribe(extracted.audio_path, language=options.transcription_language)
        if not transcription.get("available"):
            raise HTTPException(status_code=503, detail="Transcription unavailable; no score was produced.")
        if transcription.get('language', 'en') != 'en':
            result = {'available': False, 'nlp_score': None, 'reason': 'The current reference matcher supports English. Review this non-English transcript manually; no automatic score was produced.'}
        else:
            result = nlp.analyze(transcription["transcript"], payload.question, payload.model_answer,
                                 semantic_weight=options.semantic_weight, min_transcript_words=options.min_transcript_words)
        measured = {
            'audio': diagnostics.audio_measurements(extracted.audio_path, transcription, extracted.duration_secs) if options.audio_diagnostics else {'available': False, 'reason': 'Disabled by administrator.'},
            'video': extracted.video_diagnostics if options.video_diagnostics else {'available': False, 'reason': 'Disabled by administrator.'},
            'used_for_scoring': False,
        }
        disabled = {"available": False, "reason": "Disabled for recruitment assessment."}
        fused = fusion.fuse(result, disabled, disabled)
        return JSONResponse({
            "response_id": payload.response_id, "question_id": payload.question_id,
            "interview_id": payload.interview_id, "duration_secs": round(extracted.duration_secs, 2),
            "question_score": fused["question_score"], "nlp_score": fused["scores"]["nlp"],
            "emotion_score": None, "voice_score": None, "confidence_label": None,
            "wpm": measured['audio'].get('words_per_minute') if measured['audio'].get('available') else None,
            "transcript": transcription["transcript"], "speech": transcription,
            "nlp": result, "emotion": disabled, "voice": disabled, "fusion": fused,
            "diagnostics": measured, "settings": options.model_dump(),
            "media_warnings": extracted.warnings, "elapsed_secs": round(time.time() - began, 2),
        })
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Recording not found.") from exc
    except ValueError as exc:
        raise HTTPException(status_code=422, detail="Recording is invalid or outside the permitted media directory.") from exc
    finally:
        if extracted is not None:
            extracted.cleanup()
        _inference_lock.release()
