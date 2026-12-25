"""Keep track of conversions and run them one at a time, since they share one GPU."""

from __future__ import annotations

import logging
import queue
import shutil
import threading
import time
import uuid
from dataclasses import dataclass, field
from pathlib import Path

from .media import MediaError
from .pipeline import Cancelled, Toolset, convert

STAGES = ("extract", "upscale", "encode")
SHARE = {"extract": 0.05, "upscale": 0.80, "encode": 0.15}  # of the overall bar
log = logging.getLogger("upscaler")


@dataclass
class Job:
    id: str
    filename: str
    model: str
    codec: str
    work: Path
    source: Path
    info: dict = field(default_factory=dict)
    state: str = "queued"  # queued, running, done, failed, cancelled
    error: str | None = None
    output: Path | None = None
    stages: dict = field(default_factory=lambda: {s: {"done": 0, "total": 0} for s in STAGES})
    cancel: threading.Event = field(default_factory=threading.Event)
    upscale_started: float | None = None

    def progress(self, stage: str, done: int, total: int) -> None:
        if stage == "upscale" and self.upscale_started is None:
            self.upscale_started = time.monotonic()
        self.stages[stage] = {"done": done, "total": total}

    def snapshot(self) -> dict:
        ratio = {
            name: s["done"] / s["total"] if s["total"] else 0.0 for name, s in self.stages.items()
        }
        overall = 1.0 if self.state == "done" else sum(SHARE[s] * ratio[s] for s in STAGES)
        eta = None
        if self.state == "running" and self.upscale_started and ratio["upscale"] > 0:
            done = (ratio["upscale"] + ratio["encode"]) / 2
            eta = round((time.monotonic() - self.upscale_started) * (1 - done) / done)
        return {
            "id": self.id,
            "filename": self.filename,
            "model": self.model,
            "codec": self.codec,
            "state": self.state,
            "error": self.error,
            "info": self.info,
            "stages": self.stages,
            "overall": round(overall, 4),
            "eta_seconds": eta,
            "output_name": self.output.name if self.output else None,
            "output_bytes": self.output.stat().st_size
            if self.output and self.output.exists()
            else None,
        }


class JobManager:
    def __init__(self, work_dir: Path, output_dir: Path, get_tools):
        self.work_dir, self.output_dir, self.get_tools = work_dir, output_dir, get_tools
        self.jobs: dict[str, Job] = {}
        self._queue: queue.Queue[Job | None] = queue.Queue()
        self._thread: threading.Thread | None = None

    def start(self) -> None:
        # Anything still here was left by a crash or power cut.
        shutil.rmtree(self.work_dir, ignore_errors=True)
        self.work_dir.mkdir(parents=True, exist_ok=True)
        self.output_dir.mkdir(parents=True, exist_ok=True)
        self._thread = threading.Thread(target=self._work, name="upscaler", daemon=True)
        self._thread.start()

    def stop(self) -> None:
        for job in self.jobs.values():
            job.cancel.set()
        self._queue.put(None)
        if self._thread:
            self._thread.join(timeout=20)

    def new_folder(self) -> tuple[str, Path]:
        job_id = uuid.uuid4().hex[:12]
        folder = self.work_dir / job_id
        folder.mkdir()
        return job_id, folder

    def add(self, job: Job) -> None:
        self.jobs[job.id] = job
        self._queue.put(job)

    def _work(self) -> None:
        while (job := self._queue.get()) is not None:
            self._run(job)

    def _run(self, job: Job) -> None:
        state = "failed"
        try:
            if job.cancel.is_set():
                raise Cancelled
            job.state = "running"
            tools: Toolset = self.get_tools()
            finished = convert(
                tools, job.source, job.work, job.model, job.codec, job.cancel, job.progress
            )
            target = self._output_path(job.filename, finished.suffix)
            shutil.move(finished, target)
            job.output = target
            state = "done"
        except Cancelled:
            state = "cancelled"
        except MediaError as exc:
            job.error = str(exc)
        except Exception as exc:
            log.exception("Job %s failed", job.id)
            job.error = f"Something unexpected went wrong: {exc}"
        finally:
            # Clean up first, so "done" always means the temporary files are gone.
            shutil.rmtree(job.work, ignore_errors=True)
            job.state = state

    def _output_path(self, filename: str, suffix: str) -> Path:
        stem = Path(filename).stem
        path, n = self.output_dir / f"{stem}_4k{suffix}", 2
        while path.exists():
            path, n = self.output_dir / f"{stem}_4k_{n}{suffix}", n + 1
        return path
