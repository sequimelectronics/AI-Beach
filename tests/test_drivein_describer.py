# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (C) 2026 Becky Northaven and the AI-Beach contributors
"""The Drive-In's picture describer (drivein/describer.py) and frame helpers (drivein/frames.py)."""

import json
import os
import sys
import tempfile
import threading
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "drivein"))

import describer  # noqa: E402
from describer import DescriberError  # noqa: E402


class TidyAndScrubTests(unittest.TestCase):
    def test_tidy_makes_one_plain_line(self):
        t = describer.tidy
        self.assertEqual(t("<think>hmm, a man?</think> A man waves."), "A man waves.")
        self.assertEqual(t("<|channel>thought\nlet me see<channel|>A woman sings."), "A woman sings.")
        self.assertEqual(t("long reasoning... <channel|>A dog runs."), "A dog runs.")
        self.assertEqual(t("The image shows a man on a stage."), "A man on a stage.")
        self.assertEqual(t('  **A** "clock"\n with a red hand.  '), 'A "clock" with a red hand.')
        long = "A man walks. " * 40
        self.assertLessEqual(len(t(long)), describer.MAX_LINE)
        self.assertTrue(t(long).endswith("."))

    def test_scrub_takes_out_names_but_not_ordinary_capitals(self):
        s = describer.scrub
        self.assertEqual(s("Michael Jackson stands near a plane."), "someone stands near a plane.")
        self.assertEqual(s("A man talks to Sean Penn."), "A man talks to someone.")
        self.assertEqual(s("The Magician bows."), "The Magician bows.")             # a capitalized lead word
        self.assertEqual(s('A box says "DANGER HIGH VOLTAGE".'), 'A box says "DANGER HIGH VOLTAGE".')
        self.assertEqual(s("A man hangs upside down."), "A man hangs upside down.")
        # Words the show itself supplies (the keeper's word list) stay.
        self.assertEqual(s("Whatsit Doohicky waves.", {"Whatsit", "Doohicky"}), "Whatsit Doohicky waves.")
        self.assertEqual(s("Whatsit Doohicky waves.", {"whatsit doohicky"}), "Whatsit Doohicky waves.")

    def test_the_default_prompts_carry_the_no_names_rule(self):
        # The keeper (11-03): never name anyone, not "don't guess": a model that thinks it knows isn't guessing.
        for key, p in describer.DEFAULT_PROMPTS.items():
            if key == "caption":
                # Captions are copied, not described (12-07): a name in them is the show's own word, like the ear's
                # words; the model is asked to copy text, never to say who it sees.
                self.assertIn("copy their text exactly", p)
                self.assertNotIn("recognize", p)
                continue
            self.assertIn("Never name anyone you recognize", p, key)
            self.assertNotIn("guess", p.lower())
            self.assertNotIn("surprising", p.lower())       # it made MiniCPM-V pad with "something unusual"

    def test_the_default_prompts_hold_nothing_to_recite(self):
        # The Rule of Doohicky (11-04): whatever a prompt holds, a small model repeats. No quoted phrases (a quoted
        # "the same person" came back on screen in quotation marks), no example list of people ("a child is present"
        # with no child there), no list of verbs ("lifts" on every line), no fantasy ("a glowing fiery entity").
        for key, p in describer.DEFAULT_PROMPTS.items():
            self.assertNotIn('"', p, key)
            self.assertNotIn("'a ", p, key)
            self.assertNotIn("child", p, key)
            for word in ("lifts", "pulls", "waves", "fantasy", "sci-fi"):
                self.assertNotIn(word, p.lower(), (key, word))
            self.assertLessEqual(len(p.split()), 130, key)             # a guard against prompts creeping longer


class _FakeServer(BaseHTTPRequestHandler):
    seen: list = []

    def log_message(self, *a):
        pass

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        _FakeServer.seen.append((self.path, self.headers.get("Authorization"), body))
        out = json.dumps({"choices": [{"message": {"content": "The image shows Michael Jackson on a stage."}}]})
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(out)))
        self.end_headers()
        self.wfile.write(out.encode())


