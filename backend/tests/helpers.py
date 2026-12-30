"""Flow helpers shared by the test modules."""
from conftest import start_project_one

WORK = {
    "gowri": "Trained the baseline model. Validation accuracy reached 87.4% on held-out patients. Short report attached.",
    "ananya": "Measured inference at 1.4 s per image on a Rs 4,800 Android phone.",
    "rahul": "Cleaned 1,200 fundus images and balanced the grade classes for training.",
}
WEIGHTS = {"gowri": 50, "ananya": 30, "rahul": 20}


def contribute(api, who, text=None, title=None, level="none", human_pct=100):
    return api.post(who, "/api/projects/1/contributions",
                    {"title": title or f"{who} work", "content": text or WORK[who], "human_pct": human_pct,
                     "ai_declared": True, "ai_level": level})


def run_sprint_to_review(api):
    """Start project 1, every student contributes, the team submits and the expert reviews blind."""
    project, m1 = start_project_one(api)
    mid = m1["id"]
    for who in WORK:
        api.ok(contribute(api, who))
    api.ok(api.post("gowri", f"/api/milestones/{mid}/submit", {"metrics": {}}))
    weights = {api.uid(w): pct for w, pct in WEIGHTS.items()}
    api.ok(api.post("meera", f"/api/milestones/{mid}/review", {"weights": weights, "scores": {k: 8 for k in weights}}))
    return project, mid


def accept_sprint(api):
    project, mid = run_sprint_to_review(api)
    result = api.ok(api.post("priya", f"/api/milestones/{mid}/decision", {"action": "approve"}))
    return project, mid, result
