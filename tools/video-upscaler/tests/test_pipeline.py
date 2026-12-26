import re
import subprocess
import threading

import pytest

from app import pipeline
from app.media import MediaError
from app.pipeline import Cancelled, convert

from .conftest import audio_hash, ffmpeg, streams

ANIME, REAL = "realesr-animevideov3", "RealESRGAN_x4plus"


def do(toolset, source, tmp_path, model=ANIME, codec="h264", cancel=None, progress=None):
    work = tmp_path / "work"
    work.mkdir()
    return convert(
        toolset, source, work, model, codec, cancel or threading.Event(),
        progress or (lambda *_: None),
    )  # fmt: skip


def clip(path, size="320x180", rate="5", seconds="1", audio=("-c:a", "aac"), extra=()):
    inputs = ["-f", "lavfi", "-i", f"testsrc2=s={size}:r={rate}:d={seconds}"]
    if audio:
        inputs += ["-f", "lavfi", "-i", f"sine=d={seconds}"]
    ffmpeg(*inputs, *extra, *(audio or ()), path)
    return path


def test_exact_rate_audio_copy_and_batches(toolset, tmp_path, monkeypatch):
    monkeypatch.setattr(pipeline, "BATCH_BYTES", 1)  # smallest batches: 16 frames
    source = clip(tmp_path / "in.mp4", rate="30000/1001", seconds="1.2")
    seen = []
    result = do(toolset, source, tmp_path, REAL, progress=lambda *p: seen.append(p))

    video, audio = streams(result, "-count_frames")
    assert (video["width"], video["height"], video["pix_fmt"]) == (3840, 2160, "yuv420p")
    assert (video["codec_name"], video["r_frame_rate"]) == ("h264", "30000/1001")
    assert video["nb_read_frames"] == streams(source, "-count_frames")[0]["nb_read_frames"] == "36"
    assert audio_hash(result) == audio_hash(source)
    for stage in ("extract", "upscale", "encode"):
        done = [d for s, d, _ in seen if s == stage]
        assert done == sorted(done) and done[-1] == 36
    assert not list((tmp_path / "work" / "batch-out").iterdir())


def test_h265(toolset, tmp_path):
    result = do(toolset, clip(tmp_path / "in.mp4", rate="4"), tmp_path, codec="h265")
    video = streams(result)[0]
    assert (video["codec_name"], video["codec_tag_string"]) == ("hevc", "hvc1")
    assert video["pix_fmt"] == "yuv420p"


@pytest.mark.parametrize(
    "name, audio, suffix",
    [
        ("in.mov", ("-c:a", "pcm_s16le"), ".mov"),
        ("in.mkv", ("-c:a", "libvorbis"), ".mkv"),
        ("in.mp4", None, ".mp4"),
    ],
)
def test_audio_kinds(toolset, tmp_path, name, audio, suffix):
    source = clip(tmp_path / name, audio=audio)
    result = do(toolset, source, tmp_path)
    assert result.suffix == suffix
    if audio:
        assert audio_hash(result) == audio_hash(source)
    else:
        assert len(streams(result)) == 1


def test_portrait_and_padding(toolset, tmp_path):
    result = do(toolset, clip(tmp_path / "in.mp4", size="180x240", audio=None), tmp_path)
    video = streams(result)[0]
    assert (video["width"], video["height"]) == (2160, 3840)


