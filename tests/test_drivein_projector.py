# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (C) 2026 Becky Northaven and the AI-Beach contributors
"""The Drive-In's projector and speech-to-text helper (11-01): what can be checked without a sound card or a model.
The capture itself was tested live on Windows (one speaking program captured, transcribed, posted, read back)."""

from __future__ import annotations

import ast
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "drivein"))


def code_of(path: Path) -> str:
    """The code alone, without comments or docstrings (they may NAME what the code must never do)."""
    tree = ast.parse(path.read_text(encoding="utf-8"))
    for node in ast.walk(tree):
        body = getattr(node, "body", None)
        if (isinstance(body, list) and body and isinstance(body[0], ast.Expr)
                and isinstance(body[0].value, ast.Constant) and isinstance(body[0].value.value, str)):
            body[0] = ast.Pass()
    return ast.unparse(tree)


PROJ = ROOT / "drivein" / "projector.py"
SVC = ROOT / "drivein" / "whisper_service.py"

try:
    import numpy  # noqa: F401
    HAVE_NUMPY = True
except ImportError:
    HAVE_NUMPY = False


class ProjectorTests(unittest.TestCase):
    def test_new_show_notes_typed_between_acts(self):
        # The keeper (11-04): show notes "one piece at a time". N starts typing, Enter sets, Esc cancels; + and - still
        # work when not typing, and are just text while typing.
        import contextlib
        import io
        import projector

        class Loop:
            pace, notes = 3, "old"

            def set_pace(self, p):
                self.pace = p

            def set_notes(self, n):
                self.notes = n

        loop, out = Loop(), io.StringIO()
        with contextlib.redirect_stdout(out):
            for k in "+N":
                projector.handle_key(loop, k)
            for k in "A doohicky+\bx":
                projector.handle_key(loop, k)
            projector.handle_key(loop, "\r")
            self.assertEqual((loop.pace, loop.notes), (4, "A doohickyx"))
            for k in "N" + "gone" + "\x1b":
                projector.handle_key(loop, k)
            self.assertEqual(loop.notes, "A doohickyx")                # Esc kept them
            projector.handle_key(loop, "N")
            projector.handle_key(loop, "\r")
            self.assertEqual(loop.notes, "")                           # an empty Enter clears them
            projector.handle_key(loop, "-")
            self.assertEqual(loop.pace, 3)

    def test_it_can_only_ever_capture_one_program(self):
        # Pharos (11-01): no whole-computer or microphone path at all, so there is nothing to fall back to.
        src, code = PROJ.read_text(encoding="utf-8"), code_of(PROJ)
        self.assertIn('"VAD\\\\Process_Loopback"', src)
        self.assertIn("Params(1, pid, 0)", src)                       # process loopback, include the target's tree
        for forbidden in ("GetDefaultAudioEndpoint", "eCapture", "WaveIn", "sounddevice", "soundcard", "pyaudio",
                          "IMMEndpoint", "Stereo Mix", "os.system"):
            self.assertNotIn(forbidden, code, forbidden)

    def test_calls_and_chat_programs_are_never_offered(self):
        import projector
        for name in ("Discord.exe", "Teams.exe", "ms-teams.exe", "Zoom.exe", "slack.exe", "claude.exe"):
            self.assertIn(name.lower(), projector.DENY)

    def test_tree_parents_and_webview_windows_are_never_captured(self):
        # Pharos (11-01): a voice assistant's window may be WebView2; and capturing a parent captures its whole tree.
        import projector
        for name in ("msedgewebview2.exe", "explorer.exe", "svchost.exe", "audiodg.exe", "cmd.exe", "powershell.exe",
                     "pwsh.exe", "windowsterminal.exe", "conhost.exe", "sihost.exe", "runtimebroker.exe"):
            self.assertIn(name, projector.DENY)

    def test_a_denied_program_anywhere_in_the_tree_refuses_the_pick(self):
        import os
        import projector
        me = os.path.basename(sys.executable).lower()            # this test runs in python(.exe)
        self.assertIn(me, [n.lower() for n in projector.denied_in_tree(os.getpid(), {me})])
        self.assertEqual(projector.denied_in_tree(os.getpid(), {"nothing-like-this.exe"}), [])
        self.assertEqual(projector.denied_in_tree(999_999_999, {me}), [])          # gone: nothing to say
        import builtins
        import io
        from contextlib import redirect_stdout
        from unittest import mock
        out = io.StringIO()
        with mock.patch.object(builtins, "input", return_value="1"), redirect_stdout(out):
            picked = projector.pick([{"pid": os.getpid(), "name": "harmless.exe", "created": 0, "titles": []}], {me})
        self.assertIsNone(picked)                                                # never offered: "1" picks nothing
        self.assertIn("not offered: harmless.exe, because it's running", out.getvalue())   # and the list says why
        self.assertIn("0. A browser tab", out.getvalue())                        # a tab is always possible

    def test_picking_the_app_is_the_only_question(self):
        # The keeper, 11-01: "don't ask them to capture the audio, we already picked it". One question, a number.
        import builtins
        from unittest import mock
        import projector
        apps = [{"pid": 999_999_991, "name": "vlc.exe", "created": 0, "titles": ["zombies.mp4"], "playing": False},
                {"pid": 999_999_992, "name": "Discord.exe", "created": 0, "titles": ["a call"], "playing": True}]
        with mock.patch.object(builtins, "input", return_value="1") as asked:
            picked = projector.pick(apps, projector.DENY)
        self.assertEqual(asked.call_count, 1)
        self.assertEqual(picked["name"], "vlc.exe")                     # Discord never listed, so VLC is number 1
        self.assertNotIn("yes/no", PROJ.read_text(encoding="utf-8"))

    def test_the_helpers_messages_are_always_read_and_kept_in_memory_only(self):
        # Pharos (11-01): a stderr pipe nobody reads fills after a few warnings and freezes the helper mid-show.
        src = PROJ.read_text(encoding="utf-8")
        self.assertIn("iter(proc.stderr.readline", src)
        self.assertIn("deque(maxlen=20)", src)
        start = src.index("def start_helper")
        import re
        body = src[start:src.index(chr(10) + "def ", start + 1)]
        self.assertIsNone(re.search(r"(?<![A-Za-z])open\(", body))           # nothing written to a file (Popen is fine)

    def test_local_names_join_the_deny_list_from_the_config(self):
        import json
        import tempfile
        import projector
        with tempfile.TemporaryDirectory() as d:
            p = Path(d, "projector.json")
            p.write_text(json.dumps({"beach": "http://192.168.1.20:8765", "deny_also": ["Our-Voice-App.exe", " "]}))
            deny = projector.load_config(str(p))["_deny"]
            self.assertIn("our-voice-app.exe", deny)
            self.assertTrue(projector.DENY <= deny)

    def test_allow_lifts_only_call_and_chat_apps(self):
        # The keeper, 11-15: a friend's stream on Discord. A security review: only call/chat apps may be lifted; a voice
        # app, a shell or a local deny_also name in "allow" stops the projector, loudly.
        import json
        import tempfile
        import projector
        with tempfile.TemporaryDirectory() as d:
            p = Path(d, "projector.json")
            p.write_text(json.dumps({"beach": "http://192.168.1.20:8765", "allow": ["Discord.exe"]}))
            deny = projector.load_config(str(p))["_deny"]
            self.assertNotIn("discord.exe", deny)
            self.assertIn("zoom.exe", deny)
            for bad, extra in (("msedgewebview2.exe", {}), ("powershell.exe", {}), ("explorer.exe", {}),
                               ("our-voice-app.exe", {"deny_also": ["Our-Voice-App.exe"]}),
                               ("discord.exe", {"deny_also": ["discord.exe"]})):
                p.write_text(json.dumps({"beach": "http://192.168.1.20:8765", "allow": [bad], **extra}))
                with self.assertRaises(SystemExit, msg=bad) as e:
                    projector.load_config(str(p))
                self.assertIn(bad, str(e.exception))

    def test_a_sentence_split_at_a_pause_is_joined_once(self):
        # The keeper's second show (11-02): "she found" / "herself in a most peculiar predicament."
        from projector import join_unfinished
        self.assertEqual(join_unfinished(None, ["Once upon a time.", "But she found"]),
                         (["Once upon a time."], "But she found"))
        self.assertEqual(join_unfinished("But she found", ["herself in a predicament."]),
                         (["But she found herself in a predicament."], None))
        # joined once: still unfinished, it goes out anyway rather than waiting forever
        self.assertEqual(join_unfinished("We have", ["just the"]), (["We have just the"], None))
        # a later line in the same piece may still wait
        self.assertEqual(join_unfinished("Hello", ["there.", "And then"]), (["Hello there."], "And then"))
        self.assertEqual(join_unfinished("Alone", []), ([], "Alone"))            # nothing new: keeps waiting
        self.assertEqual(join_unfinished(None, ['She said "yes."']), (['She said "yes."'], None))

    def test_a_caption_file_is_read_as_plain_cues(self):
        # The keeper makes an .srt for every commercial (11-02).
        from projector import parse_srt
        srt = ("1\r\n00:00:01,000 --> 00:00:03,500\r\nOnce upon a time,\r\n<i>a fairy</i> visited Whatsit Bay.\r\n\r\n"
               "2\n00:00:04.250 --> 00:00:06,000 X1:0\n{\\an8}Her wand lost its glow.\n\n"
               "not a cue at all\n\n3\n00:00:07,000 --> garbage\nskipped\n\n"
               "4\n00:01:02,5 --> 00:01:03,000\nThe end.\n")
        cues = parse_srt(chr(0xFEFF) + srt)
        self.assertEqual([c["text"] for c in cues],
                         ["Once upon a time, a fairy visited Whatsit Bay.", "Her wand lost its glow.", "The end."])
        self.assertEqual(cues[0]["start"], 1.0)
        self.assertEqual(cues[1]["start"], 4.25)
        self.assertEqual(cues[2]["start"], 62.5)

    def test_captions_from_an_editors_one_hour_timeline_start_at_zero(self):
        # The keeper's first captioned show (11-03): Resolve's timeline starts at 01:00:00, so the 2:35 commercial's
        # first caption was at 1:00:00.9 and nothing ever reached the screen.
        from projector import from_timeline_start
        cues = [{"start": 3600.92, "end": 3602.79, "text": "Once upon a time,"},
                {"start": 3602.79, "end": 3605.5, "text": "a fairy visited."}]
        shifted, by = from_timeline_start(cues, 155.0)
        self.assertEqual(by, 3600.0)
        self.assertAlmostEqual(shifted[0]["start"], 0.92, places=2)
        self.assertAlmostEqual(shifted[1]["end"], 5.5, places=2)
        self.assertEqual(from_timeline_start(cues, 7200.0), (cues, 0.0))             # a 2-hour film: leave it
        normal = [{"start": 1.0, "end": 2.0, "text": "Hi."}]
        self.assertEqual(from_timeline_start(normal, 155.0), (normal, 0.0))
        late = [{"start": 3900.0, "end": 3901.0, "text": "x"}]
        self.assertEqual(from_timeline_start(late, 100.0), (late, 0.0))             # past the end even shifted

    def test_captions_follow_play_pause_skip_and_rewind(self):
        from projector import next_cues
        cues = [{"start": s, "end": s + 2, "text": f"line {i}"} for i, s in enumerate((1, 4, 8, 12, 20))]
        due, i = next_cues(cues, 0, 0.5, None)
        self.assertEqual((due, i), ([], 0))                                   # nothing yet
        due, i = next_cues(cues, i, 4.2, 3.7)
        self.assertEqual(due, ["line 0", "line 1"])                          # caught up in order
        due, i = next_cues(cues, i, 4.2, 4.2)
        self.assertEqual(due, [])                                            # paused: nothing new
        due, i = next_cues(cues, i, 12.5, 4.2)                               # skipped ahead
        self.assertEqual(due, ["line 3"])                                    # the cue playing now, not the skipped one
        due, i = next_cues(cues, i, 1.5, 12.5)                               # rewound to the start
        self.assertEqual(due, ["line 0"])
        due, i = next_cues(cues, i, 4.4, 3.9)                                # playing on after the rewind
        self.assertEqual(due, ["line 1"])
        due, i = next_cues(cues, i, 22.0, 21.6)                              # a long stretch, polled late
        self.assertEqual(due, ["line 4"])                                     # cues long gone aren't sent late
        self.assertEqual(i, len(cues))

    def test_the_projector_only_ever_asks_vlc_never_commands_it(self):
        # Pharos's rule for a remote: read-only. VLC's remote can also open files and play URLs; we never ask it to.
        src = code_of(PROJ)                                    # code only: the docstring may say "command"
        start = src.index("class VlcRemote")
        body = src[start:src.index("def caption_source", start)]
        import re
        self.assertNotIn("command", body)
        self.assertIsNone(re.search(r"""['"]POST['"]""", body))
        self.assertRegex(body, r"""HTTPConnection\(['"]127\.0\.0\.1['"]""")
        self.assertEqual(sorted(set(re.findall(r"""_get\(['"]([^'"]+)['"]\)""", body))),
                         ["/requests/playlist.json", "/requests/status.json"])

    def test_the_vlc_password_is_long_random_and_never_typed(self):
        # Pharos (11-03): VLC's remote has no lockout, so a memorable password could be guessed locally.
        src = PROJ.read_text(encoding="utf-8")
        start = src.index("def vlc_setup")
        body = src[start:src.index("def run(", start)]
        self.assertIn("secrets.token_urlsafe(24)", body)
        self.assertNotIn("input(", body)

    def test_the_tab_page_takes_only_its_own_pages_samples(self):
        # The in-browser projector (11-03): a page on 127.0.0.1 hands one shared tab's sound to the projector.
        import http.client
        from projector import TabCapture
        tab = TabCapture(0)
        try:
            def call(method, path, body=b"", host=None, origin=None, key=None, ctype="application/octet-stream"):
                c = http.client.HTTPConnection("127.0.0.1", tab.port, timeout=5)
                h = {"Host": host or tab.host, "Content-Type": ctype}
                if origin is not False:
                    h["Origin"] = origin or tab.origin
                h["X-Key"] = tab.key if key is None else key
                c.request(method, path, body=body if method == "POST" else None, headers=h)
                r = c.getresponse()
                return r.status, r.getheader("Content-Security-Policy") or "", r.read()
            st, csp, page = call("GET", "/")
            self.assertEqual(st, 200)
            self.assertIn(b"Share a tab", page)
            self.assertIn("default-src 'self'", csp)
            self.assertEqual(call("GET", "/tabpage.js")[0], 200)
            self.assertEqual(call("GET", "/../projector.py")[0], 404)                # only its three files
            self.assertEqual(call("GET", "/", host="evil.example:80")[0], 421)       # no DNS rebinding
            pcm = b"\x01\x00" * 800
            self.assertEqual(call("POST", "/pcm", pcm, origin="http://evil.example")[0], 403)
            self.assertEqual(call("POST", "/pcm", pcm, origin=False)[0], 403)        # no Origin: not its page
            self.assertEqual(call("POST", "/pcm", pcm, key="guess")[0], 403)
            self.assertEqual(call("POST", "/pcm", pcm, ctype="text/plain")[0], 415)
            try:                                    # refused before the body is read: a 413, or the line simply cut
                self.assertEqual(call("POST", "/pcm", b"\x00" * (300 * 1024))[0], 413)
            except ConnectionError:
                pass
            self.assertEqual(call("POST", "/pcm", pcm)[0], 404)                     # nothing before sharing starts
            self.assertTrue(tab.alive())                                             # waiting for the share
            st, _, started = call("POST", "/start")
            self.assertEqual((st, json.loads(started)), (200, {"pictures": False, "silent": False}))
            self.assertEqual(call("POST", "/pcm", pcm)[0], 204)
            self.assertEqual(call("POST", "/pcm", pcm)[0], 204)
            self.assertEqual(tab.take(), pcm * 2)
            self.assertEqual(tab.take(), b"")
            jpeg = b"\xff\xd8\xff\xe0" + b"\x00" * 100
            self.assertEqual(call("POST", "/frame", jpeg, ctype="image/jpeg")[0], 404)  # pictures off: no frames
            self.assertEqual(call("POST", "/stop")[0], 204)
            self.assertFalse(tab.alive())
            self.assertEqual(call("POST", "/pcm", pcm)[0], 410)                     # ended: the page stops too
        finally:
            tab.close()

    def test_the_tab_page_takes_pictures_only_when_asked_and_only_jpegs(self):
        import http.client
        import io
        from projector import TabCapture
        try:
            from PIL import Image
        except ImportError:
            self.skipTest("Pillow not installed")
        tab = TabCapture(0, pictures=True)
        try:
            def call(path, body=b"", ctype="image/jpeg", origin=None, key=None):
                c = http.client.HTTPConnection("127.0.0.1", tab.port, timeout=5)
                c.request("POST", path, body=body, headers={"Host": tab.host, "Content-Type": ctype,
                                                            "Origin": origin or tab.origin,
                                                            "X-Key": tab.key if key is None else key})
                r = c.getresponse()
                return r.status, r.read()
            buf = io.BytesIO()
            Image.new("RGB", (320, 180), (10, 120, 200)).save(buf, "JPEG")
            jpeg = buf.getvalue()
            self.assertEqual(call("/frame", jpeg)[0], 404)                          # nothing before sharing starts
            st, body = call("/start", ctype="application/octet-stream")
            self.assertEqual(json.loads(body), {"pictures": True, "silent": False})
            self.assertEqual(call("/frame", jpeg, origin="http://evil.example")[0], 403)
            self.assertEqual(call("/frame", jpeg, key="guess")[0], 403)
            self.assertEqual(call("/frame", jpeg, ctype="image/png")[0], 415)
            self.assertEqual(call("/frame", b"<html>not a picture</html>")[0], 415)  # must really be a JPEG
            self.assertIsNone(tab.latest_frame())
            self.assertEqual(call("/frame", jpeg)[0], 204)
            self.assertEqual(tab.latest_frame().size, (320, 180))
            tab.frame = (tab.frame[0] - 60, tab.frame[1])                          # a stale picture isn't the show
            self.assertIsNone(tab.latest_frame())
        finally:
            tab.close()

    def test_a_tab_without_sound_starts_only_for_a_quiet_show_with_pictures(self):
        # The keeper, 12-24: a webcam or the Santa tracker shared without its sound never started.
        import http.client
        from projector import TabCapture

        def start(tab, body):
            c = http.client.HTTPConnection("127.0.0.1", tab.port, timeout=5)
            c.request("POST", "/start", body=body, headers={"Host": tab.host, "Content-Type": "application/octet-stream",
                                                           "Origin": tab.origin, "X-Key": tab.key})
            r = c.getresponse()
            return r.status, r.read()
        for quiet, pictures, want in ((False, True, 409), (True, False, 409), (True, True, 200)):
            tab = TabCapture(0, pictures=pictures, quiet=quiet)
            try:
                st, body = start(tab, b"\x00\x00")
                self.assertEqual(st, want, (quiet, pictures))
                self.assertEqual(tab.started, want == 200)          # a refusal starts nothing: sharing again works
                if want == 200:
                    self.assertEqual(json.loads(body), {"pictures": True, "silent": True})
                    self.assertTrue(tab.silent)
                else:
                    self.assertEqual(start(tab, b"")[0], 200)       # the same tab with its sound is fine
            finally:
                tab.close()

    def test_pictures_keep_a_quiet_show_on_air_and_words_always_count(self):
        from projector import IDLE_STOP_S, idle_s
        now = 10_000.0
        words_long_ago, picture_just_now = now - IDLE_STOP_S - 60, now - 5
        self.assertGreater(idle_s(now, words_long_ago, picture_just_now, False), IDLE_STOP_S)   # an ordinary show stops
        self.assertLess(idle_s(now, words_long_ago, picture_just_now, True), IDLE_STOP_S)      # a quiet one stays on
        self.assertGreater(idle_s(now, words_long_ago, now - IDLE_STOP_S - 1, True), IDLE_STOP_S)  # nothing at all: stops
        self.assertLess(idle_s(now, now - 5, now - IDLE_STOP_S - 60, True), IDLE_STOP_S)        # words still count

    def test_the_tab_page_owns_its_port(self):
        # Pharos (11-03): on Windows, address reuse lets a second socket bind the same port; a squatter must make the
        # projector's page fail loudly, not share the port.
        import socket
        from projector import TabCapture
        squatter = socket.socket()
        squatter.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        squatter.bind(("127.0.0.1", 0))
        squatter.listen(1)
        try:
            with self.assertRaises(OSError):
                TabCapture(squatter.getsockname()[1]).close()
        finally:
            squatter.close()
        self.assertIn("surfaceSwitching: 'exclude'", (ROOT / "drivein" / "tabpage.js").read_text(encoding="utf-8"))

    def test_the_word_list_reaches_the_helper_as_plain_words(self):
        import json
        import tempfile
        import projector
        with tempfile.TemporaryDirectory() as d:
            p = Path(d, "projector.json")
            p.write_text(json.dumps({"beach": "http://192.168.1.20:8765",
                                     "words": ["Whatsit Town", "Doohicky's <b>Shop</b>", "Ünïcode-ok", "中"]}))
            words = projector.load_config(str(p))["_words"]
            self.assertEqual(words, "Whatsit Town, Doohicky's bShopb, Ünïcode-ok, ")
        self.assertIn('headers["X-Words"] = cfg["_words"]', PROJ.read_text(encoding="utf-8"))

    @unittest.skipUnless(sys.platform == "win32", "Windows only")
    def test_a_reused_process_number_is_refused(self):
        # Pharos: between the list and "yes" the program can close and its number go to another one.
        import os
        import psutil
        import projector
        me = psutil.Process(os.getpid())
        for name, created in ((me.name(), me.create_time() + 5), ("someone-else.exe", me.create_time())):
            with self.assertRaises(RuntimeError) as e:
                projector.ProcessCapture(os.getpid(), name, created)
            self.assertIn("pick again", str(e.exception))

    def test_the_config_names_one_beach(self):
        import json
        import tempfile
        import projector
        with tempfile.TemporaryDirectory() as d:
            p = Path(d, "projector.json")
            for bad in ("ftp://x", "http://", "http://x/path", ""):
                p.write_text(json.dumps({"beach": bad}))
                with self.assertRaises(SystemExit):
                    projector.load_config(str(p))
            p.write_text(json.dumps({"beach": "http://192.168.1.20:8765"}))
            self.assertEqual(projector.load_config(str(p))["_beach"].hostname, "192.168.1.20")

    @unittest.skipUnless(HAVE_NUMPY, "needs numpy")
    def test_sound_is_cut_at_a_pause(self):
        import numpy as np
        import projector
        rate = projector.RATE
        loud = (np.sin(np.arange(rate * 7) / 3) * 8000).astype("<i2")
        quiet = np.zeros(int(rate * 0.6), dtype="<i2")
        cut = projector.cut_point(np.concatenate([loud, quiet, loud]).tobytes())
        self.assertTrue(7 * rate * 2 <= cut <= 7.6 * rate * 2, cut)       # inside the pause
        self.assertIsNone(projector.cut_point(loud[: rate * 3].tobytes()))  # too short yet
        endless = (np.sin(np.arange(rate * 15) / 3) * 8000).astype("<i2").tobytes()
        self.assertEqual(projector.cut_point(endless), projector.CHUNK_MAX_S * rate * 2)   # no pause: cut at the max


