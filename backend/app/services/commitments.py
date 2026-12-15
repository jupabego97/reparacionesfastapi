"""Política de atención. No escribe en la base ni depende de FastAPI."""

from datetime import datetime, timedelta

ESCALATE_AFTER = timedelta(hours=24)
IDLE_AFTER = timedelta(hours=48)
NEAR = timedelta(hours=2)


def assess(item, now, active_ids, *, last=None, blocked=False, priority="media"):
    due = datetime.fromisoformat(item["due"])
    reasons = []
    owner = item.get("owner")
    orphan = owner not in active_ids
    late = now > due
    idle = bool(last and now - datetime.fromisoformat(last) >= IDLE_AFTER)
    if late:
        reasons.append("Vencido ≥ 24 h" if now - due >= ESCALATE_AFTER else "Plazo vencido")
    elif due - now <= NEAR:
        reasons.append("Vence en 2 h o menos")
    if orphan:
        reasons.append("Responsable inactivo" if owner else "Falta responsable")
    if blocked:
        reasons.append("Equipo bloqueado")
    if idle:
        reasons.append("48 h sin seguimiento")
    if priority == "alta":
        reasons.append("Prioridad alta")
    escalated = now - due >= ESCALATE_AFTER or idle or (late and (orphan or blocked))
    if escalated:
        rank = 0
    elif late:
        rank = 1
    elif orphan or blocked or due - now <= NEAR:
        rank = 2
    elif priority == "alta" or due.date() == now.date():
        rank = 3
    else:
        rank = 4
    return {
        "rank": rank,
        "reasons": reasons,
        "orphan": orphan,
        "escalated": escalated,
        "idle": idle,
    }


def plan(row, clock, active_ids):
    """Genera señales efímeras por compromiso, incluso si comparten orden."""
    if row["status"] == "listos":
        return row
    now = datetime.fromisoformat(clock)
    common = dict(blocked=bool(row["blocked"]), priority=row["priority"])
    row["attention"] = assess(row, now, active_ids, last=row.get("activity"), **common)
    row["tasks"] = [
        task if task.get("done") else dict(task, attention=assess(task, now, active_ids, **common))
        for task in row.get("tasks", [])
    ]
    return row
