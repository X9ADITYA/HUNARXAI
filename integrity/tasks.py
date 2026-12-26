"""Builds a different Data Analyst test for every seed.

Questions and answers come only from the templates below, never from AI.
Expected answers are produced by OUR reference queries and functions, so they
are run directly in this process. Student code never is.
Hindi text here still needs review by a Hindi speaker.
"""
import inspect
import random
import sqlite3

HIDDEN_TESTS = 4
MINUTES = {1: 10, 2: 20, 3: 20}
CITIES = ["Pune", "Nashik", "Nagpur", "Indore", "Surat", "Jaipur", "Kochi", "Mysuru"]
NAMES = ["Asha", "Ravi", "Neha", "Imran", "Divya", "Manoj", "Farah", "Kiran", "Sunil", "Pooja"]
COURSES = ["Excel", "Tally", "Python", "Design", "English"]


def t(en, hi):
    return {"en": en, "hi": hi}


def table(name, columns, rows):
    return {"name": name, "columns": columns, "rows": rows}


def reorder(rng, data):
    """Shuffle column order, which changes what a copied SELECT * returns."""
    out = []
    for item in data["tables"]:
        order = list(range(len(item["columns"])))
        rng.shuffle(order)
        out.append(table(item["name"], [item["columns"][i] for i in order], [[row[i] for i in order] for row in item["rows"]]))
    return {"tables": out}


def run_sql(data, query):
    db = sqlite3.connect(":memory:")
    for item in data["tables"]:
        db.execute("CREATE TABLE %s (%s)" % (item["name"], ",".join(item["columns"])))
        db.executemany("INSERT INTO %s VALUES (%s)" % (item["name"], ",".join("?" * len(item["columns"]))), item["rows"])
    rows = [list(row) for row in db.execute(query)]
    db.close()
    return rows


# ---------------------------------------------------------------- level 1

def shop_data(rng, size, p):
    customers = [[i + 1, name, rng.choice(p["cities"])] for i, name in enumerate(rng.sample(NAMES, 5))]
    customers[0][2] = p["city"]
    orders = [[100 + i, rng.randint(1, 5), rng.randrange(100, 2000, 10), rng.choice(["paid", "paid", "cancelled"])] for i in range(size)]
    orders[0][1:] = [1, p["limit"] + 200, "paid"]
    return {"tables": [table("orders", ["order_id", "customer_id", "amount", "status"], orders),
                       table("customers", ["customer_id", "name", "city"], customers)]}


# id: (ordered, English, Hindi, reference SQL)
LEVEL1 = {
    "filter": (False, "Show order_id and amount of orders above {limit}.", "{limit} से अधिक राशि वाले ऑर्डर का order_id और amount दिखाएँ।",
               "SELECT order_id, amount FROM orders WHERE amount > {limit}"),
    "group": (False, "Show each status with its total amount.", "हर status के साथ उसकी कुल राशि दिखाएँ।",
              "SELECT status, SUM(amount) FROM orders GROUP BY status"),
    "sort": (True, "Show order_id and amount of the 3 largest paid orders, largest first. For equal amounts, smaller order_id first.",
             "3 सबसे बड़े paid ऑर्डर का order_id और amount दिखाएँ, सबसे बड़ा पहले। बराबर राशि हो तो छोटा order_id पहले।",
             "SELECT order_id, amount FROM orders WHERE status = 'paid' ORDER BY amount DESC, order_id LIMIT 3"),
    "count": (False, "How many orders are {status}? Show one number.", "कितने ऑर्डर {status} हैं? एक संख्या दिखाएँ।",
              "SELECT COUNT(*) FROM orders WHERE status = '{status}'"),
    "join": (False, "Show order_id and customer name for orders from {city}.", "{city} के ऑर्डर का order_id और ग्राहक का name दिखाएँ।",
             "SELECT o.order_id, c.name FROM orders o JOIN customers c ON c.customer_id = o.customer_id WHERE c.city = '{city}'"),
    "average": (False, "Show the average amount of paid orders.", "paid ऑर्डर की औसत राशि दिखाएँ।",
                "SELECT AVG(amount) FROM orders WHERE status = 'paid'"),
}


# ---------------------------------------------------------------- level 2

TITLE = "UPPER(SUBSTR(TRIM({c}),1,1)) || LOWER(SUBSTR(TRIM({c}),2))"

