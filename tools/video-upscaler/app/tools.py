"""Find FFmpeg, ffprobe and realesrgan-ncnn-vulkan, and check that they really work.

Only the standard library is used here, so setup_tools.py can import this file
before the web app's dependencies are installed.
"""

from __future__ import annotations

import os
import re
import shutil
import struct
import subprocess
import tempfile
import zlib
from dataclasses import dataclass
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BIN_DIR = ROOT / "bin"
EXE = ".exe" if os.name == "nt" else ""

# The model names people know, mapped to the names the ncnn build uses. The binary
# exits with 0 and writes black frames when it is given a name it does not know.
MODELS = {
    "realesr-animevideov3": "realesr-animevideov3",
    "RealESRGAN_x4plus": "realesrgan-x4plus",
}
MODEL_FILES = [
    f"{stem}.{ext}"
    for stem in (
        "realesr-animevideov3-x2",
        "realesr-animevideov3-x3",
        "realesr-animevideov3-x4",
        "realesrgan-x4plus",
    )
    for ext in ("param", "bin")
]
SOFTWARE_GPUS = ("llvmpipe", "lavapipe", "swiftshader")


@dataclass
class Check:
    name: str
    ok: bool
    detail: str
    warning: bool = False


def find(name: str) -> Path | None:
    """The copy in ./bin wins, then whatever is on PATH."""
    for local in (BIN_DIR / f"{name}{EXE}", BIN_DIR / "realesrgan" / f"{name}{EXE}"):
        if local.is_file():
            return local
    on_path = shutil.which(name)
    return Path(on_path) if on_path else None


def find_models(realesrgan: Path) -> Path | None:
    for folder in (BIN_DIR / "realesrgan" / "models", realesrgan.resolve().parent / "models"):
        if all((folder / f).is_file() for f in MODEL_FILES):
            return folder
    return None


def _run(cmd: list, timeout: int = 60) -> subprocess.CompletedProcess:
    return subprocess.run(
        [str(c) for c in cmd],
        stdin=subprocess.DEVNULL,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        encoding="utf-8",
        errors="replace",
        timeout=timeout,
    )


def check_ffmpeg() -> Check:
    path = find("ffmpeg")
    if not path:
        return Check("FFmpeg", False, "Not found")
    try:
        result = _run([path, "-hide_banner", "-encoders"])
    except (OSError, subprocess.TimeoutExpired) as exc:
        return Check("FFmpeg", False, f"{path} does not run: {exc}")
    missing = [e for e in ("libx264", "libx265") if e not in result.stdout]
    if result.returncode or missing:
        return Check("FFmpeg", False, f"{path} is missing {', '.join(missing) or 'its encoders'}")
    return Check("FFmpeg", True, str(path))


def check_ffprobe() -> Check:
    path = find("ffprobe")
    if not path:
        return Check("ffprobe", False, "Not found")
    try:
        ok = _run([path, "-version"]).returncode == 0
    except (OSError, subprocess.TimeoutExpired):
        ok = False
    return Check("ffprobe", ok, str(path) if ok else f"{path} does not run")


def check_realesrgan() -> Check:
    """Upscale one tiny picture, which proves the binary, the models and the GPU."""
    name = "Real-ESRGAN"
    path = find("realesrgan-ncnn-vulkan")
    if not path:
        return Check(name, False, "Not found")
    models = find_models(path)
    if not models:
        return Check(name, False, f"{path} was found, but its model files are missing")
    with tempfile.TemporaryDirectory() as tmp:
        source, target = Path(tmp, "in.png"), Path(tmp, "out.png")
        source.write_bytes(_grey_png(32))
        try:
            result = _run(
                [path, "-i", source, "-o", target, "-m", models]
                + ["-n", "realesr-animevideov3", "-s", "2"],
                timeout=120,
            )
        except (OSError, subprocess.TimeoutExpired) as exc:
            return Check(name, False, f"{path} does not run: {exc}")
        made_picture = target.is_file() and target.stat().st_size > 0
    gpu = re.search(r"^\[\d+ (.+?)\]", result.stdout, re.M)
    if not made_picture or "failed" in result.stdout or not gpu:
        lines = [line for line in result.stdout.splitlines() if line.strip()]
        reason = lines[-1] if lines else f"exit code {result.returncode}"
        return Check(name, False, f"No working Vulkan GPU. Update your graphics driver. ({reason})")
    if any(word in gpu[1].lower() for word in SOFTWARE_GPUS):
        return Check(name, True, f"No GPU found. Using the CPU ({gpu[1]}), very slow", warning=True)
    return Check(name, True, gpu[1])


def check_all() -> list[Check]:
    return [check_ffmpeg(), check_ffprobe(), check_realesrgan()]


def _grey_png(size: int) -> bytes:
    def chunk(kind: bytes, data: bytes) -> bytes:
        body = kind + data
        return struct.pack(">I", len(data)) + body + struct.pack(">I", zlib.crc32(body))

    rows = (b"\0" + b"\x80" * size * 3) * size
    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0))
        + chunk(b"IDAT", zlib.compress(rows))
        + chunk(b"IEND", b"")
    )
