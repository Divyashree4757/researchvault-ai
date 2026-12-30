"""Synthetic demo data: one funded project at the start of its journey,
one knowledge-sharing project ready for credentials. No real people or money."""
import hashlib

import ledger
from auth import DEMO_PASSWORD, hash_password
from database import run, wipe, dumps, now


PAID_MODELS = ("funded", "stipend")
MODEL_NAMES = {"funded": "Funded", "stipend": "Stipend / honorarium", "knowledge": "Knowledge-sharing", "institutional": "Institutional credit"}

# Data sensitivity decides which AI models may see project content.
SENSITIVITY = {
    "public": "Public: any approved model may be used",
    "internal": "Internal: approved hosted models only (Gemini), no training on our data",
    "confidential": "Confidential: self-hosted model only; content never leaves the platform",
    "restricted": "Restricted: self-hosted model only; the agent may not read the dataset",
}


def ai_policy(sensitivity):
    hosted = sensitivity in ("public", "internal")
    return ("AI tools allowed through the platform agent only; AI share disclosed on every file; credit goes to the human owner. "
            + ("Approved models: Gemini (hosted) or the self-hosted model." if hosted
               else "Approved model: self-hosted only. Hosted models such as Gemini are blocked for this project."))


def ip_terms(months: int) -> str:
    return ("Sponsor gets an exclusive licence on payment; contributors keep portfolio and publication rights "
            + (f"after a {months}-month embargo" if months else "immediately (no embargo)"))


def default_terms(model: str, budget: int, targets: list, sensitivity: str = "confidential", institution: str = "",
                  duration: str = "", time_commitment: str = ""):
    paid = model in PAID_MODELS
    budget = budget if paid else 0
    rewards = {
        "funded": f"₹{budget:,} across sprints, paid from escrow by role and reviewed impact, plus certificates and co-authorship",
        "stipend": f"Fixed stipend of ₹{budget:,} declared up front, paid from escrow and shared equally by contributing students, plus certificates",
        "knowledge": "No payment. Certificates, research credit, co-authorship by review weight and a mentorship letter",
        "institutional": f"No payment. {institution or 'Course or internship credit'} granted by the institution, plus certificates and research credit",
    }[model]
    split = {"platform": 10, "ai_reserve": 5, "expert": 0, "equal": 100} if model == "stipend" else \
        {"platform": 10, "ai_reserve": 5, "expert": 30, "equal": 40}
    return {
        "engagement": model,
        "budget": budget,
        "rewards": rewards,
        "institution": institution if model == "institutional" else "",
        "schedule": (duration or "4 weeks") + "; sprints are fixed at scoping and each has a 72-hour acceptance window",
        "targets": targets,
        "people": {"roles": "1 expert lead and 2–4 students",
                   "eligibility": "Verified identity; listed skills; no declared conflict of interest; under-18 participants need guardian consent for paid work",
                   "time_commitment": time_commitment or "About 8–10 hours a week"},
        "split": split,
        "ip": ip_terms(3),
        "embargo_months": 3,
        "authorship": "Co-authorship in the order of blind review weights; the expert lead is senior author",
        "confidentiality": "Brief and dataset are confidential; each member gets a fingerprinted copy; every view and download is logged",
        "sensitivity": sensitivity,
        "ai_policy": ai_policy(sensitivity),
        "negative_results": "Exploration sprints accept a well-documented negative result as a valid deliverable",
        "acceptance_window_hours": 72,
        "kill_fee_pct": 50,
        "cancellation": "If the sponsor cancels a funded sprint after work was submitted, 50% of its escrow is paid to the team as a kill fee "
                        "and the rest is refunded; cancelled work stays with its authors",
        "exit": "Members who leave keep credit for accepted work and are paid pro-rata, by reviewed impact, for the sprint they leave in",
        "disputes": "Rejection must name a failed target; team may revise twice or dispute; the admin mediates and decides from ledger evidence",
        "clawback": "If accepted work is later found copied or fabricated, its credit is revoked and that person's payment for the sprint is clawed back; corrections are new ledger entries",
        "commercialisation": "If unpaid work is later commercialised, contributors share 5% of first-year revenue, split by research credit",
    }


