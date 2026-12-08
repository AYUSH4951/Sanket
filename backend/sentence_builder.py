"""Role-based offline ISL gloss-to-English sentence builder."""

from __future__ import annotations

import argparse

DISPLAY_MAP: dict[str, str] = {
    "i": "I",
    "howareyou": "how are you",
    "thankyou": "thank you",
    "goodmorning": "good morning",
    "goodafternoon": "good afternoon",
    "goodevening": "good evening",
    "goodnight": "good night",
    "biglarge": "big",
    "smalllittle": "small",
    "trainticket": "train ticket",
    "trainstation": "train station",
    "tshirt": "T-shirt",
}

GREETINGS: set[str] = {
    "hello", "goodmorning", "goodafternoon", "goodevening",
    "goodnight", "thankyou", "howareyou", "pleased",
}

PAST_TIME: set[str] = {"yesterday"}
FUTURE_TIME: set[str] = {"tomorrow"}
TIME_WORDS: set[str] = {
    "today", "tomorrow", "yesterday", "morning", "afternoon", "evening", "night",
    "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday",
    "week", "month", "year", "hour", "minute", "second", "time",
}

PRONOUNS: set[str] = {"i", "you", "we", "he", "she", "they"}
PLURAL_SUBJECTS: set[str] = {"you", "we", "they"}

PEOPLE_AND_JOBS: set[str] = {
    "adult", "baby", "boy", "brother", "child", "crowd", "daughter", "family",
    "father", "friend", "girl", "mother", "sister",
    "actor", "artist", "author", "doctor", "lawyer", "manager", "patient",
    "police", "priest", "reporter", "secretary", "soldier", "student",
    "teacher", "waiter",
}

PLACES: set[str] = {
    "bank", "hospital", "house", "market", "office", "restaurant",
    "school", "trainstation", "bathroom", "bedroom", "kitchen",
}

COLOURS: set[str] = {
    "black", "blue", "brown", "colour", "green", "grey",
    "orange", "pink", "red", "white", "yellow",
}

ADJECTIVES: set[str] = {
    "alive", "alright", "bad", "beautiful", "biglarge", "blind", "cheap", "clean", "cold",
    "cool", "curved", "dead", "deaf", "deep", "dirty", "dry", "expensive",
    "famous", "fast", "female", "flat", "good", "happy", "hard", "healthy",
    "heavy", "high", "hot", "light", "long", "loose", "loud", "low", "male",
    "mean", "narrow", "new", "nice", "old", "poor", "quiet", "rich", "sad",
    "shallow", "short", "sick", "slow", "smalllittle", "soft", "strong",
    "tall", "thick", "thin", "tight", "ugly", "warm", "weak", "wet", "wide",
    "young",
} | COLOURS

NEED_OBJECTS: set[str] = {"medicine", "money", "trainticket", "job", "doctor", "police"}
UNCOUNTABLE_OR_PLURAL_NOUNS: set[str] = {
    "medicine", "money", "clothing", "shoes", "transportation", "fish",
}
NO_ARTICLE_PLACES: set[str] = {"school", "house"}
FAMILY_BARE_NAMES: set[str] = {"mother", "father", "brother", "sister", "family"}


def _fmt(word: str) -> str:
    return DISPLAY_MAP.get(word, word)


def _article(phrase: str) -> str:
    return "an" if phrase[:1].lower() in {"a", "e", "i", "o", "u"} else "a"


def _format_place(place: str, adj: str | None = None) -> str:
    label = _fmt(place)
    if adj:
        return f"the {_fmt(adj)} {label}"
    if place in NO_ARTICLE_PLACES:
        return "home" if place == "house" else label
    return f"the {label}"


def _format_object(obj: str, adj: str | None = None) -> str:
    label = _fmt(obj)
    if adj:
        phrase = f"{_fmt(adj)} {label}"
        if obj in UNCOUNTABLE_OR_PLURAL_NOUNS:
            return phrase
        return f"{_article(phrase)} {phrase}"
    if obj in UNCOUNTABLE_OR_PLURAL_NOUNS:
        return label
    return f"{_article(label)} {label}"


