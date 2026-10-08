"""Answer-content analysis (proposal §1.3.4).

Four independent signals, combined with the weights in ``config.NLP_WEIGHTS``:

* **Relevance** — Sentence-BERT cosine similarity between the candidate's answer
  and the recruiter's model answer. This is the single most important signal, and
  the one that proves the pipeline is real: change the answer and it moves.
* **Completeness** — is the answer developed enough (word and sentence count).
* **Grammar** — a CoLA grammatical-acceptability classifier. LanguageTool was the
  original choice but needs a Java runtime that is not installed here, so a
  pure-PyTorch model is used instead.
* **Lexical range** — type/token ratio, to separate a varied answer from one that
  repeats the same handful of words to fill time.
"""
from __future__ import annotations

import logging
import re
from typing import Any

from . import config

log = logging.getLogger(__name__)

_sbert = None
_sbert_error: str | None = None

_grammar_pipe = None
_grammar_error: str | None = None
# Which output index of the CoLA head means "acceptable". Calibrated at load
# time because published CoLA checkpoints disagree on the label order.
_grammar_ok_index: int = 1

_STOPWORDS = {
    "a", "an", "and", "are", "as", "at", "be", "been", "but", "by", "can", "did", "do",
    "does", "for", "from", "had", "has", "have", "he", "her", "his", "how", "i", "if",
    "in", "is", "it", "its", "me", "my", "not", "of", "on", "or", "our", "she", "so",
    "than", "that", "the", "their", "them", "then", "there", "these", "they", "this",
    "to", "was", "we", "were", "what", "when", "which", "who", "will", "with", "would",
    "you", "your", "am", "about", "also", "just", "very", "really", "into", "over",
}


def warmup() -> None:
    """Load Sentence-BERT and the grammar model once, at startup."""
    _load_sbert()
    _load_grammar()


def _load_sbert() -> None:
    global _sbert, _sbert_error
    if _sbert is not None:
        return
    try:
        from sentence_transformers import SentenceTransformer

        _sbert = SentenceTransformer(config.SBERT_MODEL)
        _sbert_error = None
        log.info("Sentence-BERT '%s' ready", config.SBERT_MODEL)
    except Exception as exc:
        _sbert_error = str(exc)
        log.error("Sentence-BERT failed to load: %s", exc)


def _load_grammar() -> None:
    global _grammar_pipe, _grammar_error, _grammar_ok_index
    if _grammar_pipe is not None:
        return
    try:
        from transformers import pipeline

        _grammar_pipe = pipeline(
            "text-classification",
            model=config.GRAMMAR_MODEL,
            top_k=None,
            device=-1,  # CPU; the GPU (if any) is better spent on Whisper
        )
        _grammar_ok_index = _calibrate_grammar_polarity(_grammar_pipe)
        _grammar_error = None
        log.info(
            "Grammar model '%s' ready (acceptable = index %d)",
            config.GRAMMAR_MODEL, _grammar_ok_index,
        )
    except Exception as exc:
        _grammar_error = str(exc)
        log.error("Grammar model failed to load: %s", exc)


def _calibrate_grammar_polarity(pipe) -> int:
    """Work out which label index means "grammatical".

    CoLA checkpoints are published with both label orders (``LABEL_0`` is
    acceptable in some, unacceptable in others). Rather than hardcode a guess
    that would silently invert every grammar score, probe the model with one
    well-formed and one scrambled sentence and take the index that separates
    them.
    """
    good = "She completed the project ahead of schedule and presented the results."
    bad = "Project the she ahead completed schedule of presented results the and."
    try:
        good_scores = _label_scores(pipe(good))
        bad_scores = _label_scores(pipe(bad))
    except Exception:
        return 1

    best_index, best_margin = 1, float("-inf")
    for index in good_scores:
        margin = good_scores.get(index, 0.0) - bad_scores.get(index, 0.0)
        if margin > best_margin:
            best_index, best_margin = index, margin
    return best_index


