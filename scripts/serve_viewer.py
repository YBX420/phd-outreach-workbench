#!/usr/bin/env python3
"""Serve the viewer with disk write-back.

    python3 scripts/serve_viewer.py        # then open http://localhost:8017

When the viewer is opened through this server (instead of double-clicking the file),
every rating / outreach-status / note edit is automatically saved to data/tracking.json
(atomic write). Opened as file://, the viewer falls back to localStorage only.
Rebuilding the viewer (build_viewer.py) embeds tracking.json, so ratings survive
rebuilds and machine moves either way.
"""
import http.server, json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TRACKING = os.path.join(ROOT, "data", "tracking.json")
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8017


class Handler(http.server.SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"  # proper keep-alive; avoids Chrome ERR_EMPTY_RESPONSE on reused connections

    def __init__(self, *a, **kw):
        super().__init__(*a, directory=ROOT, **kw)

    def end_headers(self):
        # the viewer is rebuilt often — never let the browser serve a stale copy
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def _send_body(self, body, ctype="application/json"):
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()  # Cache-Control: no-store added by end_headers override
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/favicon.ico":
            self._send_body(b"", "image/x-icon")
            return
        if self.path == "/api/tracking":
            body = b"{}"
            if os.path.exists(TRACKING):
                with open(TRACKING, "rb") as f:
                    body = f.read() or b"{}"
            self._send_body(body)
            return
        if self.path in ("/", "/index.html"):
            self.path = "/phd_viewer.html"
        super().do_GET()

    def do_POST(self):
        if self.path == "/api/import":
            self._import_csv()
            return
        if self.path != "/api/tracking":
            self.send_error(404)
            return
        n = int(self.headers.get("Content-Length", 0))
        body = self.rfile.read(n)
        try:
            parsed = json.loads(body)
            assert isinstance(parsed, dict)
        except Exception:
            self.send_error(400, "invalid tracking JSON")
            return
        tmp = TRACKING + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(parsed, f, ensure_ascii=False, indent=1, sort_keys=True)
            f.write("\n")
        os.replace(tmp, TRACKING)
        self._send_body(b'"ok"')

    def _import_csv(self):
        """Save an uploaded CSV into data/ and rebuild the viewer (📥 导入 button)."""
        import subprocess, sys as _sys
        n = int(self.headers.get("Content-Length", 0))
        try:
            req = json.loads(self.rfile.read(n))
            name = os.path.basename(str(req["name"]))
            content = str(req["content"])
            if not name.lower().endswith(".csv") or len(name) < 5:
                raise ValueError(name)
        except Exception:
            self.send_error(400, "bad import request")
            return
        dest = os.path.join(ROOT, "data", name)
        if os.path.exists(dest) and not req.get("overwrite"):
            self.send_error(409, "exists")
            return
        tmp = dest + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            f.write(content)
        os.replace(tmp, dest)
        build = os.path.join(os.path.dirname(os.path.abspath(__file__)), "build_viewer.py")
        r = subprocess.run([_sys.executable, build], capture_output=True, text=True)
        if r.returncode:
            self.send_error(500, "rebuild failed: " + r.stderr[-200:])
            return
        self._send_body(b'"ok"')

    def log_message(self, fmt, *args):  # keep the terminal quiet except errors
        if len(args) < 2 or str(args[1]) not in ("200", "304"):
            super().log_message(fmt, *args)


if __name__ == "__main__":
    with http.server.ThreadingHTTPServer(("127.0.0.1", PORT), Handler) as srv:
        print(f"套磁工作台: http://localhost:{PORT}  (Ctrl-C 退出; 所有评分/状态/备注自动存到 data/tracking.json)")
        try:
            srv.serve_forever()
        except KeyboardInterrupt:
            pass