class OpenAIDescriberTests(unittest.TestCase):
    def test_talks_to_any_openai_compatible_server(self):
        srv = HTTPServer(("127.0.0.1", 0), _FakeServer)
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        try:
            d = describer.make_describer({"kind": "openai", "url": f"http://127.0.0.1:{srv.server_port}",
                                          "model": "my-vision-model"})
            line = d.describe(b"\xff\xd8fake-jpeg", "long")
        finally:
            srv.shutdown()
        self.assertEqual(line, "Michael Jackson on a stage.")             # tidy() here; scrub() is the caller's
        self.assertEqual(describer.scrub(line), "someone on a stage.")
        path, auth, body = _FakeServer.seen[-1]
        self.assertEqual(path, "/v1/chat/completions")
        self.assertIsNone(auth)
        self.assertEqual(body["model"], "my-vision-model")
        self.assertEqual(body["chat_template_kwargs"], {"enable_thinking": False})
        parts = body["messages"][0]["content"]
        self.assertTrue(parts[0]["image_url"]["url"].startswith("data:image/jpeg;base64,"))
        self.assertEqual(parts[1]["text"], describer.DEFAULT_PROMPTS["long"])

    def test_pictures_stay_on_this_computer_unless_the_keeper_says_otherwise(self):
        with self.assertRaises(DescriberError) as e:
            describer.make_describer({"kind": "openai", "url": "http://192.168.1.50:11434/v1"})
        self.assertIn("leave", str(e.exception))
        d = describer.make_describer({"kind": "openai", "url": "http://192.168.1.50:11434/v1", "remote_ok": True})
        self.assertEqual(d.u.hostname, "192.168.1.50")

    def test_bad_settings_get_plain_answers(self):
        for bad in ({"kind": "magic"}, {"kind": "openai", "url": "ftp://x"},
                    {"kind": "openai", "url": "http://127.0.0.1:1", "prompts": {"medium": "x"}},
                    {"kind": "llama-server", "server": "llama-server.exe", "model": "m.gguf", "mmproj": "p.gguf"},
                    {"kind": "command", "command": "python describe.py"},
                    {"kind": "command", "command": ["python", "describe.py"]}):
            with self.assertRaises(DescriberError, msg=str(bad)):
                describer.make_describer(bad)


class CommandDescriberTests(unittest.TestCase):
    def _program(self, body: str) -> str:
        d = tempfile.mkdtemp()
        p = os.path.join(d, "describe.py")
        Path(p).write_text(body, encoding="utf-8")
        self.addCleanup(lambda: __import__("shutil").rmtree(d, ignore_errors=True))
        return p

    def test_your_own_program_gets_the_picture_and_the_detail(self):
        prog = self._program("import sys\ndata = sys.stdin.buffer.read()\n"
                             "print(f'A picture of {len(data)} bytes, {sys.argv[-1]} please.')\n")
        d = describer.make_describer({"kind": "command", "command": [sys.executable, "-I", prog]})
        self.assertEqual(d.describe(b"12345", "long"), "A picture of 5 bytes, long please.")

    def test_a_failing_or_slow_program_says_so(self):
        bad = self._program("import sys\nsys.stderr.write('no model here')\nsys.exit(3)\n")
        with self.assertRaises(DescriberError) as e:
            describer.make_describer({"kind": "command", "command": [sys.executable, "-I", bad]}).describe(b"x")
        self.assertIn("exited 3", str(e.exception))
        slow = self._program("import time\ntime.sleep(5)\n")
        d = describer.make_describer({"kind": "command", "command": [sys.executable, "-I", slow], "timeout_s": 0.5})
        with self.assertRaises(DescriberError):
            d.describe(b"x")