def _label_scores(raw) -> dict[int, float]:
    """Normalise a transformers pipeline result into {label_index: score}."""
    if isinstance(raw, list) and raw and isinstance(raw[0], list):
        raw = raw[0]
    if isinstance(raw, dict):
        raw = [raw]
    out: dict[int, float] = {}
    for item in raw or []:
        label = str(item.get("label", ""))
        digits = re.findall(r"\d+", label)
        if digits:
            index = int(digits[-1])
        elif label.lower() in {"acceptable", "correct", "positive"}:
            index = 1
        elif label.lower() in {"unacceptable", "incorrect", "negative"}:
            index = 0
        else:
            index = len(out)
        out[index] = float(item.get("score", 0.0))
    return out


def status() -> dict[str, Any]:
    return {
        "sbert": {
            "name": config.SBERT_MODEL,
            "loaded": _sbert is not None,
            "error": _sbert_error,
        },
        "grammar": {
            "name": config.GRAMMAR_MODEL,
            "loaded": _grammar_pipe is not None,
            "error": _grammar_error,
            "acceptable_label_index": _grammar_ok_index,
        },
    }


# ── Sub-scores ───────────────────────────────────────────────────────────────

def _sentences(text: str) -> list[str]:
    parts = re.split(r"(?<=[.!?])\s+|\n+", text.strip())
    return [p.strip() for p in parts if len(p.strip().split()) >= 2]


def _content_words(text: str) -> list[str]:
    tokens = re.findall(r"[a-z']+", text.lower())
    return [t for t in tokens if t not in _STOPWORDS and len(t) > 2]


def _calibrate_similarity(cosine: float) -> float:
    """Map raw cosine onto 0-100.

    A good answer phrased in the candidate's own words typically scores 0.35-0.65
    against a model answer, so multiplying the raw cosine by 100 would mark every
    candidate as failing. The floor/ceiling in ``config`` stretch the meaningful
    band across the full range instead.
    """
    low, high = config.SIMILARITY_FLOOR, config.SIMILARITY_CEILING
    if high <= low:
        return max(0.0, min(100.0, cosine * 100.0))
    scaled = (cosine - low) / (high - low)
    return max(0.0, min(100.0, scaled * 100.0))


def _calibrate_coverage(coverage_pct: float) -> float:
    """Map reference-term overlap onto 0-100.

    A strong answer in the candidate's own words covers roughly a third of the
    model answer's content words, so the band is stretched the same way the cosine
    is rather than demanding total overlap.
    """
    low, high = config.COVERAGE_FLOOR_PCT, config.COVERAGE_CEILING_PCT
    if high <= low:
        return max(0.0, min(100.0, coverage_pct))
    scaled = (coverage_pct - low) / (high - low)
    return max(0.0, min(100.0, scaled * 100.0))


def _similarity(transcript: str, model_answer: str, question: str, semantic_weight=None) -> dict[str, Any]:
    if _sbert is None:
        return {"available": False, "reason": _sbert_error or "Sentence-BERT not loaded"}

    # Fall back to the question when the recruiter left the model answer blank:
    # measuring against the question still detects an off-topic answer.
    reference = (model_answer or "").strip()
    basis = "model_answer"
    if not reference:
        reference = (question or "").strip()
        basis = "question"
    if not reference:
        return {"available": False, "reason": "No model answer or question text to compare against."}

    try:
        from sentence_transformers import util

        embeddings = _sbert.encode(
            [transcript, reference], convert_to_tensor=True, normalize_embeddings=True
        )
        cosine = float(util.cos_sim(embeddings[0], embeddings[1]).item())
    except Exception as exc:
        return {"available": False, "reason": f"Similarity failed: {exc}"}

    # Keyword coverage is a second, explainable view of the same question that HR
    # can sanity-check by eye — and it carries real weight in the relevance score,
    # because cosine alone rates an on-topic non-answer nearly as highly as a
    # substantive one.
    reference_terms = set(_content_words(reference))
    answer_terms = set(_content_words(transcript))
    covered = sorted(reference_terms & answer_terms)
    coverage = (len(covered) / len(reference_terms) * 100.0) if reference_terms else 0.0

    cosine_score = _calibrate_similarity(cosine)
    coverage_score = _calibrate_coverage(coverage)
    share = max(0.0, min(1.0, semantic_weight / 100 if semantic_weight is not None else config.RELEVANCE_COSINE_SHARE))
    # With no reference terms to match, coverage carries no information — fall back
    # to cosine alone rather than scoring the candidate 0 on half the signal.
    blended = (
        cosine_score * share + coverage_score * (1.0 - share)
        if reference_terms else cosine_score
    )

    return {
        "available": True,
        "reason": None,
        "cosine": round(cosine, 4),
        "score": round(max(0.0, min(100.0, blended)), 2),
        "cosine_score": round(cosine_score, 2),
        "coverage_score": round(coverage_score, 2),
        "cosine_share": round(share, 2),
        "basis": basis,
        "keyword_coverage_pct": round(coverage, 2),
        "keywords_matched": covered[:20],
        "keywords_missed": sorted(reference_terms - answer_terms)[:20],
    }


