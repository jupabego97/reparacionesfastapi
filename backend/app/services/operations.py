"""Estado operativo adicional. Las órdenes antiguas se proyectan sin escribir en ellas."""

from datetime import UTC, timedelta
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from sqlalchemy import JSON, ForeignKey, String, Table, UniqueConstraint
from sqlalchemy.orm import Mapped, Session, mapped_column

from app.core.database import Base
from app.services.workshop import now

BOGOTA = ZoneInfo("America/Bogota")
STEPS = {
    "recibido": "Verificar recepción y asignar diagnóstico",
    "diagnostico": "Documentar diagnóstico y propuesta",
    "aprobacion": "Confirmar respuesta del cliente",
    "repuesto": "Confirmar llegada del repuesto",
    "reparacion": "Completar intervención",
    "calidad": "Verificar funcionamiento y accesorios",
    "entrega": "Avisar al cliente y coordinar entrega",
    "devolucion": "Coordinar devolución sin reparación",
    "entregado": "Entrega registrada",
    "devuelto": "Devuelto sin reparar",
}
DEFAULT = {
    "ingresado": "recibido",
    "diagnosticada": "diagnostico",
    "para_entregar": "entrega",
    "listos": "entregado",
}
FLOW = {
    "recibido": ["diagnostico"],
    "diagnostico": ["aprobacion", "repuesto", "reparacion", "devolucion"],
    "aprobacion": ["repuesto", "reparacion", "devolucion", "diagnostico"],
    "repuesto": ["reparacion", "diagnostico", "devolucion"],
    "reparacion": ["calidad", "repuesto", "diagnostico", "devolucion"],
    "calidad": ["entrega", "reparacion"],
    "entrega": ["entregado", "reparacion"],
    "devolucion": ["devuelto", "diagnostico"],
    "entregado": [],
    "devuelto": [],
}


