"""Unit tests for ASL + ISL sentence construction, gloss mapping & 250-vocab audit."""

from __future__ import annotations

import json
import pathlib
import sys
import unittest

_BACKEND_DIR = pathlib.Path(__file__).resolve().parent
if str(_BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(_BACKEND_DIR))

from sentence_builder import build_sentence, load_gloss_map  # noqa: E402
from sign_config import ASL_DAILY_WORDS_PATH, ASL_ONNX_LABELS_PATH  # noqa: E402


class SentenceBuilderTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.vocab_250 = set(
            json.loads(ASL_ONNX_LABELS_PATH.read_text(encoding="utf-8")).keys()
        )
        cls.daily_use = set(
            json.loads(ASL_DAILY_WORDS_PATH.read_text(encoding="utf-8")).get("daily_use", [])
        )

    def build_asl_checked(self, tokens: list[str]) -> str:
        missing = [t for t in tokens if t not in self.vocab_250]
        self.assertEqual(
            missing,
            [],
            f"Gloss(es) missing from sign_to_prediction_index_map.json: {missing}",
        )
        return build_sentence(tokens, mode="asl_onnx")

    def test_gloss_map_loads_expected_aliases(self) -> None:
        gmap = load_gloss_map()
        self.assertEqual(gmap["minemy"], "my")
        self.assertEqual(gmap["yourself"], "you")
        self.assertEqual(gmap["weus"], "we")
        self.assertEqual(gmap["hesheit"], "he/she")
        self.assertEqual(gmap["callonphone"], "phone")
        self.assertEqual(gmap["haveto"], "have to")

    def test_asl_required_examples(self) -> None:
        self.assertEqual(self.build_asl_checked(["minemy", "hungry"]), "I am hungry.")
        self.assertEqual(self.build_asl_checked(["mom", "go", "store"]), "Mom is going to the store.")
        self.assertEqual(self.build_asl_checked(["water", "please"]), "Water, please.")
        self.assertEqual(
            self.build_asl_checked(["tomorrow", "hesheit", "go", "store"]),
            "Tomorrow he/she will go to the store.",
        )

    def test_asl_questions_and_subject_default(self) -> None:
        self.assertEqual(self.build_asl_checked(["where", "mom"]), "Where is mom?")
        self.assertEqual(self.build_asl_checked(["where", "store"]), "Where is the store?")
        self.assertEqual(self.build_asl_checked(["why", "yourself", "sad"]), "Why are you sad?")
        self.assertEqual(self.build_asl_checked(["who", "callonphone"]), "Who calls?")
        self.assertEqual(self.build_asl_checked(["hungry"]), "I am hungry.")
        self.assertEqual(self.build_asl_checked(["minemy", "car"]), "My car.")
        self.assertEqual(
            self.build_asl_checked(["minemy", "thirsty", "water", "please"]),
            "I am thirsty. Water, please.",
        )
        self.assertEqual(
            self.build_asl_checked(["please", "callonphone", "mom"]),
            "Please call mom.",
        )
        self.assertEqual(self.build_asl_checked(["callonphone", "mom"]), "Call mom.")
        self.assertEqual(self.build_asl_checked(["mom", "read", "book"]), "Mom is reading a book.")

    def test_focused_demo_sentences(self) -> None:
        self.assertEqual(self.build_asl_checked(["hello"]), "Hello.")
        self.assertEqual(self.build_asl_checked(["sick"]), "I am sick.")
        self.assertEqual(self.build_asl_checked(["please", "callonphone"]), "Please call.")
        self.assertEqual(self.build_asl_checked(["where", "go"]), "Where are you going?")
        self.assertEqual(self.build_asl_checked(["finish"]), "I am finished.")
        self.assertEqual(self.build_asl_checked(["thankyou"]), "Thank you.")
        self.assertEqual(self.build_asl_checked(["finish", "book"]), "I finished a book.")
        self.assertEqual(self.build_asl_checked(["hello", "thankyou"]), "Hello, thank you.")

        # 6 useful presentation sentences using ONLY the 12 demo words
        self.assertEqual(self.build_asl_checked(["hello", "thankyou"]), "Hello, thank you.")
        self.assertEqual(self.build_asl_checked(["please", "water"]), "Water, please.")
        self.assertEqual(self.build_asl_checked(["mom", "sick"]), "Mom is sick.")
        self.assertEqual(self.build_asl_checked(["please", "callonphone", "mom"]), "Please call mom.")
        self.assertEqual(self.build_asl_checked(["where", "go"]), "Where are you going?")
        self.assertEqual(self.build_asl_checked(["mom", "go", "home"]), "Mom is going home.")
        self.assertEqual(self.build_asl_checked(["finish", "book"]), "I finished a book.")

    def test_demo_lists_and_audit(self) -> None:
        demo_lists = [
            ["hello"],
            ["hello", "fine", "thankyou"],
            ["minemy", "hungry"],
            ["minemy", "thirsty", "water", "please"],
            ["mom", "go", "store"],
            ["dad", "go", "home"],
            ["weus", "go", "store", "tomorrow"],
            ["yesterday", "minemy", "sick"],
            ["minemy", "brother", "happy"],
            ["where", "store"],
            ["where", "mom"],
            ["mom", "read", "book"],
            ["callonphone", "mom"],
            ["minemy", "finish", "read", "book"],
            ["bye"],
        ]

        print("\n=== DEMO SENTENCES (Requirement 2) ===")
        for seq in demo_lists:
            print(f"  {seq} -> {build_sentence(seq, mode='asl_onnx')}")

        used_glosses = list(dict.fromkeys(tok for seq in demo_lists for tok in seq))
        missing_250 = [g for g in used_glosses if g not in self.vocab_250]
        suggestion_only = [
            g for g in used_glosses if g in self.vocab_250 and g not in self.daily_use
        ]
        print("\n=== DEMO GLOSS AUDIT (Requirement 3) ===")
        print(f"  Total unique glosses checked : {len(used_glosses)}")
        print(f"  Missing from 250 map         : {missing_250}")
        print(f"  Suggestion-only (not daily)  : {suggestion_only}")

        self.assertEqual(
            missing_250,
            [],
            f"Demo gloss(es) missing from sign_to_prediction_index_map.json: {missing_250}",
        )
        self.assertEqual(
            suggestion_only,
            [],
            f"Demo gloss(es) not in daily_use_words.json: {suggestion_only}",
        )

    def test_isl_mode_preserved(self) -> None:
        self.assertEqual(build_sentence(["today", "mother", "sick"], mode="isl"), "Today mother is sick.")
        self.assertEqual(build_sentence(["hello", "howareyou"], mode="isl"), "Hello, how are you?")


if __name__ == "__main__":
    unittest.main()
