"""Read-only RAVDESS integrity and acoustic diagnostics audit, not model accuracy.

Outputs a local JSON report; never modifies the source dataset or trains a
confidence classifier. Video validation samples beginning/middle/end frames.
"""
import argparse
from collections import Counter
import json
from pathlib import Path
import wave

from app.diagnostics import audio_measurements


def check_video(path):
    import cv2
    video = cv2.VideoCapture(str(path))
    try:
        total = int(video.get(cv2.CAP_PROP_FRAME_COUNT))
        if not video.isOpened() or total <= 0:
            raise ValueError('Cannot open video')
        for frame_index in (0, total // 2, total - 1):
            video.set(cv2.CAP_PROP_POS_FRAMES, frame_index)
            ok, frame = video.read()
            if not ok or frame is None:
                # Some RAVDESS containers overreport their frame count by one.
                # Reopen and decode sequentially to distinguish seek metadata
                # issues from a substantially truncated recording.
                video.release()
                video = cv2.VideoCapture(str(path))
                decoded = 0
                while True:
                    ok, frame = video.read()
                    if not ok or frame is None:
                        break
                    decoded += 1
                if decoded < max(1, total - 1):
                    raise ValueError(f'Decoded {decoded} of {total} reported frames')
                return {'frames': total, 'decoded_frames': decoded,
                        'note': 'Sequential decode used; container frame count/seek may differ by one.'}
        return {'frames': total}
    finally:
        video.release()


def expected_names(modality, actors, extension):
    return {f'{modality:02d}-01-{emotion:02d}-{intensity:02d}-{statement:02d}-{repeat:02d}-{actor:02d}.{extension}'
            for actor in range(1, actors + 1) for emotion in range(1, 9)
            for intensity in ([1] if emotion == 1 else [1, 2])
            for statement in (1, 2) for repeat in (1, 2)}


def audit(root):
    files = sorted(p for p in root.rglob('*') if p.suffix.lower() in ('.wav', '.mp4'))
    expected = (expected_names(3, 24, 'wav') | expected_names(1, 12, 'mp4') |
                expected_names(2, 12, 'mp4'))
    counts = Counter(p.name for p in files)
    report = {'purpose': 'Dataset integrity and acoustic measurement availability; not emotion or confidence accuracy.',
              'missing': sorted(expected - counts.keys()),
              'unexpected': sorted(counts.keys() - expected),
              'duplicates': {name: count for name, count in counts.items() if count > 1},
              'audio': [], 'video': [], 'errors': [],
              'video_check': 'Three sampled frames per file; not a full corruption scan.'}
    for index, path in enumerate(files, 1):
        relative = str(path.relative_to(root))
        try:
            if path.suffix.lower() == '.wav':
                with wave.open(str(path), 'rb') as audio:
                    frames, rate = audio.getnframes(), audio.getframerate()
                    expected_bytes = frames * audio.getnchannels() * audio.getsampwidth()
                    if frames == 0 or len(audio.readframes(frames)) != expected_bytes:
                        raise ValueError('Empty or truncated WAV data')
                measured = audio_measurements(str(path), {}, frames / rate)
                if not measured['available']:
                    raise ValueError(measured['reason'])
                report['audio'].append({'file': relative, 'duration_seconds': round(frames / rate, 3),
                                        'rms_dbfs': measured['rms_dbfs'], 'pitch': measured['pitch']})
            else:
                report['video'].append({'file': relative, **check_video(path)})
        except Exception as error:
            report['errors'].append({'file': relative, 'error': str(error)})
        if index % 100 == 0:
            print(f'Checked {index}/{len(files)} files', flush=True)
    report['summary'] = {'audio_files_checked': len(report['audio']),
                         'video_files_checked': len(report['video']),
                         'audio_with_pitch': sum(row['pitch']['available'] for row in report['audio']),
                         'errors': len(report['errors']), 'missing': len(report['missing']),
                         'passed': not any(report[key] for key in ('errors', 'missing', 'unexpected', 'duplicates'))}
    return report


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('dataset', type=Path)
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    if not args.dataset.is_dir():
        parser.error('Dataset directory does not exist')
    report = audit(args.dataset)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(report, indent=2, allow_nan=False), encoding='utf-8')
    print(json.dumps(report['summary'], indent=2))
    raise SystemExit(0 if report['summary']['passed'] else 1)