class Directory(Base):
    __tablename__ = "nano_ops_directory"
    __table_args__ = (UniqueConstraint("kind", "identity"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    kind: Mapped[str] = mapped_column(String(20))
    identity: Mapped[str] = mapped_column(String(300))
    label: Mapped[str] = mapped_column(String(250))


class Ops(Base):
    __tablename__ = "nano_ops_orders"
    card_id: Mapped[int] = mapped_column(
        ForeignKey("repair_cards.id", ondelete="CASCADE"), primary_key=True
    )
    version: Mapped[int] = mapped_column(default=0)
    data: Mapped[dict] = mapped_column(JSON, default=dict)


class Event(Base):
    __tablename__ = "nano_ops_events"
    id: Mapped[int] = mapped_column(primary_key=True)
    card_id: Mapped[int] = mapped_column(
        ForeignKey("repair_cards.id", ondelete="CASCADE"), index=True
    )
    data: Mapped[dict] = mapped_column(JSON)


def create_tables(conn):
    for model in (Directory, Ops, Event):
        table = model.__table__
        assert isinstance(table, Table)
        table.create(conn, checkfirst=True)


def local_time():
    return now().replace(tzinfo=UTC).astimezone(BOGOTA).replace(tzinfo=None)


def stamp():
    return local_time().isoformat(timespec="minutes")


def project(card, ops, file):
    data = dict(ops.data) if ops else {}
    if data.get("status") != card.status:
        for field in ("due", "task", "owner", "quality", "since", "manual", "activity"):
            data.pop(field, None)
        data["phase"] = DEFAULT.get(card.status, "diagnostico")
    phase = data["phase"]
    if (
        phase in ("diagnostico", "aprobacion")
        and file
        and file.decision in ("aprobada", "rechazada", "pendiente")
    ):
        phase = "aprobacion"
    data["phase"] = phase
    data["status"] = card.status
    # Conserva plazos y acciones personalizados anteriores a la introducción de manual.
    deadline = card.due_date.date().isoformat() + "T18:00"
    if "manual" not in data:
        data["manual"] = data.get("due", deadline) != deadline or (
            "task" in data and data["task"] not in STEPS.values()
        )
    if not data["manual"]:
        data["due"] = deadline
        data["task"] = STEPS[phase]
    if not data.get("owner"):
        data["owner"] = card.assigned_to
    data.setdefault("due", card.due_date.date().isoformat() + "T18:00")
    data.setdefault("task", STEPS[phase])
    if (
        phase == "aprobacion"
        and not data["manual"]
        and file
        and file.decision == "aprobada"
        and data["task"] == STEPS["aprobacion"]
    ):
        data["task"] = "Programar reparación o solicitar repuesto"
    if not data["manual"] and phase == "aprobacion" and file and file.decision == "rechazada":
        data["task"] = STEPS["devolucion"]
    if not data["manual"] and card.blocked_at:
        data["task"] = "Resolver bloqueo y confirmar próximo paso"
    elif not data["manual"] and phase == "calidad" and data.get("quality"):
        data["task"] = "Pasar a entrega y avisar al cliente"
    if card.status == "listos":
        data.update(due=None, task=STEPS[phase])
    return data


def log(db, card, user, action, **fields):
    db.add(
        Event(
            card_id=card.id,
            data={"at": stamp(), "by": user.full_name or user.username, "action": action, **fields},
        )
    )


def identify(db: Session, kind: str, key: str, label: str):
    normalized = " ".join(key.upper().split())[:300]
    if not normalized:
        return None
    item = db.query(Directory).filter_by(kind=kind, identity=normalized).first()
    if not item:
        from sqlalchemy.exc import IntegrityError

        try:
            with db.begin_nested():
                item = Directory(kind=kind, identity=normalized, label=label[:250])
                db.add(item)
                db.flush()
        except IntegrityError:
            item = db.query(Directory).filter_by(kind=kind, identity=normalized).one()
    return item.id


def identities(db, card, file):
    digits = "".join(x for x in (card.whatsapp_number or "") if x.isdigit())
    if len(digits) == 12 and digits.startswith("57"):
        digits = digits[2:]
    name = (card.owner_name or "").strip()
    client = (
        identify(db, "cliente", f"{digits}|{name}", name) if name and len(digits) >= 7 else None
    )
    equipment = None
    if file and file.serial:
        brand = file.data.get("marca", "")
        equipment = identify(db, "equipo", f"{brand}|{file.serial}", f"{brand} {file.serial}")
    return {"client": client, "device": equipment}


def advance(db, card, data, file, target, user, note):
    from app.services.workflow import _move_card_status

    phase = data["phase"]
    if target not in FLOW[phase] or card.blocked_at:
        raise HTTPException(409, "Movimiento no permitido o equipo bloqueado.")
    if (
        target in ("reparacion", "repuesto", "calidad", "entrega", "entregado")
        and file
        and file.decision in ("rechazada", "pendiente")
    ):
        raise HTTPException(409, "Revisa la autorización de la propuesta antes de intervenir.")
    if target == "entrega" and not data.get("quality"):
        raise HTTPException(409, "Falta registrar el control de calidad.")
    if target == "devolucion" and not note:
        raise HTTPException(422, "Indica el motivo de devolución.")
    desired = {
        "entrega": "para_entregar",
        "entregado": "listos",
        "devuelto": "listos",
        "devolucion": "para_entregar",
    }.get(target, "diagnosticada")
    if target == "devolucion" and card.status == "ingresado":
        raise HTTPException(409, "Abre el diagnóstico antes de registrar la devolución.")
    if desired != card.status:
        _move_card_status(db, card, desired, user, guided=True)
    log(
        db,
        card,
        user,
        "Etapa",
        previous=phase,
        value=target,
        note=note,
        task=data["task"],
        due=data["due"],
        owner=data["owner"],
    )
    if target in ("reparacion", "diagnostico", "calidad"):
        data.pop("quality", None)
    if desired == "listos":
        data.update(location="", verified=None)
    data.update(
        manual=False,
        phase=target,
        status=card.status,
        task=STEPS[target],
        since=stamp(),
        due=card.due_date.date().isoformat() + "T18:00",
        owner=data.get("owner") or card.assigned_to,
    )


def summary(card, ops, file, admin):
    state = project(card, ops, file)
    entered = {
        "diagnosticada": card.diagnosticada_date,
        "para_entregar": card.para_entregar_date,
    }.get(card.status) or card.ingresado_date or card.start_date
    dates = [entered, file.decided if file else None]
    activity = [d.replace(tzinfo=UTC).astimezone(BOGOTA).replace(tzinfo=None).isoformat(timespec="minutes")
                for d in dates if d]
    activity.extend(state[k] for k in ("activity", "since", "contact") if state.get(k))
    state["activity"] = max(activity)
    sheet = file.data if file else {}
    days = sheet.get("garantia", 0)
    expires = None
    if card.entregados_date and days and card.status == "listos" and state["phase"] != "devuelto":
        expires = (
            card.entregados_date.replace(tzinfo=UTC).astimezone(BOGOTA).date()
            + timedelta(days=days)
        ).isoformat()
    money = {}
    if admin:
        cost = sum(p["costo"] * p["cantidad"] for p in sheet.get("repuestos", []))
        cost += sheet.get("mano_obra", 0) + sheet.get("transporte", 0) + sheet.get("insumos", 0)
        money = {
            "cost": cost,
            "amount": card.final_cost,
            "paid": sheet.get("pagado"),
            "minutes": sheet.get("minutos", 0),
            "quote": sheet.get("precio", 0),
        }
    return {
        "id": card.id,
        "name": card.owner_name or "Cliente",
        "phone": card.whatsapp_number or "",
        "equipment": " ".join(sheet.get(k, "") for k in ("marca", "modelo", "serial")).strip(),
        "problem": (card.problem or "")[:180],
        "blocked": (card.blocked_reason or "Sin motivo registrado") if card.blocked_at else None,
        "priority": card.priority,
        "technician": card.assigned_name,
        "deadline": card.due_date.date().isoformat(),
        "start": card.start_date.date().isoformat(),
        "decision": file.decision if file else "borrador",
        "origin": sheet.get("origen"),
        "parts": [
            dict(nombre=p["nombre"], cantidad=p["cantidad"]) for p in sheet.get("repuestos", [])
        ],
        "expires": expires,
        "version": ops.version if ops else 0,
        "fileVersion": file.revision if file else 0,
        "next": [
            target
            for target in FLOW[state["phase"]]
            if not (
                file
                and file.decision in ("pendiente", "rechazada")
                and target in ("reparacion", "repuesto", "calidad", "entrega", "entregado")
            )
        ],
        **state,
        **money,
    }