USERS = [
    # name, email, role, org, skills, level, coi, verified, is_minor, bio
    ("Priya Nair", "priya@netra.example", "sponsor", "Netra Health", [], 5, [], 1, 0, "Head of R&D, Netra Health (synthetic)"),
    ("Dr. Meera Rao", "meera@uni.example", "expert", "Bangalore Eye Institute",
     ["computer vision", "deep learning", "retinal imaging", "python", "model evaluation"], 8, [], 1, 0, "Retinal imaging researcher"),
    ("Dr. Vikram Shah", "vikram@uni.example", "expert", "IIIT Labs",
     ["computer vision", "deep learning", "edge ai"], 7,
     [{"org": "Netra Health", "reason": "Advises a competing retinal-screening startup (declared March 2026)"}], 1, 0, "Edge AI researcher"),
    ("Gowri", "gowri@college.example", "student", "Example Institute of Technology",
     ["python", "image preprocessing", "computer vision", "data cleaning"], 7, [], 1, 0, "Final-year B.Tech"),
    ("Ananya", "ananya@college.example", "student", "Example Institute of Technology",
     ["python", "pytorch", "deep learning", "computer vision"], 6, [], 1, 0, "Third-year B.Tech"),
    ("Rahul", "rahul@college.example", "student", "RV College",
     ["python", "edge ai", "tflite", "technical writing"], 5, [], 1, 0, "Third-year B.E."),
    ("Rohan", "rohan@college.example", "student", "PES University",
     ["javascript", "web development", "python"], 4, [], 1, 0, "Second-year B.Tech"),
    ("Platform Admin", "admin@researchvault.example", "admin", "ResearchVault", [], 5, [], 1, 0, "Verifies identities and decides disputes"),
    ("Prof. Kavita Iyer", "kavita@eit.example", "sponsor", "EIT AI Lab", [], 5, [], 1, 0, "Faculty lead, EIT AI Lab (synthetic)"),
    ("Sneha Kulkarni", "sneha@college.example", "student", "Christ University",
     ["python", "statistics"], 4, [], 0, 1, "First-year B.Sc, age 17"),
]

DR_BRIEF = ("Dataset: 3,662 graded fundus images from two partner clinics (synthetic for the demo), labelled by two "
            "ophthalmologists. Held-out test set: 400 images. Target device: Android phone under ₹5,000. "
            "Clinic names and patient metadata are confidential.")
XAI_BRIEF = ("Access to the lab's internal notes on Grad-CAM failure cases and 120 annotated dermoscopy images "
             "(synthetic for the demo).")


