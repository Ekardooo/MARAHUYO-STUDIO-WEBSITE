"""Stands in for realesrgan-ncnn-vulkan: same arguments, plain resizing, no GPU.

FAKE_FAIL_ABOVE_TILE=N copies how the real program runs out of memory: it prints
"failed", writes nothing useful, and still exits with 0.
"""

import os
import subprocess
import sys
from pathlib import Path

args = dict(zip(sys.argv[1::2], sys.argv[2::2]))
source, target = Path(args["-i"]), Path(args["-o"])
assert Path(args["-m"], f"{args['-n']}.param").exists() or Path(
    args["-m"], f"{args['-n']}-x{args['-s']}.param"
).exists(), "unknown model"

limit = os.environ.get("FAKE_FAIL_ABOVE_TILE")
if limit is not None and (int(args["-t"]) or 9999) > int(limit):
    print("vkAllocateMemory failed", file=sys.stderr)
    sys.exit(0)

names = sorted(p.name for p in source.iterdir())
subprocess.run(
    ["ffmpeg", "-v", "error", "-start_number", str(int(names[0][:-4])), "-i", source / "%08d.png"]
    + ["-vf", f"scale=iw*{args['-s']}:-1:flags=neighbor", "-start_number", str(int(names[0][:-4]))]
    + ["-compression_level", "1", target / "%08d.png"],
    check=True,
)
