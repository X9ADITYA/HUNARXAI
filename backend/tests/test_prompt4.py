from app.identity_models import Person
from app.identity_vault import hide_identity_values, resume_score


def test_hide_identity_values_inside_code_and_viva_text():
    person = Person(
        id="student-a",
        candidate_code="C-7K2M",
        name="Aarav Mehta",
        email="aarav@example.com",
        phone="9000000001",
        college="Unranked Institute",
        college_tier=0,
        marks=78,
        resume_keywords="SQL Python data cleaning",
    )
    text = (
        "# Aarav Mehta aarav@example.com 9000000001 "
        "Unranked Institute"
    )
    hidden = hide_identity_values(text, person)
    assert hidden.count("[hidden]") >= 4
    assert "Aarav Mehta" not in hidden
    assert "aarav@example.com" not in hidden
    assert "9000000001" not in hidden
    assert "Unranked Institute" not in hidden


def test_resume_score_formula():
    person = Person(
        id="student-a",
        candidate_code="C-7K2M",
        name="Aarav Mehta",
        email="aarav@example.com",
        phone="9000000001",
        college="Unranked Institute",
        college_tier=0,
        marks=78,
        resume_keywords="SQL Python data cleaning",
    )
    assert resume_score(person, ["SQL", "Python", "Tableau"]) == round(10 + 23.4 + 40 / 3)
