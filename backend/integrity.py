"""Integrity checks: similarity (TF-IDF + cosine), trap records for leak tracing,
and prompt-injection detection. Pure Python, no extra installs."""
import hashlib
import hmac
import math
import re
from collections import Counter

from auth import SECRET as _AUTH_SECRET


def _auth_secret():
    return _AUTH_SECRET

# Derived from the server's secret (see auth.py), never stored with the data it protects.
MARK_KEY = hmac.new(_auth_secret().encode(), b"researchvault-leak-marks-v1", hashlib.sha256).digest()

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


def _mark(text: str) -> str:
    """Keyed fingerprint for watermarks and trap rows. Keyed with a server secret so that nobody can compute
    another member's marks from their user id and plant them in a "leaked" file to frame them."""
    return hmac.new(MARK_KEY, text.encode(), hashlib.sha256).hexdigest().upper()


def trap_ids(project_id: int, user_id: int):
    h = _mark(f"trap:{project_id}:{user_id}")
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


# ---------- per-viewer copy IDs and invisible fingerprints (PoC leak tracing) ----------
ZW0, ZW1, ZWM = "​", "‌", "⁠"   # zero-width space / non-joiner / word joiner


def copy_id(kind: str, project_id: int, user_id: int, alias: str) -> str:
    tag = (alias or "X").replace("Student ", "").replace("Expert ", "").replace(" ", "")[:3].upper() or "X"
    return f"COPY-{tag}-{_mark(f'{kind}:{project_id}:{user_id}')[:4]}"


def zw_encode(s: str) -> str:
    bits = "".join(f"{b:08b}" for b in s.encode())
    return ZWM + "".join(ZW1 if c == "1" else ZW0 for c in bits) + ZWM


def zw_decode_all(text: str):
    out = []
    for chunk in re.findall(ZWM + "([" + ZW0 + ZW1 + "]+)" + ZWM, text or ""):
        bits = "".join("1" if c == ZW1 else "0" for c in chunk)
        try:
            out.append(bytes(int(bits[i:i + 8], 2) for i in range(0, len(bits) - len(bits) % 8, 8)).decode())
        except (ValueError, UnicodeDecodeError):
            pass
    return out


COPY_RE = re.compile(r"COPY-[A-Z0-9]{1,3}-[0-9A-F]{4}")


def find_copy_ids(text: str):
    """Returns (visible ids, invisible ids) found in a leaked text."""
    visible = sorted(set(COPY_RE.findall(text or "")))
    hidden = sorted({c for c in zw_decode_all(text) if COPY_RE.fullmatch(c)})
    return visible, hidden


def watermarked_dataset(project_id: int, user_id: int, cid: str, alias: str, issued: str) -> str:
    """CSV copy: a visible watermark header, the copy ID hidden with zero-width characters inside data cells,
    and two trap rows that exist only in this copy. Stripping the header leaves the other two marks."""
    t1, t2 = trap_ids(project_id, user_id)
    rows = list(BASE_ROWS)
    rows.insert(4, (t1, "left", 1))
    rows.insert(9, (t2, "right", 3))
    mark = zw_encode(cid)
    head = ["# RESEARCHVAULT AI · CONFIDENTIAL DATASET COPY",
            f"# Project RV-{project_id:03d} · Viewer {alias} · Copy ID {cid} · Issued {issued}",
            "# Every copy is fingerprinted and every download is logged. Do not share."]
    body = ["image_id,eye,dr_grade"] + [f"{a},{b + (mark if i % 5 == 2 else '')},{c}" for i, (a, b, c) in enumerate(rows)]
    return "\n".join(head + body)


# ---------- AI-content analysis (heuristic PoC; it cannot prove who or what wrote a text) ----------
AI_PHRASES = ["delve", "it is important to note", "in conclusion", "furthermore", "moreover", "overall,", "plays a crucial role",
              "a comprehensive", "leverage", "robust", "seamless", "in today's", "additionally", "ensure that", "various",
              "enhance", "notably", "in summary", "valuable insights", "landscape", "pivotal", "utilize", "it is worth noting",
              "crucial", "a wide range of", "significantly", "holistic", "streamline"]
