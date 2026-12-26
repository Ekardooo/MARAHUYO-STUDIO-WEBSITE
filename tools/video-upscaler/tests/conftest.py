import json
import shutil
import subprocess
import sys
from pathlib import Path

import pytest

from app import tools
from app.pipeline import Toolset

pytestmark = pytest.mark.skipif(not shutil.which("ffmpeg"), reason="needs FFmpeg")


def ffmpeg(*args) -> None:
    subprocess.run(["ffmpeg", "-v", "error", "-y", *map(str, args)], check=True)


def streams(path, *extra) -> list[dict]:
    cmd = ["ffprobe", "-v", "error", "-of", "json", "-show_streams", *extra, str(path)]
    return json.loads(subprocess.check_output(cmd))["streams"]


def audio_hash(path) -> str:
    """Hash of the compressed audio itself: equal only when it was copied untouched."""
    cmd = ["ffmpeg", "-v", "error", "-i", str(path), "-map", "0:a:0", "-c", "copy"]
    return subprocess.check_output([*cmd, "-f", "streamhash", "-"], text=True)


@pytest.fixture
def toolset(tmp_path) -> Toolset:
    models = tmp_path / "models"
    models.mkdir()
    for name in tools.MODEL_FILES:
        (models / name).touch()
    fake = tmp_path / "realesrgan-ncnn-vulkan"
    script = Path(__file__).with_name("fake_realesrgan.py")
    fake.write_text(f'#!/bin/sh\nexec "{sys.executable}" "{script}" "$@"\n')
    fake.chmod(0o755)
    return Toolset(Path(shutil.which("ffmpeg")), Path(shutil.which("ffprobe")), fake, models)
