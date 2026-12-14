"""Convenience launcher that starts the PDFHub backend and opens index.html in the browser."""

from __future__ import annotations

import threading
import time
import webbrowser

import uvicorn


def _open_browser_when_ready(url: str) -> None:
    time.sleep(1.2)
    webbrowser.open(url)


if __name__ == "__main__":
    host = "127.0.0.1"
    port = 8000
    url = f"http://{host}:{port}/"
    threading.Thread(target=_open_browser_when_ready, args=(url,), daemon=True).start()
    uvicorn.run("app.main:app", host=host, port=port, reload=False)
