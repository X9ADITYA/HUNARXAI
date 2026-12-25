from sqlalchemy import select
from sqlalchemy.orm import Session

from app.identity_models import Person


def get_person(db: Session, candidate_code: str) -> Person | None:
    return db.scalar(select(Person).where(Person.candidate_code == candidate_code))


def hide_identity_values(text: str, person: Person) -> str:
    hidden = text
    for value in (person.name, person.email, person.phone, person.college):
        if value:
            hidden = hidden.replace(value, "[hidden]")
    return hidden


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