# Each story: one messy table, grouped into totals.
LEVEL2 = {
    "shop": {"table": "sales", "id": "order_id", "group": "city", "value": "amount", "bad": "cancelled", "good": "delivered",
             "pool": CITIES, "low": 100, "high": 900, "unit": ("rupee", "paise", 100),
             "title": t("Shop sales", "दुकान की बिक्री"),
             "ask": t("Show each city with its total sales in rupees.", "हर शहर के साथ उसकी कुल बिक्री रुपये में दिखाएँ।")},
    "fees": {"table": "payments", "id": "receipt_no", "group": "course", "value": "fee", "bad": "refunded", "good": "received",
             "pool": COURSES, "low": 500, "high": 4000, "unit": ("rupee", "paise", 100),
             "title": t("Course fees", "कोर्स की फ़ीस"),
             "ask": t("Show each course with its total fees in rupees.", "हर कोर्स के साथ उसकी कुल फ़ीस रुपये में दिखाएँ।")},
    "delivery": {"table": "trips", "id": "trip_id", "group": "zone", "value": "distance", "bad": "failed", "good": "done",
                 "pool": ["North", "South", "East", "West"], "low": 2, "high": 40, "unit": ("km", "m", 1000),
                 "title": t("Delivery trips", "डिलीवरी ट्रिप"),
                 "ask": t("Show each zone with its total distance in km.", "हर zone के साथ उसकी कुल दूरी km में दिखाएँ।")},
}
TRAPS2 = ["duplicates", "excluded", "unit", "impossible", "spelling"]


def rule2(trap, s):
    big = s["high"] * 100
    return {
        "duplicates": t("The same %s entered twice counts once." % s["id"], "एक ही %s दो बार लिखा हो तो एक बार गिनें।" % s["id"]),
        "excluded": t("Rows with status %s do not count." % s["bad"], "%s status वाली पंक्तियाँ न गिनें।" % s["bad"]),
        "unit": t("Some values are in %s. %d %s = 1 %s." % (s["unit"][1], s["unit"][2], s["unit"][1], s["unit"][0]),
                  "कुछ मान %s में हैं। %d %s = 1 %s।" % (s["unit"][1], s["unit"][2], s["unit"][1], s["unit"][0])),
        "impossible": t("A value of 0 or less, or above %d (in %s), is a typing mistake. Ignore it." % (big, s["unit"][0]),
                        "0 या उससे कम, या %d %s से अधिक मान टाइप की गलती है। उसे छोड़ दें।" % (big, s["unit"][0])),
        "spelling": t("%s names have extra spaces or mixed capitals. Write them like '%s'." % (s["group"], s["pool"][0]),
                      "%s के नामों में अतिरिक्त space या अलग capital हैं। उन्हें '%s' की तरह लिखें।" % (s["group"], s["pool"][0])),
    }[trap]


def data2(rng, size, p):
    s = LEVEL2[p["story"]]
    main, small, factor = s["unit"]
    rows = [[1000 + i, rng.choice(p["groups"]), rng.randint(s["low"], s["high"]), main, s["good"]] for i in range(size)]
    extra = []
    number = 1000 + size
    for trap in p["traps"]:
        value, group = rng.randint(s["low"], s["high"]), rng.choice(p["groups"])
        if trap == "duplicates":
            extra.append(list(rng.choice(rows)))
        elif trap == "excluded":
            extra.append([number, group, value, main, s["bad"]])
        elif trap == "unit":
            extra.append([number, group, value * factor, small, s["good"]])
        elif trap == "impossible":
            extra.append([number, group, rng.choice([-value, s["high"] * 1000]), main, s["good"]])
        else:
            extra.append([number, "  " + group.lower() + " ", value, main, s["good"]])
        number += 1
    rows += extra
    rng.shuffle(rows)
    return {"tables": [table(s["table"], [s["id"], s["group"], s["value"], "unit", "status"], rows)]}


def query2(p, skip=None, change=None):
    """Reference query. `skip` leaves out one rule, giving the trap's wrong answer."""
    s = LEVEL2[p["story"]]
    on = [trap for trap in p["traps"] if trap != skip]
    group = TITLE.format(c=s["group"]) if "spelling" in on else s["group"]
    value = s["value"]
    if "unit" in on:
        value = "CASE WHEN unit = '%s' THEN %s * 1.0 / %d ELSE %s END" % (s["unit"][1], value, s["unit"][2], value)
    source = "(SELECT DISTINCT * FROM %s)" % s["table"] if "duplicates" in on else s["table"]
    where = []
    if "excluded" in on:
        where.append("status <> '%s'" % s["bad"])
    if "impossible" in on:
        where.append("%s > 0 AND %s <= %d" % (value, value, s["high"] * 100))
    query = "SELECT %s AS g, SUM(%s) AS total FROM %s" % (group, value, source)
    if where:
        query += " WHERE " + " AND ".join(where)
    query += " GROUP BY g"
    if change:
        query += " HAVING total > %d ORDER BY total DESC, g" % change["limit"]
    return query


