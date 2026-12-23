"""Application data root, overridable for isolated tests and local instances."""
import os
from pathlib import Path

DATA_ROOT = Path(os.environ.get("LUMIO_DATA_DIR", "data")).expanduser()
