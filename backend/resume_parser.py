"""Reads an uploaded resume and pulls out who the person is: skills, education,
past work, projects and certifications. Uses Gemini when a key is set; otherwise a
built-in rule-based reader, so it always works offline."""
import io
import logging
import re
import zipfile

import ai

SKILLS = [
    # programming
    "python", "java", "c++", "c#", "javascript", "typescript", "golang", "rust", "kotlin", "swift", "matlab", "sql",
    # web and mobile
    "react", "node.js", "express", "django", "flask", "fastapi", "html", "css", "tailwind", "next.js", "android", "flutter",
    "web development", "rest api",
    # data and ai
    "machine learning", "deep learning", "computer vision", "nlp", "natural language processing", "pytorch", "tensorflow",
    "keras", "scikit-learn", "opencv", "pandas", "numpy", "data analysis", "data cleaning", "statistics", "image processing",
    "image preprocessing", "generative ai", "llm", "transformers", "tflite", "edge ai", "model evaluation", "retinal imaging",
    "power bi", "tableau", "excel",
    # cloud and tools
    "aws", "azure", "gcp", "docker", "kubernetes", "git", "github", "linux", "mongodb", "mysql", "postgresql", "firebase",
    # other
    "iot", "arduino", "raspberry pi", "embedded systems", "blockchain", "cybersecurity", "ui/ux", "figma",
    "technical writing", "research", "project management", "communication", "leadership",
]

SECTION_WORDS = {
    "education": ["education", "academic", "qualification"],
    "experience": ["experience", "work experience", "employment", "internship", "internships", "professional experience"],
    "projects": ["projects", "project work", "academic projects", "personal projects"],
    "skills": ["skills", "technical skills", "core skills", "technologies"],
    "certifications": ["certifications", "certificates", "courses", "achievements", "awards"],
    "summary": ["summary", "objective", "profile", "about me", "career objective"],
}


MAX_DOCX_XML = 5 * 1024 * 1024  # bytes of unpacked document text we are willing to read

def extract_text(raw: bytes, mime: str) -> str:
    if mime == "application/pdf":
        try:
            from pypdf import PdfReader
        except ImportError:
            return ""
        try:
            reader = PdfReader(io.BytesIO(raw))
            return "\n".join((page.extract_text() or "") for page in reader.pages[:6])
        except Exception:  # a damaged PDF: keep the upload, read no text, but leave a trace in the log
            logging.getLogger("researchvault.resume").warning("Could not read text from a PDF resume", exc_info=True)
            return ""
    if mime.endswith("wordprocessingml.document"):  # .docx
        try:
            with zipfile.ZipFile(io.BytesIO(raw)) as z:
                # A small .docx can unpack to gigabytes (a "zip bomb"); read at most 5 MB of its text.
                if z.getinfo("word/document.xml").file_size > MAX_DOCX_XML:
                    logging.getLogger("researchvault.resume").warning("DOCX resume too large when unpacked; text not read")
                    return ""
                with z.open("word/document.xml") as f:
                    xml = f.read(MAX_DOCX_XML + 1).decode("utf-8", "ignore")
            xml = re.sub(r"</w:p>", "\n", xml)
            return re.sub(r"<[^>]+>", "", xml)
        except Exception:
            logging.getLogger("researchvault.resume").warning("Could not read text from a DOCX resume", exc_info=True)
            return ""
    return ""  # old .doc files are not read


def _heading(line: str):
    clean = re.sub(r"[^a-z ]", "", line.lower()).strip()
    if not clean or len(clean) > 30:
        return None
    for key, words in SECTION_WORDS.items():
        if clean in words or any(clean.startswith(w) for w in words):
            return key
    return None


def _sections(text: str):
    out, cur = {}, "top"
    for line in [l.strip(" •·-–\t") for l in text.splitlines()]:
        if not line:
            continue
        h = _heading(line)
        if h:
            cur = h
            continue
        out.setdefault(cur, []).append(line)
    return out