# ---------------------------------------------------------------- level 3
# Reference functions must stay self-contained: tests run their source.

def attendance(data, skip=None, minimum=0):
    seen, days = set(), {}
    for r in data["records"]:
        name = r["student"] if skip == "spelling" else r["student"].strip().title()
        date = r["date"]
        if "/" in date and skip != "dates":
            d, m, y = date.split("/")
            date = "%s-%s-%s" % (y, m, d)
        key = (name, date)
        if key in seen and skip != "duplicates":
            continue
        seen.add(key)
        status = r["status"]
        if date.startswith("2027-01") and (status == "P" or (skip == "missing" and status is None)):
            days[name] = days.get(name, 0) + 1
    return {k: v for k, v in days.items() if v >= minimum}


def readings(data, skip=None, minimum=0):
    values = {}
    for r in data["records"]:
        room = r["room"] if skip == "spelling" else r["room"].strip().title()
        temp = r["temp"]
        if temp is None:
            if skip != "missing":
                continue
            temp = 0
        if r["unit"] == "F" and skip != "unit":
            temp = (temp - 32) * 5 / 9
        if (temp < -10 or temp > 60) and skip != "impossible":
            continue
        values.setdefault(room, []).append(temp)
    result = {k: round(sum(v) / len(v), 1) for k, v in values.items()}
    return {k: v for k, v in result.items() if v >= minimum}


def claims(data, skip=None, minimum=0):
    seen, totals = set(), {}
    for r in data["records"]:
        if r["claim_id"] in seen and skip != "duplicates":
            continue
        seen.add(r["claim_id"])
        if r["status"] == "rejected" and skip != "excluded":
            continue
        name = r["employee"] if skip == "spelling" else r["employee"].strip().title()
        amount = r["amount"]
        if amount is None:
            continue
        if isinstance(amount, str):
            amount = 0 if skip == "text" else int(amount.replace(",", ""))
        totals[name] = totals.get(name, 0) + amount
    return {k: v for k, v in totals.items() if v >= minimum}


def data_attendance(rng, size, p):
    def date(day, slash=False):
        return "%02d/01/2027" % day if slash else "2027-01-%02d" % day

    rows = [[rng.choice(p["groups"]), date(rng.randint(1, 28)), rng.choice("PPPA")] for _ in range(size)]
    a, b = p["groups"][:2]
    extra = {"dates": [[a, date(29, True), "P"]], "duplicates": [[a, date(30), "P"], [a, date(30), "P"]],
             "missing": [[b, date(31), None]], "spelling": [[" " + b.lower(), date(29), "P"]]}
    return _records(rng, ["student", "date", "status"], rows, extra, p)


def data_readings(rng, size, p):
    rows = [[rng.choice(p["groups"]), rng.randint(18, 40), "C"] for _ in range(size)]
    a, b = p["groups"][:2]
    extra = {"missing": [[a, None, "C"]], "unit": [[b, rng.randint(70, 104), "F"]],
             "impossible": [[a, rng.choice([500, -99]), "C"]], "spelling": [[" " + b.lower() + " ", 30, "C"]]}
    return _records(rng, ["room", "temp", "unit"], rows, extra, p)


def data_claims(rng, size, p):
    rows = [[500 + i, rng.choice(p["groups"]), rng.randrange(100, 900, 10), "approved"] for i in range(size)]
    a, b = p["groups"][:2]
    extra = {"duplicates": [list(rows[0])], "excluded": [[900, a, 700, "rejected"]],
             "text": [[901, b, "1,%03d" % rng.randrange(0, 999), "approved"]],
             "spelling": [[902, a.upper() + " ", 250, "approved"]]}
    return _records(rng, ["claim_id", "employee", "amount", "status"], rows, extra, p)


def _records(rng, columns, rows, extra, p):
    for trap in p["traps"]:
        rows += extra[trap]
    rng.shuffle(rows)
    return {"tables": [table("records", columns, rows)]}


