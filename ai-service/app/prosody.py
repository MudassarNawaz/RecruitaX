"""Vocal delivery analysis (proposal §1.3.3).

Librosa supplies the acoustic features (pitch contour, RMS energy); Whisper's
word timings supply the temporal ones (speaking rate, pause structure). The four
sub-scores below are combined into one voice score and, like the facial branch,
reduced to the same two labels — Confident / Not Confident — so the two
modalities speak the same language instead of reporting different vocabularies.

Every threshold is declared in ``config`` so the rubric can be cited directly.
"""
from __future__ import annotations

import logging
import math
import re
from typing import Any

from . import config

log = logging.getLogger(__name__)

_librosa = None
_load_error: str | None = None


def warmup() -> None:
    """Import Librosa eagerly — it costs several seconds and compiles numba JIT."""
    global _librosa, _load_error
    if _librosa is not None:
        return
    try:
        import librosa

        _librosa = librosa
        _load_error = None
        log.info("librosa %s ready", librosa.__version__)
    except Exception as exc:
        _load_error = str(exc)
        log.error("librosa failed to load: %s", exc)


def status() -> dict[str, Any]:
    return {
        "name": "Librosa prosody",
        "loaded": _librosa is not None,
        "version": getattr(_librosa, "__version__", None),
        "error": _load_error,
        "classes": [config.LABEL_CONFIDENT, config.LABEL_NOT_CONFIDENT],
    }


# ── Scoring primitives ───────────────────────────────────────────────────────

def _band_score(value: float, low: float, high: float, falloff: float, floor: float = 15.0) -> float:
    """100 inside [low, high]; linear decay outside, clamped at ``floor``."""
    if low <= value <= high:
        return 100.0
    distance = low - value if value < low else value - high
    return max(floor, 100.0 - distance * falloff)


def _ramp_score(value: float, best: float, worst: float) -> float:
    """100 at ``best``, 0 at ``worst``, linear between. Works in either direction."""
    if best == worst:
        return 100.0
    ratio = (value - best) / (worst - best)
    return max(0.0, min(100.0, 100.0 * (1.0 - ratio)))


# ── Feature extraction ───────────────────────────────────────────────────────

def _acoustics(audio_path: str) -> dict[str, Any]:
    """Pitch and loudness statistics over the voiced parts of the answer."""
    librosa = _librosa
    y, sr = librosa.load(audio_path, sr=config.AUDIO_SAMPLE_RATE, mono=True)
    if y.size == 0:
        raise ValueError("Audio track is empty.")

    import numpy as np

    # Loudness. RMS over ~32 ms windows; only frames above the noise floor count,
    # so silence between sentences does not drag the average down.
    rms = librosa.feature.rms(y=y, frame_length=512, hop_length=256)[0]
    voiced_rms = rms[rms > max(1e-4, float(np.percentile(rms, 35)))]
    mean_rms = float(np.mean(voiced_rms)) if voiced_rms.size else float(np.mean(rms))
    rms_cv = float(np.std(voiced_rms) / (np.mean(voiced_rms) + 1e-9)) if voiced_rms.size else 1.0

    # Pitch. yin is deterministic and far cheaper than pyin on CPU.
    pitch_mean = pitch_std = pitch_cv = 0.0
    try:
        f0 = librosa.yin(
            y,
            fmin=config.PITCH_FMIN,
            fmax=config.PITCH_FMAX,
            sr=sr,
            frame_length=2048,
        )
        # yin always returns a value, so drop the ones that are clearly unvoiced.
        voiced = f0[(f0 > config.PITCH_FMIN * 1.05) & (f0 < config.PITCH_FMAX * 0.95)]
        if voiced.size > 4:
            pitch_mean = float(np.mean(voiced))
            pitch_std = float(np.std(voiced))
            pitch_cv = pitch_std / (pitch_mean + 1e-9)
    except Exception as exc:
        log.debug("pitch extraction failed: %s", exc)

    # Silence ratio straight from the waveform — independent of Whisper.
    silence_ratio = float(np.mean(rms <= max(1e-4, float(np.percentile(rms, 20)))))

    return {
        "mean_rms": round(mean_rms, 5),
        "energy_db": round(20.0 * math.log10(mean_rms + 1e-9), 2),
        "rms_variation": round(rms_cv, 3),
        "pitch_mean_hz": round(pitch_mean, 2),
        "pitch_std_hz": round(pitch_std, 2),
        "pitch_variation": round(pitch_cv, 3),
        "silence_ratio": round(silence_ratio, 3),
        "duration_secs": round(float(y.size) / sr, 2),
    }


def _count_fillers(transcript: str) -> tuple[int, list[str]]:
    """Count filler words/phrases. Multi-word fillers are matched first."""
    text = " " + re.sub(r"[^a-z\s']", " ", transcript.lower()) + " "
    text = re.sub(r"\s+", " ", text)
    found: list[str] = []
    total = 0
    # Longest first so "you know" is not double-counted as "know".
    for filler in sorted(config.FILLER_WORDS, key=len, reverse=True):
        pattern = r"(?<!\w)" + re.escape(filler) + r"(?!\w)"
        hits = len(re.findall(pattern, text))
        if hits:
            total += hits
            found.append(f"{filler} x{hits}")
            text = re.sub(pattern, " ", text)
    return total, found


def _pauses(words: list[dict[str, Any]]) -> dict[str, Any]:
    """Silent gaps between consecutive words, from Whisper's word timings."""
    gaps = []
    for previous, current in zip(words, words[1:]):
        gap = float(current["start"]) - float(previous["end"])
        if gap >= config.PAUSE_THRESHOLD_SECS:
            gaps.append(round(gap, 2))
    return {
        "count": len(gaps),
        "total_secs": round(sum(gaps), 2),
        "longest_secs": round(max(gaps), 2) if gaps else 0.0,
    }