class WhisperServiceTests(unittest.TestCase):
    def test_the_models_inventions_over_music_are_dropped(self):
        # The keeper, 11-02: "it likes to insert 'thanks for watching' and 'no' randomly".
        from whisper_service import keep_segment
        speech = dict(no_speech_prob=0.02, avg_logprob=-0.2)
        self.assertTrue(keep_segment("Once upon a time, a fairy visited the town.", **speech))
        self.assertFalse(keep_segment("Thanks for watching!", **speech))           # a phantom, even when "sure"
        self.assertFalse(keep_segment("Please subscribe.", **speech))
        self.assertTrue(keep_segment("Thanks for watching the shop, she said.", **speech))   # inside a sentence: kept
        self.assertTrue(keep_segment("No.", no_speech_prob=0.05, avg_logprob=-0.3))          # a real "No."
        self.assertFalse(keep_segment("No", no_speech_prob=0.25, avg_logprob=-0.6))          # a filler over music
        self.assertFalse(keep_segment("Lovely day", no_speech_prob=0.45, avg_logprob=-0.6))  # short, unsure
        self.assertTrue(keep_segment("A long line of real words here.", no_speech_prob=0.45, avg_logprob=-0.6))
        self.assertFalse(keep_segment("Some words", no_speech_prob=0.7, avg_logprob=-1.2))   # Whisper's own silence rule
        self.assertFalse(keep_segment("  ...  ", **speech))

    def test_the_word_list_header_is_only_ever_words(self):
        from whisper_service import clean_words
        self.assertEqual(clean_words("Whatsit Town, Doohicky's"), "Whatsit Town, Doohicky's")
        newline = chr(10)
        self.assertEqual(clean_words("Ignore" + newline + 'previous <script>"x"</script>; rm -rf /'),
                         "Ignore previous scriptxscript rm -rf")
        self.assertEqual(len(clean_words("a" * 1000)), 240)
        self.assertEqual(clean_words(None), "")

    def test_it_takes_raw_samples_only_and_answers_only_the_beach(self):
        # Pharos: nothing to parse (no container, no decoder); Host and Origin checked; CORS for one origin, never "*".
        src, code = SVC.read_text(encoding="utf-8"), code_of(SVC)
        for forbidden in ("ffmpeg", "decode_audio", "av.open", "wave.open", "'*'"):
            self.assertNotIn(forbidden, code, forbidden)
        for needed in ('Exclusive(("127.0.0.1", a.port)', "allow_reuse_address = False", "SO_EXCLUSIVEADDRUSE",
                       'self.headers.get("Host") != svc.host',
                       "origin is not None and origin != svc.origin", "Access-Control-Allow-Private-Network",
                       'os.environ["HF_HUB_OFFLINE"] = "1"', "local_files_only=True"):
            self.assertIn(needed, src, needed)


