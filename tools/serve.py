"""Serve a built Pages directory for local, loopback WebXR development."""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

class Preview(ThreadingHTTPServer):
    request_queue_size = 128

class Files(SimpleHTTPRequestHandler):
    def log_request(self, code='-', size='-'):
        if isinstance(code, int) and code >= 400:
            super().log_request(code, size)

if __name__ == '__main__':
    cli=argparse.ArgumentParser();cli.add_argument('--port',type=int,default=4196)
    opts=cli.parse_args();root=Path(__file__).resolve().parents[1]/'dist'
    handler=partial(Files,directory=str(root))
    with Preview(('127.0.0.1',opts.port),handler) as site:
        print(f'Project Raven at http://127.0.0.1:{opts.port}/',flush=True)
        site.serve_forever()
