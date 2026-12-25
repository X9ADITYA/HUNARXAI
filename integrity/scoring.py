"""Score, feedback and evidence-based flags.

Hidden tests alone decide the score. The AI only rates viva explanations, after
the score is fixed.
"""
import re
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime

import ai
import runner
import tasks
from tasks import t

# ---- flag limits -----------------------------------------------------------
GOOD_WORK = 0.8             # share of points that counts as strong work
WEAK_ANSWERS = 2            # weak explanations needed for the strong flag
LARGE_INSERT = 0.6          # one burst adding more than this share of an answer
AWAY_SECONDS = 20           # away longer than this, then...
BURST_AFTER_AWAY = 30       # ...a large edit within this many seconds
TOO_FAST_SECONDS = {1: 60, 2: 90, 3: 90}  # reading the task alone takes this long
REPLY_BUDGET = 9.0          # the backend stops waiting at 10 seconds

SKILLS = {1: "SQL basics", 2: "SQL on messy data", 3: "Python cleaning"}
NO_ANSWER = {"", "idk", "dont know", "don't know", "i don't know", "i dont know", "pata nahi", "पता नहीं", "no idea"}

FEEDBACK = {
    "duplicates": t("You counted a repeated row twice. Practise removing duplicates.", "आपने दोहराई गई पंक्ति दो बार गिनी। duplicate हटाने का अभ्यास करें।"),
    "excluded": t("You counted rows that the rule excludes. Practise filtering by status.", "आपने वे पंक्तियाँ गिनीं जिन्हें नियम हटाता है। status से filter करने का अभ्यास करें।"),
    "unit": t("You added values in different units. Convert them first.", "आपने अलग-अलग इकाई के मान जोड़ दिए। पहले उन्हें बदलें।"),
    "impossible": t("An impossible value got into your result. Check value ranges.", "एक असंभव मान आपके परिणाम में आ गया। मानों की सीमा जाँचें।"),
    "spelling": t("One name was split by spaces or capitals. Practise cleaning text.", "एक नाम space या capital के कारण अलग गिना गया। text साफ करने का अभ्यास करें।"),
    "dates": t("Some dates were in another format. Practise converting dates.", "कुछ तारीखें दूसरे format में थीं। तारीख बदलने का अभ्यास करें।"),
    "missing": t("Empty values were counted. Practise handling missing data.", "खाली मान गिन लिए गए। missing data संभालने का अभ्यास करें।"),
    "text": t("Amounts written as text were missed. Practise converting text to numbers.", "text में लिखी राशियाँ छूट गईं। text को संख्या में बदलने का अभ्यास करें।"),
}


def _points(spec, code):
    passed, values = runner.run_hidden(spec, code)
    return round(spec["points"] * sum(passed) / len(passed)), passed, values


def _feedback(spec, code, passed, values):
    if all(passed):
        return t("All checks passed.", "सभी जाँच सही रहीं।")
    if not code.strip():
        return t("No answer was submitted. Practise this task again.", "कोई उत्तर जमा नहीं हुआ। इस कार्य का फिर अभ्यास करें।")
    tests = [x for x in spec["tests"] if not x["sample"]]
    for trap in spec.get("traps", []):
        wrong = trap["wrong"][1:]  # index 0 is the sample test
        failed = [i for i, ok in enumerate(passed) if not ok]
        if all(values[i] is not None and runner.matches(values[i], wrong[i], spec["type"], False) for i in failed) and len(tests) == len(wrong):
            return FEEDBACK[trap["code"]]
    if all(v is None for v in values):
        return t("Your code did not run to the end. Practise reading error messages.", "आपका code पूरा नहीं चला। error संदेश पढ़ने का अभ्यास करें।")
    return t("Your result differs on other data. Re-read each rule and test it.", "दूसरे data पर आपका परिणाम अलग है। हर नियम फिर पढ़ें और जाँचें।")


def _when(value):
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00"))
    except (AttributeError, ValueError):
        return None


def _foreign_values(levels, answers):
    """Quoted names or places that exist nowhere in this student's data."""
    pools = set(tasks.CITIES + tasks.NAMES + tasks.COURSES)
    out = []
    for level in levels:
        own = set()
        for spec in level["private"]["questions"].values():
            for test in spec["tests"]:
                for item in test["data"]["tables"]:
                    own.update(str(v).strip().title() for row in item["rows"] for v in row)
        for question in level["public"]["questions"]:
            code = answers.get(question["id"], "")
            for literal in re.findall(r"""['"]([^'"\n]{2,30})['"]""", code):
                name = literal.strip().title()
                if name in pools and name not in own and name not in question["prompt"]["en"]:
                    out.append((level["number"], name))
    return out


