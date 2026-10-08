"""RecruitaX AI analysis service package.

Environment flags are set here, before any submodule is imported, because both
must be in place *before* TensorFlow loads — setting them later has no effect.
"""

import os

# DeepFace is written against the Keras 2 API. TensorFlow 2.16+ ships Keras 3 by
# default, which renames/removes what DeepFace calls, so point TF at the tf-keras
# shim instead. Without this, model building fails with an opaque Keras error.
os.environ.setdefault("TF_USE_LEGACY_KERAS", "1")

# Silence TensorFlow's per-import CUDA/oneDNN chatter; this service is CPU-only
# and the warnings drown out the service's own startup log.
os.environ.setdefault("TF_CPP_MIN_LOG_LEVEL", "2")
os.environ.setdefault("CUDA_VISIBLE_DEVICES", "-1")

from . import config  # noqa: E402,F401  (re-exported for convenience)

__version__ = "1.0.0"
