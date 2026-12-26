from sqlalchemy import update
from sqlalchemy.orm import Session

from app.db import SessionLocal
from app.identity_vault import seed_people
from app.models import Job, Lesson, LiveTest, Role, User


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


# Made-up jobs, so that a new student never finds an empty list: id, title, company, description, badges, place, kind, pay.
OPEN_JOBS = [
    ("demo-python", "Python Trainee", "Neelgiri Softworks (made up)", "Read and fix small Python functions with a senior developer.",
     ["python-1"], "Pune", "internship", "₹15,000 a month"),
    ("demo-data", "Junior Data Analyst", "Saffron Retail Labs (made up)", "Write SQL queries and small Python scripts for sales reports.",
     ["sql-1", "python-1"], "Bengaluru", "full_time", "₹4.2 lakh a year"),
    ("demo-frontend", "Frontend Developer", "Peepal Digital (made up)", "Build web pages in JavaScript and explain your code to the team.",
     ["javascript-1", "discussion"], "Remote", "full_time", "₹5 lakh a year"),
    ("demo-reports", "Reporting Associate", "Kaveri Logistics (made up)", "Summarise delivery data in SQL and present it to other teams.",
     ["sql-2", "discussion"], "Hyderabad", "contract", "₹30,000 a month"),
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

    for job_id, title, company, description, badges, location, work_type, pay in OPEN_JOBS:
        if db.get(Job, job_id) is None:  # one that was closed or changed stays as it is
            db.add(Job(id=job_id, title=title, company=company, description=description, tests=badges, location=location,
                       work_type=work_type, pay=pay, role_id=None, employer_id="employer-1", keywords=[]))
    # Tests from when a flag still held them back. Now only the student asks for a person.
    db.execute(update(LiveTest).where(LiveTest.review_status == "needs_review").values(review_status="clear"))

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
