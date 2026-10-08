"""Central configuration for the RecruitaX AI analysis service.

Everything tunable lives here so the scoring rubric is auditable in one place
(useful for the FYP report) instead of scattered across the analysis modules.
"""
from __future__ import annotations

import os


def _env_str(key: str, default: str) -> str:
    value = os.environ.get(key, "").strip()
    return value or default


def _env_int(key: str, default: int) -> int:
    try:
        return int(os.environ.get(key, "").strip())
    except (TypeError, ValueError):
        return default


def _env_float(key: str, default: float) -> float:
    try:
        return float(os.environ.get(key, "").strip())
    except (TypeError, ValueError):
        return default


# ── Emotion → binary confidence mapping ──────────────────────────────────────
# DeepFace's FER2013 head emits seven emotion probabilities per frame. RecruitaX
# reports exactly TWO classes, so those seven are summed into these buckets
# before any score is produced. The raw seven are still returned inside the
# timeline for the written report, but no score and no UI reads them.
CONFIDENT_EMOTIONS: tuple[str, ...] = ("happy", "neutral")
NOT_CONFIDENT_EMOTIONS: tuple[str, ...] = ("fear", "sad", "angry", "disgust", "surprise")
ALL_EMOTIONS: tuple[str, ...] = CONFIDENT_EMOTIONS + NOT_CONFIDENT_EMOTIONS

LABEL_CONFIDENT = "Confident"
LABEL_NOT_CONFIDENT = "Not Confident"

# emotion_score >= this (0-100) classifies the answer as Confident.
CONFIDENCE_THRESHOLD = _env_float("CONFIDENCE_THRESHOLD", 50.0)

# ── Models ───────────────────────────────────────────────────────────────────
WHISPER_MODEL = "base"  # Supported model for this installation.
WHISPER_DEVICE = _env_str("WHISPER_DEVICE", "cpu")
WHISPER_COMPUTE = _env_str("WHISPER_COMPUTE", "int8")      # int8 keeps CPU RAM low
WHISPER_LANGUAGE = _env_str("WHISPER_LANGUAGE", "en")

SBERT_MODEL = _env_str("SBERT_MODEL", "sentence-transformers/all-MiniLM-L6-v2")

# Grammatical-acceptability model (CoLA). Replaces LanguageTool, which needs a
# Java runtime that is not available in this environment.
GRAMMAR_MODEL = _env_str("GRAMMAR_MODEL", "textattack/roberta-base-CoLA")

# DeepFace face detector. "opencv" is the only backend guaranteed to be present
# without extra downloads, and it is the fastest on CPU.
FACE_DETECTOR = _env_str("FACE_DETECTOR", "opencv")

# ── Media extraction ─────────────────────────────────────────────────────────
AUDIO_SAMPLE_RATE = 16_000        # what Whisper expects
FRAME_FPS = _env_float("FRAME_FPS", 1.0)    # frames sampled per second of video
FRAME_HEIGHT = _env_int("FRAME_HEIGHT", 480)
MAX_FRAMES = _env_int("MAX_FRAMES", 240)    # hard cap so a long answer cannot stall the run
FFMPEG_TIMEOUT = _env_int("FFMPEG_TIMEOUT", 180)

# ── NLP rubric ───────────────────────────────────────────────────────────────
# Raw SBERT cosine between a candidate answer and a model answer clusters around
# 0.3-0.6 even when the answer is good, so the raw value is calibrated onto
# 0-100 rather than used directly.
SIMILARITY_FLOOR = _env_float("SIMILARITY_FLOOR", 0.15)
SIMILARITY_CEILING = _env_float("SIMILARITY_CEILING", 0.75)

# Cosine alone measures *topic*, not command of the topic: "I'm not really sure
# how hooks work" sits close to a model answer about hooks because both are about
# hooks. Keyword coverage separates them (an answer that actually explains the
# concept uses the concept's vocabulary), so relevance blends the two. Expecting
# full term overlap is unreasonable — a strong answer in the candidate's own words
# covers roughly a third of the reference terms — hence the floor and ceiling.
RELEVANCE_COSINE_SHARE = _env_float("RELEVANCE_COSINE_SHARE", 0.7)
COVERAGE_FLOOR_PCT = _env_float("COVERAGE_FLOOR_PCT", 10.0)
COVERAGE_CEILING_PCT = _env_float("COVERAGE_CEILING_PCT", 45.0)

IDEAL_WORDS_MIN = _env_int("IDEAL_WORDS_MIN", 80)
IDEAL_WORDS_MAX = _env_int("IDEAL_WORDS_MAX", 200)
IDEAL_SENTENCES_MIN = _env_int("IDEAL_SENTENCES_MIN", 6)
IDEAL_SENTENCES_MAX = _env_int("IDEAL_SENTENCES_MAX", 12)

NLP_WEIGHTS = {
    "similarity": 0.45,   # is the answer on-topic and substantive
    "completeness": 0.25,  # is it developed enough
    "grammar": 0.20,      # is it well formed
    "lexical": 0.10,      # vocabulary range
}

# ── Voice rubric ─────────────────────────────────────────────────────────────
IDEAL_WPM_MIN = _env_float("IDEAL_WPM_MIN", 120.0)
IDEAL_WPM_MAX = _env_float("IDEAL_WPM_MAX", 160.0)

PAUSE_THRESHOLD_SECS = _env_float("PAUSE_THRESHOLD_SECS", 0.6)
FILLER_WORDS = (
    "um", "uh", "erm", "er", "ah", "hmm", "mmm",
    "like", "basically", "actually", "literally",
    "you know", "i mean", "sort of", "kind of", "kinda", "sorta",
)

VOICE_WEIGHTS = {
    "pace": 0.35,
    "fluency": 0.30,     # pauses + fillers
    "clarity": 0.20,     # loudness level and consistency
    "expressiveness": 0.15,  # pitch variation; monotone reads as unsure
}

PITCH_FMIN = 65.0
PITCH_FMAX = 400.0

# ── Service ──────────────────────────────────────────────────────────────────
SERVICE_NAME = "recruitax-ai"
SERVICE_VERSION = "1.0.0"

# Node passes absolute paths from its own uploads directory. Restricting reads
# to this root stops an arbitrary-file-read if the endpoint is ever exposed.
ALLOWED_MEDIA_ROOT = _env_str("ALLOWED_MEDIA_ROOT", "")