LEVELS = {"none": (0, 0), "low": (1, 30), "medium": (31, 60), "high": (61, 100)}


def level_for(ai_pct: int) -> str:
    return next(k for k, (lo, hi) in LEVELS.items() if lo <= ai_pct <= hi)


def ai_content(text: str, declared: str, agent_assisted: bool):
    """Combines several weak signals into a likelihood. It never decides anything: a mismatch with the
    author's declaration only asks a human to review."""
    words = re.findall(r"[A-Za-z']+", text or "")
    n = len(words)
    sents = [s for s in re.split(r"(?<=[.!?])\s+", (text or "").strip()) if len(s.split()) >= 3]
    signals, score = [], 0.0
    if len(sents) >= 3:
        lens = [len(s.split()) for s in sents]
        mean = sum(lens) / len(lens)
        cv = math.sqrt(sum((x - mean) ** 2 for x in lens) / len(lens)) / mean if mean else 1
        if cv < 0.35:
            score += 30 * (0.35 - cv) / 0.35 + 10
            signals.append(f"Unusually uniform sentence length (variation {cv:.2f})")
    low = (text or "").lower()
    hits = [p for p in AI_PHRASES if p in low]
    if hits:
        score += min(35, 12 * len(hits) * (100 / max(n, 40)))
        signals.append("AI-typical phrasing: " + ", ".join(f"“{h}”" for h in hits[:5]))
    if n >= 40 and not re.search(r"\b(we|i|our|my|us)\b", low):
        score += 10
        signals.append("Impersonal text with no first person")
    if n >= 40 and not re.search(r"\b\w+'(t|s|re|ve|ll|d)\b", low):
        score += 5
        signals.append("No contractions")
    avg = sum(len(w) for w in words) / n if n else 0
    if avg > 5.6:
        score += 8
        signals.append(f"Long average word length ({avg:.1f} letters)")
    likelihood = round(min(0.95, max(0.03, 1 / (1 + math.exp(-(score - 30) / 9)))), 2)  # never claims certainty
    if n < 25:
        likelihood = round(min(likelihood, 0.5), 2)
    confidence = "Low" if n < 60 else "Medium"
    signals.append(f"Heuristic classifier (PoC): {round(likelihood * 100)}% from {n} words")
    if agent_assisted:
        signals.append("Agent action log: this work came from an approved agent output")
    signals.append(f"Declared AI assistance: {declared.title()}")
    review = likelihood >= 0.6 and declared in ("none", "low") and not agent_assisted
    return {"likelihood": likelihood, "confidence": confidence, "signals": signals,
            "review": "required" if review else "not_needed",
            "status": ("Human review required: the analysis suggests more AI help than declared. No penalty is applied."
                       if review else "Consistent with the declaration")}


# ---- Sprint evidence: results are read from the contributions as they are made ----
CMP_RE = re.compile(r"(≥|≤|>=|<=|<|>|under|below|over|above|at least|at most)", re.I)
EV_STOP = STOP | {"with", "included", "works", "photos", "app", "under", "below", "over", "above", "least", "most", "using"}


def _num(s):
    try:
        return float(s.replace(",", ""))
    except ValueError:
        return None


