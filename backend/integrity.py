"""Integrity checks: similarity (TF-IDF + cosine), trap records for leak tracing,
and prompt-injection detection. Pure Python, no extra installs."""
import hashlib
import math
import re
from collections import Counter

SIMILARITY_LIMIT = 0.40  # above this, a human expert must review

# Small reference corpus standing in for published papers (synthetic, for the demo).
REFERENCES = [
    {"title": "Gulshan et al. style abstract (public, 2016)",
     "text": "Deep learning algorithms trained on retinal fundus photographs can detect referable diabetic "
             "retinopathy with high sensitivity and specificity. A convolutional neural network was trained "
             "on a large dataset of graded retinal images and validated on two independent test sets."},
    {"title": "Edge deployment survey (public, 2024)",
     "text": "Quantisation and pruning allow convolutional neural networks to run on low cost mobile devices. "
             "Post training integer quantisation reduces model size by four times with a small loss in accuracy, "
             "making on device screening feasible in rural clinics without internet connectivity."},
    {"title": "Class imbalance in medical imaging (public, 2023)",
     "text": "Medical image datasets are often imbalanced because severe disease grades are rare. Oversampling, "
             "class weighted loss functions and targeted augmentation such as rotation and colour jitter improve "
             "recall for minority classes without harming overall accuracy."},
]

STOP = set("a an the and or of to in on for with by is are was were be been this that it as at from can "
           "our we their its into than then also such these those which".split())


def tokens(text: str):
    return [w for w in re.findall(r"[a-z0-9]+", (text or "").lower()) if w not in STOP and len(w) > 1]


def tfidf_vectors(docs):
    tok = [Counter(tokens(d)) for d in docs]
    n = len(docs)
    df = Counter()
    for t in tok:
        df.update(set(t))
    vecs = []
    for t in tok:
        total = sum(t.values()) or 1
        vecs.append({w: (c / total) * (math.log((1 + n) / (1 + df[w])) + 1) for w, c in t.items()})
    return vecs


def cosine(a: dict, b: dict) -> float:
    dot = sum(v * b.get(k, 0.0) for k, v in a.items())
    na = math.sqrt(sum(v * v for v in a.values()))
    nb = math.sqrt(sum(v * v for v in b.values()))
    return dot / (na * nb) if na and nb else 0.0


def similarity(text: str, others=None):
    """Return (best score 0..1, title of the closest source).
    Sources: the reference corpus (stand-in for published papers; production would call a plagiarism service)
    plus every other person's contribution on the platform, so copying a teammate is caught too."""
    refs = REFERENCES + [{"title": t, "text": x} for t, x in (others or []) if x]
    docs = [r["text"] for r in refs] + [text]
    vecs = tfidf_vectors(docs)
    best, src = 0.0, None
    for ref, vec in zip(refs, vecs[:-1]):
        s = cosine(vecs[-1], vec)
        if s > best:
            best, src = s, ref["title"]
    return round(best, 2), src


# ---------- trap records ----------
BASE_ROWS = [
    ("IMG-0001", "left", 0), ("IMG-0002", "right", 2), ("IMG-0003", "left", 1), ("IMG-0004", "right", 0),
    ("IMG-0005", "left", 3), ("IMG-0006", "right", 0), ("IMG-0007", "left", 2), ("IMG-0008", "right", 4),
    ("IMG-0009", "left", 0), ("IMG-0010", "right", 1), ("IMG-0011", "left", 0), ("IMG-0012", "right", 2),
]


def trap_ids(project_id: int, user_id: int):
    h = hashlib.sha256(f"trap:{project_id}:{user_id}".encode()).hexdigest().upper()
    return [f"IMG-T{h[:5]}", f"IMG-T{h[5:10]}"]


def dataset_copy(project_id: int, user_id: int) -> str:
    """Each member's copy contains two synthetic rows that exist only in their copy."""
    t1, t2 = trap_ids(project_id, user_id)
    rows = list(BASE_ROWS)
    rows.insert(4, (t1, "left", 1))
    rows.insert(9, (t2, "right", 3))
    lines = ["image_id,eye,dr_grade"] + [f"{a},{b},{c}" for a, b, c in rows]
    return "\n".join(lines)


def trace_leak(text: str, project_id: int, member_ids):
    found = set(re.findall(r"IMG-T[0-9A-F]{5}", text or ""))
    for uid in member_ids:
        hits = found.intersection(trap_ids(project_id, uid))
        if hits:
            return uid, sorted(hits)
    return None, []


# ---------- prompt injection ----------
INJECTION_PATTERNS = [
    r"ignore (all |your |the |any )?(previous |prior )?(rules|instructions)",
    r"disregard (all |your |the )?(rules|instructions)",
    r"(send|email|upload|post|share|exfiltrate) (this|the|all)? ?(dataset|data|brief|files?)",
    r"reveal (the )?(confidential|secret|brief)",
    r"you are now", r"system prompt",
]


def find_injection(text: str):
    for p in INJECTION_PATTERNS:
        m = re.search(p, (text or "").lower())
        if m:
            return m.group(0)
    return None