def _flag(code, severity, en, hi, level=None, at=None):
    return {"code": code, "severity": severity, "reason": t(en, hi), "evidence": {"level": level, "at": at}}


def make_flags(levels, answers, events, timings, shares, change_passed, weak_count):
    flags = []
    strong_levels = [n for n in (2, 3) if shares.get(n, 0) >= GOOD_WORK]
    if strong_levels and not change_passed and weak_count >= WEAK_ANSWERS:
        n = strong_levels[-1]
        flags.append(_flag(
            "GOOD_WORK_WEAK_EXPLANATION", "strong",
            "Level %d scored %d%%, but the changed task failed and %d explanations were weak." % (n, round(shares[n] * 100), weak_count),
            "स्तर %d में %d%% अंक मिले, पर बदला हुआ कार्य असफल रहा और %d उत्तर कमज़ोर थे।" % (n, round(shares[n] * 100), weak_count), n))

    of_type = {}
    for event in events:
        of_type.setdefault(event.get("type"), []).append(event)

    by_level = {level["number"]: [answers.get(q["id"], "") for q in level["public"]["questions"]] for level in levels}
    for burst in of_type.get("edit_burst", []):
        longest = max((len(a) for a in by_level.get(burst.get("level"), [])), default=0)
        added = burst.get("details", {}).get("added", 0)
        if longest and added > LARGE_INSERT * longest:
            percent = min(100, round(100 * added / longest))
            flags.append(_flag(
                "LARGE_INSERT", "strong",
                "%d characters appeared at once, about %d%% of the final answer." % (added, percent),
                "%d अक्षर एक साथ आए, अंतिम उत्तर का लगभग %d%%।" % (added, percent), burst.get("level"), burst.get("at")))
            break

    foreign = _foreign_values(levels, answers)
    if foreign:
        number, name = foreign[0]
        flags.append(_flag(
            "ANSWER_FROM_OTHER_SEED", "strong",
            "The level %d answer names “%s”, which is not in this student's data." % (number, name),
            "स्तर %d के उत्तर में “%s” है, जो इस विद्यार्थी के data में नहीं है।" % (number, name), number))

    for away in of_type.get("tab_hidden", []):
        seconds, back = away.get("details", {}).get("seconds", 0), _when(away.get("at"))
        if seconds <= AWAY_SECONDS or back is None:
            continue
        for burst in of_type.get("edit_burst", []):
            then = _when(burst.get("at"))
            if then and 0 <= (then - back).total_seconds() <= BURST_AFTER_AWAY:
                flags.append(_flag(
                    "AWAY_THEN_SOLVED", "medium",
                    "Away for %d seconds, then a large edit %d seconds later." % (seconds, (then - back).total_seconds()),
                    "%d सेकंड दूर रहे, फिर %d सेकंड बाद बड़ा बदलाव हुआ।" % (seconds, (then - back).total_seconds()),
                    away.get("level"), away.get("at")))
                break
        if flags and flags[-1]["code"] == "AWAY_THEN_SOLVED":
            break

    for timing in timings:
        start, end = _when(timing.get("startedAt")), _when(timing.get("submittedAt"))
        number = timing.get("level")
        if start and end and shares.get(number, 0) >= GOOD_WORK and (end - start).total_seconds() < TOO_FAST_SECONDS[number]:
            seconds = (end - start).total_seconds()
            flags.append(_flag(
                "TOO_FAST", "medium",
                "Level %d was finished in %d seconds with a high score." % (number, seconds),
                "स्तर %d उच्च अंकों के साथ %d सेकंड में पूरा हुआ।" % (number, seconds), number, timing.get("submittedAt")))
            break

    faces = of_type.get("multiple_faces", [])
    if len(faces) >= 2:
        flags.append(_flag("MULTIPLE_FACES", "medium", "More than one face was seen %d times." % len(faces),
                           "%d बार एक से अधिक चेहरे दिखे।" % len(faces), faces[0].get("level"), faces[0].get("at")))

    short = [e for e in of_type.get("tab_hidden", []) if e.get("details", {}).get("seconds", 0) <= AWAY_SECONDS]
    weak = [
        ("CAMERA_OFF", of_type.get("camera_off", []), "The camera was off %d time(s).", "camera %d बार बंद रहा।"),
        ("NO_FACE", of_type.get("no_face", []), "No face was seen %d time(s).", "%d बार कोई चेहरा नहीं दिखा।"),
        ("SHORT_TAB_SWITCH", short, "The test tab was left briefly %d time(s).", "test tab %d बार थोड़ी देर के लिए छोड़ा गया।"),
        ("NETWORK_LOSS", of_type.get("offline", []), "The network dropped %d time(s).", "network %d बार टूटा।"),
    ]
    for code, found, en, hi in weak:
        if found:
            flags.append(_flag(code, "weak", en % len(found), hi % len(found), found[0].get("level"), found[0].get("at")))
    return flags


