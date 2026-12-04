"""
Soundtwin OCR service: reads the Wrapped "audio twin" screenshots and returns structured fields.

Uses RapidOCR with PaddleOCR's PP-OCRv5 *mobile* models on ONNX Runtime (CPU, ~20 MB, no GPU).
Standard library HTTP server, bound to localhost; the Next.js app calls it.

  POST /extract   {"images": ["<base64>", ...]}  ->  Extraction JSON (same shape as the Claude path)
  GET  /health    -> {"ok": true}

Run: python server.py   (env: OCR_HOST=127.0.0.1, OCR_PORT=8001)
"""
from __future__ import annotations

import base64
import json
import os
import re
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import numpy as np
from rapidocr import ModelType, OCRVersion, RapidOCR

ENGINE = RapidOCR(
    params={
        "Det.ocr_version": OCRVersion.PPOCRV5,
        "Rec.ocr_version": OCRVersion.PPOCRV5,
        "Det.model_type": ModelType.MOBILE,
        "Rec.model_type": ModelType.MOBILE,
        "Global.log_level": "warning",
    }
)
LOCK = threading.Lock()  # one inference at a time keeps memory flat on small servers

MAX_IMAGES = 3
MAX_BYTES = 6 * 1024 * 1024

SIGNS = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio",
         "Sagittarius", "Capricorn", "Aquarius", "Pisces"]
LISTEN = ["Morning", "Afternoon", "Evening", "Night"]
MONTHS = {m: i + 1 for i, m in enumerate(
    ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"])}


def ocr_lines(data: bytes) -> list[str]:
    with LOCK:
        result = ENGINE(data)
    return [t.strip() for t in (result.txts or []) if t and t.strip()]


def split_camel(name: str) -> str:
    """OCR sometimes drops spaces: 'AyraStarr' -> 'Ayra Starr'. Leaves 'SZA', 'DtMF'-like caps runs alone."""
    return re.sub(r"(?<=[a-z])(?=[A-Z][a-z])", " ", name).strip()


def clean(s: str) -> str:
    return re.sub(r"\s+", " ", s).strip(" .,:;")


def parse(lines: list[str]) -> dict:
    twin = {"city": None, "country": None, "age": None, "starSign": None, "usuallyListens": None, "joinedMonth": None}
    conn = {"artistFrom": None, "artistTo": None, "sharedTopArtists": None, "song": None, "songArtist": None, "playCount": None}
    notes: list[str] = []
    lower = [l.lower() for l in lines]

    # --- Twin card ---
    for i, l in enumerate(lower):
        if "close to" in l:
            rest = lines[i][l.index("close to") + len("close to"):].strip()
            loc = rest or (lines[i + 1] if i + 1 < len(lines) else "")
            if "," in loc:
                city, country = loc.rsplit(",", 1)
                twin["city"], twin["country"] = clean(split_camel(city)), clean(country)
            elif loc:
                twin["city"] = clean(split_camel(loc))
            break

    for l in lines:
        compact = l.replace(" ", "").lower()
        if twin["starSign"] is None:
            twin["starSign"] = next((s for s in SIGNS if compact == s.lower()), None)
        if twin["usuallyListens"] is None:
            twin["usuallyListens"] = next((t for t in LISTEN if compact == t.lower()), None)
        m = re.fullmatch(r"([A-Za-z]{3,9})\s*(\d{4})", l.strip())
        if m and twin["joinedMonth"] is None and m.group(1)[:3].lower() in MONTHS:
            twin["joinedMonth"] = f"{m.group(2)}-{MONTHS[m.group(1)[:3].lower()]:02d}"

    if any(l == "age" for l in lower):
        # Values appear after the label row; the age is the first bare 2-digit number after "Age".
        start = lower.index("age")
        for l in lines[start + 1:]:
            if re.fullmatch(r"\d{2}", l.strip()):
                age = int(l.strip())
                if 13 <= age <= 110:
                    twin["age"] = age
                break

    # --- Connection card (one paragraph, possibly split across lines, spaces sometimes missing) ---
    text = " ".join(lines)
    m = re.search(r"hop\s*from\s*(.+?)\s*to\s*(.+?)\s*without", text, re.I)
    if m:
        conn["artistFrom"], conn["artistTo"] = clean(split_camel(m.group(1))), clean(split_camel(m.group(2)))
    m = re.search(r"(\d+)\s*of\s*your\s*top\s*artists", text, re.I)
    if m:
        conn["sharedTopArtists"] = int(m.group(1))
    m = re.search(r"played\s*(.+?)\s*by\s*(.+?)\s*more\s*than\s*(\d+)", text, re.I)
    if m:
        conn["song"] = clean(m.group(1))
        conn["songArtist"] = clean(split_camel(m.group(2)))
        conn["playCount"] = int(m.group(3))

    if not any(twin.values()) and not any(conn.values()):
        notes.append("No twin details found. Make sure these are the twin screenshots.")
    elif not any(conn.values()):
        notes.append("Couldn't find the \"How you're connected\" card.")
    elif twin["city"] is None:
        notes.append("Couldn't find the twin's location card.")
    return {"twin": twin, "connection": conn, "notes": " ".join(notes) or None}


class Handler(BaseHTTPRequestHandler):
    def _send(self, code: int, body: dict):
        data = json.dumps(body).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        self._send(200, {"ok": True}) if self.path == "/health" else self._send(404, {"error": "not found"})

    def do_POST(self):
        if self.path != "/extract":
            return self._send(404, {"error": "not found"})
        try:
            length = int(self.headers.get("Content-Length", 0))
            if length <= 0 or length > MAX_IMAGES * MAX_BYTES * 2:
                return self._send(413, {"error": "payload too large"})
            images = json.loads(self.rfile.read(length)).get("images") or []
            if not 1 <= len(images) <= MAX_IMAGES:
                return self._send(400, {"error": "send 1 to 3 images"})
            lines: list[str] = []
            for b64 in images:
                raw = base64.b64decode(b64, validate=True)
                if len(raw) > MAX_BYTES:
                    return self._send(413, {"error": "image too large"})
                lines += ocr_lines(raw)
            self._send(200, parse(lines))
        except Exception as exc:  # never crash the server on a bad upload
            self._send(400, {"error": f"could not read images: {type(exc).__name__}"})

    def log_message(self, fmt, *args):
        pass


if __name__ == "__main__":
    host, port = os.environ.get("OCR_HOST", "127.0.0.1"), int(os.environ.get("OCR_PORT", "8001"))
    ENGINE(np.zeros((32, 32, 3), dtype=np.uint8))  # warm up so the first user isn't slow
    print(f"OCR service (PP-OCRv5 mobile) listening on http://{host}:{port}", flush=True)
    server_cls = ThreadingHTTPServer
    if ":" in host:  # IPv6 / dual-stack (e.g. "::" for Railway private networking)
        import socket

        class DualStack(ThreadingHTTPServer):
            address_family = socket.AF_INET6

            def server_bind(self):
                self.socket.setsockopt(socket.IPPROTO_IPV6, socket.IPV6_V6ONLY, 0)
                super().server_bind()

        server_cls = DualStack
    server_cls((host, port), Handler).serve_forever()
