"""Offline role-based ISL & ASL gloss-to-English sentence builders."""

from __future__ import annotations

import argparse
import json
import pathlib

from sign_config import GLOSS_MAP_PATH, MODE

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
    "TV": "TV",
}

GREETINGS: set[str] = {
    "hello", "goodmorning", "goodafternoon", "goodevening",
    "goodnight", "thankyou", "howareyou", "pleased", "bye",
}

PAST_TIME: set[str] = {"yesterday", "before"}
FUTURE_TIME: set[str] = {"tomorrow", "later"}
TIME_WORDS: set[str] = {
    "today", "tomorrow", "yesterday", "morning", "afternoon", "evening", "night",
    "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday",
    "week", "month", "year", "hour", "minute", "second", "time",
    "now", "later", "before", "after", "first",
}

PRONOUNS: set[str] = {"i", "you", "we", "he", "she", "they"}
PLURAL_SUBJECTS: set[str] = {"you", "we", "they"}

PEOPLE_AND_JOBS: set[str] = {
    "adult", "baby", "boy", "brother", "child", "crowd", "daughter", "family",
    "father", "friend", "girl", "mother", "sister",
    "actor", "artist", "author", "doctor", "lawyer", "manager", "patient",
    "police", "priest", "reporter", "secretary", "soldier", "student",
    "teacher", "waiter",
    "mom", "dad", "grandma", "grandpa", "man", "person", "fireman", "aunt", "uncle",
}

PLACES: set[str] = {
    "bank", "hospital", "house", "market", "office", "restaurant",
    "school", "trainstation", "bathroom", "bedroom", "kitchen",
    "home", "store", "room", "backyard", "farm", "pool", "closet", "outside",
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
    "awake", "better", "cute", "empty", "fine", "hungry", "mad", "noisy",
    "pretty", "sleepy", "sticky", "stuck", "thirsty", "yucky",
} | COLOURS

NEED_OBJECTS: set[str] = {"medicine", "money", "trainticket", "job", "doctor", "police"}
UNCOUNTABLE_OR_PLURAL_NOUNS: set[str] = {
    "medicine", "money", "clothing", "shoes", "transportation", "fish",
    "water", "milk", "food", "rain", "snow", "cereal", "chocolate", "icecream", "nuts", "frenchfries",
}
NO_ARTICLE_PLACES: set[str] = {"school", "house", "home", "outside"}
FAMILY_BARE_NAMES: set[str] = {"mother", "father", "brother", "sister", "family", "mom", "dad", "grandma", "grandpa"}

# --- ASL-specific helpers ---
ASL_VERBS: set[str] = {
    "go", "haveto", "have", "like", "hate", "see", "look", "hear", "listen",
    "read", "sleep", "drink", "talk", "say", "think", "wait", "finish",
    "find", "give", "make", "stay", "touch", "wake", "cry", "smile",
    "open", "close", "cut", "drop", "fall", "hide", "ride", "callonphone",
    "wash", "clean", "can", "will", "blow", "jump", "kiss", "pretend", "taste",
}
ASL_PROGRESSIVE: dict[str, str] = {
    "go": "going",
    "sleep": "sleeping",
    "drink": "drinking",
    "read": "reading",
    "talk": "talking",
    "wait": "waiting",
    "cry": "crying",
    "smile": "smiling",
    "listen": "listening",
    "look": "looking",
    "think": "thinking",
    "make": "making",
    "stay": "staying",
    "ride": "riding",
}
ASL_PAST_VERB: dict[str, str] = {
    "go": "went",
    "have": "had",
    "see": "saw",
    "say": "said",
    "make": "made",
    "sleep": "slept",
    "drink": "drank",
    "find": "found",
    "give": "gave",
    "think": "thought",
    "read": "read",
}
ASL_QUESTIONS: set[str] = {"who", "where", "why", "what"}
ASL_BARE_PLACES: set[str] = {"home", "outside"}


