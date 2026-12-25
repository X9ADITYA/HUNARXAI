import livetest

TEST = livetest.generate("seed-1")
PRIVATE = TEST["private"]
NEW = PRIVATE["rename"]["to"]
RENAMED = livetest.CODE.replace("orders, city", "orders, " + NEW).replace("== city", "== " + NEW)


def check(step, **answer):
    return livetest.check(PRIVATE, step, answer)


def test_answers_are_not_in_what_the_browser_gets():
    assert "targets" not in str(TEST["public"])


def test_pointing():
    assert check("point-param", target="1:16")
    assert check("point-param", target="1:24")
    assert not check("point-param", target="1:4")  # the function name
    assert check("point-total", target="5:12")
    assert not check("point-total", target="2:4")


def test_rename_keeps_the_city_key_and_must_cover_every_use():
    assert check("rename", code=RENAMED)
    assert not check("rename", code=livetest.CODE)
    assert not check("rename", code=livetest.CODE.replace("orders, city", "orders, " + NEW))


def test_remove_arguments():
    assert check("remove-args", code=RENAMED.replace("orders, " + NEW, ""))
    assert not check("remove-args", code=RENAMED)
    assert not check("remove-args", code="nothing here")