def _find_skills(text: str):
    low = " " + re.sub(r"\s+", " ", text.lower()) + " "
    found = []
    for s in SKILLS:
        pat = r"(?<![a-z0-9+#])" + re.escape(s) + r"(?![a-z0-9+#])"
        if re.search(pat, low):
            found.append(s)
    return found


def rule_based(text: str):
    sec = _sections(text)
    top = sec.get("top", [])
    email = re.search(r"[\w.+-]+@[\w-]+\.[\w.]+", text)
    phone = re.search(r"(\+?\d[\d\s-]{8,}\d)", text)
    links = re.findall(r"(?:linkedin\.com|github\.com)/[\w\-/]+", text, re.I)
    name = next((l for l in top if 2 <= len(l.split()) <= 4 and not re.search(r"[@\d|]", l)), "")
    cgpa = re.search(r"(?:cgpa|gpa)[^\d]{0,6}(\d{1,2}(?:\.\d{1,2})?)", text, re.I)
    years = sorted({int(y) for y in re.findall(r"\b(20\d{2}|19\d{2})\b", text)})

    def is_header(line):
        if line.endswith("."):
            return False
        return bool(re.search(r"\b(19|20)\d{2}\b|present|current", line, re.I)) or len(line.split()) <= 6

    def entries(key, n=6):
        out = []
        for l in sec.get(key, []):
            if is_header(l) or not out:
                out.append({"header": l, "details": []})
            else:
                out[-1]["details"].append(l)
        return [{"header": e["header"][:200], "details": " ".join(e["details"])[:400]} for e in out[:n]]

    def lines(key, n=6):
        return [l[:200] for l in sec.get(key, [])[:n]]

    summary_lines = sec.get("summary", [])
    return {
        "name": name,
        "email": email.group(0) if email else "",
        "phone": phone.group(0).strip() if phone else "",
        "links": links[:3],
        "summary": " ".join(summary_lines)[:400],
        "skills": _find_skills(text),
        "education": lines("education", 4),
        "experience": entries("experience", 6),
        "projects": entries("projects", 6),
        "certifications": lines("certifications", 6),
        "cgpa": cgpa.group(1) if cgpa else "",
        "years": [years[0], years[-1]] if years else [],
    }


def analyse(text: str):
    """Returns a structured profile and where it came from."""
    if not text.strip():
        return None
    system = ("You read resumes. Return JSON only with keys: name, headline (one line), summary (2 sentences), "
              "skills (list of short lowercase skills), education (list of strings: degree, institution, years, score), "
              "experience (list of objects: role, organisation, period, details), projects (list of objects: title, details), "
              "certifications (list of strings). Use only facts in the resume. Never invent anything.")
    out = ai.gemini("Resume text:\n<resume>\n" + text[:12000] + "\n</resume>", system, want_json=True)
    data = ai.parse_json_object(out)
    if data and isinstance(data.get("skills", []), list):
        data["skills"] = sorted({s.strip().lower() for s in data.get("skills", []) if isinstance(s, str) and s.strip()})
        data["source"] = "gemini"
        return data
    rb = rule_based(text)
    exp = []
    for e in rb["experience"]:
        parts = [x.strip() for x in e["header"].split(",")]
        period = ", ".join(x for x in parts[1:] if re.search(r"\b(19|20)\d{2}\b|present|current", x, re.I))
        org = ", ".join(x for x in parts[1:] if x not in period)
        exp.append({"role": parts[0], "organisation": org, "period": period, "details": e["details"]})
    proj = [{"title": p["header"], "details": p["details"]} for p in rb["projects"]]
    edu = rb["education"] + ([f"CGPA {rb['cgpa']}"] if rb["cgpa"] and not any("gpa" in e.lower() for e in rb["education"]) else [])
    headline = (exp[0]["role"] + (" at " + exp[0]["organisation"] if exp and exp[0]["organisation"] else "")) if exp else ""
    return {"name": rb["name"], "headline": headline, "summary": rb["summary"], "skills": rb["skills"],
            "education": edu, "experience": exp, "projects": proj, "certifications": rb["certifications"],
            "contact": {"email": rb["email"], "phone": rb["phone"], "links": rb["links"]}, "source": "built-in"}