# ── Public entry point ───────────────────────────────────────────────────────

def analyze(audio_path: str | None, speech: dict[str, Any], duration_secs: float) -> dict[str, Any]:
    """Score vocal delivery for one answer."""
    if _librosa is None:
        return _unavailable(_load_error or "Librosa not loaded")
    if not audio_path:
        return _unavailable("No audio track was decoded from the recording.")

    try:
        acoustics = _acoustics(audio_path)
    except Exception as exc:
        return _unavailable(f"Acoustic analysis failed: {exc}")

    duration = acoustics["duration_secs"] or duration_secs or 0.0
    if duration <= 0:
        return _unavailable("Recording has no measurable duration.")

    transcript = speech.get("transcript") or ""
    words = speech.get("words") or []
    word_count = int(speech.get("word_count") or len(transcript.split()))

    # ── Pace ─────────────────────────────────────────────────────────────────
    # Measured over the span the candidate was actually talking, so a long pause
    # before starting to answer does not read as slow speech.
    speech_start = float(speech.get("speech_start") or 0.0)
    speech_end = float(speech.get("speech_end") or 0.0)
    speaking_span = max(speech_end - speech_start, 0.0) or duration
    wpm = (word_count / speaking_span * 60.0) if speaking_span > 0 else 0.0

    if word_count < 5:
        # Too little speech to rate delivery on.
        return {
            "available": True,
            "reason": "Not enough speech to assess vocal delivery.",
            "voice_score": 0.0,
            "confidence_label": config.LABEL_NOT_CONFIDENT,
            "wpm": round(wpm, 1),
            "metrics": {**acoustics, "word_count": word_count},
            "components": {},
            "fillers": {"count": 0, "detail": []},
            "pauses": {"count": 0, "total_secs": 0.0, "longest_secs": 0.0},
        }

    pace_score = _band_score(wpm, config.IDEAL_WPM_MIN, config.IDEAL_WPM_MAX, falloff=1.2)

    # ── Fluency: pauses + fillers ────────────────────────────────────────────
    pauses = _pauses(words)
    pause_ratio = pauses["total_secs"] / duration if duration > 0 else 0.0
    pause_score = _ramp_score(pause_ratio, best=0.08, worst=0.45)

    filler_count, filler_detail = _count_fillers(transcript)
    fillers_per_100 = (filler_count / word_count * 100.0) if word_count else 0.0
    filler_score = _ramp_score(fillers_per_100, best=1.0, worst=10.0)

    fluency_score = 0.5 * pause_score + 0.5 * filler_score

    # ── Clarity: is the voice at a good level, and is it steady ──────────────
    # -30..-14 dBFS is the comfortable band for a laptop or headset microphone.
    level_score = _band_score(acoustics["energy_db"], -30.0, -14.0, falloff=4.0)
    consistency_score = _ramp_score(acoustics["rms_variation"], best=0.35, worst=1.2)
    # Whisper's token confidence corroborates intelligibility from a second angle.
    intelligibility = float(speech.get("avg_word_confidence") or 0.0) * 100.0
    clarity_score = (
        0.45 * level_score
        + 0.30 * consistency_score
        + 0.25 * (intelligibility if intelligibility > 0 else level_score)
    )

    # ── Expressiveness: flat delivery reads as unsure ────────────────────────
    expressiveness_score = _band_score(
        acoustics["pitch_variation"], 0.10, 0.32, falloff=250.0, floor=20.0
    )

    weights = config.VOICE_WEIGHTS
    voice_score = (
        weights["pace"] * pace_score
        + weights["fluency"] * fluency_score
        + weights["clarity"] * clarity_score
        + weights["expressiveness"] * expressiveness_score
    )
    voice_score = round(max(0.0, min(100.0, voice_score)), 2)

    return {
        "available": True,
        "reason": None,
        "voice_score": voice_score,
        # Same two classes as the facial branch, per the binary-confidence model.
        "confidence_label": (
            config.LABEL_CONFIDENT if voice_score >= config.CONFIDENCE_THRESHOLD
            else config.LABEL_NOT_CONFIDENT
        ),
        "wpm": round(wpm, 1),
        "components": {
            "pace": round(pace_score, 2),
            "fluency": round(fluency_score, 2),
            "clarity": round(clarity_score, 2),
            "expressiveness": round(expressiveness_score, 2),
            "pause_score": round(pause_score, 2),
            "filler_score": round(filler_score, 2),
        },
        "metrics": {
            **acoustics,
            "word_count": word_count,
            "speaking_span_secs": round(speaking_span, 2),
            "pause_ratio": round(pause_ratio, 3),
            "fillers_per_100_words": round(fillers_per_100, 2),
        },
        "fillers": {"count": filler_count, "detail": filler_detail},
        "pauses": pauses,
    }


def unavailable(reason: str) -> dict[str, Any]:
    """Shape returned when vocal analysis could not run — used by main.py's guard."""
    return {
        "available": False,
        "reason": reason,
        "voice_score": None,
        "confidence_label": None,
        "wpm": None,
        "components": {},
        "metrics": {},
        "fillers": {"count": 0, "detail": []},
        "pauses": {"count": 0, "total_secs": 0.0, "longest_secs": 0.0},
    }


_unavailable = unavailable  # internal alias


__all__ = ["analyze", "warmup", "status", "unavailable"]
