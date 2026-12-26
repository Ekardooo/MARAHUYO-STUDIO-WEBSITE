"""Start the app: python -m app"""

import argparse
import os
import socket
import threading
import webbrowser

import uvicorn

from .main import create_app


def main() -> None:
    parser = argparse.ArgumentParser(prog="python -m app")
    parser.add_argument("--port", type=int, default=8420)
    parser.add_argument("--no-browser", action="store_true")
    args = parser.parse_args()

    # Take the port before the app starts. Starting clears old temporary files, and a
    # second copy must not clear those of a conversion that is still running.
    sock = socket.socket()
    if os.name != "nt":
        sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    url = f"http://127.0.0.1:{args.port}"
    try:
        sock.bind(("127.0.0.1", args.port))
    except OSError:
        raise SystemExit(f"Port {args.port} is in use. The app may already be open at {url}")

    if not args.no_browser:
        threading.Timer(1.5, webbrowser.open, [url]).start()
    print(f"\n  4K video upscaler: {url}\n  Press Ctrl+C to stop.\n")
    uvicorn.Server(uvicorn.Config(create_app(), log_level="warning")).run(sockets=[sock])


if __name__ == "__main__":
    main()