def _completeness(transcript: str) -> dict[str, Any]:
    words = transcript.split()
    word_count = len(words)
    sentences = _sentences(transcript)
    sentence_count = len(sentences)

    def band(value: int, low: int, high: int) -> float:
        if value >= low:
            # Going long is far less of a problem than being too brief.
            return 100.0 if value <= high else max(70.0, 100.0 - (value - high) * 0.25)
        return max(0.0, value / low * 100.0)

    word_score = band(word_count, config.IDEAL_WORDS_MIN, config.IDEAL_WORDS_MAX)
    sentence_score = band(sentence_count, config.IDEAL_SENTENCES_MIN, config.IDEAL_SENTENCES_MAX)
    score = 0.65 * word_score + 0.35 * sentence_score

    return {
        "score": round(score, 2),
        "word_count": word_count,
        "sentence_count": sentence_count,
        "avg_sentence_words": round(word_count / sentence_count, 1) if sentence_count else 0.0,
        "target_words": [config.IDEAL_WORDS_MIN, config.IDEAL_WORDS_MAX],
    }


def _grammar(transcript: str) -> dict[str, Any]:
    if _grammar_pipe is None:
        return {"available": False, "reason": _grammar_error or "Grammar model not loaded"}

    sentences = _sentences(transcript)
    if not sentences:
        return {"available": False, "reason": "No complete sentences to check."}

    # Cap the batch: a long answer would otherwise dominate the run time, and 24
    # sentences is already a stable estimate.
    sample = sentences[:24]
    try:
        results = _grammar_pipe(sample)
    except Exception as exc:
        return {"available": False, "reason": f"Grammar check failed: {exc}"}

    if isinstance(results, dict):
        results = [results]

    probabilities: list[float] = []
    weakest: list[dict[str, Any]] = []
    for sentence, raw in zip(sample, results):
        scores = _label_scores(raw)
        acceptable = scores.get(_grammar_ok_index)
        if acceptable is None:
            continue
        probabilities.append(acceptable)
        if acceptable < 0.5:
            weakest.append({
                "sentence": sentence[:180],
                "acceptability": round(acceptable, 3),
            })

    if not probabilities:
        return {"available": False, "reason": "Grammar model returned no usable labels."}

    mean = sum(probabilities) / len(probabilities)
    weakest.sort(key=lambda item: item["acceptability"])

    return {
        "available": True,
        "reason": None,
        "score": round(mean * 100.0, 2),
        "sentences_checked": len(probabilities),
        "flagged_count": len(weakest),
        "flagged": weakest[:5],
    }


def _lexical(transcript: str) -> dict[str, Any]:
    tokens = re.findall(r"[a-z']+", transcript.lower())
    if len(tokens) < 10:
        return {"score": 0.0, "type_token_ratio": 0.0, "unique_words": len(set(tokens))}

    ratio = len(set(tokens)) / len(tokens)
    # TTR falls naturally as an answer gets longer, so it is judged against a
    # length-aware target rather than a flat threshold.
    target = 0.62 if len(tokens) < 120 else 0.50 if len(tokens) < 260 else 0.42
    score = max(0.0, min(100.0, ratio / target * 100.0))
    return {
        "score": round(score, 2),
        "type_token_ratio": round(ratio, 3),
        "unique_words": len(set(tokens)),
        "target_ratio": target,
    }