class FrameTests(unittest.TestCase):
    def setUp(self):
        try:
            from PIL import Image
        except ImportError:
            self.skipTest("Pillow not installed")
        self.Image = Image
        import frames
        self.frames = frames

    def test_shrink_and_change(self):
        f, Image = self.frames, self.Image
        big = Image.new("RGB", (1920, 1080), (40, 80, 120))
        j = f.to_jpeg(big)
        self.assertEqual(Image.open(__import__("io").BytesIO(j)).size, (768, 432))
        a = f.thumb(big)
        self.assertTrue(f.changed(None, a))
        self.assertFalse(f.changed(a, f.thumb(big)))
        other = Image.new("RGB", (1920, 1080), (220, 220, 220))
        self.assertTrue(f.changed(a, f.thumb(other)))
        self.assertTrue(f.looks_blank(Image.new("RGB", (640, 360), (0, 0, 0))))
        stripes = Image.new("RGB", (640, 360), (0, 0, 0))
        stripes.paste((255, 255, 255), (0, 0, 320, 360))
        self.assertFalse(f.looks_blank(stripes))


class PictureLoopTests(unittest.TestCase):
    """The picture loop (11-03 design): checked often, the model asked when the picture really changed, two pictures
    per look, the show's words since the last look (each once), a pace knob, a per-minute cap."""

    def setUp(self):
        try:
            from PIL import Image
        except ImportError:
            self.skipTest("Pillow not installed")
        import seeing
        self.seeing, self.Image = seeing, Image
        self.now = [0.0]
        self.picture = self.scene(1)
        self.asked = [False]
        self.sent: list[str] = []
        self.calls: list[tuple] = []          # (detail, context, had a previous picture)
        self.abouts: list[str] = []           # the genre + show notes each look got
        self.spoken: list[tuple] = []         # (time, line)
        loop_self = self

        class Fake:
            fail = 0
            n = 0
            same = False                     # True: every short line says the same thing (a still stretch)
            VERBS = ["waves", "jumps", "turns", "bows", "spins", "sits", "kneels", "points", "climbs", "ducks"]

            def describe(self, jpeg, detail, context="", previous=None, about=""):
                if Fake.fail:
                    Fake.fail -= 1
                    raise describer.DescriberError("no model")
                loop_self.calls.append((detail, context, previous is not None))
                loop_self.abouts.append(about)
                if detail == "long":
                    return "Whatsit Doohicky waves."
                Fake.n += 1
                return "A man holds a doohicky." if Fake.same else f"A man {Fake.VERBS[(Fake.n - 1) % 10]}."

        self.Fake = Fake
        self.loop = seeing.PictureLoop(grab=lambda: self.picture, describer=Fake(),
                                       send=lambda lines: self.sent.extend(lines) or True,
                                       wants=lambda: self.asked[0], clock=lambda: self.now[0], say=lambda m: None,
                                       heard=lambda: self.spoken, pace=3)

    def scene(self, n):
        img = self.Image.new("RGB", (640, 360), (20 * n % 255, 40, 90))
        img.paste((255, 255, 255), (0, 0, 64 * n % 640 or 64, 360))
        return img

    def test_changes_drive_the_looks_with_two_pictures_and_fresh_words(self):
        L = self.loop                                                   # pace 3: >= 5 s apart, 8 a minute, still 30 s
        self.assertEqual(L.step(), "(seen) A man waves.")             # first look: one picture
        self.assertEqual(self.calls[-1], ("short", "", False))
        self.now[0] = 2
        self.picture = self.scene(2)
        self.assertIsNone(L.step())                                   # changed, but too soon after the last line
        self.spoken.append((3, "Watch the doohicky."))
        self.now[0] = 5
        self.assertEqual(L.step(), "(seen) A man jumps.")             # changed + 5 s: a two-picture look
        self.assertEqual(self.calls[-1], ("change", "Watch the doohicky.", True))
        self.now[0] = 11
        self.picture = self.scene(3)
        L.step()
        self.assertEqual(self.calls[-1][1], "")                       # that line went once; nothing new was said
        self.now[0] = 20
        self.assertIsNone(L.step())                                   # same picture, not yet a still-scene look
        self.now[0] = 41
        self.assertEqual(L.step(), "(seen) someone waves.")            # 30 s still: a fresh long look, name netted
        self.assertEqual(self.calls[-1][0], "long")

    def test_names_the_show_says_pass_and_a_look_comes_at_once(self):
        L = self.loop
        L.step()
        self.spoken.append((1, "Please welcome Whatsit Doohicky!"))
        self.asked[0] = True
        self.now[0] = 1                                               # asked: even too soon, even unchanged
        self.assertEqual(L.step(), "(seen) Whatsit Doohicky waves.")
        self.assertIn("Please welcome Whatsit Doohicky!", self.calls[-1][1])

    def test_a_name_the_show_said_stays_allowed_all_show(self):
        # The keeper's title card, again: the narrator said the name minutes earlier, not since the last look.
        L = self.loop
        self.spoken.append((0.5, "Ladies and gentlemen, Whatsit Doohicky!"))
        self.now[0] = 1
        L.step()                                                      # heard it on this look
        for i in range(2, 6):                                         # several looks later, nothing new said
            self.now[0] = 31.0 * i
            self.picture = self.scene(i)
            L.step()
        self.asked[0] = True                                          # a long look whose answer names him
        self.now[0] = 200
        self.assertEqual(L.step(), "(seen) Whatsit Doohicky waves.")
        self.assertEqual(self.calls[-1][1], "")                       # the context didn't carry the old line again

    def test_the_pace_knob_and_the_cap(self):
        L = self.loop
        self.assertEqual(L.set_pace(9), 5)                            # clamped
        self.assertEqual(L.set_pace(0), 1)
        L.set_pace(5)                                                 # >= 2 s apart, 20 a minute
        for i in range(25):
            self.now[0] = 2.0 * i
            self.picture = self.scene(i + 1)
            L.step()
        self.assertEqual(len(self.sent), 20)                          # the per-minute cap held
        L.set_pace(1)                                                 # >= 15 s apart
        self.now[0] = 200
        self.picture = self.scene(30)
        L.step()
        self.now[0] = 205
        self.picture = self.scene(31)
        self.assertIsNone(L.step())

    def test_blank_pictures_same_and_a_broken_model(self):
        L = self.loop
        self.picture = self.Image.new("RGB", (640, 360), (0, 0, 0))
        self.assertIsNone(L.step())                                   # a black screen isn't described
        self.picture = None
        self.assertIsNone(L.step())                                   # nothing to grab (minimized)
        self.picture = self.scene(5)
        self.Fake.fail = 5
        for i in range(5):
            self.now[0] += 31
            self.assertIsNone(L.step())
        self.assertTrue(L.stop_event.is_set())                        # gave up; the words go on without it
        self.assertEqual(self.sent, [])

    def test_context_helpers(self):
        self.assertEqual(describer.names_in(["Tonight, Whatsit Doohicky is making me disappear.",
                                             "The Magic of Whatsit Doohicky", "A man waves."]),
                         {"Whatsit Doohicky"})
        p = describer.with_context("Describe it.", "And now the doohicky spins.")
        self.assertTrue(p.startswith("Describe it."))
        self.assertIn("for context only", p)
        self.assertEqual(describer.with_context("Describe it.", "  "), "Describe it.")
        self.assertLessEqual(len(describer.with_context("x", "y" * 5000)), describer.CONTEXT_MAX + 200)
        # The projectionist's genre + show notes come first, labeled, and capped.
        p = describer.with_context("Describe it.", "Watch the doohicky.", "Genre: Whatsit. Show notes: a doohicky.")
        self.assertLess(p.index("About this show"), p.index("for context only"))
        self.assertIn("describe only what is in the picture now", p)
        self.assertIn("never repeat or mention these words", p)   # the keeper, 12-24: "as shown in the show notes"
        self.assertLessEqual(len(describer.with_context("x", "", "z " * 1000)), describer.ABOUT_MAX + 200)

    def test_near_repeats_are_not_posted(self):
        # Harold's notes (11-04): one promo line six times on a still page; the chicken: six "holds the chicken" lines.
        import seeing
        self.assertTrue(seeing.similar("The man holds a white chicken in his hands while the woman looks at it.",
                                       "The man is holding the white chicken in his hand while the woman looks at it."))
        self.assertFalse(seeing.similar("The man holds a white chicken.", "The woman stands up and walks away."))
        L = self.loop
        self.Fake.same = True
        L.set_pace(5)
        posted = []
        for i in range(8):                                            # the picture keeps changing, the line doesn't
            self.now[0] = 3.0 * i
            self.picture = self.scene(i + 1)
            posted.append(L.step())
        self.assertEqual([p for p in posted if p], ["(seen) A man holds a doohicky."])
        self.assertEqual(len(self.calls), 8)                          # it did look each time; it just kept quiet
        self.asked[0] = True                                          # a watcher's /look always gets a line
        self.Fake.same = False
        self.now[0] = 30
        self.assertIsNotNone(L.step())

    def test_genre_and_show_notes_reach_every_look(self):
        import seeing
        L = seeing.PictureLoop(grab=lambda: self.picture, describer=self.Fake(), send=lambda lines: True,
                               clock=lambda: self.now[0], say=lambda m: None, genre="  Whatsit ",
                               notes=" ".join(["doohicky"] * 40))
        self.assertEqual(L.about(), "Genre: Whatsit. Show notes: " + " ".join(["doohicky"] * 25))   # 25 words at most
        L.step()
        self.assertEqual(self.abouts[-1], L.about())
        L.set_notes("A doohicky stands on the stage.")                # between acts
        self.now[0] = 31
        self.picture = self.scene(9)
        L.step()
        self.assertEqual(self.abouts[-1], "Genre: Whatsit. Show notes: A doohicky stands on the stage.")
        L.set_notes("")
        self.assertEqual(L.about(), "Genre: Whatsit.")

    def test_the_change_prompt_has_no_example_people(self):
        # Tested 11-03: an example person in the prompt ("the woman in the red dress") was described 8 times in a show
        # that had none. The keeper's rule: examples models read are placeholders, or absent.
        import re
        p = describer.DEFAULT_PROMPTS["change"]
        for word in ("dress", "shirt", "hat", "woman in", "man in"):
            self.assertIsNone(re.search(r"\b" + word + r"\b", p), word)
        self.assertIn("the second is now", p)
        self.assertIn("Never name anyone you recognize", p)
        self.assertEqual(describer.tidy("The second image shows a man jumping."), "A man jumping.")
        self.assertEqual(describer.tidy("In the second picture, a fire grows."), "A fire grows.")


