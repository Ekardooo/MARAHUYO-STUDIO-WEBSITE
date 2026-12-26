#!/usr/bin/env python3
"""Check for FFmpeg and realesrgan-ncnn-vulkan, and download what is missing into ./bin.

    python setup_tools.py            check, then download what is missing
    python setup_tools.py --check    only check

Nothing is installed system-wide. Delete the bin folder to undo.
"""

from __future__ import annotations

import argparse
import gzip
import hashlib
import platform
import shutil
import subprocess
import sys
import tempfile
import urllib.request
import zipfile
from pathlib import Path

from app import tools

FFMPEG_URL = "https://github.com/eugeneware/ffmpeg-static/releases/download/b6.1.1/"
REALESRGAN_URL = "https://github.com/xinntao/Real-ESRGAN/releases/download/v0.2.5.0/"

# Fixed versions with their SHA-256, so a changed or damaged download is refused.
FFMPEG = {
    ("Windows", "x64"): {
        "ffmpeg-win32-x64.gz": "8883a3dffbd0a16cf4ef95206ea05283f78908dbfb118f73c83f4951dcc06d77",
        "ffprobe-win32-x64.gz": "f309e6223ad89d2fe54bccd420a7709b66fd27540674e92309578ed491a43c8d",
    },
    ("Darwin", "arm64"): {
        "ffmpeg-darwin-arm64.gz": "8923876afa8db5585022d7860ec7e589af192f441c56793971276d450ed3bbfa",
        "ffprobe-darwin-arm64.gz": "d986a8ec7b030899fe66a8a288ed809a3543338705a3ce178cfb85869c5d80be",
    },
    ("Darwin", "x64"): {
        "ffmpeg-darwin-x64.gz": "929b375c1182d956c51f7ac25e0b2b0411fb01f6f407aa15c9758efeb4242106",
        "ffprobe-darwin-x64.gz": "d4da574d6e2e197bd259b47d69cf262df9e312af24ad960444f6d806d3d4c186",
    },
    ("Linux", "x64"): {
        "ffmpeg-linux-x64.gz": "bfe8a8fc511530457b528c48d77b5737527b504a3797a9bc4866aeca69c2dffa",
        "ffprobe-linux-x64.gz": "25d9b6ccb05e3d9de9e04e31e2506d8dd7f9f0418981965ac6df12e8d3afd067",
    },
    ("Linux", "arm64"): {
        "ffmpeg-linux-arm64.gz": "754a678672298bc68156adff58aa7385a592c2b30b1d0ae8750c45c915c4bac0",
        "ffprobe-linux-arm64.gz": "2ab6aba60ee84412dff9188720703376cb4e7aaf7e0b5e43aa8249f2acae5bf8",
    },
}
REALESRGAN = {
    "Windows": (
        "realesrgan-ncnn-vulkan-20220424-windows.zip",
        "abc02804e17982a3be33675e4d471e91ea374e65b70167abc09e31acb412802d",
    ),
    "Darwin": (
        "realesrgan-ncnn-vulkan-20220424-macos.zip",
        "e0ad05580abfeb25f8d8fb55aaf7bedf552c375b5b4d9bd3c8d59764d2cc333a",
    ),
    "Linux": (
        "realesrgan-ncnn-vulkan-20220424-ubuntu.zip",
        "e5aa6eb131234b87c0c51f82b89390f5e3e642b7b70f2b9bbe95b6a285a40c96",
    ),
}


def machine() -> tuple[str, str]:
    cpu = platform.machine().lower()
    arch = {"amd64": "x64", "x86_64": "x64", "aarch64": "arm64", "arm64": "arm64"}.get(cpu, cpu)
    system = platform.system()
    if system == "Windows" and arch == "arm64":
        arch = "x64"  # Windows on ARM runs x64 programs
    return system, arch