def load_gloss_map(path: pathlib.Path = GLOSS_MAP_PATH) -> dict[str, str]:
    """Load editable gloss_map.json mapping raw ASL dataset glosses to display tokens."""
    defaults = {
        "minemy": "my",
        "yourself": "you",
        "weus": "we",
        "hesheit": "he/she",
        "callonphone": "phone",
        "haveto": "have to",
    }
    if not path.exists():
        return defaults
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(raw, dict):
            return {str(k).strip().lower(): str(v).strip() for k, v in raw.items()}
    except Exception:
        pass
    return defaults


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
        w_norm = w.strip()
        w_key = w_norm.lower()
        if w_norm and (not cleaned or cleaned[-1].lower() != w_key):
            cleaned.append(w_norm)
    return cleaned


def _format_time_phrase(time_tokens: list[str]) -> str:
    if not time_tokens:
        return ""
    parts = [_fmt(t) for t in time_tokens]
    if len(parts) == 2 and parts[0] in {"yesterday", "today", "tomorrow"}:
        return f"{parts[0]} {parts[1]}"
    return " ".join(parts)


def _format_asl_subject(subj: str) -> str:
    if subj == "i":
        return "I"
    if subj == "hesheit":
        return "he/she"
    if subj in {"mom", "dad", "grandma", "grandpa"}:
        return subj
    if subj in {"you", "we", "they"}:
        return subj
    return subj


def _asl_be(subj: str, tense: str) -> str:
    if tense == "past":
        return "were" if subj in {"you", "we", "they"} else "was"
    if tense == "future":
        return "will be"
    if subj == "i":
        return "am"
    if subj in {"you", "we", "they"}:
        return "are"
    return "is"


def _asl_verb_phrase(subj: str, verb: str, tense: str, negated: bool, modal: str | None) -> str:
    plural_or_i = subj in {"i", "you", "we", "they"}
    base = "call" if verb == "callonphone" else ("have to" if verb == "haveto" else verb)

    if negated:
        if tense == "past":
            return f"did not {base}"
        if tense == "future":
            return f"will not {base}"
        aux = "do not" if plural_or_i else "does not"
        return f"{aux} {base}"

    if modal:
        return f"{modal} {base}"

    if tense == "future":
        return f"will {base}"

    if tense == "past":
        if verb == "haveto":
            return "had to"
        if verb == "callonphone":
            return "called on the phone"
        return ASL_PAST_VERB.get(verb, f"{base}ed" if not base.endswith("e") else f"{base}d")

    if verb in ASL_PROGRESSIVE:
        return f"{_asl_be(subj, 'present')} {ASL_PROGRESSIVE[verb]}"

    if verb == "callonphone":
        return "call" if plural_or_i else "calls"
    if verb == "haveto":
        return "have to" if plural_or_i else "has to"
    if not plural_or_i:
        return "has" if verb == "have" else (f"{base}es" if base.endswith(("s", "sh", "ch", "x", "o")) else f"{base}s")
    return base


