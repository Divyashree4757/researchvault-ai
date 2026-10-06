"""Verified Research Credit: rules and levels.

Research credit is academic recognition for verified work. It is separate from
money (payouts) and from the reputation score. Credit is only awarded at a Fair
Swap, from records that are already in the database and the ledger.

Change the numbers here; nothing about credit is hard-coded in the frontend.
"""

RULES = {
    "major_milestone": 5,        # accepted sprint with at least `major_min_targets` agreed targets
    "minor_milestone": 2,        # accepted sprint with fewer targets
    "contribution": 2,           # each verified contribution record (its own hash and ledger entry)
    "expert_review": 3,          # expert whose blind review was used in an accepted sprint
    "project_completed_funded": 5,
    "project_completed_knowledge": 5,
    "major_min_targets": 3,
}

LABELS = {
    "major_milestone": "Major sprint accepted",
    "minor_milestone": "Sprint accepted",
    "contribution": "Contribution verified",
    "expert_review": "Blind review used in an accepted sprint",
    "project_completed": "Project completed",
}

LEVELS = [(0, "Emerging Researcher"), (10, "Active Researcher"), (25, "Verified Researcher"), (50, "Research Contributor")]


def milestone_kind(m) -> str:
    return "major_milestone" if len(m.get("targets") or []) >= RULES["major_min_targets"] else "minor_milestone"


def completion_points(model: str) -> int:
    return RULES["project_completed_funded" if model in ("funded", "stipend") else "project_completed_knowledge"]


def level(points: int) -> dict:
    """Level is based only on verified research credit, never on reputation or money."""
    idx = max(i for i, (floor, _) in enumerate(LEVELS) if points >= floor)
    floor, name = LEVELS[idx]
    nxt = LEVELS[idx + 1] if idx + 1 < len(LEVELS) else None
    if not nxt:
        return {"name": name, "floor": floor, "next": None, "next_name": None, "to_next": 0, "progress": 100}
    span = nxt[0] - floor
    return {"name": name, "floor": floor, "next": nxt[0], "next_name": nxt[1], "to_next": nxt[0] - points,
            "progress": round(100 * (points - floor) / span)}


def rules_public() -> list:
    return [
        {"label": "Major sprint accepted (3+ agreed targets)", "points": RULES["major_milestone"]},
        {"label": "Other sprint accepted", "points": RULES["minor_milestone"]},
        {"label": "Each verified contribution", "points": RULES["contribution"]},
        {"label": "Expert blind review used in an accepted sprint", "points": RULES["expert_review"]},
        {"label": "Completed funded project", "points": RULES["project_completed_funded"]},
        {"label": "Completed knowledge-sharing project", "points": RULES["project_completed_knowledge"]},
    ]