# ── Public entry point ───────────────────────────────────────────────────────

def analyze(transcript: str, question: str, model_answer: str, *, semantic_weight=None, min_transcript_words=1) -> dict[str, Any]:
    """Score the content of one answer."""
    transcript = (transcript or "").strip()
    # Older RecruitaX jobs stored a grading rubric ("A strong answer should...")
    # instead of a candidate-voice example. It is still useful as content criteria.
    # Keep it review-only and label it honestly, but do not discard a completed
    # interview or manufacture a failure. Newly published jobs require examples.
    legacy_criteria = bool(re.match(r"\s*(?:(?:a|an)\s+)?(?:strong|good|ideal|excellent|successful)\s+(?:candidate\s+)?answer\s+(?:should|must|will|would|gives?|explains?|covers?|demonstrates?|identifies?|breaks?|describes?|includes?|mentions?)\b|\s*(?:the\s+)?candidate\s+should\b", model_answer or '', re.I))
    if transcript and len(transcript.split()) < min_transcript_words:
        return {'available': False, 'nlp_score': None, 'reason': 'Transcript is shorter than the configured evidence minimum; human review required.'}
    if not transcript or not (model_answer or '').strip():
        return {
            "available": False,
            "reason": "Transcript or HR reference answer is missing; human review required.",
            "nlp_score": None,
            "components": {},
            "similarity": {"available": False, "reason": "Answer too short."},
            "completeness": _completeness(transcript),
            "grammar": {"available": False, "reason": "Answer too short."},
            "lexical": _lexical(transcript),
        }

    similarity = _similarity(transcript, model_answer, question, semantic_weight)
    completeness = _completeness(transcript)
    grammar = _grammar(transcript)
    lexical = _lexical(transcript)

    # Renormalise over whichever sub-signals are actually available, so a missing
    # grammar model reduces confidence in the score rather than deflating it.
    parts: dict[str, tuple[float, float]] = {}
    if similarity.get("available"):
        parts["similarity"] = (similarity["score"], 1.0)
    if not parts:
        return {"available": False, "nlp_score": None, "reason": similarity.get("reason"), "similarity": similarity}

    total_weight = sum(weight for _, weight in parts.values())
    nlp_score = (
        sum(score * weight for score, weight in parts.values()) / total_weight
        if total_weight > 0 else 0.0
    )

    missing = [
        name for name, branch in (("similarity", similarity), ("grammar", grammar))
        if not branch.get("available")
    ]

    return {
        "available": True,
        "reason": "; ".join(
            branch["reason"] for branch in (similarity, grammar)
            if not branch.get("available") and branch.get("reason")
        ) or None,
        "nlp_score": round(max(0.0, min(100.0, nlp_score)), 2),
        "scoring_version": "content-v2",
        "validation_status": "unvalidated",
        "calibration": {"cosine_floor": config.SIMILARITY_FLOOR, "cosine_ceiling": config.SIMILARITY_CEILING,
                        "coverage_floor": config.COVERAGE_FLOOR_PCT, "coverage_ceiling": config.COVERAGE_CEILING_PCT},
        "requires_human_review": True,
        "reference_type": "legacy_grading_criteria" if legacy_criteria else "example_answer",
        "reference_warning": "Legacy grading criteria were used; HR must review this advisory score." if legacy_criteria else None,
        "components": {name: round(score, 2) for name, (score, _) in parts.items()},
        "weights_used": {name: round(weight / total_weight, 4) for name, (_, weight) in parts.items()},
        "missing_signals": missing,
        "similarity": similarity,
        "completeness": completeness,
        "grammar": grammar,
        "lexical": lexical,
    }


__all__ = ["analyze", "warmup", "status"]