def _build_asl_sentence(words: list[str], gloss_map: dict[str, str] | None = None) -> str:
    """Cleanup committed ASL glosses into English without inventing content words."""
    tokens_raw = _collapse_repeats(words)
    if not tokens_raw:
        return ""

    gmap = gloss_map if gloss_map is not None else load_gloss_map()

    # Apply gloss_map.json + contextual "minemy" rule ("I" before verb/adj, else "my")
    tokens_l = [t.lower() for t in tokens_raw]
    mapped: list[str] = []
    for idx, tok in enumerate(tokens_l):
        if tok == "minemy":
            nxt = tokens_l[idx + 1] if idx + 1 < len(tokens_l) else ""
            if nxt in ASL_VERBS or nxt in ADJECTIVES:
                mapped.append("i")
            else:
                mapped.append("my")
        elif tok == "yourself":
            mapped.append("you")
        elif tok == "weus":
            mapped.append("we")
        elif tok == "hesheit":
            mapped.append("hesheit")
        else:
            mapped.append(tok)

    # Extract greetings, polite please, questions, time, negation
    open_greetings: list[str] = []
    close_greetings: list[str] = []
    time_tokens: list[str] = []
    questions: list[str] = []
    has_please = False
    leading_please = False
    please_consumed = False
    negated = False
    has_will = False
    modal: str | None = None
    core: list[str] = []

    for idx, tok in enumerate(mapped):
        if tok in GREETINGS:
            text_g = "thank you" if tok == "thankyou" else tok
            if tok in {"thankyou", "bye"}:
                close_greetings.append(text_g)
            else:
                open_greetings.append(text_g)
        elif tok == "please":
            if not has_please and not core and not time_tokens and not questions:
                leading_please = True
            has_please = True
        elif tok in ASL_QUESTIONS:
            questions.append(tok)
        elif tok in TIME_WORDS:
            time_tokens.append(tok)
        elif tok == "not":
            negated = True
        elif tok == "will":
            has_will = True
        elif tok == "can" and modal is None:
            modal = "can"
        else:
            core.append(tok)

    tense = "present"
    if any(t in PAST_TIME for t in time_tokens):
        tense = "past"
    elif has_will or any(t in FUTURE_TIME for t in time_tokens):
        tense = "future"

    # Extract subject, possessive modifier, verb, adjectives, places, remaining nouns
    subject: str | None = None
    possessive: str | None = None
    verb: str | None = None
    second_verb: str | None = None
    adjs: list[str] = []
    place: str | None = None
    nouns: list[str] = []

    for tok in core:
        if tok == "my" and possessive is None:
            possessive = "my"
            continue
        if tok in {"i", "you", "we", "hesheit", "they"} and subject is None:
            subject = tok
            continue
        if tok in ASL_VERBS and verb is None:
            verb = tok
            continue
        if tok in ASL_VERBS and verb == "finish" and second_verb is None:
            second_verb = tok
            continue
        if tok in ADJECTIVES:
            adjs.append(tok)
            continue
        if tok in PEOPLE_AND_JOBS and subject is None and verb is None and tok != "doctor":
            subject = tok
            continue
        if tok in PLACES and place is None:
            place = tok
            continue
        nouns.append(tok)

    # Fallback: if there is a person left in nouns & no subject yet (e.g. "tomorrow hesheit doctor")
    has_only_noun_please = has_please and subject is None and verb is None and not adjs and not questions
    is_call_imperative = subject is None and not questions and verb == "callonphone" and (bool(nouns) or has_please)

    # Helper to format noun/place with optional mapped word + article
    def _noun_text(n: str, with_article: bool = True) -> str:
        disp = gmap.get(n, n)
        if disp == "TV":
            return "the TV" if with_article else "TV"
        if n in UNCOUNTABLE_OR_PLURAL_NOUNS or n in ASL_BARE_PLACES:
            return disp
        if n in PLACES:
            return f"the {disp}" if with_article else disp
        if with_article:
            return f"the {disp}" if n in {"doctor", "police", "teacher"} else f"{_article(disp)} {disp}"
        return disp

    clause = ""
    if questions and questions[0] == "who" and subject is None and verb is not None:
        clause = f"who {_asl_verb_phrase('hesheit', verb, tense, negated, modal)}"
        if place:
            clause += f" {'to ' if verb == 'go' and place not in ASL_BARE_PLACES else ''}{_noun_text(place)}"
        if nouns:
            clause += " " + " ".join(_noun_text(n) for n in nouns)
    elif is_call_imperative:
        target = " ".join(gmap.get(n, n) for n in nouns)
        call_phrase = f"call {target}" if target else "call"
        if has_please and leading_please:
            clause = f"please {call_phrase}"
            please_consumed = True
        else:
            clause = call_phrase
    elif subject is None and not has_only_noun_please and (verb is not None or adjs or place is not None or questions):
        if nouns and nouns[0] in PEOPLE_AND_JOBS and not (adjs or verb):
            subject = nouns.pop(0)
        elif questions and questions[0] == "where" and verb == "go":
            subject = "you"
        elif possessive != "my":
            subject = "i"

    if clause:
        pass
    elif questions:
        q_word = questions[0]
        if subject and verb:
            vp = _asl_verb_phrase(subject, verb, tense, negated, modal)
            subj_t = _format_asl_subject(subject)
            if vp.startswith(("am ", "is ", "are ", "was ", "were ", "will ", "can ", "do ", "does ", "did ")):
                head_aux, rest_v = vp.split(" ", 1)
                clause = f"{q_word} {head_aux} {subj_t} {rest_v}"
            else:
                aux = "did" if tense == "past" else ("do" if subject in {"i", "you", "we", "they"} else "does")
                clause = f"{q_word} {aux} {subj_t} {vp}"
            if place:
                clause += f" {'to ' if verb == 'go' and place not in ASL_BARE_PLACES else ''}{_noun_text(place)}"
        elif subject and adjs:
            clause = f"{q_word} {_asl_be(subject, tense)} {_format_asl_subject(subject)} {'not ' if negated else ''}{' and '.join(adjs)}"
        elif place:
            clause = f"{q_word} is {_noun_text(place)}"
        elif nouns:
            clause = f"{q_word} is {_noun_text(nouns[0])}"
        elif subject:
            clause = f"{q_word} is {_format_asl_subject(subject)}"
        else:
            clause = q_word
    elif subject is not None:
        subj_t = _format_asl_subject(subject)
        if possessive and subject in PEOPLE_AND_JOBS:
            subj_t = f"{possessive} {subj_t}"
        if verb is not None:
            if verb == "finish" and second_verb is not None:
                sec_ing = ASL_PROGRESSIVE.get(second_verb, f"{second_verb}ing")
                vp = f"finished {sec_ing}" if tense != "future" else f"will finish {sec_ing}"
            elif verb == "finish" and tense == "present" and not negated and not modal:
                if not nouns and not place and not adjs:
                    vp = f"{_asl_be(subject, 'present')} finished"
                else:
                    vp = "finished"
            else:
                vp = _asl_verb_phrase(subject, verb, tense, negated, modal)
            parts = [subj_t, vp]
            if place:
                if verb == "go" and place not in ASL_BARE_PLACES:
                    parts.append(f"to {_noun_text(place)}")
                else:
                    parts.append(_noun_text(place))
            if nouns:
                if verb == "go" and not place:
                    parts.append(f"to {_noun_text(nouns[0])}")
                    if len(nouns) > 1:
                        parts.append(" ".join(_noun_text(n) for n in nouns[1:]))
                elif verb == "callonphone":
                    parts.append(" ".join(gmap.get(n, n) for n in nouns))
                else:
                    parts.append(" and ".join(_noun_text(n) for n in nouns))
            if adjs:
                parts.append(" and ".join(adjs))
            clause = " ".join(parts)
        elif adjs:
            be = _asl_be(subject, tense)
            neg_t = "not " if negated else ""
            adj_t = " and ".join(adjs)
            clause = f"{subj_t} {be} {neg_t}{adj_t}"
            if place:
                clause += f" {place if place in ASL_BARE_PLACES else f'at {_noun_text(place)}'}"
            if nouns:
                if has_please:
                    req_text = " and ".join(gmap.get(n, n) for n in nouns)
                    req_cap = req_text[0].upper() + req_text[1:]
                    clause += f". {req_cap}, please"
                    please_consumed = True
                else:
                    clause += ", " + " and ".join(gmap.get(n, n) for n in nouns)
        elif place:
            be = _asl_be(subject, tense)
            neg_t = "not " if negated else ""
            prep = "" if place in ASL_BARE_PLACES else "at "
            clause = f"{subj_t} {be} {neg_t}{prep}{_noun_text(place)}"
            if nouns:
                clause += " " + " ".join(_noun_text(n) for n in nouns)
        elif nouns:
            # No verb was signed: use only function words (is/am/are/will be + with/at) — never invent "go"
            be = _asl_be(subject, tense)
            neg_t = "not " if negated else ""
            target = nouns[0]
            if target in {"doctor", "police", "teacher"}:
                clause = f"{subj_t} {be} {neg_t}with {_noun_text(target)}"
            else:
                clause = f"{subj_t} {be} {neg_t}{' and '.join(_noun_text(n) for n in nouns)}"
        else:
            clause = subj_t
    else:
        pieces: list[str] = []
        if possessive:
            pieces.append(possessive)
        pieces.extend(adjs)
        pieces.extend(gmap.get(n, n) for n in nouns)
        if place:
            pieces.append(gmap.get(place, place))
        clause = " ".join(pieces)

    time_str = _format_time_phrase(time_tokens)
    if time_str and clause:
        body = f"{time_str} {clause}"
    elif time_str:
        body = time_str
    else:
        body = clause

    if has_please and not please_consumed:
        body = f"{body}, please" if body else "please"

    parts_all = []
    if open_greetings:
        parts_all.append(", ".join(open_greetings))
    if body:
        parts_all.append(body)
    if close_greetings:
        parts_all.append(", ".join(close_greetings))
    full = ", ".join(parts_all)

    if not full:
        return ""

    full = full[0].upper() + full[1:]
    end_punct = "?" if questions else "."
    return full if full.endswith((".", "?", "!")) else f"{full}{end_punct}"


