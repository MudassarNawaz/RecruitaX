"""Import check for the AI service environment.

Run after ``setup.ps1`` / ``setup.sh``:

    .venv/Scripts/python.exe verify_setup.py

Reports each dependency separately so a single missing package is obvious,
rather than surfacing as an opaque ImportError when the service starts. Exits
non-zero if anything required is missing.
"""
from __future__ import annotations

import importlib
import os
import sys

# Match the service's own environment: DeepFace needs the Keras 2 shim, and these
# must be set before TensorFlow is imported by any check below.
os.environ.setdefault("TF_USE_LEGACY_KERAS", "1")
os.environ.setdefault("TF_CPP_MIN_LOG_LEVEL", "2")
os.environ.setdefault("CUDA_VISIBLE_DEVICES", "-1")

# (import name, human label, required?)
CHECKS: list[tuple[str, str, bool]] = [
    ("fastapi", "FastAPI (web framework)", True),
    ("uvicorn", "Uvicorn (ASGI server)", True),
    ("numpy", "NumPy", True),
    ("cv2", "OpenCV (frame decoding)", True),
    ("deepface", "DeepFace (facial emotion)", True),
    ("tf_keras", "tf-keras (Keras 2 API for DeepFace on TF 2.x)", False),
    ("faster_whisper", "faster-whisper (speech-to-text)", True),
    ("librosa", "Librosa (prosody)", True),
    ("soundfile", "SoundFile (wav IO)", True),
    ("sentence_transformers", "Sentence-BERT (answer relevance)", True),
    ("transformers", "Transformers (grammar model)", True),
    ("torch", "PyTorch", True),
    ("imageio_ffmpeg", "imageio-ffmpeg (bundled ffmpeg binary)", True),
]


def main() -> int:
    print(f"Python {sys.version.split()[0]}")
    print(f"Interpreter: {sys.executable}\n")

    failures: list[str] = []
    warnings: list[str] = []

    for module_name, label, required in CHECKS:
        try:
            module = importlib.import_module(module_name)
            version = getattr(module, "__version__", "")
            print(f"  [ok]   {label:<52} {version}")
        except Exception as exc:
            marker = "FAIL" if required else "warn"
            print(f"  [{marker}] {label:<52} {type(exc).__name__}: {exc}")
            (failures if required else warnings).append(label)

    # numpy 2.4 breaks numba, which librosa depends on — catch it explicitly
    # because the resulting error at runtime is confusing.
    try:
        import numpy

        major, minor = (int(part) for part in numpy.__version__.split(".")[:2])
        if (major, minor) >= (2, 3):
            warnings.append(
                f"numpy {numpy.__version__} may break numba/librosa — pin numpy<2.3"
            )
            print(f"\n  [warn] numpy {numpy.__version__}: expected <2.3 for librosa/numba")
    except Exception:
        pass

    # ffmpeg is the hard prerequisite for reading MediaRecorder webm files.
    print()
    try:
        sys.path.insert(0, ".")
        from app.media import probe_ffmpeg

        probe = probe_ffmpeg()
        if probe.get("available"):
            print(f"  [ok]   ffmpeg binary                                       {probe.get('path')}")
        else:
            print(f"  [FAIL] ffmpeg binary                                       {probe.get('error')}")
            failures.append("ffmpeg binary")
    except Exception as exc:
        print(f"  [FAIL] ffmpeg probe raised: {exc}")
        failures.append("ffmpeg binary")

    print()
    if failures:
        print(f"{len(failures)} required component(s) missing:")
        for item in failures:
            print(f"  - {item}")
        print("\nRe-run: pip install -r requirements.txt")
        return 1

    if warnings:
        print("Warnings (service will start, some features may degrade):")
        for item in warnings:
            print(f"  - {item}")
        print()

    print("Environment OK. Start the service with:")
    print("  python -m uvicorn app.main:app --host 127.0.0.1 --port 8100")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
