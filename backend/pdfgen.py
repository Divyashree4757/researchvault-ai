"""A tiny PDF writer for watermarked previews and deliverables (no extra installs).
Each page carries a visible diagonal watermark, a footer with the viewer's copy ID, invisible text with the
same ID (text render mode 3) and the copy ID in the document metadata."""
import textwrap

SUBS = {"₹": "Rs ", "≥": ">=", "≤": "<=", "·": "-", "–": "-", "—": "-", "×": "x", "→": "->", "“": '"', "”": '"', "’": "'", "‘": "'", "…": "..."}


def clean(s: str) -> str:
    for a, b in SUBS.items():
        s = s.replace(a, b)
    s = "".join(ch if 32 <= ord(ch) < 127 else "?" for ch in s)
    return s.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


def make_pdf(title: str, lines: list, watermark: str, footer: str, hidden: str, subject: str) -> bytes:
    wrapped = []
    for ln in lines:
        wrapped += textwrap.wrap(ln, 92) or [""]
    pages = [wrapped[i:i + 44] for i in range(0, max(len(wrapped), 1), 44)] or [[]]
    objs = ["<< /Type /Catalog /Pages 2 0 R >>", None, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
            "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>"]
    kids = []
    for pi, page in enumerate(pages):
        ops = ["q 0.86 g BT /F2 30 Tf 0.7071 0.7071 -0.7071 0.7071 110 220 Tm (" + clean(watermark) + ") Tj ET Q",
               "q 0.86 g BT /F2 30 Tf 0.7071 0.7071 -0.7071 0.7071 110 470 Tm (" + clean(watermark) + ") Tj ET Q",
               ]
        y = 790
        for tl in textwrap.wrap(title, 62):
            ops.append(f"BT /F2 15 Tf 50 {y} Td (" + clean(tl) + ") Tj ET")
            y -= 19
        y -= 6
        for ln in page:
            ops.append(f"BT /F1 10 Tf 50 {y} Td (" + clean(ln) + ") Tj ET")
            y -= 15
        ops.append("BT /F1 8 Tf 50 28 Td (" + clean(f"{footer} - page {pi + 1} of {len(pages)}") + ") Tj ET")
        ops.append("BT 3 Tr /F1 6 Tf 50 14 Td (" + clean(hidden) + ") Tj ET")
        stream = "\n".join(ops).encode("latin-1")
        objs.append(f"<< /Length {len(stream)} >>\nstream\n".encode("latin-1") + stream + b"\nendstream")
        content_ref = len(objs)
        objs.append(f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents {content_ref} 0 R >>")
        kids.append(len(objs))
    objs[1] = f"<< /Type /Pages /Kids [{' '.join(f'{k} 0 R' for k in kids)}] /Count {len(kids)} >>"
    objs.append(f"<< /Title ({clean(title)}) /Subject ({clean(subject)}) /Producer (ResearchVault AI) >>")
    info = len(objs)
    out, offsets = bytearray(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n"), []
    for i, o in enumerate(objs, 1):
        offsets.append(len(out))
        body = o if isinstance(o, bytes) else o.encode("latin-1")
        out += f"{i} 0 obj\n".encode() + body + b"\nendobj\n"
    xref = len(out)
    out += f"xref\n0 {len(objs) + 1}\n0000000000 65535 f \n".encode()
    for off in offsets:
        out += f"{off:010d} 00000 n \n".encode()
    out += f"trailer\n<< /Size {len(objs) + 1} /Root 1 0 R /Info {info} 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode()
    return bytes(out)
