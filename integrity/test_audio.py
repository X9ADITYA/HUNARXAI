"""Every sentence a student can hear must have its recording."""
import importlib.util
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("make_audio", ROOT / "scripts" / "make_audio.py")
make_audio = importlib.util.module_from_spec(spec)
spec.loader.exec_module(make_audio)


def test_no_recording_is_missing():
    missing = [item for item in make_audio.sentences() if not make_audio.file_for(*item).exists()]
    assert not missing, "Run scripts/make_audio.py"