def download(url: str, sha256: str, folder: Path) -> Path:
    target = folder / url.rsplit("/", 1)[-1]
    digest = hashlib.sha256()
    print(f"  Downloading {target.name}", end="", flush=True)
    with urllib.request.urlopen(url, timeout=60) as response, target.open("wb") as out:
        while chunk := response.read(1 << 20):
            digest.update(chunk)
            out.write(chunk)
    print(f" ({target.stat().st_size / 1e6:.0f} MB)")
    if digest.hexdigest() != sha256:
        raise RuntimeError(f"{target.name} is not the expected file. Nothing was installed.")
    return target


def make_runnable(program: Path) -> None:
    program.chmod(0o755)
    if platform.system() == "Darwin":
        # Apple Silicon refuses unsigned programs. This signs it for this Mac only.
        subprocess.run(["codesign", "--force", "--sign", "-", program], capture_output=True)


def install_ffmpeg(tmp: Path) -> None:
    files = FFMPEG.get(machine())
    if not files:
        raise RuntimeError(f"No ready-made FFmpeg for {machine()}. Install FFmpeg yourself.")
    for name, sha256 in files.items():
        packed = download(FFMPEG_URL + name, sha256, tmp)
        program = tools.BIN_DIR / f"{name.split('-')[0]}{tools.EXE}"
        with gzip.open(packed) as source, program.open("wb") as out:
            shutil.copyfileobj(source, out)
        make_runnable(program)


def install_realesrgan(tmp: Path) -> None:
    system, arch = machine()
    if system not in REALESRGAN or (system == "Linux" and arch != "x64"):
        raise RuntimeError(
            f"No ready-made realesrgan-ncnn-vulkan for {system} {arch}. Build it from "
            "https://github.com/xinntao/Real-ESRGAN-ncnn-vulkan and put it on your PATH "
            "with its models folder beside it."
        )
    name, sha256 = REALESRGAN[system]
    packed = download(REALESRGAN_URL + name, sha256, tmp)
    unpacked = tmp / "realesrgan"
    with zipfile.ZipFile(packed) as archive:
        archive.extractall(unpacked)
    make_runnable(unpacked / f"realesrgan-ncnn-vulkan{tools.EXE}")
    target = tools.BIN_DIR / "realesrgan"
    shutil.rmtree(target, ignore_errors=True)
    shutil.move(unpacked, target)


def report(checks: list[tools.Check]) -> None:
    for check in checks:
        mark = "ok     " if check.ok and not check.warning else "warning" if check.ok else "MISSING"
        print(f"  {mark}  {check.name}: {check.detail}")


def main() -> int:
    parser = argparse.ArgumentParser(description="Set up the 4K video upscaler.")
    parser.add_argument("--check", action="store_true", help="only check, download nothing")
    args = parser.parse_args()

    print("Checking your system")
    checks = tools.check_all()
    report(checks)
    ffmpeg, ffprobe, realesrgan = checks
    if args.check or all(c.ok for c in checks):
        return 0 if all(c.ok for c in checks) else 1

    tools.BIN_DIR.mkdir(exist_ok=True)
    try:
        with tempfile.TemporaryDirectory() as tmp:
            if not (ffmpeg.ok and ffprobe.ok):
                install_ffmpeg(Path(tmp))
            # With the program and models in place, the GPU is the problem, not the files.
            program = tools.find("realesrgan-ncnn-vulkan")
            if not realesrgan.ok and not (program and tools.find_models(program)):
                install_realesrgan(Path(tmp))
    except (OSError, RuntimeError) as exc:
        print(f"\nSetup stopped: {exc}")
        return 1

    print("Checking again")
    checks = tools.check_all()
    report(checks)
    if all(c.ok for c in checks):
        return 0
    if platform.system() == "Linux" and not checks[2].ok:
        print("\n  On Ubuntu or Debian try: sudo apt install libvulkan1 libgomp1")
    return 1


if __name__ == "__main__":
    sys.exit(main())
