"""No downloads or model weights: safety/error-contract regression tests."""
import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from fastapi.testclient import TestClient
from fastapi import HTTPException
from app import fusion, media, nlp, speech, main


class SafetyTests(unittest.TestCase):
    def test_fusion_ignores_emotion_and_voice(self):
        result = fusion.fuse({'available': True, 'nlp_score': 62}, {'emotion_score': 100}, {'voice_score': 100}, {'nlp': 0, 'emotion': 50, 'voice': 50})
        self.assertEqual(result['question_score'], 62)
        self.assertIsNone(result['scores']['emotion'])
        self.assertIsNone(result['confidence_label'])

    def test_missing_or_nan_score_is_not_zero(self):
        for value in (None, float('nan'), float('inf')):
            self.assertIsNone(fusion.fuse({'available': True, 'nlp_score': value}, {}, {})['question_score'])

    def test_path_boundary_blocks_adjacent_directory(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder) / 'uploads'; root.mkdir()
            sibling = Path(folder) / 'uploads-other'; sibling.mkdir()
            good = root / 'answer.webm'; good.write_bytes(b'test')
            bad = sibling / 'answer.webm'; bad.write_bytes(b'test')
            with patch.object(media.config, 'ALLOWED_MEDIA_ROOT', str(root)):
                self.assertEqual(media.validate_media_path(str(good)), good)
                with self.assertRaises(ValueError): media.validate_media_path(str(bad))
                with self.assertRaises(ValueError): media.validate_media_path(str(root / '..' / 'uploads-other' / 'answer.webm'))

    def test_empty_transcript_or_missing_rubric_requires_review(self):
        for transcript, reference in [('', 'Expected answer'), ('An answer', '')]:
            result = nlp.analyze(transcript, 'Question?', reference)
            self.assertFalse(result['available'])
            self.assertIsNone(result['nlp_score'])

    def test_missing_semantic_model_cannot_score_using_length(self):
        with patch.object(nlp, '_sbert', None), patch.object(nlp, '_grammar_pipe', None):
            self.assertIsNone(nlp.analyze('A long answer. ' * 50, 'Question?', 'Expected answer')['nlp_score'])

    def test_asr_does_not_receive_reference_answer(self):
        class Info: language = 'en'
        with patch.object(speech, '_model', object()), patch.object(speech, '_transcribe_with', return_value=(iter([]), Info())) as call:
            speech.transcribe('fixture.wav', 'Question', 'SECRET_REFERENCE_ANSWER')
            self.assertIsNone(call.call_args.args[3])

    def test_service_key_required_when_configured(self):
        client = TestClient(main.app)
        with patch.dict(os.environ, {'ANALYSIS_API_KEY': 'x' * 32}):
            self.assertEqual(client.get('/health').status_code, 200)
            self.assertEqual(client.post('/analyze/response', json={}).status_code, 401)
            self.assertEqual(client.post('/analyze/response', json={}, headers={'x-analysis-key': 'x' * 32}).status_code, 422)

    def test_failed_transcription_produces_no_score_and_cleans_up(self):
        extracted = media.ExtractedMedia(audio_path='fixture.wav')
        with patch.object(media, 'extract', return_value=extracted), patch.object(speech, 'transcribe', return_value={'available': False}), patch.object(extracted, 'cleanup') as cleanup:
            with self.assertRaises(HTTPException) as error:
                main.analyze_response(main.AnalyzeRequest(video_path='fixture.webm'))
            self.assertEqual(error.exception.status_code, 503)
            cleanup.assert_called_once()
            self.assertFalse(main._inference_lock.locked())


if __name__ == '__main__':
    unittest.main()
