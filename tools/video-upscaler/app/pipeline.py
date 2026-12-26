"""Extract frames, upscale them, and build the 4K video.

Frames are upscaled and encoded a batch at a time, because upscaled frames are
large: one minute of 4K PNG files can fill 40 GB. One encoder stays open for the
whole video and is fed each batch in order, so there are no joins in the result.
"""

from __future__ import annotations

import os
import shutil
import subprocess
import threading
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path

from .media import MediaError, Video, container_for, pick_scale, probe, target_size
from .tools import MODELS

POLL_SECONDS = 0.25
BATCH_BYTES = 3_000_000_000
PNG_BYTES_PER_PIXEL = 1.8  # typical for photographic frames

Progress = Callable[[str, int, int], None]  # stage, frames done, frames in total


class Cancelled(Exception):
    pass


@dataclass
class Toolset:
    ffmpeg: Path
    ffprobe: Path
    realesrgan: Path
    models: Path


def frame_name(number: int) -> str:
    return f"{number:08d}.png"


def tail(log: Path, lines: int = 4) -> str:
    text = log.read_text(encoding="utf-8", errors="replace") if log.exists() else ""
    useful = [line.strip() for line in text.replace("\r", "\n").splitlines() if line.strip()]
    return " | ".join(useful[-lines:]) or "no details given"


def run(cmd: list, log: Path, cancel: threading.Event, on_poll: Callable = lambda: None) -> int:
    """Run a program to the end, killing it if the job is cancelled."""
    with log.open("wb") as out:
        process = subprocess.Popen(
            [str(c) for c in cmd], stdin=subprocess.DEVNULL, stdout=out, stderr=out
        )
        try:
            while True:
                try:
                    return process.wait(timeout=POLL_SECONDS)
                except subprocess.TimeoutExpired:
                    if cancel.is_set():
                        raise Cancelled from None
                    on_poll()
        finally:
            if process.poll() is None:
                process.kill()
                process.wait()


def frames_in(folder: Path) -> int:
    with os.scandir(folder) as entries:
        return sum(entry.name.endswith(".png") for entry in entries)


def check_disk(video: Video, folder: Path) -> None:
    source_frames = video.width * video.height * PNG_BYTES_PER_PIXEL * video.frames
    finished_video = video.duration * 60_000_000 / 8 * 2  # 60 Mbit/s, held twice while muxing
    needed = source_frames + BATCH_BYTES + finished_video
    free = shutil.disk_usage(folder).free
    if free < needed:
        raise MediaError(
            f"Not enough disk space: this video needs about {needed / 1e9:.0f} GB free "
            f"and there is {free / 1e9:.0f} GB. Free some space or use a shorter clip."
        )


def check_audio(tools: Toolset, video: Video, source: Path, work: Path, cancel) -> str:
    """Pick the container, trying the audio copy now rather than after hours of upscaling."""
    container = container_for(video.audio_codec)
    if video.audio_codec is None:
        return container
    for candidate in dict.fromkeys((container, "mkv")):
        test = work / f"audio-test.{candidate}"
        cmd = [tools.ffmpeg, "-v", "error", "-y", "-i", source, "-map", "0:a:0", "-c", "copy"]
        code = run([*cmd, "-t", "5", test], work / "audio-test.log", cancel)
        test.unlink(missing_ok=True)
        if code == 0:
            return candidate
    raise MediaError(f"The audio track ({video.audio_codec}) cannot be copied into a new video.")


def extract(tools, video: Video, source: Path, frames: Path, work: Path, cancel, progress) -> int:
    frames.mkdir()
    filters = ["bwdif=mode=send_frame"] if video.interlaced else []
    filters += [
        # Time zero is where the earliest track starts. If the picture starts after the
        # sound, fps repeats the first frame to fill the gap and the two stay in step.
        f"setpts=PTS-({video.start:.6f})/TB",
        f"fps=fps={video.fps}:start_time=0",
        "scale=w=round(iw*sar):h=ih:flags=lanczos+accurate_rnd+full_chroma_int"
        + (":in_color_matrix=bt709" if video.assume_bt709 else ""),
        "format=rgb24",
        "setsar=1",
    ]
    done = 0

    def count() -> None:
        nonlocal done
        while (frames / frame_name(done + 1)).exists():
            done += 1
        progress("extract", done, max(video.frames, done))

    log = work / "extract.log"
    cmd = [tools.ffmpeg, "-v", "error", "-y", "-copyts", "-i", source, "-map", f"0:{video.index}"]
    cmd += ["-vf", ",".join(filters), "-compression_level", "1"]
    code = run([*cmd, frames / "%08d.png"], log, cancel, count)
    count()
    if code or not done:
        raise MediaError(f"Could not read the frames of this video: {tail(log)}")
    progress("extract", done, done)
    return done


