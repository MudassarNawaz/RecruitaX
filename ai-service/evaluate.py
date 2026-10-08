"""Offline held-out evaluation. Uses real supplied labels; never invents accuracy.

Usage: python evaluate.py path/to/consented-evaluation.jsonl
See MODEL_VALIDATION.md for the row schema and collection protocol.
"""
from __future__ import annotations
import argparse
import json
import math
from pathlib import Path


def edit_distance(reference: list[str], predicted: list[str]) -> int:
    previous = list(range(len(predicted) + 1))
    for i, word in enumerate(reference, 1):
        current = [i]
        for j, other in enumerate(predicted, 1):
            current.append(min(current[-1] + 1, previous[j] + 1, previous[j - 1] + (word != other)))
        previous = current
    return previous[-1]


def score(value, name):
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value) or not 0 <= value <= 100:
        raise ValueError(f'{name} must be a finite number from 0 to 100.')
    return float(value)


def evaluate(rows: list[dict]) -> dict:
    if not rows:
        raise ValueError('No evaluation rows supplied.')
    seen = set()
    groups = {'candidate_id': {}, 'job_id': {}}
    for row in rows:
        for field in ('candidate_id', 'job_id', 'role', 'question_id', 'rubric_version', 'scoring_version', 'split'):
            if not isinstance(row.get(field), str) or not row[field].strip():
                raise ValueError(f'{field} is required.')
        if row['split'] not in ('development', 'test'):
            raise ValueError('split must be development or test.')
        identity = (row['candidate_id'], row['job_id'], row['question_id'])
        if identity in seen:
            raise ValueError('Duplicate candidate/job/question row.')
        seen.add(identity)
        for field, values in groups.items():
            existing = values.setdefault(row[field], row['split'])
            if existing != row['split']:
                raise ValueError(f'{field} leaks across development and test splits.')
        for field in ('human_score_1', 'human_score_2'):
            score(row.get(field), field)
        if row.get('ai_score') is not None:
            score(row['ai_score'], 'ai_score')
    tested = [row for row in rows if row['split'] == 'test']
    if not tested:
        raise ValueError('A held-out test split is required.')
    if len({row['scoring_version'] for row in tested}) != 1:
        raise ValueError('Evaluate scoring versions separately; do not mix legacy and content-v2 results.')

    def metrics(sample):
        errors, rater_errors = [], []
        words = edits = transcribed = 0
        for row in sample:
            a, b = row['human_score_1'], row['human_score_2']
            rater_errors.append(abs(a - b))
            if row.get('ai_score') is not None:
                errors.append(row['ai_score'] - (a + b) / 2)
            if isinstance(row.get('reference_transcript'), str) and isinstance(row.get('asr_transcript'), str):
                reference = row['reference_transcript'].lower().split()
                predicted = row['asr_transcript'].lower().split()
                if reference:
                    words += len(reference)
                    edits += edit_distance(reference, predicted)
                    transcribed += 1
        mean = lambda values: round(sum(values) / len(values), 4) if values else None
        return {'answers': len(sample), 'scored': len(errors),
                'coverage': round(len(errors) / len(sample), 4),
                'score_mae': mean([abs(error) for error in errors]),
                'score_rmse': round(math.sqrt(sum(error ** 2 for error in errors) / len(errors)), 4) if errors else None,
                'mean_signed_error': mean(errors), 'human_rater_mae': mean(rater_errors),
                'asr_word_error_rate': round(edits / words, 4) if words else None,
                'asr_answers': transcribed}

    return {'scoring_version': tested[0]['scoring_version'], 'split': 'test',
            'overall': metrics(tested),
            'by_role': {role: metrics([row for row in tested if row['role'] == role]) for role in sorted({row['role'] for row in tested})},
            'limitations': 'Descriptive metrics only, not production approval, calibrated hiring accuracy, fairness certification or statistical significance. WER uses lowercase whitespace tokens; punctuation remains.'}


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('dataset', type=Path)
    args = parser.parse_args()
    try:
        with args.dataset.open(encoding='utf-8') as source:
            result = evaluate([json.loads(line) for line in source if line.strip()])
        print(json.dumps(result, indent=2, allow_nan=False))
    except (ValueError, OSError) as error:
        parser.exit(1, f'Evaluation failed: {error}\n')
