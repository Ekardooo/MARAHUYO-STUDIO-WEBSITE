# 4K video upscaler

Turns low-quality video into 4K with Real-ESRGAN. It runs on your own computer and is not part
of the Shopify theme. Shopify ignores this folder.

## Start

You need [Python 3.10 or newer](https://www.python.org/downloads/) and a graphics card or
Apple Silicon Mac with a current driver.

- **Windows:** double-click `start.bat`
- **macOS or Linux:** run `./start.sh` in a terminal

The first start downloads what is missing (up to about 110 MB) into this folder, then opens
<http://127.0.0.1:8420>. Press Ctrl+C in the terminal to stop.

To check your system without downloading anything: `python setup_tools.py --check`

### Installing the tools yourself

The app uses `bin/` first, then your PATH.

| Tool | Where to get it |
| --- | --- |
| FFmpeg and ffprobe | `winget install Gyan.FFmpeg`, `brew install ffmpeg` or `sudo apt install ffmpeg` |
| realesrgan-ncnn-vulkan | [Real-ESRGAN v0.2.5.0](https://github.com/xinntao/Real-ESRGAN/releases/tag/v0.2.5.0). Unzip it into `bin/realesrgan`. The separate Real-ESRGAN-ncnn-vulkan downloads have no models. |

On Linux you may also need `sudo apt install libvulkan1 libgomp1`.

## What it does

1. ffprobe reads the exact frame rate (such as 30000/1001), rotation, colours and audio.
2. FFmpeg extracts frames at a constant rate. Variable-rate phone video is evened out here.
3. Real-ESRGAN enlarges the frames 2 to 4 times, and FFmpeg fits them to exactly 4K.
4. FFmpeg encodes H.264 or H.265 (CRF 18, yuv420p) and copies the original audio in unchanged.
5. Temporary frames are deleted, also after an error, a cancel or a crash.

Finished videos stay in `outputs/` until you delete them.

## Good to know

- **Size:** landscape becomes 3840 x 2160 and portrait 2160 x 3840. Other shapes get black bars.
- **File type:** MP4, unless it cannot hold the original audio. Then it is MOV (PCM audio) or MKV.
- **Audio:** only the first audio track is kept.
- **Time:** the real-footage model is heavy. Try a clip of a few seconds first.
- **Disk:** upscaled frames are encoded and deleted in batches, about 3 GB at a time. The app
  checks for enough space before it starts.
- **HDR** video is converted without tone mapping, so colours look flatter.

## Changing it

```sh
pip install -r requirements-dev.txt && pytest     # needs FFmpeg on PATH, macOS or Linux
npm install && npm run build:css                  # after changing classes in static/ or ui/
```
