"""Recording measurements only. Never infer personality, emotion or suitability."""
import math
import re
import wave
import numpy as np


FILLERS = ('you know', 'i mean', 'sort of', 'kind of', 'basically',
           'actually', 'literally', 'um', 'uh', 'erm', 'er', 'ah', 'hmm')


def _linear_score(value, full_until, zero_at):
    if value <= full_until:
        return 100.0
    if value >= zero_at:
        return 0.0
    return 100.0 * (zero_at - value) / (zero_at - full_until)


def fluency_measurements(speech):
    """Transparent pause/filler diagnostic based on Whisper evidence."""
    words = speech.get('words') or []
    transcript = speech.get('transcript') or ''
    word_count = int(speech.get('word_count') or len(transcript.split()))
    if word_count < 5 or len(words) < 2:
        return {'available': False, 'score': None,
                'reason': 'At least five detected words with timestamps are required.'}

    gaps = [max(0.0, float(right['start']) - float(left['end']))
            for left, right in zip(words, words[1:])]
    pauses = [gap for gap in gaps if gap >= .5]
    speech_start = float(speech.get('speech_start') or words[0]['start'])
    speech_end = float(speech.get('speech_end') or words[-1]['end'])
    speaking_span = max(.001, speech_end - speech_start)
    pause_ratio = min(1.0, sum(pauses) / speaking_span)

    normalized = ' ' + re.sub(r"[^a-z\s']", ' ', transcript.lower()) + ' '
    normalized = re.sub(r'\s+', ' ', normalized)
    filler_detail = []
    filler_count = 0
    for filler in sorted(FILLERS, key=len, reverse=True):
        pattern = r'(?<!\w)' + re.escape(filler) + r'(?!\w)'
        count = len(re.findall(pattern, normalized))
        if count:
            filler_count += count
            filler_detail.append({'term': filler, 'count': count})
            normalized = re.sub(pattern, ' ', normalized)
    filler_rate = filler_count * 100.0 / word_count

    pause_score = _linear_score(pause_ratio, full_until=.12, zero_at=.50)
    filler_score = _linear_score(filler_rate, full_until=2.0, zero_at=12.0)
    score = .6 * pause_score + .4 * filler_score
    return {
        'available': True, 'score': round(score, 1),
        'pause_score': round(pause_score, 1), 'filler_score': round(filler_score, 1),
        'pause_ratio': round(pause_ratio, 3), 'filler_count': filler_count,
        'fillers_per_100_words': round(filler_rate, 2), 'filler_detail': filler_detail,
        'method': 'pause_filler_heuristic_v1',
        'note': 'Descriptive fluency estimate from pauses and filler words; not used in the hiring score.',
    }


def pitch_measurements(samples, sample_rate):
    """Estimate 60–500 Hz periodic frequency in at most 600 sampled 50ms frames.

    Autocorrelation estimates signal frequency, not emotion. Noise and music
    can affect this measurement; it is not a rating of speaking ability.
    """
    result = {'available': False, 'median_hz': None, 'p10_hz': None,
              'p90_hz': None, 'sampled_frames': 0, 'periodic_frames': 0,
              'method': 'normalized_autocorrelation_v1',
              'reason': 'Insufficient periodic audio in the 60–500 Hz range.'}
    size = int(sample_rate * .05)
    if sample_rate < 2000 or len(samples) < size or not np.isfinite(samples).all():
        return result
    starts = np.arange(0, len(samples) - size + 1, max(1, int(sample_rate * .02)))
    if len(starts) > 600:
        starts = starts[np.linspace(0, len(starts) - 1, 600, dtype=int)]
    lags = np.arange(max(1, int(sample_rate / 500)), min(size - 1, int(sample_rate / 60)) + 1)
    pitches = []
    fft_size = 1 << (2 * size - 1).bit_length()
    for start in starts:
        frame = samples[start:start + size]
        frame = frame - frame.mean()
        if np.sqrt(np.mean(frame ** 2)) < .003:
            continue
        spectrum = np.fft.rfft(frame, n=fft_size)
        correlation = np.fft.irfft(spectrum * spectrum.conj(), n=fft_size)[:size]
        energy = np.concatenate(([0.0], np.cumsum(frame ** 2)))
        denominator = np.sqrt(energy[size - lags] * (energy[size] - energy[lags]))
        normalized = correlation[lags] / np.maximum(denominator, 1e-12)
        peaks = np.flatnonzero((normalized[1:-1] > normalized[:-2]) &
                               (normalized[1:-1] >= normalized[2:])) + 1
        if not len(peaks):
            continue
        best = float(normalized[peaks].max())
        if best < .75:
            continue
        peak = peaks[normalized[peaks] >= max(.75, .95 * best)][0]
        pitches.append(float(sample_rate / lags[peak]))
    result.update(sampled_frames=len(starts), periodic_frames=len(pitches))
    if len(pitches) >= 3:
        result.update(available=True, reason=None,
                      median_hz=round(float(np.median(pitches)), 1),
                      p10_hz=round(float(np.percentile(pitches, 10)), 1),
                      p90_hz=round(float(np.percentile(pitches, 90)), 1))
    return result


def audio_measurements(audio_path, speech, duration):
    try:
        with wave.open(audio_path, 'rb') as stream:
            if stream.getsampwidth() != 2:
                return {'available': False, 'reason': 'Unsupported decoded audio format.'}
            sample_rate = stream.getframerate()
            channels = stream.getnchannels()
            samples = np.frombuffer(stream.readframes(stream.getnframes()), dtype='<i2').astype(float) / 32768
        if not len(samples):
            return {'available': False, 'reason': 'No decoded audio samples.'}
        rms = float(np.sqrt(np.mean(samples * samples)))
        mono = samples.reshape(-1, channels).mean(axis=1)
        try:
            pitch = pitch_measurements(mono, sample_rate)
        except Exception:
            pitch = {'available': False, 'reason': 'Pitch measurement unavailable.'}
        words = speech.get('words') or []
        gaps = [max(0, float(right['start']) - float(left['end'])) for left, right in zip(words, words[1:])]
        gaps = [gap for gap in gaps if gap >= 0.5]
        fluency = fluency_measurements(speech)
        return {
            'available': True,
            'word_count': speech.get('word_count', 0),
            'words_per_minute': round(speech.get('word_count', 0) * 60 / duration, 1) if duration > 0 else None,
            'pause_count': len(gaps) if words else None,
            'pause_seconds': round(sum(gaps), 2) if words else None,
            'rms_dbfs': round(20 * math.log10(rms), 1) if rms > 0 else None,
            'clipped_samples_pct': round(float(np.mean(np.abs(samples) >= 0.999)) * 100, 3),
            'language': speech.get('language'),
            'pitch': pitch,
            'fluency': fluency,
            'note': 'ASR-derived word rate uses total recording duration. Pauses are gaps of at least 0.5 seconds between detected words. These are measurements, not ratings of delivery or competence.',
        }
    except Exception:
        return {'available': False, 'reason': 'Audio diagnostics unavailable; no effect on content score.'}
