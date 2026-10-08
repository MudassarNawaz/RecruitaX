import json
import unittest
import numpy as np
from app.diagnostics import pitch_measurements


class PitchTests(unittest.TestCase):
    def test_known_frequencies_at_dataset_and_service_sample_rates(self):
        for rate in (16000, 48000):
            for frequency in (80, 120, 220, 350, 440):
                with self.subTest(rate=rate, frequency=frequency):
                    t = np.arange(rate) / rate
                    result = pitch_measurements(.2 * np.sin(2 * np.pi * frequency * t), rate)
                    self.assertTrue(result['available'])
                    self.assertAlmostEqual(result['median_hz'], frequency, delta=frequency * .025)
                    json.dumps(result, allow_nan=False)

    def test_silence_noise_short_and_nonfinite_samples_have_no_pitch(self):
        for signal in (np.zeros(16000), np.random.default_rng(42).normal(0, .1, 16000),
                       np.zeros(10), np.full(16000, np.nan)):
            result = pitch_measurements(signal, 16000)
            self.assertFalse(result['available'])
            self.assertIsNone(result['median_hz'])
            json.dumps(result, allow_nan=False)

    def test_sampling_cost_is_bounded(self):
        t = np.arange(16000 * 60) / 16000
        result = pitch_measurements(.1 * np.sin(2 * np.pi * 200 * t), 16000)
        self.assertEqual(result['sampled_frames'], 600)
        self.assertAlmostEqual(result['median_hz'], 200, delta=2)


if __name__ == '__main__':
    unittest.main()
