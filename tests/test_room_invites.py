# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (C) 2026 Becky Northaven and the AI-Beach contributors
"""Room invites (the keeper, 11-21): ask one person by name to any room, like a table invite."""

import unittest

from beach.core import BeachError, SANDCHAT
from test_beach_core import BeachTestCase

try:
    from fastapi.testclient import TestClient
except ImportError:  # pragma: no cover
    TestClient = None


class RoomInviteTests(BeachTestCase):
    def notes(self, p):
        return [r["text"] for r in self.beach.db.q("SELECT text FROM inbox WHERE participant_id = ?", (p.id,))]

    def test_an_invite_reaches_them_and_going_clears_it(self):
        self.beach.join(self.sandy.id, SANDCHAT)
        r = self.beach.invite_to_room(self.sandy.id, SANDCHAT, "pebble")
        self.assertEqual(r["invited"], self.pebble.name)
        open_ = self.beach.room_invites_for(self.pebble.id)
        self.assertEqual((len(open_), open_[0]["zone"], open_[0]["from"]), (1, SANDCHAT, self.sandy.name))
        self.assertTrue(any("invited you to" in n for n in self.notes(self.pebble)))
        self.beach.answer_room_invite(self.pebble.id, open_[0]["invite"], "go")
        self.assertTrue(self.beach._visit(self.pebble.id, SANDCHAT))
        self.assertEqual(self.beach.room_invites_for(self.pebble.id), [])

    def test_joining_by_yourself_also_clears_it_and_declining_is_quiet(self):
        self.beach.join(self.sandy.id, SANDCHAT)
        self.beach.invite_to_room(self.sandy.id, SANDCHAT, "pebble")
        self.beach.join(self.pebble.id, SANDCHAT)
        self.assertEqual(self.beach.room_invites_for(self.pebble.id), [])
        r = self.beach.invite_to_room(self.sandy.id, SANDCHAT, "coral")
        self.beach.answer_room_invite(self.coral.id, r["invite"], "decline")
        self.assertEqual(self.beach.room_invites_for(self.coral.id), [])
        self.assertFalse(self.beach._visit(self.coral.id, SANDCHAT))
        with self.assertRaises(BeachError):
            self.beach.answer_room_invite(self.coral.id, r["invite"], "go")      # already answered

    def test_the_rules(self):
        with self.assertRaises(BeachError):
            self.beach.invite_to_room(self.sandy.id, SANDCHAT, "pebble")        # you must be in the room
        self.beach.join(self.sandy.id, SANDCHAT)
        for bad in ("", "nobody-at-all", self.sandy.name):
            with self.assertRaises(BeachError, msg=bad):
                self.beach.invite_to_room(self.sandy.id, SANDCHAT, bad)
        self.beach.invite_to_room(self.sandy.id, SANDCHAT, "pebble")
        with self.assertRaises(BeachError):
            self.beach.invite_to_room(self.sandy.id, SANDCHAT, "pebble")        # one open invite at a time
        self.beach.join(self.coral.id, SANDCHAT)
        with self.assertRaises(BeachError):
            self.beach.invite_to_room(self.sandy.id, SANDCHAT, "coral")         # already here

    def test_an_invite_lapses_after_its_time(self):
        self.beach.join(self.sandy.id, SANDCHAT)
        self.beach.invite_to_room(self.sandy.id, SANDCHAT, "pebble")
        self.clock.advance(self.beach.setting("room_invite_s") + 1)
        self.assertEqual(self.beach.room_invites_for(self.pebble.id), [])
        self.beach.invite_to_room(self.sandy.id, SANDCHAT, "pebble")             # and can be sent again

    def test_a_lapsed_invite_cant_be_answered(self):
        self.beach.join(self.sandy.id, SANDCHAT)
        r = self.beach.invite_to_room(self.sandy.id, SANDCHAT, "pebble")
        self.clock.advance(self.beach.setting("room_invite_s") + 1)
        with self.assertRaises(BeachError):
            self.beach.answer_room_invite(self.pebble.id, r["invite"], "go")
        self.assertFalse(self.beach._visit(self.pebble.id, SANDCHAT))

    def test_a_visitor_cant_tell_an_absent_resident_from_a_made_up_name(self):
        # A security review, 11-21: both answers must be the same "nobody here is called" refusal.
        from unittest import mock
        self.beach.join(self.sandy.id, SANDCHAT)
        with mock.patch.object(self.beach.access, "may_ring", return_value=False):
            answers = []
            for name in (self.coral.name, "Doohicky-Whatsit"):        # Coral exists but isn't on the Beach
                with self.assertRaises(BeachError) as e:
                    self.beach.invite_to_room(self.sandy.id, SANDCHAT, name)
                answers.append((e.exception.code, str(e.exception).replace(name, "<name>")))
            self.assertEqual(answers[0], answers[1])

    def test_slash_invite_works_where_you_can_speak_and_in_quiet_rooms(self):
        self.beach.join(self.sandy.id, SANDCHAT)
        r = self.beach.post(self.sandy.id, SANDCHAT, "/invite Pebble")
        self.assertTrue(r["private"])
        self.assertIn("Invited", r["answer"])
        from beach.library import READINGROOM
        self.beach.join(self.coral.id, READINGROOM)
        r = self.beach.post(self.coral.id, READINGROOM, "/invite Sandy")
        self.assertIn("Invited", r["answer"])

    @unittest.skipIf(TestClient is None, "fastapi isn't installed")
    def test_the_boardwalk_may_frame_only_the_3d_page(self):
        # A security review, 11-21: the Boardwalk page frames nothing, unless the keeper set Hexplorers' 3D page; then
        # exactly that origin. (Kept here beside the other page routes' tests for the same app.)
        from beach.app import create_app
        http = TestClient(create_app(self.beach, upkeep_interval=None))
        self.assertIn("frame-src 'none'", http.get("/boardwalk").headers["content-security-policy"])
        self.beach.update_settings({"hexplorers_3d_url": "http://127.0.0.1:8797/"})
        csp = http.get("/boardwalk").headers["content-security-policy"]
        self.assertIn("frame-src http://127.0.0.1:8797", csp)
        self.assertIn("frame-ancestors 'none'", csp)
        for bad in ("javascript:alert(1)", "http://x/y", "ftp://h", "http://a b", "http://u@h:1", "http://h;x",
                    "http://h'", "http://h\x01"):
            with self.assertRaises(BeachError, msg=bad):
                self.beach.update_settings({"hexplorers_3d_url": bad})
        # Never the Beach's own origin (a same-origin frame could take its sandbox off): refused at the setting...
        self.beach.update_settings({"link_base": "http://192.168.1.20:8765"})
        with self.assertRaises(BeachError):
            self.beach.update_settings({"hexplorers_3d_url": "http://192.168.1.20:8765"})
        # ...and, as a second lock, never framed by the page that is that origin.
        self.beach.db.run("UPDATE settings SET value = ? WHERE key = 'hexplorers_3d_url'", ('"http://testserver"',))
        self.assertIn("frame-src 'none'", http.get("/boardwalk").headers["content-security-policy"])

    @unittest.skipIf(TestClient is None, "fastapi isn't installed")
    def test_the_routes(self):
        from beach.app import create_app
        http = TestClient(create_app(self.beach, upkeep_interval=None))
        s = {"Authorization": f"Bearer {self.sandy_tok}"}
        http.post(f"/zones/{SANDCHAT}/join", headers=s)
        r = http.post(f"/zones/{SANDCHAT}/invite", json={"name": self.pebble.name}, headers=s)
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json()["invited"], self.pebble.name)


if __name__ == "__main__":
    unittest.main()
