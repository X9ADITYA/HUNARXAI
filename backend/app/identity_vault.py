from sqlalchemy import select
from sqlalchemy.orm import Session
import re

from app.identity_models import Person


def get_person(db: Session, candidate_code: str) -> Person | None:
    return db.scalar(select(Person).where(Person.candidate_code == candidate_code))


def hide_identity_values(text: str, person: Person) -> str:
    hidden = text
    for value in (person.name, person.email, person.phone, person.college):
        if value:
            hidden = re.sub(re.escape(value), "[hidden]", hidden, flags=re.IGNORECASE)
    return hidden


def hide_identity_for_candidate(db: Session, candidate_code: str, text: str) -> str:
    person = get_person(db, candidate_code)
    return hide_identity_values(text, person) if person is not None else text


def resume_score(person: Person, job_keywords: list[str]) -> int:
    tier_points = {1: 50, 2: 30}.get(person.college_tier, 10)
    marks_points = person.marks * 0.3
    haystack = person.resume_keywords.lower()
    if job_keywords:
        found = sum(1 for keyword in job_keywords if keyword.lower() in haystack)
        keyword_points = (found / len(job_keywords)) * 20
    else:
        keyword_points = 0
    return round(tier_points + marks_points + keyword_points)


def resume_ranks(db: Session, candidate_codes: list[str], job_keywords: list[str]) -> dict[str, int]:
    scored: list[tuple[str, int]] = []
    for candidate_code in candidate_codes:
        person = get_person(db, candidate_code)
        if person is not None:
            scored.append((candidate_code, resume_score(person, job_keywords)))
    scored.sort(key=lambda item: (-item[1], item[0]))
    return {candidate_code: index for index, (candidate_code, _) in enumerate(scored, start=1)}


def revealed_identity(db: Session, candidate_code: str) -> dict[str, str | float] | None:
    person = get_person(db, candidate_code)
    if person is None:
        return None
    return {
        "name": person.name,
        "email": person.email,
        "phone": person.phone,
        "college": person.college,
        "marks": person.marks,
    }


def seed_people(db: Session, people: list[tuple]) -> None:
    for user_id, candidate_code, name, email, phone, college, tier, marks, keywords in people:
        person = db.scalar(select(Person).where(Person.id == user_id))
        if person is None:
            db.add(
                Person(
                    id=user_id,
                    candidate_code=candidate_code,
                    name=name,
                    email=email,
                    phone=phone,
                    college=college,
                    college_tier=tier,
                    marks=marks,
                    resume_keywords=keywords,
                )
            )


def register_person(db: Session, user_id: str, candidate_code: str, name: str, email: str) -> None:
    """A new student who signed up. College details are unknown until they add them."""
    db.add(
        Person(
            id=user_id, candidate_code=candidate_code, email=email[:200],
            name=(name or email.split("@")[0])[:200],
            phone="", college="", college_tier=3, marks=0, resume_keywords="",
        )
    )