def records_input(data):
    """The shape solve(data) receives: {"records": [ {column: value} ]}."""
    return {item["name"]: [dict(zip(item["columns"], row)) for row in item["rows"]] for item in data["tables"]}


LEVEL3 = {
    "attendance": {
        "solve": attendance, "data": data_attendance, "groups": NAMES,
        "traps": ["dates", "duplicates", "missing", "spelling"], "limits": (2, 4),
        "title": t("Attendance", "उपस्थिति"),
        "ask": t("Return {student: number of days present in January 2027}.", "{विद्यार्थी: जनवरी 2027 में उपस्थित दिन} लौटाएँ।"),
        "rules": {"dates": t("Dates are written as YYYY-MM-DD or DD/MM/YYYY.", "तारीख YYYY-MM-DD या DD/MM/YYYY में है।"),
                  "duplicates": t("Count a student only once per date.", "एक तारीख पर विद्यार्थी को एक ही बार गिनें।"),
                  "missing": t("An empty status is not present.", "खाली status को उपस्थित न मानें।"),
                  "spelling": t("Write names like 'Asha', without extra spaces.", "नाम 'Asha' की तरह, बिना अतिरिक्त space के लिखें।")},
        "change": t("Now keep only students with at least {limit} days present.", "अब केवल कम से कम {limit} दिन उपस्थित विद्यार्थी रखें।"),
    },
    "readings": {
        "solve": readings, "data": data_readings, "groups": ["Lab", "Office", "Library", "Hall"],
        "traps": ["missing", "unit", "impossible", "spelling"], "limits": (27, 31),
        "title": t("Room temperature", "कमरे का तापमान"),
        "ask": t("Return {room: average temperature in Celsius, rounded to 1 decimal}.", "{कमरा: औसत तापमान Celsius में, 1 दशमलव तक} लौटाएँ।"),
        "rules": {"missing": t("Skip empty readings.", "खाली reading छोड़ दें।"),
                  "unit": t("Unit F is Fahrenheit: C = (F - 32) * 5 / 9.", "unit F का अर्थ Fahrenheit है: C = (F - 32) * 5 / 9।"),
                  "impossible": t("Below -10 C or above 60 C is a sensor fault. Skip it.", "-10 C से कम या 60 C से अधिक sensor की गलती है। उसे छोड़ दें।"),
                  "spelling": t("Write room names like 'Lab', without extra spaces.", "कमरे का नाम 'Lab' की तरह, बिना अतिरिक्त space के लिखें।")},
        "change": t("Now keep only rooms with an average of at least {limit}.", "अब केवल कम से कम {limit} औसत वाले कमरे रखें।"),
    },
    "claims": {
        "solve": claims, "data": data_claims, "groups": NAMES,
        "traps": ["duplicates", "excluded", "text", "spelling"], "limits": (800, 1200),
        "title": t("Expense claims", "खर्च के दावे"),
        "ask": t("Return {employee: total approved amount}.", "{कर्मचारी: कुल approved राशि} लौटाएँ।"),
        "rules": {"duplicates": t("The same claim_id counts once.", "एक ही claim_id एक बार गिनें।"),
                  "excluded": t("Rejected claims do not count.", "rejected दावे न गिनें।"),
                  "text": t("Some amounts are text with a comma, like '1,200'.", "कुछ राशियाँ comma वाले text में हैं, जैसे '1,200'।"),
                  "spelling": t("Write names like 'Asha', without extra spaces.", "नाम 'Asha' की तरह, बिना अतिरिक्त space के लिखें।")},
        "change": t("Now keep only employees with a total of at least {limit}.", "अब केवल कम से कम {limit} कुल राशि वाले कर्मचारी रखें।"),
    },
}


def reference_source(story):
    """Python code that solves a level 3 story. Used by tests and the demo."""
    name = LEVEL3[story]["solve"].__name__
    return inspect.getsource(LEVEL3[story]["solve"]) + "\nsolve = %s\n" % name


# ---------------------------------------------------------------- building

def build(seed, key, make, params, sizes, expected, traps, wrong):
    """Make one shown (sample) dataset and the hidden ones.

    Retries until every trap changes at least one hidden answer.
    """
    for retry in range(50):
        datasets = []
        for index in range(HIDDEN_TESTS + 1):
            rng = random.Random("%s:%s:%d:%d" % (seed, key, retry, index))
            datasets.append(make(rng, sizes[0] if index == 0 else sizes[1], params))
        tests = [{"name": "Sample 1" if i == 0 else "Hidden %d" % i, "sample": i == 0, "data": d, "expected": expected(d)}
                 for i, d in enumerate(datasets)]
        found = [{"code": trap, "wrong": [wrong(x["data"], trap) for x in tests]} for trap in traps]
        if all(any(f["wrong"][i] != tests[i]["expected"] for i in range(1, len(tests))) for f in found):
            return tests, found
    raise RuntimeError("could not build %s" % key)