def _format_subject(subj: str, adj: str | None = None) -> str:
    label = _fmt(subj)
    if subj in PRONOUNS:
        return label
    if adj:
        return f"the {_fmt(adj)} {label}"
    if subj in FAMILY_BARE_NAMES:
        return label
    return f"the {label}"


def _be_verb(subj: str | None, tense: str) -> str:
    if tense == "past":
        return "were" if subj in PLURAL_SUBJECTS else "was"
    if tense == "future":
        return "will be"
    if subj == "i":
        return "am"
    if subj in PLURAL_SUBJECTS:
        return "are"
    return "is"


def _collapse_repeats(words: list[str]) -> list[str]:
    cleaned: list[str] = []
    for w in words:
        w_norm = w.strip().lower()
        if w_norm and (not cleaned or cleaned[-1] != w_norm):
            cleaned.append(w_norm)
    return cleaned


def _format_time_phrase(time_tokens: list[str]) -> str:
    if not time_tokens:
        return ""
    parts = [_fmt(t) for t in time_tokens]
    if len(parts) == 2 and parts[0] in {"yesterday", "today", "tomorrow"}:
        return f"{parts[0]} {parts[1]}"
    return " ".join(parts)


def build_sentence(words: list[str]) -> str:
    """Convert a sequence of ISL word labels into a grammatical English sentence."""
    tokens = _collapse_repeats(words)
    if not tokens:
        return ""

    greetings: list[str] = []
    time_tokens: list[str] = []
    core: list[str] = []

    for tok in tokens:
        if tok in GREETINGS:
            greetings.append(tok)
        elif tok in TIME_WORDS:
            time_tokens.append(tok)
        else:
            core.append(tok)

    # Determine tense from time tokens
    tense = "present"
    if any(t in PAST_TIME for t in time_tokens):
        tense = "past"
    elif any(t in FUTURE_TIME for t in time_tokens):
        tense = "future"

    # Build core clause from roles while preserving natural left-to-right modifiers
    subject: str | None = None
    subject_adj: str | None = None
    place: str | None = None
    place_adj: str | None = None
    pred_adjs: list[str] = []
    objects: list[tuple[str, str | None]] = []
    pending_adjs: list[str] = []

    for i, tok in enumerate(core):
        if tok in ADJECTIVES:
            # Attach to following noun if one exists immediately after, else treat as predicate
            if i + 1 < len(core) and core[i + 1] not in ADJECTIVES:
                pending_adjs.append(tok)
            else:
                pred_adjs.append(tok)
            continue

        mod = " ".join(_fmt(a) for a in pending_adjs) if pending_adjs else None
        pending_adjs.clear()

        if tok in PRONOUNS and subject is None:
            subject = tok
        elif tok in PEOPLE_AND_JOBS and subject is None and tok not in {"doctor", "police"}:
            subject = tok
            subject_adj = mod
        elif tok in PEOPLE_AND_JOBS and subject is None:
            # e.g. "doctor hospital" -> subject is doctor; "i doctor" -> doctor handled as need/person
            subject = tok
            subject_adj = mod
        elif tok in PLACES and place is None:
            place = tok
            place_adj = mod
        else:
            objects.append((tok, mod))

    # Any trailing unconsumed modifiers become predicate adjectives
    pred_adjs.extend(pending_adjs)

    # Assemble core English clause
    clause_parts: list[str] = []
    time_str = _format_time_phrase(time_tokens)
    if time_str:
        clause_parts.append(time_str)

    if subject is not None:
        subj_phrase = _format_subject(subject, subject_adj)
        be = _be_verb(subject, tense)

        if pred_adjs and not place and not objects:
            adj_text = " and ".join(_fmt(a) for a in pred_adjs)
            clause_parts.append(f"{subj_phrase} {be} {adj_text}")
        elif place and not objects and not pred_adjs:
            p_phrase = _format_place(place, place_adj)
            if tense == "future":
                clause_parts.append(f"{subj_phrase} will go to {p_phrase}")
            elif tense == "past":
                prep = "" if p_phrase == "home" else "at "
                clause_parts.append(f"{subj_phrase} {be} {prep}{p_phrase}".strip())
            else:
                prep = "" if p_phrase == "home" else "at "
                clause_parts.append(f"{subj_phrase} {be} {prep}{p_phrase}".strip())
        elif objects and not place and not pred_adjs:
            obj_phrases = [_format_object(o, a) for o, a in objects]
            verb = "need" if any(o in NEED_OBJECTS for o, _ in objects) else "have"
            if tense == "past":
                verb = "needed" if verb == "need" else "had"
            elif tense == "future":
                verb = f"will {verb}"
            elif subject not in PRONOUNS or subject in {"he", "she"}:
                verb = f"{verb}s"
            clause_parts.append(f"{subj_phrase} {verb} {' and '.join(obj_phrases)}")
        elif place and objects:
            p_phrase = _format_place(place, place_adj)
            obj_phrases = [_format_object(o, a) for o, a in objects]
            loc_part = f"{subj_phrase} {be} at {p_phrase}" if p_phrase != "home" else f"{subj_phrase} {be} home"
            need_verb = "need" if any(o in NEED_OBJECTS for o, _ in objects) else "have"
            if subject not in PRONOUNS or subject in {"he", "she"}:
                need_verb = f"{need_verb}s"
            clause_parts.append(f"{loc_part} and {need_verb} {' and '.join(obj_phrases)}")
        elif pred_adjs and (place or objects):
            adj_text = " and ".join(_fmt(a) for a in pred_adjs)
            extras: list[str] = []
            if place:
                p_phrase = _format_place(place, place_adj)
                extras.append("home" if p_phrase == "home" else f"at {p_phrase}")
            if objects:
                obj_phrases = [_format_object(o, a) for o, a in objects]
                extras.append(f"need {' and '.join(obj_phrases)}")
            clause_parts.append(f"{subj_phrase} {be} {adj_text} and {' and '.join(extras)}")
        else:
            clause_parts.append(subj_phrase)
    elif core:
        # No explicit subject: format remaining phrases cleanly
        pieces: list[str] = []
        if objects:
            pieces.extend(
                f"{_fmt(a)} {_fmt(o)}" if a else _fmt(o) for o, a in objects
            )
        if pred_adjs:
            pieces.extend(_fmt(a) for a in pred_adjs)
        if place:
            pieces.append(_format_place(place, place_adj))
        clause_parts.append(" ".join(pieces))

    core_sentence = " ".join(clause_parts).strip()

    # Combine greetings + core sentence cleanly
    greeting_texts = [_fmt(g) for g in greetings]
    if greeting_texts and core_sentence:
        greet_block = ", ".join(greeting_texts)
        full = f"{greet_block}, {core_sentence}"
    elif greeting_texts:
        full = ", ".join(greeting_texts)
    else:
        full = core_sentence

    if not full:
        return ""

    full = full[0].upper() + full[1:]
    end_punct = "?" if "how are you" in full.lower() else "."
    return full if full.endswith((".", "?", "!")) else f"{full}{end_punct}"


def main() -> int:
    parser = argparse.ArgumentParser(description="Convert ISL word tokens to an English sentence.")
    parser.add_argument("words", nargs="*", help="Sequence of ISL word labels")
    args = parser.parse_args()

    if args.words:
        print(build_sentence(args.words))
        return 0

    samples = [
        ["hello", "howareyou"],
        ["i", "sick"],
        ["today", "mother", "sick"],
        ["yesterday", "we", "happy"],
        ["i", "hospital", "medicine"],
        ["tomorrow", "brother", "school"],
        ["i", "new", "telephone"],
        ["goodmorning", "teacher", "alright"],
        ["red", "car"],
    ]
    for s in samples:
        print(f"{s} -> {build_sentence(s)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