def upscale(tools, model: str, scale: int, source: Path, target: Path, log: Path, cancel, on_count):
    expected = frames_in(source)
    # Tile 0 lets the program choose. If the GPU runs out of memory, smaller tiles need less.
    for tile in (0, 128, 64):
        shutil.rmtree(target, ignore_errors=True)
        target.mkdir()
        cmd = [tools.realesrgan, "-i", source, "-o", target, "-m", tools.models]
        cmd += ["-n", MODELS[model], "-s", scale, "-t", tile, "-f", "png"]
        code = run(cmd, log, cancel, lambda: on_count(frames_in(target)))
        # It can fail and still exit with 0, leaving black or missing frames.
        messages = log.read_text(encoding="utf-8", errors="replace").lower()
        if code == 0 and "failed" not in messages and frames_in(target) == expected:
            on_count(expected)
            return
    raise MediaError(
        "The AI upscaler stopped. Close other programs that use the GPU, update the graphics "
        f"driver, and try again. Details: {tail(log)}"
    )


def encoder_command(tools, video: Video, codec: str, size: tuple[int, int], target: Path) -> list:
    width, height = size
    filters = (
        f"scale={width}:{height}:force_original_aspect_ratio=decrease:force_divisible_by=2"
        ":flags=lanczos+accurate_rnd:out_color_matrix=bt709:out_range=tv,format=yuv420p,"
        f"pad={width}:{height}:(ow-iw)/2:(oh-ih)/2,setsar=1"
    )
    cmd = [tools.ffmpeg, "-v", "error", "-y"]
    cmd += ["-f", "image2pipe", "-c:v", "png", "-framerate", video.fps, "-i", "pipe:0"]
    cmd += ["-vf", filters, "-pix_fmt", "yuv420p", "-crf", "18", "-preset", "medium"]
    if codec == "h265":
        cmd += ["-c:v", "libx265", "-tag:v", "hvc1", "-x265-params", "log-level=error"]
    else:
        cmd += ["-c:v", "libx264"]
    cmd += ["-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709"]
    return [str(c) for c in [*cmd, "-color_range", "tv", target]]


def add_audio(tools, video: Video, source: Path, silent: Path, target: Path, work: Path, cancel):
    cmd = [tools.ffmpeg, "-v", "error", "-y", "-copyts", "-i", silent]
    if video.audio_codec:
        # Same time zero as extract(): move the audio back by the file's start time.
        cmd += ["-itsoffset", f"{-video.start:.6f}", "-i", source, "-map", "0:v:0", "-map", "1:a:0"]
    cmd += ["-c", "copy"]
    if target.suffix != ".mkv":
        cmd += ["-movflags", "+faststart"]
    log = work / "mux.log"
    if run([*cmd, target], log, cancel):
        raise MediaError(f"Could not put the audio back: {tail(log)}")


def convert(
    tools: Toolset,
    source: Path,
    work: Path,
    model: str,
    codec: str,
    cancel: threading.Event,
    progress: Progress,
) -> Path:
    """Convert source to 4K inside the work folder and return the finished file."""
    video = probe(tools.ffprobe, source)
    size = target_size(video.width, video.height)
    check_disk(video, work)
    container = check_audio(tools, video, source, work, cancel)

    frames = work / "frames"
    total = extract(tools, video, source, frames, work, cancel, progress)
    progress("upscale", 0, total)
    progress("encode", 0, total)

    scale = pick_scale(model, video.width, video.height)
    frame_bytes = video.width * video.height * scale**2 * PNG_BYTES_PER_PIXEL
    batch_size = int(min(max(BATCH_BYTES / frame_bytes, 16), 240))

    silent, encode_log = work / "silent.mp4", work / "encode.log"
    batch_in, batch_out = work / "batch-in", work / "batch-out"
    with encode_log.open("wb") as log:
        encoder = subprocess.Popen(
            encoder_command(tools, video, codec, size, silent),
            stdin=subprocess.PIPE, stdout=log, stderr=log,
        )  # fmt: skip
        try:
            for first in range(1, total + 1, batch_size):
                numbers = range(first, min(first + batch_size, total + 1))
                batch_in.mkdir()
                for n in numbers:
                    (frames / frame_name(n)).replace(batch_in / frame_name(n))
                before = first - 1
                upscale(
                    tools, model, scale, batch_in, batch_out, work / "upscale.log", cancel,
                    lambda count, before=before: progress("upscale", before + count, total),
                )  # fmt: skip
                shutil.rmtree(batch_in)
                for n in numbers:
                    if cancel.is_set():
                        raise Cancelled
                    with (batch_out / frame_name(n)).open("rb") as frame:
                        shutil.copyfileobj(frame, encoder.stdin, 1 << 20)
                    (batch_out / frame_name(n)).unlink()
                    # Hold the last frame back until the file is really finished.
                    progress("encode", min(n, total - 1), total)
            encoder.stdin.close()
            while True:
                try:
                    code = encoder.wait(timeout=POLL_SECONDS)
                    break
                except subprocess.TimeoutExpired:
                    if cancel.is_set():
                        raise Cancelled from None
        except (BrokenPipeError, OSError) as exc:
            encoder.kill()
            encoder.wait()
            raise MediaError(f"Encoding stopped: {tail(encode_log)} ({exc})") from exc
        finally:
            if encoder.poll() is None:
                encoder.kill()
                encoder.wait()
    if code:
        raise MediaError(f"Encoding stopped: {tail(encode_log)}")

    finished = work / f"finished.{container}"
    add_audio(tools, video, source, silent, finished, work, cancel)
    progress("encode", total, total)
    return finished
