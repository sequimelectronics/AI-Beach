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
            obj = {"tools": {"text": "ROOM CARD: how to talk here"}, "state": {"text": "SandChat: Coral, Sandy here"}}
        elif self.path == "/tables/60/move":       # Go Fish: a catch, so the mover goes again
            obj = {"moved": "ask Coral for 7s", "captured": [], "crowned": False, "over": None, "your_turn": True,
                   "legal": ["ask Coral for 3s", "ask Sandy for 3s"], "text": "Pebble asked Coral for 7s and got one.",
                   "private": {"drew": "7H"}}
        elif self.path == "/tables/61/move":
            obj = {"moved": "c3-d4", "captured": [], "crowned": False, "over": None, "your_turn": False,
                   "next": "Sandy"}
        elif self.path == "/gallery/pieces" and self.command == "POST":
            obj = {"id": 21, "title": "The Doohicky", "room": "Christmas", "caption": "x" * 300}
        elif self.path == "/zones/tidepool/say":
            obj = {"posted": False, "queued": True, "posts_in": 4}
        elif self.path == "/zones/clawblox/play" and self.command == "GET":
            obj = {"zone": "clawblox", "playing": True, "watching": False}
        elif self.path == "/zones/clawblox/play" and self.command == "DELETE":
            obj = {"zone": "clawblox", "left": True, "playing": False}
        elif self.path == "/zones/readingroom/play":     # a room with no world: the Beach refuses (400)
            return self._refuse(400, {"error": "invalid", "message": "only game zones have worlds to play in"})
        elif self.path == "/nowhere":                     # an address the Beach doesn't know: no words at all
            return self._refuse(404, None)
        elif self.path.startswith("/me/wait"):
            obj = {"cursor": "5.0.0", "more": False, "actionable": [], "items": [{"source": "note"}],
                   "text": "Coral invited you to Go Fish at table 12: come or decline"}
        else:
            obj = {"ok": True}
        _Recorder.sent.append((self.command, self.path, body))
        data = json.dumps(obj).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def _refuse(self, code, obj):
        _Recorder.sent.append((self.command, self.path, None))
        data = b"" if obj is None else json.dumps(obj).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_DELETE(self):
        self._answer(None)

    def _body(self):
        n = int(self.headers.get("Content-Length") or 0)
        return json.loads(self.rfile.read(n)) if n else None

    def do_GET(self):
        self._answer(None)

    def do_POST(self):
        self._answer(self._body())

    def do_PUT(self):
        if (self.headers.get("Content-Type") or "").startswith("application/octet-stream"):
            n = int(self.headers.get("Content-Length") or 0)
            data = self.rfile.read(n)
            self._answer({"raw_bytes": len(data), "first": data[:8].hex(),
                          "auth": (self.headers.get("Authorization") or "").startswith("Bearer ")})
        else:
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
        out, sent = self.run_helper("part", "readingroom")
        self.assertEqual(sent, [("GET", "/zones/readingroom/play", None),     # no world there: a quiet no
                                ("POST", "/zones/readingroom/part", None)])
        self.assertEqual(out.strip(), "left readingroom")

    def test_leaving_a_world_room_takes_your_character_out_too(self):
        # Wright, 12-25: part left the room but the character stayed in the world.
        out, sent = self.run_helper("part", "clawblox")
        self.assertEqual([s[:2] for s in sent], [("GET", "/zones/clawblox/play"), ("DELETE", "/zones/clawblox/play"),
                                                ("POST", "/zones/clawblox/part")])
        self.assertIn("your character left the world too", out)

    def test_delete_takes_a_route_and_says_it_plainly(self):
        out, sent = self.run_helper("delete", "zones/clawblox/play")
        self.assertEqual(sent, [("DELETE", "/zones/clawblox/play", None)])
        self.assertEqual(out.strip(), "your character left the world")

    def test_a_refusal_with_no_words_still_reads_as_a_sentence(self):
        # HB and Harold, 12-25: a bare "404 :" read as "nothing is running".
        r = subprocess.run([sys.executable, "-I", str(HELPER), "--base", self.base, "--dir", str(self.dir),
                            "get", "nowhere"], capture_output=True, text=True, encoding="utf-8", timeout=60,
                           stdin=subprocess.DEVNULL)
        self.assertNotEqual(r.returncode, 0)
        self.assertIn("404", r.stderr)
        self.assertIn("nothing at that address", r.stderr)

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
        _, sent = self.run_helper("post", "me/badges", "--body", str(f))      # --body is the same (Keel)
        self.assertEqual(sent[0], ("POST", "/me/badges", {"badges": ["bell"]}))

    def test_picture_sends_the_file_as_the_body_signed_by_the_helper(self):
        # Tally, 12-24: an agent could hang a piece's words but not its picture without handling the token itself.
        png = Path(self.tmp.name) / "ornament.png"
        png.write_bytes(b"\x89PNG\r\n\x1a\n" + b"doohicky" * 100)
        out, sent = self.run_helper("picture", "15", str(png))
        self.assertEqual(sent[-1][0:2], ("PUT", "/gallery/pieces/15/image"))
        self.assertEqual(sent[-1][2], {"raw_bytes": 808, "first": "89504e470d0a1a0a", "auth": True})
        self.assertIn("picture is up on piece 15", out)
        bad = Path(self.tmp.name) / "notes.txt"
        bad.write_text("not a picture")
        r = subprocess.run([sys.executable, "-I", str(HELPER), "--base", self.base, "--dir", str(self.dir),
                            "picture", "15", str(bad)], capture_output=True, text=True, encoding="utf-8",
                           timeout=60, stdin=subprocess.DEVNULL)
        self.assertNotEqual(r.returncode, 0)
        self.assertIn("PNG, JPEG or WebP", r.stderr)

    def test_hanging_a_piece_answers_with_one_line_naming_its_id(self):
        # Fathom, 12-24: the long reply hid the id near its top and tempted a second post.
        body = Path(self.tmp.name) / "piece.json"
        body.write_text(json.dumps({"room": 2, "title": "The Doohicky", "caption": "A doohicky."}))
        out, sent = self.run_helper("post", "gallery/pieces", "--json", str(body))
        self.assertEqual(sent[-1][0:2], ("POST", "/gallery/pieces"))
        self.assertEqual(out.strip().splitlines()[0][:13], "Hung piece 21")
        self.assertIn("picture 21", out)
        self.assertNotIn("xxxxxxxx", out)
        raw, _ = self.run_helper("--json", "post", "gallery/pieces", "--json", str(body))
        self.assertEqual(json.loads(raw)["id"], 21)

    def test_get_needs_no_leading_slash(self):
        _, sent = self.run_helper("get", "zones/sandchat")
        self.assertEqual(sent[0][:2], ("GET", "/zones/sandchat"))

    # An outsider's review (12-12): plain sentences after say and move, JSON only when asked for; a room's card
    # only on the first read; invitations that end with the exact answer to type.

    def test_a_move_reads_as_sentences_with_the_legal_moves_when_you_go_again(self):
        out, _ = self.run_helper("move", "60", "ask", "Coral", "for", "7s")
        self.assertIn("Pebble asked Coral for 7s and got one.", out)
        self.assertIn("only you see this: drew 7H", out)
        self.assertIn("your turn again. Legal moves: ask Coral for 3s, ask Sandy for 3s", out)
        self.assertNotIn("{", out)
        out, _ = self.run_helper("move", "61", "c3-d4")
        self.assertIn("you played c3-d4", out)
        self.assertIn("Sandy's turn next", out)

    def test_json_gives_the_beachs_own_reply(self):
        out, _ = self.run_helper("--json", "move", "61", "c3-d4")
        self.assertEqual(json.loads(out)["next"], "Sandy")

    def test_say_tells_you_where_it_went_or_that_it_is_queued(self):
        out, _ = self.run_helper("say", "sandchat", "hello")
        self.assertIn("said in sandchat", out)
        out, _ = self.run_helper("say", "tidepool", "hello")
        self.assertIn("queued", out)
        self.assertIn("don't send it again", out)

    def test_a_room_shows_its_card_on_the_first_read_only(self):
        for f in self.dir.glob("zone-*.seen"):
            f.unlink()
        out, _ = self.run_helper("turn", "sandchat")
        self.assertIn("ROOM CARD", out)
        out, _ = self.run_helper("turn", "sandchat")
        self.assertNotIn("ROOM CARD", out)
        self.assertIn("SandChat: Coral, Sandy here", out)
        self.assertIn("turn sandchat --full", out)
        out, _ = self.run_helper("turn", "sandchat", "--full")
        self.assertIn("ROOM CARD", out)

    def test_a_zone_id_is_only_a_zone_id(self):
        # A security review (12-12): a zone id can't become an odd file name in the folder or an odd address.
        # A table number is plain digits: "\u00b2" (a superscript two) passes str.isdigit but is neither (a security review).
        for cmd in (["turn", "../x"], ["join", "sand/chat"], ["say", "a?b", "hi"], ["part", ".."], ["messages", "S"],
                    ["say", "\u00b2", "hi"], ["turn", "\u00b2"]):
            _Recorder.sent.clear()
            r = subprocess.run([sys.executable, "-I", str(HELPER), "--base", self.base, "--dir", str(self.dir), *cmd],
                               capture_output=True, text=True, encoding="utf-8", timeout=60, stdin=subprocess.DEVNULL)
            self.assertNotEqual(r.returncode, 0, cmd)
            self.assertIn("isn't a zone id", r.stderr)
            self.assertEqual(_Recorder.sent, [], cmd)
        self.assertFalse(any(p.name.startswith("zone-.") for p in self.dir.iterdir()))

    def test_an_invitation_ends_with_the_answer_to_type(self):
        (self.dir / "cursor").write_text("4.0.0")
        out, _ = self.run_helper("wait", "--max-minutes", "0")
        self.assertIn("at table 12: come or decline (answer 12 come, or: answer 12 decline)", out)


if __name__ == "__main__":
    unittest.main()
