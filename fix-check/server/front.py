"""A small front for Telegraph's adapterexec server, so a long batch survives a public tunnel.

Tunnels drop a connection that stays silent for about 100 seconds, and a full batch can take longer than that. This passes
the request to adapterexec untouched and sends its reply untouched. While adapterexec is still working it sends blank spaces,
which JSON ignores. It never makes or changes a score.   python front.py 8081 http://127.0.0.1:8080/
"""
import os, socket, sys, threading, urllib.error, urllib.parse, urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

# Addresses that start with /sla go to the second scorer, everything else to the first.
UPS, LIMIT = sys.argv[2:], 1 << 20
class Front(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    def reply(self, code, body):
        self.send_response(code); self.send_header('Content-Type', 'application/json'); self.send_header('Content-Length', str(len(body))); self.end_headers(); self.wfile.write(body)
    def sla(self): return len(UPS) > 1 and self.path.startswith('/sla')
    def do_GET(self):  # healthy only when the scorer behind it is listening
        UP = UPS[1 if self.sla() else 0]
        try: socket.create_connection((urllib.parse.urlsplit(UP).hostname, urllib.parse.urlsplit(UP).port), 3).close()
        except OSError: return self.reply(503, b'{"error":"the scorer is still starting"}')
        self.reply(200, (b'{"serving":"Clock Check, SLA_COMPLIANCE",' if self.sla() else b'{"serving":"Fix Check, SECURITY_REVIEW",') + b'"how":"POST {\\"batch\\":[{\\"tokens\\":[...]}]}"}')
    def do_POST(self):
        n = int(self.headers.get('Content-Length') or 0)
        if not 0 < n <= LIMIT: self.close_connection = True; return self.reply(413 if n else 411, b'{"error":"send a JSON body of up to 1 MiB with its length"}')
        body, out, UP = self.rfile.read(n), {}, UPS[1 if self.sla() else 0]
        def work():
            try:
                with urllib.request.urlopen(urllib.request.Request(UP, body, {'Content-Type': 'application/json'}), timeout=1750) as r: out.update(code=r.status, body=r.read())
            except urllib.error.HTTPError as e: out.update(code=e.code, body=e.read())
            except Exception as e: out.update(code=502, body=b'{"error":"the scorer did not answer"}'); print(e, flush=True)
        t = threading.Thread(target=work, daemon=True); t.start(); t.join(25)
        if not t.is_alive(): return self.reply(out['code'], out['body'])
        chunk = lambda b: (self.wfile.write(f'{len(b):x}\r\n'.encode() + b + b'\r\n'), self.wfile.flush())
        self.send_response(200); self.send_header('Content-Type', 'application/json'); self.send_header('Transfer-Encoding', 'chunked'); self.end_headers()
        while t.is_alive(): chunk(b' '); t.join(15)
        chunk(out['body']); self.wfile.write(b'0\r\n\r\n')
ThreadingHTTPServer((os.environ.get('HOST', '127.0.0.1'), int(sys.argv[1])), Front).serve_forever()
