"""Read what ffprobe says about a video and decide how to convert it."""

from __future__ import annotations

import json
import subprocess
from dataclasses import dataclass
from fractions import Fraction
from pathlib import Path

STANDARD_RATES = [
    Fraction(24000, 1001), Fraction(24), Fraction(25), Fraction(30000, 1001), Fraction(30),
    Fraction(48), Fraction(50), Fraction(60000, 1001), Fraction(60), Fraction(120),
]  # fmt: skip
MP4_AUDIO = {"aac", "mp3", "ac3", "eac3", "alac", "opus", "flac"}


class MediaError(Exception):
    """A problem worth showing to the person as it is."""


@dataclass
class Video:
    index: int  # stream index of the picture track
    width: int  # as displayed: after rotation and non-square pixels
    height: int
    fps: Fraction
    variable_fps: bool
    duration: float  # seconds, 0 when the file does not say
    start: float  # when the first stream starts, on the file's own clock
    interlaced: bool
    assume_bt709: bool  # HD file without a colour tag
    hdr: bool
    audio_codec: str | None

    @property
    def frames(self) -> int:
        return round(self.duration * self.fps)


def _fraction(text: str | None) -> Fraction:
    try:
        return Fraction((text or "0").replace(":", "/"))
    except (ValueError, ZeroDivisionError):
        return Fraction(0)


def _seconds(text: str | None) -> float | None:
    try:
        return float(text)
    except (TypeError, ValueError):
        return None


def choose_fps(nominal: Fraction, average: Fraction) -> tuple[Fraction, bool]:
    """Return (constant rate to use, whether the source rate varies).

    The nominal rate is exact for normal files. Phone and screen recordings report
    a nominal rate far from the real one, so there the average decides.
    """
    if average <= 0:
        return (nominal, False) if 0 < nominal <= 120 else (Fraction(30), True)
    if nominal > 0 and abs(nominal - average) / average <= Fraction(3, 100):
        return nominal, abs(nominal - average) / average > Fraction(1, 200)
    nearest = min(STANDARD_RATES, key=lambda rate: abs(rate - average))
    if abs(nearest - average) / average <= Fraction(3, 100):
        return nearest, True
    return min(average.limit_denominator(1001), Fraction(120)), True


def parse_probe(data: dict) -> Video:
    streams = data.get("streams", [])
    pictures = [
        s for s in streams
        if s.get("codec_type") == "video" and not s.get("disposition", {}).get("attached_pic")
    ]  # fmt: skip
    if not pictures or not pictures[0].get("width"):
        raise MediaError("This file has no video track. Choose a video file.")
    video = pictures[0]
    audio = next((s for s in streams if s.get("codec_type") == "audio"), None)

    width, height = video["width"], video["height"]
    pixel_shape = _fraction(video.get("sample_aspect_ratio"))
    if pixel_shape > 0:
        width = round(width * pixel_shape)
    rotation = next(
        (s["rotation"] for s in video.get("side_data_list", []) if "rotation" in s), 0
    )
    if round(abs(rotation)) % 180 == 90:
        width, height = height, width

    fps, variable = choose_fps(
        _fraction(video.get("r_frame_rate")), _fraction(video.get("avg_frame_rate"))
    )
    starts = [_seconds(s.get("start_time")) for s in (video, audio) if s]
    known_starts = [s for s in starts if s is not None]
    duration = _seconds(video.get("duration")) or _seconds(data.get("format", {}).get("duration"))
    tagged = video.get("color_space", "unknown") != "unknown"
    return Video(
        index=video["index"],
        width=width,
        height=height,
        fps=fps,
        variable_fps=variable,
        duration=duration or 0.0,
        start=min(known_starts, default=0.0),
        interlaced=video.get("field_order") in ("tt", "bb", "tb", "bt"),
        assume_bt709=not tagged and min(width, height) >= 720,
        hdr=video.get("color_transfer") in ("smpte2084", "arib-std-b67"),
        audio_codec=audio.get("codec_name", "unknown") if audio else None,
    )


def probe(ffprobe: Path, source: Path) -> Video:
    cmd = [str(ffprobe), "-v", "error", "-of", "json", "-show_format", "-show_streams", str(source)]
    result = subprocess.run(cmd, stdin=subprocess.DEVNULL, capture_output=True, timeout=120)
    if result.returncode:
        raise MediaError("FFmpeg cannot read this file. Choose a different video.")
    return parse_probe(json.loads(result.stdout))


def target_size(width: int, height: int) -> tuple[int, int]:
    """4K UHD, turned on its side for portrait video."""
    return (3840, 2160) if width >= height else (2160, 3840)


def pick_scale(model: str, width: int, height: int) -> int:
    """How much the AI should enlarge. FFmpeg then fits the result to exactly 4K."""
    if model != "realesr-animevideov3":
        return 4  # x4plus is a 4x network; its 2x and 3x modes scramble the picture
    target_w, target_h = target_size(width, height)
    needed = min(target_w / width, target_h / height)
    return next((s for s in (2, 3, 4) if s >= needed), 4)


def container_for(audio_codec: str | None) -> str:
    """The file type that can hold the original audio without re-encoding it."""
    if audio_codec is None or audio_codec in MP4_AUDIO:
        return "mp4"
    return "mov" if audio_codec.startswith("pcm_") else "mkv"
