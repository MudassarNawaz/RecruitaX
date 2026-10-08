"""Practice recordings are temporary even when inference fails; no model downloads."""
import base64
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from fastapi import HTTPException
from app import main


class PracticeTests(unittest.TestCase):
    def test_temporary_recording_removed_after_success_and_failure(self):
        for failure in (False, True):
            with tempfile.TemporaryDirectory() as folder:
                seen = []
                def analyze(request):
                    source = Path(request.video_path)
                    self.assertEqual(source.read_bytes(), b'fixture')
                    seen.append(source)
                    if failure:
                        raise HTTPException(503, 'fixture failure')
                    return {'question_score': 55}
                with patch.object(main.config, 'ALLOWED_MEDIA_ROOT', folder), patch.object(main, 'analyze_response', side_effect=analyze):
                    request = main.PracticeRequest(recording=base64.b64encode(b'fixture').decode(), extension='.webm', question='Question?', model_answer='Example')
                    if failure:
                        with self.assertRaises(HTTPException): main.analyze_practice(request)
                    else:
                        self.assertEqual(main.analyze_practice(request), {'question_score': 55})
                self.assertEqual(len(seen), 1)
                self.assertFalse(seen[0].exists())
                self.assertEqual(list(Path(folder).iterdir()), [])

    def test_invalid_base64_rejected(self):
        with self.assertRaises(HTTPException) as error:
            main.analyze_practice(main.PracticeRequest(recording='!!!', extension='.webm', question='Q', model_answer='A'))
        self.assertEqual(error.exception.status_code, 422)


if __name__ == '__main__': unittest.main()
