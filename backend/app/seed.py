from sqlalchemy.orm import Session

from app.db import SessionLocal
from app.identity_vault import seed_people
from app.models import Job, Lesson, Role, User


DEMO_USERS = [
    ("student-a", "student", "C-7K2M"),
    ("student-b", "student", "C-2B4N"),
    ("student-c", "student", "C-8M9P"),
    ("student-d", "student", "C-5D6R"),
    ("employer-1", "employer", None),
    ("reviewer-1", "reviewer", None),
]

PEOPLE = [
    ("student-a", "C-7K2M", "Aarav Mehta", "aarav@example.com", "9000000001", "Unranked Institute", 0, 78.0, "SQL Python data cleaning"),
    ("student-b", "C-2B4N", "Riya Sharma", "riya@example.com", "9000000002", "Known Institute", 1, 88.0, "SQL Tableau"),
    ("student-c", "C-8M9P", "Kabir Rao", "kabir@example.com", "9000000003", "Tier Two College", 2, 72.0, "Python Excel"),
    ("student-d", "C-5D6R", "Meera Singh", "meera@example.com", "9000000004", "Unranked College", 0, 70.0, "SQL Python"),
]


def seed_demo(db: Session) -> None:
    for user_id, user_type, candidate_code in DEMO_USERS:
        if db.get(User, user_id) is None:
            db.add(User(id=user_id, type=user_type, candidate_code=candidate_code))

    for role_id, name, active in (
        ("data-analyst", "Data Analyst", True),
        ("web-developer", "Web Developer", False),
        ("teacher", "Teacher", False),
    ):
        if db.get(Role, role_id) is None:
            db.add(Role(id=role_id, name=name, active=active))

    db.flush()

    if db.get(Job, "job-1") is None:
        db.add(
            Job(
                id="job-1",
                title="Junior Data Analyst",
                company="Made-up Analytics Pvt Ltd",
                role_id="data-analyst",
                employer_id="employer-1",
                keywords=["SQL", "Python", "data cleaning"],
            )
        )
    else:
        job = db.get(Job, "job-1")
        job.employer_id = "employer-1"
        job.keywords = ["SQL", "Python", "data cleaning"]

    lesson_data = [
        ("lesson-1", "SQL basics", "Learn SELECT and WHERE.", "SELECT * FROM sales"),
        ("lesson-2", "Clean data", "Remove duplicates and missing values.", "SELECT DISTINCT city FROM sales"),
        ("lesson-3", "Summarise", "Group rows into totals.", "SELECT city, SUM(amount) FROM sales GROUP BY city"),
    ]
    for lesson_id, title, body, code in lesson_data:
        if db.get(Lesson, lesson_id) is None:
            db.add(Lesson(
                id=lesson_id,
                role_id="data-analyst",
                title={"en": title, "hi": title},
                body={"en": body, "hi": body},
                practice={"id": f"practice-{lesson_id}", "prompt": {"en": "Run the sample query.", "hi": "सैंपल प्रश्न चलाएँ।"}, "type": "sql", "starterCode": code, "dataset": {"tables": []}},
            ))

    seed_people(db, PEOPLE)
    db.commit()


def run_seed() -> None:
    db = SessionLocal()
    try:
        seed_demo(db)
    finally:
        db.close()
