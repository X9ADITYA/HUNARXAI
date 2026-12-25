import json

import runner
import tasks


def questions(level):
    return level["private"]["questions"].items()


def test_200_seeds_answers_traps_and_size():
    level2 = set()
    for index in range(200):
        for attempt in (1, 2):
            levels = tasks.generate("seed-%d" % index, attempt)
            assert [sum(q["points"] for q in x["public"]["questions"]) for x in levels] == [20, 35, 25]
            for level in levels:
                for item in level["public"]["dataset"]["tables"]:
                    assert len(item["rows"]) <= 12 and len(item["columns"]) <= 6, (index, attempt, level["number"], len(item["rows"]))
                text = json.dumps(level["public"], ensure_ascii=False)
                for secret in ("seed", "expected", "Hidden", "reference", "wrong"):
                    assert secret not in text
                for _, spec in questions(level):
                    assert len(spec["tests"]) == 5
                    for trap in spec["traps"]:
                        assert any(w != x["expected"] for w, x in zip(trap["wrong"][1:], spec["tests"][1:]))
            level2.add(json.dumps([x["expected"] for x in levels[1]["private"]["questions"]["q4"]["tests"]]))
    assert len(level2) == 400


def test_same_seed_same_test_and_new_story_on_attempt_2():
    assert tasks.generate("a", 1) == tasks.generate("a", 1)
    for index in range(30):
        first, second = tasks.generate("x%d" % index, 1), tasks.generate("y%d" % index, 2)
        assert first[1]["public"]["title"] != second[1]["public"]["title"]
        assert first[2]["public"]["title"] != second[2]["public"]["title"]


def test_reference_passes_and_fixed_answer_fails_in_the_runner():
    for index in range(4):
        for attempt in (1, 2):
            for level in tasks.generate("run-%d" % index, attempt):
                for qid, spec in questions(level):
                    assert all(runner.run_tests(spec, spec["reference"], "hidden")), (index, attempt, qid)
                    shown = spec["tests"][0]["expected"]
                    if spec["type"] == "python":
                        fixed = "def solve(data):\n    return %r" % shown
                        assert not all(runner.run_tests(spec, fixed, "hidden"))
