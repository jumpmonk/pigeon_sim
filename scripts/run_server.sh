#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

PORT="${1:-8999}"
echo "Starting PIGEON SIM server at http://localhost:${PORT} (POST /save-flight -> ./flight-logs/)"

exec python3 - "${PORT}" << 'PY'
import sys, os, socket
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

port = int(sys.argv[1])
os.makedirs("flight-logs", exist_ok=True)

class DualStackServer(ThreadingHTTPServer):
    address_family = socket.AF_INET6
    def server_bind(self):
        self.socket.setsockopt(socket.IPPROTO_IPV6, socket.IPV6_V6ONLY, 0)
        super().server_bind()

class Handler(SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    def do_POST(self):
        if self.path.startswith("/save-flight"):
            length = int(self.headers.get("Content-Length", 0))
            body = self.rfile.read(length) if length > 0 else b""
            fname = os.path.basename(self.headers.get("X-Filename", "flight.json"))
            out_path = os.path.join("flight-logs", fname)
            with open(out_path, "wb") as f:
                f.write(body)
            resp = b'{"ok":true}'
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(resp)))
            self.send_header("Connection", "close")
            self.end_headers()
            self.wfile.write(resp)
            self.wfile.flush()
            self.close_connection = True
            print(f"[Saved] {out_path} ({len(body)} bytes)", flush=True)
        else:
            self.send_error(404)

DualStackServer(("::", port), Handler).serve_forever()
PY
