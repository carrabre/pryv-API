"""One POSIX stream connection using the adjacent checkout's production TLS hook."""
import json
import socket
import ssl
import sys
from wsgiref.simple_server import WSGIRequestHandler, WSGIServer

repo, cert, key, mode = sys.argv[1:]
sys.path.insert(0, repo)
from scripts.nitro.gunicorn_tls import ssl_context


def catalog_probe(environ, start_response):
    # Test-only HTTP endpoint. Export public capabilities from the actual backend catalog.
    from models import models
    assert environ["PATH_INFO"] == "/__local_transport_probe"
    body = json.dumps({k: v["supports_web_search"] for k, v in models.items()}).encode()
    start_response("200 OK", [("Content-Type", "application/json"), ("Content-Length", str(len(body)))])
    return [body]


def context_factory():
    context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    context.load_cert_chain(cert, key)
    return context


class QuietHandler(WSGIRequestHandler):
    def log_message(self, *_args):
        pass


def forbid_outbound(event, _args):
    if event in ("socket.connect", "socket.getaddrinfo"):
        raise RuntimeError("Local integration fixtures cannot make outbound connections")


sys.addaudithook(forbid_outbound)
ctx = ssl_context(None, context_factory)
with socket.socket(fileno=3) as wire:
    wire.settimeout(30)
    try:
        peer = ctx.wrap_socket(wire, server_side=True)
    except ssl.SSLError:
        # The Node assertion checks the specific verification error for negative cases.
        sys.exit(0)
    application = catalog_probe
    if mode == "application":
        from wsgi import app as application
    with peer, WSGIServer(("localhost", 443), QuietHandler, bind_and_activate=False) as server:
        server.server_name, server.server_port = "localhost", 443
        server.setup_environ()
        server.base_environ["HTTPS"] = "on"
        server.set_app(application)
        # Hand the accepted, already encrypted connection to the standard WSGI adapter.
        # No TCP port, external service, or elevated permission is needed.
        server.finish_request(peer, ("127.0.0.1", 0))