class RunsLikeTheKeepersProjectorTests(unittest.TestCase):
    def test_the_picture_modules_load_under_dash_P(self):
        # The keeper's first picture show (11-03): "no module named describer". The projector runs with -E -P, which
        # keeps its own folder off the import path; the other tests added it themselves and missed this.
        import subprocess
        code = ("import importlib.util, sys\n"
                f"spec = importlib.util.spec_from_file_location('projector', r'{ROOT / 'drivein' / 'projector.py'}')\n"
                "m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)\n"
                "d, f, s = m._picture_modules()\n"
                "print(d.__name__, f.__name__, s.__name__, any('drivein' in p for p in sys.path))\n")
        r = subprocess.run([sys.executable, "-E", "-P", "-c", code], capture_output=True, text=True,
                           stdin=subprocess.DEVNULL, cwd=tempfile.gettempdir(), timeout=60)
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual(r.stdout.strip(), "describer frames seeing False")


class BrowserPicturesTests(unittest.TestCase):
    def test_a_whole_browser_never_gets_pictures(self):
        # Pharos (11-03): a whole browser's window shows whichever tab is on top (an email, a call), not the show's.
        src = (ROOT / "drivein" / "projector.py").read_text(encoding="utf-8")
        start = src.index("def run(cfg")
        body = src[start:src.index("\ndef ", start + 1)]
        self.assertIn('choice["name"].lower() in BROWSERS and cfg.get("vision")', body)
        self.assertLess(body.index("in BROWSERS and cfg.get"), body.index("pics = make_pictures(cfg)"))