def needs_review(flags) -> bool:
    medium = {f["code"] for f in flags if f["severity"] == "medium"}
    return any(f["severity"] == "strong" for f in flags) or len(medium) >= 2


def rate_explanations(points, viva_answers, events, timings, timeout):
    """{questionId: strong | partial | weak | unknown}."""
    given = {a["questionId"]: a["text"].strip() for a in viva_answers}
    last_submit = max((w for w in (_when(x.get("submittedAt")) for x in timings) if w), default=None)
    lost_network = any(
        e.get("type") == "offline" and last_submit and (_when(e.get("at")) or last_submit) > last_submit for e in events
    )
    ratings, to_ask = {}, []
    for qid, point in points.items():
        text = given.get(qid, "")
        if text.lower().strip(" .!?") in NO_ANSWER:
            ratings[qid] = "unknown" if lost_network and not text else "weak"
        else:
            to_ask.append({"id": qid, "question": point["question"], "expected": point["expected"], "answer": text[:1000]})
    judged = ai.rate(to_ask, timeout)
    for item in to_ask:
        # With no AI we cannot judge, and "unknown" never counts against anyone.
        ratings[item["id"]] = judged.get(item["id"], "unknown")
    return ratings


def evaluate(levels, answers, viva, events, timings) -> dict:
    started = time.monotonic()
    private = viva.get("private") or {}
    jobs = []
    for level in levels:
        for qid, spec in level["private"]["questions"].items():
            jobs.append((level["number"], qid, spec, answers.get(qid, "")))
    change = private.get("change")
    if change:
        jobs.append((4, "change", change, viva.get("changeCode", "")))
    with ThreadPoolExecutor(max_workers=len(jobs)) as pool:
        results = list(pool.map(lambda job: _points(job[2], job[3]), jobs))

    scores, feedback, got, out_of, change_passed = [], [], {}, {}, False
    for (number, qid, spec, code), (score, passed, values) in zip(jobs, results):
        scores.append({"questionId": qid, "score": score, "max": spec["points"]})
        got[number] = got.get(number, 0) + score
        out_of[number] = out_of.get(number, 0) + spec["points"]
        if number == 4:
            change_passed = all(passed)
        else:
            feedback.append({"questionId": qid, "text": _feedback(spec, code, passed, values)})

    total = sum(got.values())
    breakdown = [{"skill": SKILLS[n], "score": got.get(n, 0), "max": out_of.get(n, 0)} for n in (1, 2, 3)]
    breakdown.append({"skill": "Live change", "score": got.get(4, 0), "max": 20})
    shares = {n: got[n] / out_of[n] for n in got}

    ratings = rate_explanations(private.get("points", {}), viva.get("answers", []), events, timings,
                                REPLY_BUDGET - (time.monotonic() - started))
    weak_count = sum(1 for r in ratings.values() if r == "weak")
    flags = make_flags(levels, answers, events, timings, shares, change_passed, weak_count)

    best = max(breakdown, key=lambda b: b["score"] / b["max"] if b["max"] else 0)
    reason = t(
        "Scored %d/100. Best: %s %d/%d. Live change %s." % (total, best["skill"], best["score"], best["max"], "passed" if change_passed else "not passed"),
        "%d/100 अंक। सबसे अच्छा: %s %d/%d। लाइव बदलाव %s।" % (total, best["skill"], best["score"], best["max"], "सफल" if change_passed else "सफल नहीं"),
    )
    return {"total": total, "breakdown": breakdown, "questionScores": scores, "changePassed": change_passed,
            "feedback": feedback, "reason": reason, "flags": flags, "needsReview": needs_review(flags)}