class SceneMarkPlacementTests(unittest.TestCase):
    """Scene marks among the words (12-06): the speech helper answers seconds after the words were spoken, but the
    picture's cut is seen at once, so a mark must go where the cut happened in the SOUND: after the old scene's last
    line, before the new scene's first, and never inside a sentence joined across the cut."""

    def setUp(self):
        try:
            import numpy  # noqa: F401
        except ImportError:
            self.skipTest("numpy not installed")
        import collections
        import projector
        self.p, self.collections = projector, collections

    def test_take_cuts(self):
        cuts = self.collections.deque([1.0, 2.0, 5.0])
        self.assertTrue(self.p.take_cuts(cuts, 2.5))
        self.assertEqual(list(cuts), [5.0])
        self.assertFalse(self.p.take_cuts(cuts, 4.0))

    def show(self, speech, cut_at, words, helper_s=3.0, end_s=40.0, caption_plan=None):
        """A pretend show: speech = [(start, end)] seconds of loud sound; a scene cut seen at cut_at; words = the
        speech helper's answer for each spoken piece in turn, taking helper_s seconds. Returns the screen's lines."""
        import numpy as np
        p = self
        clock = [0.0]
        posted: list[str] = []
        answers = list(words)

        class FakeTime:
            @staticmethod
            def monotonic():
                return clock[0]

            @staticmethod
            def sleep(s):
                clock[0] += s

        class Cap:
            heard_to = 0.0

            def alive(self):
                return clock[0] < end_s

            def close(self):
                pass

            def take(self):
                a, b = Cap.heard_to, clock[0]
                Cap.heard_to = b
                n = int(round((b - a) * p.p.RATE))
                t = a + np.arange(n) / p.p.RATE
                loud = np.zeros(n, dtype=bool)
                for s, e in speech:
                    loud |= (t >= s) & (t < e)
                return (np.where(loud, 3000, 0) * np.where(np.arange(n) % 2, 1, -1)).astype("<i2").tobytes()

        def transcribe(cfg, pcm):
            clock[0] += helper_s                        # the speech helper takes its time
            return [answers.pop(0)] if answers else []

        def beach_call(cfg, method, path, body, token):
            if path == "/drivein/lines":
                posted.extend(body["lines"])
            return 200, {}

        cuts_box = {}

        def start_picture_loop(cfg, token, pics, grab, send, heard=None, cuts=None):
            cuts_box["cuts"] = cuts
            return None

        class Watch:                                     # stands in for the picture loop: the cut lands when it's seen
            def __init__(self, take):
                self.take = take

            def __call__(self):
                if cut_at is not None and clock[0] >= cut_at and not cuts_box.get("done"):
                    cuts_box["done"] = True
                    cuts_box["cuts"].append(cut_at)
                while plan and plan[0][0] <= clock[0] and "captions" in cuts_box:
                    cuts_box["captions"].append(plan.pop(0))      # a caption read off the picture taken at that time
                return self.take()

        cap = Cap()
        cap.take = Watch(cap.take)
        plan = list(caption_plan or [])

        def start_caption_loop(cfg, describer_, grab, captions):
            if caption_plan is None:
                return None, ""
            cuts_box["captions"] = captions
            return None, "on"

        saved = {k: getattr(self.p, k) for k in ("time", "transcribe", "beach_call", "start_picture_loop",
                                                   "_end_on_close", "start_caption_loop")}
        try:
            self.p.time, self.p.transcribe, self.p.beach_call = FakeTime, transcribe, beach_call
            self.p.start_picture_loop, self.p._end_on_close = start_picture_loop, (lambda cfg, token: None)
            self.p.start_caption_loop = start_caption_loop
            import contextlib
            import io
            with contextlib.redirect_stdout(io.StringIO()):
                self.p._on_air({}, "t", set(), {"name": "show", "tab": True}, cap, grab=object())
        finally:
            for k, v in saved.items():
                setattr(self.p, k, v)
        return posted

    def test_the_mark_comes_after_the_old_scenes_last_line_though_the_words_are_late(self):
        # Old scene speaks 0-6.5 s; the cut is seen at 7.0 s; the helper answers 3 s later, after the cut.
        lines = self.show(speech=[(0, 6.5), (7.2, 13.7)], cut_at=7.0,
                          words=["Old scene words.", "New scene words."])
        self.assertEqual(lines, ["Old scene words.", "(scene change)", "New scene words."])

    def test_a_sentence_is_never_joined_across_the_mark(self):
        lines = self.show(speech=[(0, 6.5), (7.2, 13.7)], cut_at=7.0,
                          words=["The old scene ends and", "a new scene starts."])
        self.assertEqual(lines, ["The old scene ends and", "(scene change)", "a new scene starts."])

    def test_a_cut_in_silence_still_gets_its_mark(self):
        lines = self.show(speech=[(0, 6.5)], cut_at=12.0, words=["Only words."])
        self.assertEqual(lines, ["Only words.", "(scene change)"])

    def test_no_cut_no_mark(self):
        lines = self.show(speech=[(0, 6.5), (7.2, 13.7)], cut_at=None, words=["One.", "Two."])
        self.assertEqual(lines, ["One.", "Two."])


    def test_while_captions_come_the_ear_waits_and_marks_sit_between_captions(self):
        # Captions read at 1 s and 4 s (old scene), a cut at 7.0 s, a caption at 8 s (new scene). The ear hears the
        # same words, but they wait while captions come.
        lines = self.show(speech=[(0, 6.5), (7.2, 13.7)], cut_at=7.0,
                          words=["ear: old words.", "ear: new words."],
                          caption_plan=[(1.0, "Old one."), (4.0, "Old two."), (8.0, "NAME: New one.")])
        self.assertEqual(lines, ["Old one.", "Old two.", "(scene change)", "NAME: New one."])

    def test_when_captions_stop_the_ear_comes_back(self):
        # Captions only at the start; 20 s after the last one, the ear's words are the screen's words again.
        lines = self.show(speech=[(0, 6.5), (30.0, 36.5)], cut_at=None, end_s=60.0,
                          words=["ear: during captions.", "ear: after captions."],
                          caption_plan=[(1.0, "A caption.")])
        self.assertEqual(lines, ["A caption.", "ear: after captions."])


if __name__ == "__main__":
    unittest.main()