def _build_isl_sentence(words: list[str]) -> str:
    """Convert a sequence of ISL word labels into a grammatical English sentence."""
    tokens = _collapse_repeats([w.lower() for w in words])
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

    tense = "present"
    if any(t in PAST_TIME for t in time_tokens):
        tense = "past"
    elif any(t in FUTURE_TIME for t in time_tokens):
        tense = "future"

    subject: str | None = None
    subject_adj: str | None = None
    place: str | None = None
    place_adj: str | None = None
    pred_adjs: list[str] = []
    objects: list[tuple[str, str | None]] = []
    pending_adjs: list[str] = []

    for i, tok in enumerate(core):
        if tok in ADJECTIVES:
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
            subject = tok
            subject_adj = mod
        elif tok in PLACES and place is None:
            place = tok
            place_adj = mod
        else:
            objects.append((tok, mod))

    pred_adjs.extend(pending_adjs)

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
        pieces: list[str] = []
        if objects:
            pieces.extend(f"{_fmt(a)} {_fmt(o)}" if a else _fmt(o) for o, a in objects)
        if pred_adjs:
            pieces.extend(_fmt(a) for a in pred_adjs)
        if place:
            pieces.append(_format_place(place, place_adj))
        clause_parts.append(" ".join(pieces))

    core_sentence = " ".join(clause_parts).strip()

    greeting_texts = [_fmt(g) for g in greetings]
    if greeting_texts and core_sentence:
        full = f"{', '.join(greeting_texts)}, {core_sentence}"
    elif greeting_texts:
        full = ", ".join(greeting_texts)
    else:
        full = core_sentence

    if not full:
        return ""

    full = full[0].upper() + full[1:]
    end_punct = "?" if "how are you" in full.lower() else "."
    return full if full.endswith((".", "?", "!")) else f"{full}{end_punct}"


def build_sentence(words: list[str], mode: str | None = None) -> str:
    """Dispatch gloss-to-English cleanup according to active MODE ('asl_onnx' | 'isl')."""
    active_mode = mode if mode is not None else MODE
    if active_mode == "asl_onnx":
        return _build_asl_sentence(words)
    return _build_isl_sentence(words)


def main() -> int:
    parser = argparse.ArgumentParser(description="Convert sign gloss tokens to an English sentence.")
    parser.add_argument("words", nargs="*", help="Sequence of sign gloss labels")
    parser.add_argument("--mode", choices=("asl_onnx", "isl"), default=MODE)
    args = parser.parse_args()

    if args.words:
        print(build_sentence(args.words, mode=args.mode))
        return 0

    samples = [
        ["minemy", "hungry"],
        ["mom", "go", "store"],
        ["water", "please"],
        ["tomorrow", "hesheit", "doctor"],
        ["where", "mom"],
    ]
    for s in samples:
        print(f"{s} -> {build_sentence(s, mode=args.mode)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
