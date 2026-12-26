"""The web server: serves the page, takes uploads, reports progress."""

from __future__ import annotations

import re
import shutil
from contextlib import asynccontextmanager
from dataclasses import asdict
from pathlib import Path
from threading import Lock
from typing import Literal

from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from starlette.middleware.trustedhost import TrustedHostMiddleware
from starlette.requests import ClientDisconnect

from . import tools
from .jobs import Job, JobManager
from .media import MediaError, probe, target_size
from .pipeline import Toolset

STATIC = tools.ROOT / "static"
_checks: list[tools.Check] | None = None
_checks_lock = Lock()


def current_checks(refresh: bool = False) -> list[tools.Check]:
    """Checking runs the GPU for a moment, so a good result is remembered."""
    global _checks
    with _checks_lock:
        if refresh or _checks is None or not all(c.ok for c in _checks):
            _checks = tools.check_all()
        return _checks


def get_tools() -> Toolset:
    failed = [c for c in current_checks() if not c.ok]
    if failed:
        raise MediaError(
            "Run setup first: " + "; ".join(f"{c.name}: {c.detail}" for c in failed)
        )
    realesrgan = tools.find("realesrgan-ncnn-vulkan")
    return Toolset(
        tools.find("ffmpeg"), tools.find("ffprobe"), realesrgan, tools.find_models(realesrgan)
    )


def clean_filename(name: str) -> str:
    """Keep only what is safe as a file name on Windows, macOS and Linux."""
    name = re.split(r"[\\/]", name)[-1]
    name = re.sub(r'[<>:"|?*\x00-\x1f]', "_", name).strip(". ")
    path = Path(name or "video")
    return f"{path.stem[:120]}{path.suffix[:10]}"


def create_app(work_dir=tools.ROOT / "work", output_dir=tools.ROOT / "outputs") -> FastAPI:
    manager = JobManager(work_dir, output_dir, get_tools)

    @asynccontextmanager
    async def lifespan(_: FastAPI):
        manager.start()
        yield
        await run_in_threadpool(manager.stop)

    app = FastAPI(title="4K video upscaler", lifespan=lifespan)
    app.state.manager = manager
    # Only answer to this computer's own names, so other websites cannot reach the app.
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost"])

    def find_job(job_id: str) -> Job:
        job = manager.jobs.get(job_id)
        if not job:
            raise HTTPException(404, "This conversion is no longer available.")
        return job

    @app.get("/api/system")
    def system(refresh: bool = False):
        checks = current_checks(refresh)
        return {"ready": all(c.ok for c in checks), "checks": [asdict(c) for c in checks]}

    @app.post("/api/jobs", status_code=201)
    async def create_job(
        request: Request,
        filename: str = Query(min_length=1),
        model: Literal["realesr-animevideov3", "RealESRGAN_x4plus"] = Query(),
        codec: Literal["h264", "h265"] = "h264",
    ):
        # The file is the raw request body, streamed to disk, so size is no problem. This
        # content type also stops other websites from posting here behind your back.
        if request.headers.get("content-type") != "application/octet-stream":
            raise HTTPException(415, "Send the video as application/octet-stream.")
        try:
            toolset = await run_in_threadpool(get_tools)
        except MediaError as exc:
            raise HTTPException(503, str(exc)) from exc

        name = clean_filename(filename)
        job_id, work = manager.new_folder()
        source = work / f"source{Path(name).suffix}"
        try:
            with source.open("wb") as out:
                async for chunk in request.stream():
                    await run_in_threadpool(out.write, chunk)
            video = await run_in_threadpool(probe, toolset.ffprobe, source)
            size = target_size(video.width, video.height)
            if video.width >= size[0] or video.height >= size[1]:
                raise MediaError(f"This video is already 4K ({video.width} x {video.height}).")
        except BaseException as exc:
            shutil.rmtree(work, ignore_errors=True)
            if isinstance(exc, MediaError):
                raise HTTPException(422, str(exc)) from exc
            if isinstance(exc, ClientDisconnect):
                raise HTTPException(400, "The upload was interrupted.") from exc
            if isinstance(exc, OSError):
                raise HTTPException(507, f"Could not save the upload: {exc}") from exc
            raise
        info = {
            "width": video.width,
            "height": video.height,
            "target_width": size[0],
            "target_height": size[1],
            "fps": round(float(video.fps), 3),
            "variable_fps": video.variable_fps,
            "duration": video.duration,
            "audio": video.audio_codec,
            "hdr": video.hdr,
        }
        job = Job(job_id, name, model, codec, work, source, info)
        manager.add(job)
        return job.snapshot()

    @app.get("/api/jobs/{job_id}")
    def read_job(job_id: str):
        return find_job(job_id).snapshot()

    @app.delete("/api/jobs/{job_id}")
    def cancel_job(job_id: str):
        job = find_job(job_id)
        job.cancel.set()
        return job.snapshot()

    @app.get("/api/jobs/{job_id}/download")
    def download(job_id: str):
        job = find_job(job_id)
        if not job.output or not job.output.exists():
            raise HTTPException(404, "The finished video is not available.")
        return FileResponse(job.output, filename=job.output.name)

    app.mount("/", StaticFiles(directory=STATIC, html=True))
    return app
