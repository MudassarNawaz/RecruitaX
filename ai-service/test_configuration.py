"""No model downloads: settings, evidence and diagnostics regression tests."""
import json
import tempfile
import unittest
import wave
from pathlib import Path
from unittest.mock import patch
import numpy as np
from fastapi import HTTPException
from pydantic import ValidationError
from app import diagnostics, media, nlp, speech, main


class ConfigurationTests(unittest.TestCase):
    def test_settings_reject_unknown_models_invalid_weights_and_affect_flags(self):
        for fields in ({'speech_model': '../../model'}, {'semantic_weight': 101},
                       {'semantic_weight': True}, {'min_transcript_words': 0},
                       {'audio_diagnostics': 'false'}, {'emotion_enabled': True}):
            with self.assertRaises(ValidationError): main.AnalysisOptions(**fields)

    def test_old_grading_instructions_use_labelled_legacy_criteria_mode(self):
        for reference in ('A strong answer gives a specific project example.',
                          'A strong answer breaks the responsibility into steps.',
                          'The candidate should mention cleaning supplies.'):
            with patch.object(nlp, '_similarity', return_value={'available': True, 'score': 44}), \
                 patch.object(nlp, '_grammar', return_value={'available': False, 'reason': 'fixture'}):
                result = nlp.analyze('I clean the floors using the correct equipment.', 'How?', reference)
            self.assertTrue(result['available'])
            self.assertEqual(result['nlp_score'], 44)
            self.assertEqual(result['reference_type'], 'legacy_grading_criteria')
            self.assertTrue(result['requires_human_review'])

    def test_short_evidence_requires_review_not_zero(self):
        result = nlp.analyze('I clean.', 'How?', 'I clean the floors and check that they are dry.', min_transcript_words=5)
        self.assertIsNone(result['nlp_score'])

    def test_semantic_setting_is_used_and_grammar_does_not_add_marks(self):
        with patch.object(nlp, '_similarity', return_value={'available': True, 'score': 43}) as similar, \
             patch.object(nlp, '_grammar', return_value={'available': True, 'score': 100}):
            result = nlp.analyze('I clean the floor and check for remaining hazards.', 'How?', 'I check the dry floor.', semantic_weight=85)
            self.assertEqual(similar.call_args.args[3], 85)
            self.assertEqual(result['nlp_score'], 43)
            self.assertEqual(result['weights_used'], {'similarity': 1.0})

    def test_language_choice_reaches_whisper_without_reference_prompt(self):
        class Model:
            def transcribe(self, *args, **kwargs): self.kwargs = kwargs; return None
        model = Model()
        speech._transcribe_with(model, 'fixture', True, None, 'auto')
        self.assertIsNone(model.kwargs['language'])
        self.assertIsNone(model.kwargs['initial_prompt'])
        speech._transcribe_with(model, 'fixture', True, None, 'ur')
        self.assertEqual(model.kwargs['language'], 'ur')

    def test_audio_measurements_are_finite_and_do_not_contain_a_score(self):
        with tempfile.TemporaryDirectory() as folder:
            audio = Path(folder) / 'fixture.wav'
            with wave.open(str(audio), 'wb') as output:
                output.setnchannels(1); output.setsampwidth(2); output.setframerate(16000)
                output.writeframes(np.zeros(16000, dtype='<i2').tobytes())
            measured = diagnostics.audio_measurements(str(audio), {
                'word_count': 2, 'language': 'en', 'words': [{'start': 0, 'end': .1}, {'start': .7, 'end': .9}],
            }, 1)
            self.assertTrue(measured['available'])
            self.assertEqual(measured['words_per_minute'], 120)
            self.assertEqual(measured['pause_count'], 1)
            self.assertAlmostEqual(measured['pause_seconds'], .6)
            self.assertIsNone(measured['rms_dbfs'])
            self.assertNotIn('score', measured)
            json.dumps(measured, allow_nan=False)

    def test_fluency_uses_pause_and_filler_evidence(self):
        fluent_words = [{'word': f'w{i}', 'start': i * .35, 'end': i * .35 + .25} for i in range(10)]
        fluent = diagnostics.fluency_measurements({
            'transcript': 'we delivered the project safely on time with documented test results',
            'word_count': 10, 'words': fluent_words, 'speech_start': 0, 'speech_end': 3.4,
        })
        self.assertTrue(fluent['available'])
        self.assertEqual(fluent['score'], 100)
        self.assertEqual(fluent['filler_count'], 0)

        hesitant_words = [{'word': f'w{i}', 'start': i * 1.2, 'end': i * 1.2 + .2} for i in range(10)]
        hesitant = diagnostics.fluency_measurements({
            'transcript': 'um uh basically actually um uh words words words words',
            'word_count': 10, 'words': hesitant_words, 'speech_start': 0, 'speech_end': 11,
        })
        self.assertTrue(hesitant['available'])
        self.assertEqual(hesitant['score'], 0)
        self.assertEqual(hesitant['filler_count'], 6)
        json.dumps(hesitant, allow_nan=False)

    def test_fluency_requires_enough_timestamped_speech(self):
        result = diagnostics.fluency_measurements({'transcript': 'too short', 'word_count': 2, 'words': []})
        self.assertFalse(result['available'])
        self.assertIsNone(result['score'])

    def test_non_english_retains_transcript_for_review_without_running_matcher(self):
        extracted = media.ExtractedMedia(audio_path='fixture.wav')
        with patch.object(main.config, 'WHISPER_MODEL', 'base'), \
             patch.object(media, 'extract', return_value=extracted), \
             patch.object(speech, 'transcribe', return_value={'available': True, 'transcript': 'fixture transcript', 'language': 'ur'}), \
             patch.object(nlp, 'analyze') as analyze:
            result = json.loads(main.analyze_response(main.AnalyzeRequest(video_path='fixture.webm',
                options={'audio_diagnostics': False, 'video_diagnostics': False})).body)
            analyze.assert_not_called()
            self.assertEqual(result['transcript'], 'fixture transcript')
            self.assertIsNone(result['question_score'])
            self.assertFalse(result['diagnostics']['used_for_scoring'])

    def test_diagnostics_toggles_do_not_change_content_score(self):
        extracted = media.ExtractedMedia(audio_path='fixture.wav', video_diagnostics={'available': True, 'sampled_frames': 1})
        with patch.object(main.config, 'WHISPER_MODEL', 'base'), \
             patch.object(media, 'extract', return_value=extracted), \
             patch.object(speech, 'transcribe', return_value={'available': True, 'transcript': 'I would clean the floor.', 'language': 'en'}), \
             patch.object(nlp, 'analyze', return_value={'available': True, 'nlp_score': 43}), \
             patch.object(diagnostics, 'audio_measurements', return_value={'available': True, 'words_per_minute': 200}) as audio:
            for enabled in (False, True):
                result = json.loads(main.analyze_response(main.AnalyzeRequest(video_path='fixture.webm',
                    options={'audio_diagnostics': enabled, 'video_diagnostics': enabled})).body)
                self.assertEqual(result['question_score'], 43)
                self.assertEqual(result['diagnostics']['audio']['available'], enabled)
                self.assertIsNone(result['voice_score'])
                self.assertIsNone(result['confidence_label'])
            audio.assert_called_once()

    def test_unsupported_model_is_rejected_before_inference(self):
        with patch.object(main.config, 'WHISPER_MODEL', 'base'), patch.object(media, 'extract') as extract:
            with self.assertRaises(ValidationError):
                main.analyze_response(main.AnalyzeRequest(video_path='fixture.webm', options={'speech_model': 'small'}))
            extract.assert_not_called()
            self.assertFalse(main._inference_lock.locked())


if __name__ == '__main__': unittest.main()