def question(qid, kind, prompt, points, starter):
    return {"id": qid, "type": kind, "prompt": prompt, "starterCode": starter, "points": points}


def level(number, title, instructions, data, questions, private):
    public = {"number": number, "title": title, "instructions": instructions, "dataset": data, "questions": questions}
    return {"number": number, "minutes": MINUTES[number], "public": public, "private": private}


def generate(seed: str, attempt_number: int) -> list:
    key = "%s:%d" % (seed, attempt_number)
    rng = random.Random(key)

    # Level 1: three of six short questions on one shared pair of tables.
    cities = rng.sample(CITIES, 3)
    p1 = {"cities": cities, "city": cities[0], "limit": rng.randrange(600, 1400, 100), "status": rng.choice(["paid", "cancelled"])}
    specs, questions, shown = {}, [], None
    for qid, name, points in zip(("q1", "q2", "q3"), rng.sample(sorted(LEVEL1), 3), (7, 7, 6)):
        ordered, en, hi, sql = LEVEL1[name]
        query = sql.format(**p1)
        tests, _ = build(key, "l1", shop_data, p1, (8, 20), lambda d: run_sql(d, query), [], None)
        shown = tests[0]["data"]
        questions.append(question(qid, "sql", t(en.format(**p1), hi.format(**p1)), points, "SELECT "))
        specs[qid] = {"type": "sql", "ordered": ordered, "points": points, "template": name, "reference": query, "tests": tests, "traps": []}
    levels = [level(1, t("SQL basics", "SQL की मूल बातें"), t("Write one query for each question.", "हर प्रश्न के लिए एक query लिखें।"),
                    reorder(rng, shown), questions, {"seed": seed, "params": p1, "questions": specs})]

    # Attempt 2 can never repeat the story of attempt 1. The backend gives each
    # attempt a new seed, so the split has to be by attempt number.
    story2 = rng.choice(["shop", "fees"]) if attempt_number == 1 else "delivery"
    story3 = rng.choice(["attendance", "readings"]) if attempt_number == 1 else "claims"

    s = LEVEL2[story2]
    traps = sorted(rng.sample(TRAPS2, rng.choice([2, 3])))
    p2 = {"story": story2, "traps": traps, "groups": rng.sample(s["pool"], 3)}
    tests, found = build(key, "l2", data2, p2, (12 - len(traps), 40),
                         lambda d: run_sql(d, query2(p2)), traps, lambda d, trap: run_sql(d, query2(p2, skip=trap)))
    rules = [rule2(trap, s) for trap in traps]
    levels.append(level(2, s["title"], t(" ".join(r["en"] for r in rules), " ".join(r["hi"] for r in rules)), reorder(rng, tests[0]["data"]),
                        [question("q4", "sql", s["ask"], 35, "SELECT ")],
                        {"seed": seed, "params": p2, "questions": {"q4": {"type": "sql", "ordered": False, "points": 35, "template": story2,
                                                                          "reference": query2(p2), "tests": tests, "traps": found}}}))

    s = LEVEL3[story3]
    traps = sorted(rng.sample(s["traps"], rng.choice([2, 3])))
    p3 = {"story": story3, "traps": traps, "groups": rng.sample(s["groups"], 3)}
    solve = s["solve"]
    tests, found = build(key, "l3", s["data"], p3, (12 - len(traps) - 1, 30),
                         lambda d: solve(records_input(d)), traps, lambda d, trap: solve(records_input(d), skip=trap))
    rules = [s["rules"][trap] for trap in traps]
    levels.append(level(3, s["title"], t(" ".join(r["en"] for r in rules), " ".join(r["hi"] for r in rules)), tests[0]["data"],
                        [question("q5", "python", s["ask"], 25, "def solve(data):\n    records = data['records']\n    ")],
                        {"seed": seed, "params": p3, "questions": {"q5": {"type": "python", "ordered": False, "points": 25, "template": story3,
                                                                          "reference": reference_source(story3), "tests": tests, "traps": found}}}))
    return levels
