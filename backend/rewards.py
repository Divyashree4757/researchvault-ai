"""Split engine. Every rupee comes with a sentence explaining it.

Order: platform fee -> AI compute reserve -> expert role share of the rest ->
student pool (part equal, part by the expert's blind review weights).
With the charter defaults and weights 0.5 / 0.3 / 0.2 on Rs 1,00,000 this gives
Rs 25,783 / 18,643 / 15,074 to students and Rs 25,500 to the expert (handout example).
"""
import math


def inr(n) -> str:
    n = int(round(n))
    s = str(abs(n))
    if len(s) > 3:
        head, tail = s[:-3], s[-3:]
        parts = []
        while len(head) > 2:
            parts.insert(0, head[-2:])
            head = head[:-2]
        if head:
            parts.insert(0, head)
        s = ",".join(parts) + "," + tail
    return ("-" if n < 0 else "") + "₹" + s


def split(amount: int, rules: dict, expert_ids: list, student_weights: dict):
    """student_weights: {user_id: weight between 0 and 1, summing to 1}."""
    fee = amount * rules.get("platform", 10) / 100
    ai = amount * rules.get("ai_reserve", 5) / 100
    rest = amount - fee - ai
    expert_total = rest * rules.get("expert", 30) / 100 if expert_ids else 0
    pool = rest - expert_total
    students = [u for u, w in student_weights.items()]
    equal_pct = rules.get("equal", 40)
    equal_each = (pool * equal_pct / 100 / len(students)) if students else 0
    weighted = pool * (100 - equal_pct) / 100

    lines = [
        {"user_id": None, "label": "Platform fee", "amount": round(fee),
         "explanation": f"{rules.get('platform', 10)}% of {inr(amount)}"},
        {"user_id": None, "label": "AI compute reserve", "amount": round(ai),
         "explanation": f"{rules.get('ai_reserve', 5)}% of {inr(amount)}; covers agent cost, AI does not earn"},
    ]
    for eid in expert_ids:
        lines.append({"user_id": eid, "label": "Expert", "amount": math.floor(expert_total / len(expert_ids)),
                      "explanation": f"{rules.get('expert', 30)}% role share of {inr(rest)}"
                                     + (f" split {len(expert_ids)} ways" if len(expert_ids) > 1 else "")})
    for uid in students:
        w = student_weights[uid]
        lines.append({"user_id": uid, "label": "Student", "amount": math.floor(equal_each + weighted * w + 1e-6),
                      "explanation": f"{inr(equal_each)} equal share + {round(w, 2)} × {inr(weighted)} by blind review weight"})
    # Put any rounding remainder on the smallest share so the total is exact.
    diff = int(round(amount)) - sum(l["amount"] for l in lines)
    if diff and len(lines) > 2:
        smallest = min(lines[2:], key=lambda l: l["amount"])
        smallest["amount"] += diff
    return lines
