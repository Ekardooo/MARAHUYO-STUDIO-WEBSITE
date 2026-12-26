import time

import pytest
from fastapi.testclient import TestClient

from app import main
from app.main import clean_filename, create_app

from .conftest import ffmpeg
from .test_pipeline import clip

RAW = {"content-type": "application/octet-stream"}
ANIME = {"filename": "My clip.mp4", "model": "realesr-animevideov3"}


@pytest.fixture
def client(toolset, tmp_path, monkeypatch):
    monkeypatch.setattr(main, "get_tools", lambda: toolset)
    app = create_app(tmp_path / "work", tmp_path / "outputs")
    with TestClient(app, base_url="http://localhost") as client:
        yield client


def wait(client, job_id):
    for _ in range(300):
        job = client.get(f"/api/jobs/{job_id}").json()
        if job["state"] not in ("queued", "running"):
            return job
        time.sleep(0.1)
    raise AssertionError("took too long")


def test_upload_convert_download(client, tmp_path):
    data = clip(tmp_path / "in.mp4").read_bytes()
    response = client.post("/api/jobs", params=ANIME, content=data, headers=RAW)
    assert response.status_code == 201, response.text
    assert response.json()["info"]["fps"] == 5
    job = wait(client, response.json()["id"])
    assert (job["state"], job["overall"], job["error"]) == ("done", 1.0, None)
    assert not list((tmp_path / "work").iterdir())  # temporary frames are gone
    download = client.get(f"/api/jobs/{job['id']}/download")
    assert download.content == (tmp_path / "outputs" / "My clip_4k.mp4").read_bytes()
    assert "attachment" in download.headers["content-disposition"]


def test_cancel_cleans_up(client, tmp_path):
    data = clip(tmp_path / "in.mp4", seconds="6").read_bytes()
    job_id = client.post("/api/jobs", params=ANIME, content=data, headers=RAW).json()["id"]
    client.delete(f"/api/jobs/{job_id}")
    assert wait(client, job_id)["state"] == "cancelled"
    assert not list((tmp_path / "work").iterdir())
    assert not list((tmp_path / "outputs").iterdir())


def test_refusals(client, tmp_path):
    def post(data, params=ANIME, headers=RAW):
        return client.post("/api/jobs", params=params, content=data, headers=headers)

    assert post(b"not a video").status_code == 422
    big = tmp_path / "big.mp4"
    ffmpeg("-f", "lavfi", "-i", "color=s=3840x2160:r=1:d=1", big)
    assert "already 4K" in post(big.read_bytes()).json()["detail"]
    assert post(b"x", params=ANIME | {"model": "other"}).status_code == 422
    assert post(b"x", headers={"content-type": "text/plain"}).status_code == 415
    assert client.get("/", headers={"host": "evil.example"}).status_code == 400
    assert client.get("/api/jobs/nope").status_code == 404
    assert not list((tmp_path / "work").iterdir())


def test_page_loads(client):
    assert "Upscale a video to 4K" in client.get("/").text


def test_clean_filename():
    assert clean_filename("../../etc/pass:wd.mp4") == "pass_wd.mp4"
    assert clean_filename("C:\\Users\\me\\a.mov") == "a.mov"
    assert clean_filename("Héllo wörld.mp4") == "Héllo wörld.mp4"
    assert clean_filename("..") == "video"