class LlamaServerKeyTests(unittest.TestCase):
    """A security review, 11-26: the server's key goes in its environment, never its command line, so the launch line
    is the same every show (the keeper approves it once) and the key isn't in the process list or the guard's record."""

    def _launch(self, extra_args=None):
        from unittest import mock
        with tempfile.TemporaryDirectory() as d:
            paths = []
            for name in ("llama-server.exe", "model.gguf", "mmproj.gguf"):
                p = os.path.join(d, name)
                Path(p).write_bytes(b"x")
                paths.append(p)
            with mock.patch.object(describer.subprocess, "Popen") as popen, \
                    mock.patch.object(describer.LlamaServerDescriber, "_wait_ready"):
                popen.return_value.poll.return_value = 0
                srv = describer.LlamaServerDescriber(*paths, extra_args=extra_args)
            return srv, popen.call_args

    def test_the_key_is_in_the_environment_not_the_command_line(self):
        srv, call = self._launch()
        args, env = call.args[0], call.kwargs["env"]
        self.assertNotIn("--api-key", args)
        self.assertNotIn(srv.api_key, " ".join(args))
        self.assertEqual(env["LLAMA_API_KEY"], srv.api_key)
        self.assertGreaterEqual(len(srv.api_key), 24)

    def test_the_launch_line_is_the_same_every_time(self):
        a, b = self._launch()[1].args[0], self._launch()[1].args[0]
        same = lambda xs: [x for x in xs if not os.path.isabs(x)]     # (only the test's temp-folder paths differ)
        self.assertEqual(same(a), same(b))

    def test_inherited_llama_settings_are_not_passed_on(self):
        from unittest import mock
        with mock.patch.dict(describer.os.environ, {"LLAMA_ARG_HOST": "0.0.0.0", "LLAMA_API_KEY": "old"}):
            srv, call = self._launch()
        env = call.kwargs["env"]
        self.assertNotIn("LLAMA_ARG_HOST", env)
        self.assertEqual(env["LLAMA_API_KEY"], srv.api_key)

    def test_a_key_in_extra_args_is_refused(self):
        with self.assertRaises(DescriberError):
            self._launch(extra_args=["--api-key", "x"])


