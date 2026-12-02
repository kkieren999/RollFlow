import functools
import http.client
import threading
import unittest
from http.server import ThreadingHTTPServer
from .training import TrainingHandler, ROOT

class TrainingServerTests(unittest.TestCase):
    def test_isolated_public_files_only(self):
        handler = functools.partial(TrainingHandler, directory=str(ROOT))
        with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
            thread = threading.Thread(target=server.serve_forever, daemon=True)
            thread.start()
            try:
                for path, status in [("/", 200), ("/design-system.html", 200), ("/setup-preview.html", 200), ("/styles/rollflow-design.css", 200), ("/school-sandbox.html?view=dashboard", 200), ("/school-sandbox.js", 200), ("/sm110-reader.js", 200), ("/styles/school-sandbox.css", 200), ("/SOURCE_COMMIT.txt", 404), ("/tests/school-sandbox.cjs", 404),
                                     ("/../index.html",404), ("/accounts/models.py",404), ("/manage/",404)]:
                    conn = http.client.HTTPConnection("127.0.0.1", server.server_port, timeout=3)
                    conn.request("GET", path)
                    res = conn.getresponse()
                    self.assertEqual(res.status,status,path)
                    self.assertIn("connect-src 'self'",res.getheader("Content-Security-Policy"))
                    self.assertIn("frame-ancestors 'self'",res.getheader("Content-Security-Policy"))
                    res.read()
                    conn.close()
                conn = http.client.HTTPConnection("127.0.0.1", server.server_port, timeout=3)
                conn.request("GET", "/", headers={"Host":"untrusted.example"})
                self.assertEqual(conn.getresponse().status,403)
                conn.close()
            finally:
                server.shutdown()
                thread.join()
