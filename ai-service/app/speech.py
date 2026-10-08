"""Speech-to-text (proposal §1.3.1).

Uses ``faster-whisper`` — the CTranslate2 port of OpenAI Whisper — because it
runs the same model roughly 4x faster on CPU at int8 with the same accuracy,
which matters when a candidate's answer has to be transcribed without a GPU.

Word-level timestamps are requested because ``prosody`` derives words-per-minute
and pause structure from them; without them WPM can only be guessed.
"""
from __future__ import annotations

import logging
from typing import Any

from . import config

log = logging.getLogger(__name__)

_model = None
_load_error: str | None = None


def warmup() -> None:
    """Load the Whisper weights once, at startup."""
    global _model, _load_error
    if _model is not None:
        return
    try:
        from faster_whisper import WhisperModel

        _model = WhisperModel(
            config.WHISPER_MODEL,
            device=config.WHISPER_DEVICE,
            compute_type=config.WHISPER_COMPUTE,
        )
        _load_error = None
        log.info(
            "faster-whisper '%s' ready (%s/%s)",
            config.WHISPER_MODEL, config.WHISPER_DEVICE, config.WHISPER_COMPUTE,
        )
    except Exception as exc:
        _load_error = str(exc)
        log.error("faster-whisper failed to load: %s", exc)


def status() -> dict[str, Any]:
    return {
        "name": f"faster-whisper ({config.WHISPER_MODEL})",
        "model": config.WHISPER_MODEL,
        "device": config.WHISPER_DEVICE,
        "compute_type": config.WHISPER_COMPUTE,
        "loaded": _model is not None,
        "error": _load_error,
    }


def _transcribe_with(model, audio_path: str, use_vad: bool, prompt: str | None, language=None):
    return model.transcribe(
        audio_path,
        language=None if language == 'auto' else (language or config.WHISPER_LANGUAGE),
        beam_size=5,
        word_timestamps=True,
        vad_filter=use_vad,
        condition_on_previous_text=False,
        # Priming the decoder with the question's own vocabulary. Without it,
        # Whisper renders domain jargon phonetically — "useState" became "uses
        # state" and "useCallback" became "use call back" in testing, which then
        # cost the candidate marks on grammar and keyword coverage for words they
        # had actually said correctly.
        initial_prompt=prompt or None,
    )


def build_prompt(question: str | None, model_answer: str | None) -> str | None:
    """Domain vocabulary hint for the decoder, drawn from the recruiter's own text.

    Deliberately built from the question and model answer rather than a fixed word
    list, so it adapts to whatever field the interview is for. Whisper's prompt
    window is 224 tokens, so this is truncated well inside that.
    """
    parts = [part.strip() for part in (question, model_answer) if part and part.strip()]
    if not parts:
        return None
    return " ".join(parts)[:600]



def transcribe(
    audio_path: str | None,
    question: str | None = None,
    model_answer: str | None = None,
    language: str | None = None,
) -> dict[str, Any]:
    """Transcribe one answer's audio into text plus word timings."""
    if _model is None:
        return _unavailable(_load_error or "Whisper model not loaded")
    if not audio_path:
        return _unavailable("No audio track was decoded from the recording.")

    # Never prime ASR with a reference answer: the transcript is evidence.
    prompt = None

    # VAD trims silence and improves timestamps, but it needs the bundled ONNX
    # model; if that is missing, transcribe without it rather than fail.
    try:
        segments_iter, info = _transcribe_with(_model, audio_path, True, prompt, language)
    except Exception as exc:
        log.warning("VAD-filtered transcription failed (%s); retrying without VAD", exc)
        try:
            segments_iter, info = _transcribe_with(_model, audio_path, False, prompt, language)
        except Exception as exc2:
            return _unavailable(f"Transcription failed: {exc2}")

    segments: list[dict[str, Any]] = []
    words: list[dict[str, Any]] = []
    try:
        for seg in segments_iter:  # generator — decoding happens here
            text = (seg.text or "").strip()
            segments.append({
                "start": round(float(seg.start or 0.0), 2),
                "end": round(float(seg.end or 0.0), 2),
                "text": text,
            })
            for word in (seg.words or []):
                token = (word.word or "").strip()
                if not token:
                    continue
                words.append({
                    "word": token,
                    "start": round(float(word.start or 0.0), 2),
                    "end": round(float(word.end or 0.0), 2),
                    "prob": round(float(getattr(word, "probability", 0.0) or 0.0), 3),
                })
    except Exception as exc:
        return _unavailable(f"Transcription failed while decoding: {exc}")

    transcript = " ".join(s["text"] for s in segments).strip()
    speech_end = words[-1]["end"] if words else (segments[-1]["end"] if segments else 0.0)
    speech_start = words[0]["start"] if words else (segments[0]["start"] if segments else 0.0)

    if not transcript:
        return {
            "available": True,
            "reason": "No speech was detected in the recording.",
            "transcript": "",
            "words": [],
            "segments": [],
            "word_count": 0,
            "speech_start": 0.0,
            "speech_end": 0.0,
            "avg_word_confidence": 0.0,
            "language": getattr(info, "language", config.WHISPER_LANGUAGE),
        }

    probs = [w["prob"] for w in words if w["prob"] > 0]

    return {
        "available": True,
        "reason": None,
        "transcript": transcript,
        "words": words,
        "segments": segments,
        "word_count": len(words) if words else len(transcript.split()),
        "speech_start": round(float(speech_start), 2),
        "speech_end": round(float(speech_end), 2),
        # Whisper's own token confidence — a useful proxy for how intelligible
        # the audio was, surfaced in clarity rather than scored directly.
        "avg_word_confidence": round(sum(probs) / len(probs), 3) if probs else 0.0,
        "language": getattr(info, "language", config.WHISPER_LANGUAGE),
    }


def unavailable(reason: str) -> dict[str, Any]:
    """Shape returned when transcription could not run — used by main.py's guard."""
    return {
        "available": False,
        "reason": reason,
        "transcript": "",
        "words": [],
        "segments": [],
        "word_count": 0,
        "speech_start": 0.0,
        "speech_end": 0.0,
        "avg_word_confidence": 0.0,
        "language": config.WHISPER_LANGUAGE,
    }


_unavailable = unavailable  # internal alias


__all__ = ["transcribe", "warmup", "status", "unavailable"]