def seed():
    wipe()
    t = now()
    ids = {}
    for name, email, role, org, skills, level, coi, verified, minor, bio in USERS:
        uid = run("INSERT INTO users (name,email,role,org,skills,level,coi,verified,is_minor,bio,created_at) "
                  "VALUES (?,?,?,?,?,?,?,?,?,?,?)",
                  (name, email, role, org, dumps(skills), level, dumps(coi), verified, minor, bio, t))
        ids[name] = uid
        run("UPDATE users SET password_hash=?, verify_level=? WHERE id=?", (hash_password(DEMO_PASSWORD), 2 if verified else 0, uid))
        if verified:
            ledger.append(0, "IDENTITY_VERIFIED", ids.get("Platform Admin", "system"),
                          f"{{u:{uid}}} verified ({role}): one identity per person", public=True, user_id=uid)
        else:
            ledger.append(0, "SIGNUP", uid, f"{{u:{uid}}} signed up as {role}; waiting for verification", public=True, user_id=uid)

    # ---------- Project 1: funded, at the start ----------
    targets = ["Accuracy ≥ 85%", "Inference ≤ 2 s", "Device cost ≤ ₹5,000", "Report included"]
    p1 = run("INSERT INTO projects (sponsor_id,title,summary,brief,brief_hash,model,budget,skills,duration,status,created_at) "
             "VALUES (?,?,?,?,?,?,?,?,?,?,?)",
             (ids["Priya Nair"], "Low-cost detection of diabetic retinopathy from fundus images on edge devices",
              "Build a model that grades diabetic retinopathy from fundus photos and runs on a low-cost Android phone "
              "for rural screening camps.", DR_BRIEF, hashlib.sha256(DR_BRIEF.encode()).hexdigest(), "funded", 150000,
              dumps(["computer vision", "deep learning", "edge ai"]), "6 weeks", "open", t))
    run("INSERT INTO charters (project_id,version,terms,created_at) VALUES (?,?,?,?)",
        (p1, 1, dumps(default_terms("funded", 150000, targets, "confidential", duration="6 weeks")), t))
    ledger.append(p1, "PROJECT_POSTED", ids["Priya Nair"],
                  "{u:%d} posted the project. Confidential brief sealed; only its hash is public." % ids["Priya Nair"],
                  public=True, brief_hash=hashlib.sha256(DR_BRIEF.encode()).hexdigest())
    ledger.append(p1, "CHARTER_PUBLISHED", ids["Priya Nair"],
                  "Charter v1 published before applications: Funded, ₹1,50,000", public=True, version=1)
    aliases = [("Gowri", "student", "Student A"), ("Ananya", "student", "Student B"), ("Rahul", "student", "Student C"),
               ("Rohan", "student", "Student D"), ("Dr. Meera Rao", "expert", "Expert E01"), ("Dr. Vikram Shah", "expert", "Expert E02")]
    for name, kind, alias in aliases:
        run("INSERT INTO members (project_id,user_id,kind,alias,status,created_at) VALUES (?,?,?,?,?,?)",
            (p1, ids[name], kind, alias, "applied", t))
        ledger.append(p1, "APPLIED", ids[name], "{u:%d} applied as %s" % (ids[name], kind), public=True)

    # ---------- Project 2: knowledge-sharing, ready for credentials ----------
    p2 = run("INSERT INTO projects (sponsor_id,title,summary,brief,brief_hash,model,budget,skills,duration,status,created_at) "
             "VALUES (?,?,?,?,?,?,?,?,?,?,?)",
             (ids["Prof. Kavita Iyer"], "Explainability notes for skin-lesion classifiers",
              "Document where Grad-CAM explanations mislead on dermoscopy images and propose a checklist for reviewers.",
              XAI_BRIEF, hashlib.sha256(XAI_BRIEF.encode()).hexdigest(), "knowledge", 0,
              dumps(["computer vision", "python", "technical writing"]), "3 weeks", "active", t))
    x_targets = ["Checklist with ≥ 10 failure cases", "Report included"]
    run("INSERT INTO charters (project_id,version,terms,created_at) VALUES (?,?,?,?)",
        (p2, 1, dumps(default_terms("knowledge", 0, x_targets, "internal", duration="3 weeks", time_commitment="About 5 hours a week")), t))
    ledger.append(p2, "PROJECT_POSTED", ids["Prof. Kavita Iyer"],
                  "{u:%d} posted a knowledge-sharing project (no payment)." % ids["Prof. Kavita Iyer"], public=True)
    ledger.append(p2, "CHARTER_PUBLISHED", ids["Prof. Kavita Iyer"],
                  "Charter v1 published: Knowledge-sharing, ₹0, certificates and co-authorship", public=True, version=1)
    team2 = [("Dr. Meera Rao", "expert", "Expert E01"), ("Gowri", "student", "Student A"), ("Rahul", "student", "Student B")]
    for name, kind, alias in team2:
        run("INSERT INTO members (project_id,user_id,kind,alias,status,match_score,reason,created_at) VALUES (?,?,?,?,?,?,?,?)",
            (p2, ids[name], kind, alias, "selected", 85, "Selected by sponsor", t))
    ledger.append(p2, "TEAM_CONFIRMED", ids["Prof. Kavita Iyer"], "Team confirmed: {u:%d}, {u:%d}, {u:%d}" %
                  (ids["Dr. Meera Rao"], ids["Gowri"], ids["Rahul"]), public=True)
    for name, kind, alias in team2:
        run("INSERT INTO acceptances (project_id,user_id,version,engagement_ack,created_at) VALUES (?,?,?,?,?)",
            (p2, ids[name], 1, "knowledge", t))
        ledger.append(p2, "CHARTER_ACCEPTED", ids[name],
                      "{u:%d} accepted charter v1 and acknowledged: no payment (knowledge-sharing)" % ids[name], public=True)
    m2 = run("INSERT INTO milestones (project_id,seq,title,deliverable,amount,targets,skills,status,escrow,submitted_at,metrics,weights,scores) "
             "VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
             (p2, 1, "Sprint 1: Failure-case checklist", "Checklist and short report", 0, dumps(x_targets),
              dumps(["computer vision", "technical writing"]), "submitted", "none", t,
              dumps({"Checklist with ≥ 10 failure cases": "14 cases", "Report included": "Yes"}),
              dumps({str(ids["Gowri"]): 60, str(ids["Rahul"]): 40}),
              dumps({str(ids["Gowri"]): 9.0, str(ids["Rahul"]): 8.0})))
    for name, title, content in [
        ("Gowri", "Grad-CAM failure cases", "Catalogued 14 cases where Grad-CAM highlights ruler marks, hair and vignetting instead of the lesion."),
        ("Rahul", "Reviewer checklist", "Drafted a 10-point checklist for clinicians to sanity-check saliency maps before trusting a prediction."),
    ]:
        c_hash = hashlib.sha256(content.encode()).hexdigest()
        seq = ledger.append(p2, "CONTRIBUTION", ids[name], "{u:%d}: %s (Human 100%% · AI 0%%)" % (ids[name], title),
                            owner=ids[name], file_hash=c_hash, human=100, ai=0)
        run("INSERT INTO contributions (project_id,milestone_id,owner_id,title,content,file_hash,human_pct,ai_pct,similarity,sim_status,ledger_seq,created_at) "
            "VALUES (?,?,?,?,?,?,?,?,?,?,?,?)", (p2, m2, ids[name], title, content, c_hash, 100, 0, 0.05, "ok", seq,
                                                  "2026-09-2%d 1%d:20:00" % (2 + len(title) % 5, len(name) % 9)))
    ledger.append(p2, "SUBMITTED", ids["Gowri"], "Sprint 1 submitted for review", public=True)
    ledger.append(p2, "REVIEW", ids["Dr. Meera Rao"], "Blind review: Submission A weight 60%, Submission B weight 40%")
    return ids