def _unit_pattern(target: str):
    """What a result for this target looks like in text: a regex whose group 1 is the number, and a display format."""
    t = target.lower()
    if "%" in t:
        return r"(\d+(?:\.\d+)?)\s*%", "{}%"
    if "₹" in t or "rs" in t.split() or "cost" in t or "price" in t:
        return r"(?:₹|rs\.?|inr)\s*([\d,]+(?:\.\d+)?)", "₹{}"
    if re.search(r"\d\s*(s|sec|secs|seconds)\b", t):
        return r"(\d+(?:\.\d+)?)\s*(?:s|sec|secs|seconds)\b", "{} s"
    m = re.search(r"\d[\d,.]*\s+([a-z]+)", t)
    if m:
        word = m.group(1)
        if word in ("failure",):  # "10 failure cases": count the last word
            word = t.split()[-1]
        return r"(\d+(?:\.\d+)?)\s*(?:[a-z-]+\s+)?" + re.escape(word.rstrip("s")) + r"s?\b", "{} " + word
    return None, None


def _sentences(text):
    return [s.strip() for s in re.split(r"(?<=[.!?])\s+|\n+", text) if s.strip()]


def extract_evidence(targets, title: str, text: str):
    """For each sprint target, find a value in this contribution that shows the result.
    Returns {target: {"value", "snippet", "meets"}} for the targets it found. A human always confirms at submit."""
    out = {}
    full = f"{title}. {text}"
    sents = _sentences(full)
    for target in targets:
        tl = target.lower()
        if "report" in tl and "included" in tl:
            hit = next((s for s in sents if re.search(r"\breport\b", s, re.I)), None)
            if hit:
                out[target] = {"value": "Yes", "snippet": hit[:140], "meets": True}
            continue
        if target.startswith("Documented method"):
            continue
        pat, fmt = _unit_pattern(target)
        label = CMP_RE.split(target)[0]
        keys = [w for w in tokens(label) if w not in EV_STOP and len(w) > 2]
        cmp_m = CMP_RE.search(target)
        thr_m = re.search(r"([\d,]+(?:\.\d+)?)", target[cmp_m.end():]) if cmp_m else None
        thr = _num(thr_m.group(1)) if thr_m else None
        found = None
        if pat:
            # Prefer a sentence that names the target (for example "accuracy"), else any sentence with the right unit.
            ranked = sorted(sents, key=lambda s: -sum(k in s.lower() for k in keys))
            for s in ranked:
                if keys and not any(k in s.lower() for k in keys) and cmp_m and not fmt.startswith("₹"):
                    continue
                mm = re.search(pat, s, re.I)
                if mm:
                    found = (mm.group(1), s)
                    break
        if found:
            v = _num(found[0])
            meets = None
            if cmp_m and v is not None and thr is not None:
                op = cmp_m.group(1).lower()
                meets = v >= thr if op in ("≥", ">=", ">", "over", "above", "at least") else v <= thr
            elif not cmp_m and v is not None and thr is not None and re.search(r"under|below", tl):
                meets = v <= thr
            value = fmt.format(found[0])
            if not cmp_m:
                value = ("Yes, " if meets is not False else "No, ") + value
            out[target] = {"value": value, "snippet": found[1][:140], "meets": meets}
        elif not cmp_m and keys:
            # A yes/no target (for example "App demo on a ₹6,000 phone"): most of its words in one sentence counts as a claim.
            best = max(sents, key=lambda s: sum(k in s.lower() for k in keys), default="")
            if best and sum(k in best.lower() for k in keys) >= max(2, round(len(keys) * 0.6)):
                out[target] = {"value": "Yes", "snippet": best[:140], "meets": True}
    return out


def meets_target(target: str, value: str):
    """True/False when a typed value can be compared with the target's number, else None."""
    cmp_m = CMP_RE.search(target)
    thr_m = re.search(r"([\d,]+(?:\.\d+)?)", target[cmp_m.end():]) if cmp_m else None
    val_m = re.search(r"([\d,]+(?:\.\d+)?)", value or "")
    if not (cmp_m and thr_m and val_m):
        return None
    v, thr = _num(val_m.group(1)), _num(thr_m.group(1))
    if v is None or thr is None:
        return None
    return v >= thr if cmp_m.group(1).lower() in ("≥", ">=", ">", "over", "above", "at least") else v <= thr
