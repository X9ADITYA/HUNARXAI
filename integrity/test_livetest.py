import livetest

TEST = livetest.generate("seed-1")
PRIVATE = TEST["private"]
NEW = PRIVATE["rename"]["to"]
RENAMED = livetest.PYTHON_1.replace("orders, city", "orders, " + NEW).replace("== city", "== " + NEW)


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
    assert not check("rename", code=livetest.PYTHON_1)
    assert not check("rename", code=livetest.PYTHON_1.replace("orders, city", "orders, " + NEW))


def test_remove_arguments():
    assert check("remove-args", code=RENAMED.replace("orders, " + NEW, ""))
    assert not check("remove-args", code=RENAMED)
    assert not check("remove-args", code="nothing here")


def passes(test_id, step, **answer):
    return livetest.check(livetest.generate("seed-1", test_id)["private"], step, answer)


def test_python_level_2():
    private = livetest.generate("seed-1", "python-2")["private"]
    value = private["default"]["value"]
    code = livetest.PYTHON_2
    assert passes("python-2", "default", code=code.replace("limit)", f"limit={value})"))
    assert not passes("python-2", "default", code=code)
    assert passes("python-2", "count", code=code.replace("sorted(passed)", "len(passed)"))
    assert not passes("python-2", "count", code=code)


def test_sql_is_checked_by_its_result():
    private = livetest.generate("seed-1", "sql-1")["private"]
    wanted = private["filter"]["queries"][0]
    assert passes("sql-1", "filter", code=wanted.lower() + ";")
    assert not passes("sql-1", "filter", code=livetest.SQL_1)
    assert passes("sql-1", "descending", code=wanted + " desc")
    assert passes("sql-2", "count", code="select city, count(amount) as n from sales group by 1")
    assert passes("sql-2", "having", code="SELECT city, COUNT(*) FROM sales GROUP BY city HAVING COUNT(*) >= 2")
    assert not passes("sql-2", "having", code=livetest.SQL_2)


def test_sql_cannot_change_or_read_anything_else():
    for code in ("DROP TABLE sales", "ATTACH 'x.db' AS x", "PRAGMA table_info(sales)", "SELECT 1; SELECT 2",
                 "WITH RECURSIVE a(n) AS (SELECT 1 UNION ALL SELECT n FROM a) SELECT count(*) FROM a"):
        assert not passes("sql-1", "filter", code=code)


def test_every_test_has_four_actions():
    for item in livetest.catalog():
        assert len(livetest.generate("x", item["id"])["public"]["steps"]) == 4


def test_other_correct_ways_to_count_are_accepted():
    code = livetest.PYTHON_2
    counter = code.replace("passed = []", "passed = 0").replace("passed.append(name)", "passed += 1").replace("sorted(passed)", "passed")
    assert passes("python-2", "count", code=counter)
    assert passes("python-2", "count", code=code.replace("return sorted(passed)", "count = len(passed)\n    return count"))
    assert passes("python-2", "count", code=code.replace("sorted(passed)", "sum(1 for s in marks.values() if s >= limit)"))
    for wrong in ("passed", "len(marks)", "limit"):
        assert not passes("python-2", "count", code=code.replace("sorted(passed)", wrong))


def test_sql_column_order_does_not_matter():
    query = "SELECT COUNT(*), city FROM sales GROUP BY city"
    assert passes("sql-2", "count", code=query)
    assert passes("sql-2", "having", code=query + " HAVING COUNT(*) > 1")
    assert not passes("sql-2", "having", code=query)