class SceneMarkTests(unittest.TestCase):
    """Scene marks (12-06): a hard cut that holds, to a shot whose colors match none of the last minute's shots. The
    keeper's worry: a conversation cut back and forth between two people in one room must not count."""

    def setUp(self):
        try:
            from PIL import Image
        except ImportError:
            self.skipTest("Pillow not installed")
        import frames
        import seeing
        self.Image, self.frames, self.seeing = Image, frames, seeing

    def shot(self, left, right, flip=False):
        """Two color blocks side by side; flip swaps their sides (another camera angle, the same colors)."""
        img = self.Image.new("RGB", (640, 360), left)
        img.paste(right, (320, 0, 640, 360) if not flip else (0, 0, 320, 360))
        if flip:
            img.paste(left, (320, 0, 640, 360))
        return img

    def run_shots(self, watch, plan, start=0):
        """plan: [(image, seconds)]: one look a second. Returns the (time, match, new) results."""
        out, now = [], start
        for img, secs in plan:
            for _ in range(secs):
                r = watch.see(img, now)
                if r:
                    out.append(r)
                now += 1
        return out

    def test_color_mix_and_match(self):
        f = self.frames
        a = f.colors(self.shot((30, 40, 150), (200, 150, 90)))
        self.assertAlmostEqual(sum(a), 1.0, places=6)
        self.assertAlmostEqual(f.color_match(a, f.colors(self.shot((30, 40, 150), (200, 150, 90), flip=True))), 1.0)
        self.assertLess(f.color_match(a, f.colors(self.shot((40, 200, 60), (240, 240, 240)))), 0.2)

    def test_back_and_forth_in_one_room_is_not_a_new_scene(self):
        room_a = self.shot((30, 40, 150), (200, 150, 90))
        room_a2 = self.shot((30, 40, 150), (200, 150, 90), flip=True)       # the other person, same room
        out = self.run_shots(self.seeing.SceneWatch(), [(room_a, 5), (room_a2, 5), (room_a, 5), (room_a2, 5)])
        self.assertEqual(len(out), 3)                                        # three real cuts...
        self.assertTrue(all(not new for _, _, new in out))                   # ...none of them a new scene
        self.assertTrue(all(best >= 0.9 for _, best, _ in out))

    def test_a_new_place_is_marked_once_at_the_cut(self):
        room_a = self.shot((30, 40, 150), (200, 150, 90))
        room_b = self.shot((40, 200, 60), (240, 240, 240))
        out = self.run_shots(self.seeing.SceneWatch(), [(room_a, 8), (room_b, 6)])
        self.assertEqual(len(out), 1)
        at, best, new = out[0]
        self.assertTrue(new)
        self.assertEqual(at, 8)                                              # the time the new picture first showed
        self.assertLess(best, 0.5)

    def test_a_flash_that_does_not_hold_is_not_a_cut(self):
        room_a = self.shot((30, 40, 150), (200, 150, 90))
        flash = self.shot((250, 250, 250), (250, 250, 210))
        out = self.run_shots(self.seeing.SceneWatch(), [(room_a, 5), (flash, 1), (room_a, 5)])
        self.assertFalse(any(new for _, _, new in out))                     # back to the same shot: no new scene

    def test_a_montage_gets_one_mark_and_an_old_place_is_new_again_after_a_minute(self):
        places = [self.shot((30, 40, 150), (200, 150, 90)), self.shot((40, 200, 60), (240, 240, 240)),
                  self.shot((200, 30, 30), (20, 20, 20)), self.shot((240, 200, 30), (90, 40, 140))]
        out = self.run_shots(self.seeing.SceneWatch(), [(places[0], 5), (places[1], 3), (places[2], 3),
                                                         (places[3], 3)])
        self.assertEqual([new for _, _, new in out], [True, False, False])  # three new places in 9 s: one mark
        out = self.run_shots(self.seeing.SceneWatch(),
                             [(places[0], 30), (places[1], 70), (places[0], 5)])
        self.assertEqual([new for _, _, new in out], [True, True])          # back to the first place 70 s later

    def test_the_picture_loop_looks_for_scenes_every_check_whatever_the_pace(self):
        room_a = self.shot((30, 40, 150), (200, 150, 90))
        room_b = self.shot((40, 200, 60), (240, 240, 240))
        picture, now, seen, grabs = [room_a], [0.0], [], [0]

        class Quiet:
            def describe(self, jpeg, detail, context="", previous=None, about=""):
                return "A man waves."

        def grab():
            grabs[0] += 1
            return picture[0]

        loop = self.seeing.PictureLoop(grab=grab, describer=Quiet(), send=lambda lines: True, clock=lambda: now[0],
                                       say=lambda m: None, pace=1, scenes=self.seeing.SceneWatch(),
                                       on_scene=lambda at, best, new: seen.append((at, new)))
        for t in range(12):
            now[0] = t
            if t == 6:
                picture[0] = room_b
            loop.step()
        self.assertEqual(grabs[0], 12)                  # pace 1 allows few lines, but the scenes were looked at each time
        self.assertEqual(seen, [(6, True)])
        off = self.seeing.PictureLoop(grab=grab, describer=Quiet(), send=lambda lines: True, clock=lambda: now[0],
                                      say=lambda m: None, pace=1)
        self.assertIsNone(off.scenes)                   # off unless the projectionist turns it on


