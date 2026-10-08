"""Job-answer evidence only. Face/voice affect must not influence hiring scores."""
from __future__ import annotations
import math

SCORING_VERSION = "content-v2"
DEFAULT_WEIGHTS = {"nlp": 100.0, "emotion": 0.0, "voice": 0.0}


def fuse(nlp_result: dict, emotion_result: dict, voice_result: dict, weights=None) -> dict:
    # Legacy inputs cannot re-enable affect inference through job weight settings.
    value = nlp_result.get("nlp_score")
    valid = nlp_result.get("available") and isinstance(value, (int, float)) and math.isfinite(value)
    score = round(max(0.0, min(100.0, value)), 2) if valid else None
    return {
        "scoring_version": SCORING_VERSION,
        "question_score": score,
        "scores": {"nlp": score, "emotion": None, "voice": None},
        "confidence_label": None,
        "weights_used": DEFAULT_WEIGHTS if valid else {key: 0.0 for key in DEFAULT_WEIGHTS},
        "modalities_unavailable": [] if valid else ["nlp"],
        "modalities_disabled": ["emotion", "voice"],
        "requires_human_review": True,
        "note": "Experimental reference-answer relevance, not hiring suitability. No facial or vocal confidence inference. HR must review the transcript and rubric.",
    }
