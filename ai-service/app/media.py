"""Media extraction: one webm answer -> 16 kHz mono wav + sampled video frames.

MediaRecorder produces VP8/VP9 + Opus in a webm container, usually with no
duration in the header. OpenCV cannot be relied on to decode that, so ffmpeg
does the demuxing. ffmpeg is not installed on this machine, so the static binary
shipped inside the ``imageio-ffmpeg`` wheel is used instead of a system one.
"""
from __future__ import annotations

import logging
import shutil
import subprocess
import tempfile
from dataclasses import dataclass, field
from pathlib import Path

from . import config

log = logging.getLogger(__name__)


def _resolve_ffmpeg() -> str:
    """Locate an ffmpeg binary, preferring the pip-installed static build."""
    try:
        import imageio_ffmpeg

        exe = imageio_ffmpeg.get_ffmpeg_exe()
        if exe and Path(exe).exists():
            return exe
    except Exception as exc:  # pragma: no cover - depends on install
        log.warning("imageio-ffmpeg unavailable (%s); falling back to PATH", exc)

    found = shutil.which("ffmpeg")
    if found:
        return found
    raise RuntimeError(
        "No ffmpeg binary found. Install it with: pip install imageio-ffmpeg"
    )


FFMPEG = None  # resolved lazily so importing this module never fails


def ffmpeg_path() -> str:
    global FFMPEG
    if FFMPEG is None:
        FFMPEG = _resolve_ffmpeg()
    return FFMPEG


@dataclass
class ExtractedMedia:
    """Everything pulled out of one recorded answer."""

    audio_path: str | None
    frame_paths: list[str] = field(default_factory=list)
    duration_secs: float = 0.0
    has_audio: bool = False
    has_video: bool = False
    warnings: list[str] = field(default_factory=list)
    video_diagnostics: dict = field(default_factory=dict)
    _workdir: str | None = None

    def cleanup(self) -> None:
        if self._workdir:
            shutil.rmtree(self._workdir, ignore_errors=True)
            self._workdir = None


def validate_media_path(video_path: str) -> Path:
    """Reject paths outside the configured media root and non-existent files."""
    path = Path(video_path).resolve()

    root = config.ALLOWED_MEDIA_ROOT
    allowed = Path(root).resolve() if root else (Path(__file__).resolve().parents[2] / "backend" / "uploads").resolve()
    if not path.is_relative_to(allowed):
        raise ValueError("Media path is outside the permitted directory.")
    if path.suffix.lower() not in (".webm", ".mp4"):
        raise ValueError("Unsupported recording format.")

    if not path.exists():
        raise FileNotFoundError(f"Video not found: {path}")
    if not path.is_file():
        raise ValueError(f"Not a file: {path}")
    if path.stat().st_size == 0:
        raise ValueError("Video file is empty.")
    if path.stat().st_size > 50 * 1024 * 1024:
        raise ValueError("Recording exceeds the size limit.")
    return path


def _run_ffmpeg(args: list[str], label: str) -> tuple[bool, str]:
    """Run ffmpeg, returning (ok, stderr). Never raises on a non-zero exit."""
    cmd = [ffmpeg_path(), "-hide_banner", "-loglevel", "error", "-y", *args]
    try:
        proc = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            timeout=config.FFMPEG_TIMEOUT,
            check=False,
        )
    except subprocess.TimeoutExpired:
        return False, f"{label}: ffmpeg timed out after {config.FFMPEG_TIMEOUT}s"
    except Exception as exc:  # pragma: no cover
        return False, f"{label}: {exc}"

    if proc.returncode != 0:
        return False, f"{label}: {(proc.stderr or '').strip()[:500]}"
    return True, ""


def _audio_duration(wav_path: Path) -> float:
    """Duration from the decoded wav — reliable even when the webm header is not."""
    try:
        import soundfile as sf

        info = sf.info(str(wav_path))
        if info.samplerate:
            return float(info.frames) / float(info.samplerate)
    except Exception:
        pass
    try:  # wave is stdlib, so this always works for a real PCM wav
        import wave

        with wave.open(str(wav_path), "rb") as handle:
            rate = handle.getframerate()
            if rate:
                return handle.getnframes() / float(rate)
    except Exception:
        pass
    return 0.0


def extract(video_path: str, video_diagnostics: bool = False) -> ExtractedMedia:
    """Decode bounded local audio only; no facial frames or affect inference."""
    source = validate_media_path(video_path)
    workdir = tempfile.mkdtemp(prefix="recruitax_")
    media = ExtractedMedia(audio_path=None, _workdir=workdir)

    # ── Audio: 16 kHz mono PCM, what Whisper and Librosa both want ───────────
    audio_path = Path(workdir) / "audio.wav"
    ok, err = _run_ffmpeg(
        [
            "-protocol_whitelist", "file,pipe",
            "-i", str(source), "-t", "900",
            "-vn",
            "-ac", "1",
            "-ar", str(config.AUDIO_SAMPLE_RATE),
            "-c:a", "pcm_s16le",
            str(audio_path),
        ],
        "audio",
    )
    if ok and audio_path.exists() and audio_path.stat().st_size > 1024:
        media.audio_path = str(audio_path)
        media.has_audio = True
        media.duration_secs = _audio_duration(audio_path)
    else:
        media.warnings.append(err or "audio: no usable audio stream")

    # Three tiny grayscale samples check the recording, never faces or emotions.
    if video_diagnostics:
        sample_path = Path(workdir) / 'video.gray'
        ok, _ = _run_ffmpeg([
            '-protocol_whitelist', 'file,pipe', '-i', str(source), '-t', '30',
            '-an', '-vf', 'fps=1/10,scale=160:120', '-frames:v', '3',
            '-pix_fmt', 'gray', '-f', 'rawvideo', str(sample_path),
        ], 'video diagnostics')
        raw = sample_path.read_bytes() if ok and sample_path.exists() else b''
        count = len(raw) // (160 * 120)
        media.has_video = count > 0
        media.video_diagnostics = {
            'available': count > 0, 'sampled_frames': count,
            'mean_brightness_pct': round(sum(raw) / len(raw) / 255 * 100, 1) if raw else None,
            'reason': None if count else 'No video samples decoded; recording may be audio-only or too short.',
            'note': 'Up to three low-resolution samples. Not a full-video integrity check, identity check or facial analysis.',
        }

    # Content assessment requires usable audio, not a visible face.
    if not media.has_audio:
        media.cleanup()
        raise ValueError("No usable audio stream; human review is required.")

    return media


def probe_ffmpeg() -> dict:
    """Report ffmpeg availability for GET /models/status."""
    try:
        exe = ffmpeg_path()
    except Exception as exc:
        return {"available": False, "path": None, "error": str(exc)}

    try:
        proc = subprocess.run(
            [exe, "-version"], capture_output=True, text=True, timeout=20, check=False
        )
        first = (proc.stdout or "").splitlines()[:1]
        return {
            "available": proc.returncode == 0,
            "path": exe,
            "version": first[0] if first else "",
        }
    except Exception as exc:  # pragma: no cover
        return {"available": False, "path": exe, "error": str(exc)}


__all__ = ["extract", "ExtractedMedia", "probe_ffmpeg", "validate_media_path", "ffmpeg_path"]
