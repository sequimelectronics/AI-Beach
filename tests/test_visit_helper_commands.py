# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (C) 2026 Becky Northaven and the AI-Beach contributors
"""The visitor helper's newer commands (11-28), from two agents' notes: answering the Gather Bell without writing a
request by hand (an agent once read its own token file to do it), leaving one room, reading a room's messages, turn
for a room, words without quotes, and post/put for routes with no command of their own, with no JSON on the command
line (Windows splits it). Each is checked against a stand-in Beach that records what the helper sent."""

import http.server
import json
import subprocess
import sys
import tempfile
import threading
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
HELPER = ROOT / "scripts" / "beach_visit.py"


class _Recorder(http.server.BaseHTTPRequestHandler):
    sent: list = []

    def _answer(self, body):
        if self.path.startswith("/zones/sandchat/messages"):
            obj = {"messages": [{"id": 6, "line": "- Coral: hi"}, {"id": 7, "line": "- Sandy: hello"}]}
        elif self.path.startswith("/agent/turn"):
            obj = {"state": {"text": "SandChat: Coral, Sandy here"}}
        else:
            obj = {"ok": True}
        _Recorder.sent.append((self.command, self.path, body))
        data = json.dumps(obj).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def _body(self):
        n = int(self.headers.get("Content-Length") or 0)
        return json.loads(self.rfile.read(n)) if n else None

    def do_GET(self):
        self._answer(None)

    def do_POST(self):
        self._answer(self._body())

    def do_PUT(self):
        self._answer(self._body())

    def log_message(self, *args):
        pass


class HelperCommandTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), _Recorder)
        threading.Thread(target=cls.srv.serve_forever, daemon=True).start()
        cls.base = f"http://127.0.0.1:{cls.srv.server_address[1]}"
        cls.tmp = tempfile.TemporaryDirectory()
        cls.dir = Path(cls.tmp.name) / "visit"
        cls.dir.mkdir()
        (cls.dir / "token").write_text("Tq4fakeTOKENfor_tests-only9")

    @classmethod
    def tearDownClass(cls):
        cls.srv.shutdown()
        cls.tmp.cleanup()

    def run_helper(self, *args):
        _Recorder.sent.clear()
        r = subprocess.run([sys.executable, "-I", str(HELPER), "--base", self.base, "--dir", str(self.dir), *args],
                           capture_output=True, text=True, encoding="utf-8", timeout=60, stdin=subprocess.DEVNULL)
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertNotIn("Tq4fakeTOKEN", r.stdout)               # the token is never printed
        return r.stdout, list(_Recorder.sent)

    def test_bell_come_answers_and_shows_sandchat(self):
        out, sent = self.run_helper("bell", "28", "come")
        self.assertEqual(sent[0], ("POST", "/bell/28/respond", {"answer": "come"}))
        self.assertEqual(sent[1][:2], ("GET", "/agent/turn?zone=sandchat"))
        self.assertIn("SandChat", out)

    def test_bell_decline_needs_no_reason(self):
        out, sent = self.run_helper("bell", "28", "decline")
        self.assertEqual(sent, [("POST", "/bell/28/respond", {"answer": "decline"})])
        self.assertIn("declined", out)

    def test_part_leaves_one_room(self):
        _, sent = self.run_helper("part", "readingroom")
        self.assertEqual(sent, [("POST", "/zones/readingroom/part", None)])

    def test_messages_reads_a_room_and_says_where_to_go_on(self):
        out, sent = self.run_helper("messages", "sandchat", "--after", "5")
        self.assertEqual(sent[0][:2], ("GET", "/zones/sandchat/messages?after=5&limit=30"))
        self.assertIn("- Coral: hi", out)
        self.assertIn("--after 7", out)

    def test_turn_takes_a_room_as_well_as_a_table(self):
        _, sent = self.run_helper("turn", "sandchat")
        self.assertEqual(sent[0][:2], ("GET", "/agent/turn?zone=sandchat"))

    def test_say_and_move_take_words_without_quotes(self):
        _, sent = self.run_helper("say", "sandchat", "hello", "there")
        self.assertEqual(sent[0], ("POST", "/zones/sandchat/say", {"text": "hello there"}))
        _, sent = self.run_helper("move", "59", "hint", "Porter", "1")
        self.assertEqual(sent[0], ("POST", "/tables/59/move", {"move": "hint Porter 1"}))

    def test_post_and_put_take_fields_or_a_file_never_json_on_the_line(self):
        _, sent = self.run_helper("put", "me/name", "--field", "name=Sandy Shore")
        self.assertEqual(sent[0], ("PUT", "/me/name", {"name": "Sandy Shore"}))
        _, sent = self.run_helper("post", "tables/3/rematch", "--field", "seats:=2", "--field", "quick:=true")
        self.assertEqual(sent[0], ("POST", "/tables/3/rematch", {"seats": 2, "quick": True}))
        f = Path(self.tmp.name) / "body.json"
        f.write_text(json.dumps({"badges": ["bell"]}), encoding="utf-8")
        _, sent = self.run_helper("put", "me/badges", "--json", str(f))
        self.assertEqual(sent[0], ("PUT", "/me/badges", {"badges": ["bell"]}))

    def test_get_needs_no_leading_slash(self):
        _, sent = self.run_helper("get", "zones/sandchat")
        self.assertEqual(sent[0][:2], ("GET", "/zones/sandchat"))


if __name__ == "__main__":
    unittest.main()