@pytest.mark.parametrize(
    "size, matrix, tag",
    [
        ("320x180", "bt601", None),
        ("1280x720", "bt709", None),
        ("320x180", "bt709", "bt709"),
        ("1280x720", "bt601", "smpte170m"),
    ],
)
def test_colours_survive(toolset, tmp_path, size, matrix, tag):
    source = tmp_path / "in.mp4"
    tags = ["-colorspace", tag, "-color_primaries", tag, "-color_trc", tag] if tag else []
    ffmpeg("-f", "lavfi", "-i", f"color=0xC03020:s={size}:r=2:d=1", "-vf",
           f"format=gbrp,scale=out_color_matrix={matrix}:out_range=tv,format=yuv420p",
           *tags, source)  # fmt: skip
    result = do(toolset, source, tmp_path)
    assert streams(result)[0]["color_space"] == "bt709"
    # Compare the stored values with the BT.709 formula, so no conversion can hide an error.
    cmd = ["ffmpeg", "-v", "error", "-i", result, "-frames:v", "1"]
    data = subprocess.check_output([*cmd, "-f", "rawvideo", "-"])
    luma = 3840 * 2160
    stored = data[0], data[luma], data[luma + luma // 4]
    assert all(abs(a - b) <= 2 for a, b in zip(stored, (83, 106, 192))), stored


def flash_and_beep(path):
    """When does the picture turn white, and when does the sound start?"""
    cmd = ["ffmpeg", "-hide_banner", "-copyts", "-i", str(path), "-af", "silencedetect=n=-30dB:d=0.1"]
    cmd += ["-vf", "scale=64:36,blackdetect=d=0.1:pix_th=0.5", "-f", "null", "-"]
    log = subprocess.run(cmd, capture_output=True, text=True).stderr
    flash = float(re.search(r"black_end:([\d.]+)", log)[1])
    return flash, float(re.search(r"silence_end: ([\d.]+)", log)[1])


@pytest.mark.parametrize("case", ["plain", "late_picture", "late_sound", "variable_rate", "ts"])
def test_picture_and_sound_stay_in_step(toolset, tmp_path, case):
    # White flash and beep both at 1.5 s.
    picture, sound = tmp_path / "v.mp4", tmp_path / "a.m4a"
    keep = "not(mod(n\\,3))+lt(n\\,8)" if case == "variable_rate" else "1"
    ffmpeg("-f", "lavfi", "-i", "color=black:s=320x180:r=20:d=2.5", "-vf",
           f"drawbox=c=white:t=fill:enable='gte(t,1.5)',select='{keep}'",
           "-fps_mode", "vfr", "-bf", "2", picture)  # fmt: skip
    ffmpeg("-f", "lavfi", "-i", "sine=d=2.5", "-af", "volume=0:enable='lt(t,1.5)'", sound)
    source = tmp_path / ("in.ts" if case == "ts" else "in.mkv")
    # A late track: drop its first 0.6 s, keep the rest where it was.
    late = ["-ss", "0.6", "-itsoffset", "0.6"]
    ffmpeg(*(late if case == "late_picture" else []), "-i", picture,
           *(late if case == "late_sound" else []), "-i", sound,
           "-map", "0:v", "-map", "1:a", "-c:v", "libx264", "-c:a", "aac",
           "-fps_mode", "passthrough", source)  # fmt: skip
    flash, beep = flash_and_beep(source)
    before = flash - beep
    flash, beep = flash_and_beep(do(toolset, source, tmp_path))
    assert flash - beep == pytest.approx(before, abs=0.055)  # one frame at 20 fps
    if case != "variable_rate":
        assert before == pytest.approx(0, abs=0.055)


def test_retries_with_smaller_tiles(toolset, tmp_path, monkeypatch):
    monkeypatch.setenv("FAKE_FAIL_ABOVE_TILE", "64")
    result = do(toolset, clip(tmp_path / "in.mp4", rate="2"), tmp_path)
    assert streams(result)[0]["width"] == 3840


def test_failure_that_exits_with_zero_is_caught(toolset, tmp_path, monkeypatch):
    monkeypatch.setenv("FAKE_FAIL_ABOVE_TILE", "1")
    with pytest.raises(MediaError, match="vkAllocateMemory failed"):
        do(toolset, clip(tmp_path / "in.mp4", rate="2"), tmp_path)


def test_cancel(toolset, tmp_path):
    cancel = threading.Event()
    stop = lambda stage, done, total: stage == "upscale" and cancel.set()  # noqa: E731
    with pytest.raises(Cancelled):
        do(toolset, clip(tmp_path / "in.mp4"), tmp_path, cancel=cancel, progress=stop)


def test_disk_space_is_checked_first(toolset, tmp_path, monkeypatch):
    monkeypatch.setattr(pipeline.shutil, "disk_usage", lambda _: type("U", (), {"free": 10**9}))
    with pytest.raises(MediaError, match="Not enough disk space"):
        do(toolset, clip(tmp_path / "in.mp4"), tmp_path)
