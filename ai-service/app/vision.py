"""Facial confidence analysis (proposal §1.3.2).

DeepFace's FER2013 head returns seven emotion probabilities per frame. RecruitaX
reports **two** classes, so this module is the only place the seven are ever
seen, and it collapses them immediately:

    p_confident = p(happy) + p(neutral)

The sum of *probabilities* is used rather than the argmax label, so a frame that
is 55% neutral contributes less than one that is 95% neutral — an argmax would
score both identically.

    emotion_score    = mean(p_confident) * 100
    confidence_label = "Confident" if emotion_score >= 50 else "Not Confident"
"""
from __future__ import annotations

import logging
from typing import Any

from . import config

log = logging.getLogger(__name__)

_loaded = False
_load_error: str | None = None


def warmup() -> None:
    """Build the DeepFace emotion model once, at service startup.

    Without this the first candidate's first answer pays the ~10 s model build,
    and two concurrent requests would each try to build it.
    """
    global _loaded, _load_error
    if _loaded:
        return
    try:
        import numpy as np
        from deepface import DeepFace

        # A tiny synthetic frame is enough to force the weights to load.
        dummy = np.zeros((224, 224, 3), dtype="uint8")
        DeepFace.analyze(
            img_path=dummy,
            actions=["emotion"],
            detector_backend="skip",
            enforce_detection=False,
            silent=True,
        )
        _loaded = True
        _load_error = None
        log.info("DeepFace emotion model ready")
    except Exception as exc:
        _load_error = str(exc)
        log.error("DeepFace failed to load: %s", exc)


def status() -> dict[str, Any]:
    return {
        "name": "DeepFace (FER2013 emotion)",
        "detector": config.FACE_DETECTOR,
        "loaded": _loaded,
        "error": _load_error,
        "classes": [config.LABEL_CONFIDENT, config.LABEL_NOT_CONFIDENT],
    }


def _confidence_from_scores(raw: dict[str, float]) -> tuple[float, dict[str, float]]:
    """Collapse DeepFace's seven emotion scores into a single p_confident.

    DeepFace returns percentages that sum to ~100. They are renormalised here so
    the result is a true probability even if the backend changes that convention.
    """
    probs = {name: max(0.0, float(raw.get(name, 0.0) or 0.0)) for name in config.ALL_EMOTIONS}
    total = sum(probs.values())
    if total <= 0:
        return 0.0, probs
    normalised = {name: value / total for name, value in probs.items()}
    p_confident = sum(normalised[name] for name in config.CONFIDENT_EMOTIONS)
    # Clamp: floating-point sums can land a hair outside [0, 1].
    return min(1.0, max(0.0, p_confident)), normalised


def analyze(frame_paths: list[str], start_offset: float = 0.0) -> dict[str, Any]:
    """Score facial confidence across the sampled frames of one answer.

    Returns ``available=False`` (rather than a score of 0) when the model is
    missing or no face was ever detected, so ``fusion`` can renormalise the
    remaining modalities instead of punishing the candidate for a dark room.
    """
    if not _loaded:
        return {
            "available": False,
            "reason": _load_error or "DeepFace model not loaded",
            "emotion_score": None,
            "confidence_label": None,
            "frames_analyzed": 0,
            "frames_with_face": 0,
            "timeline": [],
        }
    if not frame_paths:
        return {
            "available": False,
            "reason": "No video frames were decoded from the recording.",
            "emotion_score": None,
            "confidence_label": None,
            "frames_analyzed": 0,
            "frames_with_face": 0,
            "timeline": [],
        }

    from deepface import DeepFace

    timeline: list[dict[str, Any]] = []
    confident_values: list[float] = []
    emotion_totals = {name: 0.0 for name in config.ALL_EMOTIONS}
    analyzed = 0
    failures = 0

    step = 1.0 / max(config.FRAME_FPS, 0.1)

    for index, path in enumerate(frame_paths):
        timestamp = round(start_offset + index * step, 2)
        try:
            results = DeepFace.analyze(
                img_path=path,
                actions=["emotion"],
                detector_backend=config.FACE_DETECTOR,
                enforce_detection=False,
                silent=True,
            )
        except Exception as exc:
            failures += 1
            if failures <= 3:
                log.debug("frame %s failed: %s", path, exc)
            continue

        if isinstance(results, dict):
            results = [results]
        if not results:
            continue

        # Largest detected region = the candidate, not someone in the background.
        def _area(item: dict) -> float:
            region = item.get("region") or {}
            return float(region.get("w", 0) or 0) * float(region.get("h", 0) or 0)

        best = max(results, key=_area)

        # enforce_detection=False makes DeepFace return the whole frame when no
        # face is found; face_confidence == 0 is how that case is signalled.
        face_conf = best.get("face_confidence")
        if face_conf is not None and float(face_conf) <= 0:
            timeline.append({"t": timestamp, "face": False})
            continue

        p_confident, probs = _confidence_from_scores(best.get("emotion") or {})
        confident_values.append(p_confident)
        for name, value in probs.items():
            emotion_totals[name] += value
        analyzed += 1

        timeline.append({
            "t": timestamp,
            "face": True,
            # The only value the app reads. Percentage, 0-100.
            "confident": round(p_confident * 100, 2),
            "label": config.LABEL_CONFIDENT if p_confident * 100 >= config.CONFIDENCE_THRESHOLD
                     else config.LABEL_NOT_CONFIDENT,
            # Raw seven kept for the written report only — nothing scores off this.
            "raw": {name: round(value * 100, 2) for name, value in probs.items()},
        })

    if analyzed == 0:
        return {
            "available": False,
            "reason": "No face was detected in any frame. Check lighting and camera framing.",
            "emotion_score": None,
            "confidence_label": None,
            "frames_analyzed": len(frame_paths),
            "frames_with_face": 0,
            "timeline": timeline,
        }

    emotion_score = round(sum(confident_values) / analyzed * 100, 2)
    confident_frames = sum(
        1 for value in confident_values if value * 100 >= config.CONFIDENCE_THRESHOLD
    )

    return {
        "available": True,
        "reason": None,
        # ── The two numbers the rest of the system uses ───────────────────────
        "emotion_score": emotion_score,
        "confidence_label": (
            config.LABEL_CONFIDENT if emotion_score >= config.CONFIDENCE_THRESHOLD
            else config.LABEL_NOT_CONFIDENT
        ),
        # Share of time the candidate read as confident, which is what HR asks.
        "confident_pct": round(confident_frames / analyzed * 100, 2),
        "not_confident_pct": round((analyzed - confident_frames) / analyzed * 100, 2),
        "face_visible_pct": round(analyzed / len(frame_paths) * 100, 2),
        "stability": round(_stability(confident_values), 2),
        "frames_analyzed": len(frame_paths),
        "frames_with_face": analyzed,
        "timeline": timeline,
        # Averaged raw distribution — report appendix material, not a score input.
        "raw_emotion_avg": {
            name: round(total / analyzed * 100, 2) for name, total in emotion_totals.items()
        },
    }


def _stability(values: list[float]) -> float:
    """How steady the confidence reading was, 0-100 (higher = less wavering)."""
    if len(values) < 2:
        return 100.0
    mean = sum(values) / len(values)
    variance = sum((v - mean) ** 2 for v in values) / len(values)
    std = variance ** 0.5
    # std of a [0,1] series rarely exceeds 0.5; map that span onto 100..0.
    return max(0.0, min(100.0, 100.0 - (std / 0.5) * 100.0))


__all__ = ["analyze", "warmup", "status"]
