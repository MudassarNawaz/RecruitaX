# RAVDESS and recording diagnostics

The dataset stays outside the repository at `D:\RecruitaX-Datasets\RAVDESS`.
The project now includes a repeatable dataset audit and an acoustic pitch
measurement integrated into the existing interview diagnostics response.

Fluency is measured from each interview answer's Whisper word timestamps and
transcript. The diagnostic combines pause share (60%) and detected filler-word
rate (40%), requires at least five timestamped words, and remains separate from
the job-answer score. RAVDESS is not required for this calculation.

Verified locally on 2026-09-23: 1,440 WAVs and 1,440 MP4s passed the checks;
no missing files, duplicates, unexpected filenames or remaining decode errors.
480 videos required sequential decoding because the reported last frame could
not be sought. Pitch was available in 1,424 of 1,440 audio files (coverage only).
The AI-service suite passed 23 tests, the backend AI client passed 14 tests,
and the frontend production build passed.

Run from `ai-service`:

```powershell
.\.venv\Scripts\python.exe audit_ravdess.py "D:\RecruitaX-Datasets\RAVDESS" --output "..\.artifacts\ravdess-audit.json"
.\.venv\Scripts\python.exe -m unittest test_diagnostics_pitch test_configuration test_safety test_evaluate
```

The audit expects all 1,440 speech WAVs (actors 01–24) and 1,440 MP4s
(actors 01–12, audiovisual and silent-video versions). It checks expected
filenames, duplicates, missing files, WAV payload sizes, decoded video samples,
and whether pitch estimates are available. Videos are checked at three frame
positions; failed seeks trigger a sequential decode. A discrepancy of one frame
between metadata and decoded length is reported as a note. This is not a complete
corruption scan. No dataset files are modified.

## Integration

Restart the AI service with `powershell -ExecutionPolicy Bypass -File .\start.ps1`.
With audio diagnostics enabled in Admin AI Settings, newly analyzed interview
answers include `diagnostics.audio.pitch`. The existing backend persists it in
the per-answer diagnostics, and candidate/HR feedback displays its median and
10th–90th percentile range in Hz. Older results without pitch remain compatible;
they require reanalysis to populate the new measurement.

Pitch uses normalized autocorrelation on 50ms frames, searches 60–500 Hz, and
samples at most 600 frames across the recording. Quiet and weakly periodic
frames are excluded; insufficient data yields unavailable, never a zero score.
Noise, music, octave errors and recording conditions can affect the estimate.
The synthetic tests verify known frequencies, silence, noise and finite JSON
output. RAVDESS has no reference pitch labels, so the audit measures coverage,
not pitch accuracy on human speech.

## What has not been implemented

No confidence classifier has been trained. RAVDESS emotion labels are not
confidence labels; mapping happy/neutral to confident or sad/fearful to
non-confident would invent targets. Earlier advice proposing this mapping should
not be used for model validation. Emotion or confidence inferred from a face
or voice is not included in candidate rankings or selection scores.

No live-browser screenshot was taken: a browser tool was unavailable during
this change. The shared diagnostics component retains the existing design
tokens and layout, and the frontend production build verifies its types.
