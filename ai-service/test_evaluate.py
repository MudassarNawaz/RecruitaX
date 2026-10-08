import unittest
from evaluate import evaluate, edit_distance


def row(**changes):
    return dict(candidate_id='anonymous-1', job_id='job-1', role='Engineer', question_id='q1',
                rubric_version='r1', scoring_version='content-v2', split='test',
                human_score_1=60, human_score_2=80, ai_score=75,
                reference_transcript='a good answer', asr_transcript='a great answer', **changes)


class EvaluationTests(unittest.TestCase):
    def test_metrics(self):
        result = evaluate([row()])['overall']
        self.assertEqual(result['score_mae'], 5)
        self.assertEqual(result['score_rmse'], 5)
        self.assertEqual(result['human_rater_mae'], 20)
        self.assertAlmostEqual(result['asr_word_error_rate'], 0.3333)
        self.assertEqual(edit_distance('one two'.split(), 'one two three'.split()), 1)

    def test_missing_ai_not_zero(self):
        example = row(); example['ai_score'] = None
        result = evaluate([example])['overall']
        self.assertIsNone(result['score_mae'])
        self.assertEqual(result['coverage'], 0)

    def test_leakage_duplicate_and_nonfinite_rejected(self):
        example = row()
        with self.assertRaises(ValueError): evaluate([example, example])
        leaked = dict(example, split='development', question_id='q2')
        with self.assertRaises(ValueError): evaluate([example, leaked])
        with self.assertRaises(ValueError): evaluate([dict(example, ai_score=float('nan'))])


if __name__ == '__main__': unittest.main()
