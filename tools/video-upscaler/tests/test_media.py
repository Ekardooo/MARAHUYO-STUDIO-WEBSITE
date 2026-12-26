from fractions import Fraction as F

import pytest

from app.media import MediaError, choose_fps, container_for, parse_probe, pick_scale, target_size


@pytest.mark.parametrize(
    "nominal, average, expected",
    [
        (F(30000, 1001), F(30000, 1001), (F(30000, 1001), False)),  # exact, never rounded
        (F(24000, 1001), F(24000, 1001), (F(24000, 1001), False)),
        (F(15), F(15), (F(15), False)),
        (F(25, 2), F(25, 2), (F(25, 2), False)),
        (F(30), F(2964, 100), (F(30), True)),  # phone video
        (F(90000), F(2987, 100), (F(30000, 1001), True)),
        (F(60), F(41), (F(41), True)),
        (F(30), F(0), (F(30), False)),
        (F(1000), F(0), (F(30), True)),
    ],
)
def test_choose_fps(nominal, average, expected):
    assert choose_fps(nominal, average) == expected


def probe_data(**video):
    base = {"codec_type": "video", "index": 0, "width": 720, "height": 480}
    base |= {"r_frame_rate": "30/1", "avg_frame_rate": "30/1", "duration": "2.0"}
    return {"streams": [base | video], "format": {}}


def test_rotated_phone_video_is_portrait():
    video = parse_probe(probe_data(width=1280, height=720, side_data_list=[{"rotation": -90}]))
    assert (video.width, video.height) == (720, 1280)


def test_non_square_pixels():
    assert parse_probe(probe_data(sample_aspect_ratio="32:27")).width == 853
    assert parse_probe(probe_data(sample_aspect_ratio="0:1")).width == 720


def test_cover_art_is_not_a_video():
    with pytest.raises(MediaError):
        parse_probe(probe_data(disposition={"attached_pic": 1}))


@pytest.mark.parametrize(
    "model, size, scale",
    [
        ("realesr-animevideov3", (1920, 1080), 2),
        ("realesr-animevideov3", (1280, 720), 3),
        ("realesr-animevideov3", (640, 360), 4),
        ("realesr-animevideov3", (720, 1280), 3),
        ("RealESRGAN_x4plus", (1920, 1080), 4),
    ],
)
def test_pick_scale(model, size, scale):
    assert pick_scale(model, *size) == scale


def test_target_size():
    assert target_size(640, 480) == (3840, 2160)
    assert target_size(360, 640) == (2160, 3840)


def test_container():
    assert [container_for(c) for c in (None, "aac", "pcm_s16le", "vorbis")] == [
        "mp4", "mp4", "mov", "mkv",
    ]  # fmt: skip
