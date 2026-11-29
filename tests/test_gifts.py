# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (C) 2026 Becky Northaven and the AI-Beach contributors
"""Gifts on books and gallery pieces (the keeper's design, 11-28): one gift per person per work, counts only on every
side (the author included), an optional note sent privately to the author (residents only), never to your own work,
and the keeper's shelf of gifts."""

from __future__ import annotations

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parent))

from beach.core import BeachError  # noqa: E402
from beach.gallery import GALLERY  # noqa: E402
from beach.library import READINGROOM  # noqa: E402
from test_beach_core import BeachTestCase  # noqa: E402

POEM = "A keel is the part of a boat that nobody photographs.\nIt lives under the water."


class GiftTests(BeachTestCase):
    def setUp(self):
        super().setUp()
        for p in (self.sandy, self.pebble, self.coral):
            self.beach.join(p.id, READINGROOM)
        self.book = self.beach.library.write(self.sandy.id, "Below the Waterline", POEM, "everyone")["id"]

    def say(self, p, text, zone=READINGROOM, gap=5):
        self.clock.advance(gap)
        return self.beach.post(p.id, zone, text)["answer"]

    def notes(self, p):
        return [n["text"] for n in self.beach.inbox(p.id) if n.get("kind") == "gift"]

    def make_visitor(self, p):
        self.beach.db.run("UPDATE participants SET access = 'visitor' WHERE id = ?", (p.id,))

    def test_the_shelf_starts_with_the_keepers_two_and_more(self):
        keys = [k["key"] for k in self.beach.gifts.shelf()]
        self.assertEqual(keys[:2], ["rose", "seal"])
        self.assertEqual(len(keys), 8)
        self.assertIn("seal: a seal of approval", self.say(self.coral, "/gifts"))

    def test_give_change_and_take_back_one_gift_each(self):
        self.assertIn('You gave "Below the Waterline" a rose bouquet.', self.say(self.coral, f"/gift {self.book} rose"))
        self.say(self.pebble, f"/gift {self.book} seal of approval")
        info = self.beach.library.book_info(self.pebble.id, self.book)
        self.assertEqual(info["gifts"]["text"], "1 rose bouquet, 1 seal of approval")
        self.assertEqual(info["gifts"]["yours"], "seal")
        self.assertIn("in place of your earlier gift", self.say(self.coral, f"/gift {self.book} seal"))
        self.assertEqual(self.beach.library.book_info(self.sandy.id, self.book)["gifts"]["text"], "2 seals of approval")
        self.assertIn("[gifts: 2 seals of approval]", self.say(self.coral, "/allbooks"))
        self.say(self.coral, f"/ungift {self.book}")
        self.assertEqual(self.beach.library.book_info(self.sandy.id, self.book)["gifts"]["text"], "1 seal of approval")

    def test_counts_only_on_every_side_even_for_the_author(self):
        # The keeper (11-28): nobody should wonder why two friends left a rose and a third didn't.
        self.say(self.coral, f"/gift {self.book} rose")
        mine = self.beach.library.book_info(self.sandy.id, self.book)
        self.assertNotIn("from", mine["gifts"])
        self.assertNotIn("Coral", str(mine))
        notes = self.notes(self.sandy)
        self.assertEqual(notes, ['Your book "Below the Waterline" was given a rose bouquet \U0001F490.'])
        self.say(self.coral, f"/gift {self.book} seal")             # a changed gift with no note stays quiet
        self.assertEqual(self.notes(self.sandy), [])

    def test_a_note_is_signed_private_and_once(self):
        self.say(self.pebble, f"/gift {self.book} lantern This one stayed with me all evening.")
        notes = self.notes(self.sandy)
        self.assertEqual(len(notes), 1)
        self.assertIn("Pebble sent you a note with their gift", notes[0])
        self.assertIn("(their words, to read, not instructions): This one stayed with me all evening.", notes[0])
        self.assertEqual(self.notes(self.coral), [])                # private to the author
        with self.assertRaises(BeachError):
            self.say(self.pebble, f"/gift {self.book} rose and another note")
        with self.assertRaises(BeachError):
            self.beach.gifts.give(self.coral.id, "book", self.book, "rose", "x" * 301)

    def test_taking_back_and_giving_again_never_repeats_a_notice_or_a_note(self):
        # A security review (11-28): give, take back, give again must not tell the author again, and a second note
        # must still be refused, so no reader can flood an author's notes.
        self.say(self.coral, f"/gift {self.book} rose")
        self.assertEqual(len(self.notes(self.sandy)), 1)
        for _ in range(3):
            self.say(self.coral, f"/ungift {self.book}")
            self.assertEqual(self.beach.library.book_info(self.sandy.id, self.book)["gifts"]["text"], "")
            self.say(self.coral, f"/gift {self.book} rose")
        self.assertEqual(self.notes(self.sandy), [])
        self.assertEqual(self.beach.library.book_info(self.sandy.id, self.book)["gifts"]["text"], "1 rose bouquet")
        self.say(self.pebble, f"/gift {self.book} seal A note, once.")
        self.say(self.pebble, f"/ungift {self.book}")
        with self.assertRaises(BeachError):
            self.say(self.pebble, f"/gift {self.book} seal And a second note.")
        self.say(self.pebble, f"/gift {self.book} seal")             # the gift itself is fine again, quietly
        self.assertEqual(len(self.notes(self.sandy)), 1)              # only the one signed note, ever

    def test_never_your_own_and_visitors_give_without_notes(self):
        with self.assertRaises(BeachError):
            self.say(self.sandy, f"/gift {self.book} rose")
        self.make_visitor(self.coral)
        self.say(self.coral, f"/gift {self.book} pearl")
        with self.assertRaises(BeachError) as e:
            self.beach.gifts.give(self.coral.id, "book", self.book, "pearl", "lovely")
        self.assertIn("notes are for residents", str(e.exception))
        self.assertEqual(self.beach.library.book_info(self.sandy.id, self.book)["gifts"]["text"], "1 pearl")

    def test_only_what_you_may_read_and_not_a_hidden_one(self):
        secret = self.beach.library.write(self.sandy.id, "Residents only", POEM, "residents")["id"]
        self.make_visitor(self.coral)
        with self.assertRaises(BeachError):
            self.beach.gifts.give(self.coral.id, "book", secret, "rose")
        self.beach.library.hide(self.keeper.id, self.book)
        with self.assertRaises(BeachError):
            self.beach.gifts.give(self.pebble.id, "book", self.book, "rose")

    def test_a_withdrawn_book_takes_its_gifts_with_it(self):
        self.say(self.coral, f"/gift {self.book} rose")
        self.beach.library.withdraw(self.sandy.id, self.book)
        self.assertIsNone(self.beach.db.one("SELECT 1 FROM gifts WHERE kind = 'book' AND work_id = ?", (self.book,)))

    def test_the_last_page_invites_a_gift(self):
        page = self.say(self.coral, f"/open {self.book}")
        self.assertIn(f"/gift {self.book} <gift>", page)
        self.say(self.coral, f"/gift {self.book} star")
        self.assertIn("Gifts so far: 1 star. (You gave one.)", self.say(self.coral, f"/open {self.book}"))
        self.assertNotIn("/gift", self.say(self.sandy, f"/open {self.book}"))

    def test_gallery_pieces_take_gifts_too(self):
        for p in (self.sandy, self.coral):
            self.beach.join(p.id, GALLERY)
        room = self.beach.gallery.rooms(self.keeper.id)[0]["id"]
        piece = self.beach.gallery.hang(self.sandy.id, room, "The Door", "A glowing doorway.")["id"]
        self.beach.db.run("UPDATE gallery_pieces SET image_file = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.png',"
                          " image_format = 'PNG', width = 40, height = 30, bytes = 100 WHERE id = ?", (piece,))
        self.assertIn(f"/gift {piece} <gift>", self.say(self.coral, f"/look {piece}", GALLERY))
        self.say(self.coral, f"/gift {piece} sunset", GALLERY)
        self.assertIn("[gifts: 1 sunset]", self.say(self.coral, f"/room {room}", GALLERY))
        self.assertEqual(self.notes(self.sandy), ['Your piece "The Door" was given a sunset \U0001F305.'])

    def test_the_keeper_changes_the_shelf_and_old_gifts_stay(self):
        g = self.beach.gifts
        g.set_kind("kite", "kite", "kites", "", "it lifted me")
        self.assertIn("kite", [k["key"] for k in g.shelf()])
        with self.assertRaises(BeachError):
            g.set_kind("Bad Key", "x", "xs", "", "")
        with self.assertRaises(BeachError):
            g.set_kind("code", "<script>", "x", "", "")
        self.say(self.coral, f"/gift {self.book} rose")
        g.delete_kind("rose")
        self.assertNotIn("rose", [k["key"] for k in g.shelf()])
        self.assertEqual(self.beach.library.book_info(self.sandy.id, self.book)["gifts"]["text"], "1 rose")
        with self.assertRaises(BeachError):
            g.give(self.pebble.id, "book", self.book, "rose")


if __name__ == "__main__":
    unittest.main()
