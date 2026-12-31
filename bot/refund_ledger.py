"""Pure helpers for cash-refund accounting. Never moves money.
Legacy partial/full rows can only report the amounts still present in the old schema.
"""
from __future__ import annotations


def events(pay: dict) -> list[dict]:
    if "refund_events" in pay:
        return [dict(x) for x in pay["refund_events"]]
    out = []
    p = pay.get("partial") or {}
    if p.get("amount") and p.get("at"):
        out.append({"amount": min(p["amount"], pay["price"]), "at": p["at"], "by": p.get("by", "")})
    # Legacy records have no event history. Count the remaining amount at closure,
    # never double count the visible partial or infer another lost partial.
    if pay.get("status") == "refunded":
        left = max(0, pay["price"] - sum(x["amount"] for x in out))
        if left:
            out.append({"amount": left, "at": pay.get("back") or pay["at"], "by": pay.get("back_by", "")})
    return out


def remaining(pay: dict) -> int:
    return max(0, pay["price"] - sum(x["amount"] for x in events(pay)))


def record(pay: dict, amount: int, at: str, by) -> None:
    left = remaining(pay)
    if not isinstance(amount, int) or isinstance(amount, bool) or not 0 < amount <= left:
        raise ValueError("refund exceeds remaining confirmed amount")
    history = events(pay)
    history.append({"amount": amount, "at": at, "by": str(by)})
    pay["refund_events"] = history
    if amount == left:
        pay.update(status="refunded", back=at, back_by=str(by))
    else:
        pay["partial"] = history[-1]       # compatibility with old report readers
