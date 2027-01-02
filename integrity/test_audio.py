"""Every sentence a student can hear must have its recording."""
import importlib.util
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("make_audio", ROOT / "scripts" / "make_audio.py")
make_audio = importlib.util.module_from_spec(spec)
spec.loader.exec_module(make_audio)


def test_no_recording_is_missing():
    missing = [item for item in make_audio.sentences() if not make_audio.file_for(*item).exists()]
    assert not missing, "Run scripts/make_audio.py"


@pytest.mark.skipif(not shutil.which("ffmpeg"), reason="needs ffmpeg")
def test_no_recording_stops_mid_sound():
    def sound(item):
        return subprocess.run(["ffmpeg", "-loglevel", "error", "-i", str(make_audio.file_for(*item)),
                               "-f", "s16le", "-ar", "24000", "-ac", "1", "pipe:1"], capture_output=True, check=True).stdout

    cut = [make_audio.file_for(*item).name for item in make_audio.sentences() if make_audio.cut_off(sound(item))]
    assert not cut, "Delete these and run scripts/make_audio.py"