class CaptionReadingTests(unittest.TestCase):
    """Captions read off the picture (12-07): the describer copies the strip's text exactly (no name net), and the loop
    asks it only when a new caption line appears."""

    def setUp(self):
        try:
            from PIL import Image, ImageDraw
        except ImportError:
            self.skipTest("Pillow not installed")
        import frames
        import seeing
        self.Image, self.Draw, self.frames, self.seeing = Image, ImageDraw, frames, seeing

    def test_read_caption_copies_exactly_and_none_is_empty(self):
        seen = []

        class D(describer.OpenAIDescriber):
            def describe(self, jpeg, detail="short", context="", previous=None, about="", settings=None):
                seen.append((detail, settings))
                return answers.pop(0)

        answers = ["Whatsit: Is that a doohicky?", "NONE", "None."]
        d = D("http://127.0.0.1:9/v1")
        self.assertEqual(d.read_caption(b"jpeg"), "Whatsit: Is that a doohicky?")   # the name stays: spoken words
        self.assertEqual(d.read_caption(b"jpeg"), "")
        self.assertEqual(d.read_caption(b"jpeg"), "")
        self.assertEqual(seen[0], ("caption", {"temperature": 0.0, "max_tokens": 80}))
        self.assertIn("exactly", describer.DEFAULT_PROMPTS["caption"])
        with self.assertRaises(describer.DescriberError):
            describer.make_describer({"kind": "openai", "url": "http://127.0.0.1:9/v1", "prompts": {"other": "x"}})

    def frame(self, caption=None, scene=(40, 60, 120), shift=0):
        """A 640x360 picture with something moving in the bottom strip, and optionally a white caption line."""
        img = self.Image.new("RGB", (640, 360), scene)
        d = self.Draw.Draw(img)
        d.rectangle((100 + shift, 300, 160 + shift, 330), fill=(90, 200, 90))    # something moving in the strip
        if caption:                                       # real white letters, centered near the bottom
            from PIL import ImageFont
            font = ImageFont.load_default(size=26)
            w = d.textlength(caption, font=font)
            d.text((320 - w / 2, 312), caption, fill=(250, 250, 250), font=font)
        return img

    def loop(self, answers):
        picture, reads, got = [self.frame()], [], []

        def read(jpeg):
            reads.append(jpeg)
            return answers.pop(0) if answers else ""

        L = self.seeing.CaptionLoop(lambda: picture[0], read, lambda text, at: got.append(text),
                                    say=lambda m: None, clock=lambda: 0.0)
        return L, picture, reads, got

    def test_reads_only_new_caption_lines(self):
        L, picture, reads, got = self.loop(["Hello there.", "How are you?"])
        L.step()
        self.assertEqual(reads, [])                       # no caption-white in the strip: the model isn't asked
        for shift in (0, 40, 80):                         # something moves in the strip, no caption: still not asked
            picture[0] = self.frame(shift=shift)
            L.step()
        self.assertEqual(reads, [])
        picture[0] = self.frame("Hello there.")
        L.step()
        L.step()                                          # the same caption still up: read once
        picture[0] = self.frame("Hello there.", shift=40)
        L.step()                                          # movement beside it doesn't count as a new line
        self.assertEqual((len(reads), got), (1, ["Hello there."]))
        picture[0] = self.frame("How are you doing today?")
        L.step()
        self.assertEqual(got, ["Hello there.", "How are you?"])

    def test_none_and_repeats_are_not_passed_on(self):
        L, picture, reads, got = self.loop(["", "Same line.", "Same line!"])
        for c in ("A white sign on a wall", "Same line.", "Same  line, again"):
            picture[0] = self.frame(c)
            L.step()
        self.assertEqual(len(reads), 3)
        self.assertEqual(got, ["Same line."])            # NONE gave nothing; the reread of the same words isn't new

    def test_a_failing_reader_gives_up_and_the_ear_carries_on(self):
        said = []

        def read(jpeg):
            raise describer.DescriberError("no model")

        picture = [self.frame("x")]
        L = self.seeing.CaptionLoop(lambda: picture[0], read, lambda t, a: None, say=said.append, clock=lambda: 0.0)
        for n in range(self.seeing.CAPTION_GIVE_UP):
            picture[0] = self.frame(["Where is it?", "Under the doohicky.", "No, the other one!", "Oh. Thanks.", "Any time at all."][n])
            L.step()
        self.assertTrue(L.stop_event.is_set())
        self.assertIn("the ear's words carry on", said[-1])


if __name__ == "__main__":
    unittest.main()
