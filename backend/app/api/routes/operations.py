from datetime import datetime, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import or_
from sqlalchemy.orm import Session, defer

from app.core.cache import invalidate_stats
from app.core.database import get_db
from app.models.repair_card import RepairCard
from app.models.user import User
from app.services.auth_service import get_current_user
from app.services.commitments import plan
from app.services.operations import (
    Directory,
    Event,
    Ops,
    advance,
    identify,
    identities,
    log,
    project,
    stamp,
    summary,
)
from app.services.workshop import File, get_card
from app.socket_events import sio

router = APIRouter(prefix="/api/v2/operaciones", tags=["Operaciones"])


class Update(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    version: int
    fileVersion: int
    status: str
    action: Literal[
        "etapa",
        "compromiso",
        "reasignar",
        "automatico",
        "custodia",
        "verificar",
        "calidad",
        "contacto",
        "tarea",
        "completar",
        "deshacer",
    ]
    note: str = Field(default="", max_length=500)
    value: str = Field(default="", max_length=120)
    owner: int | None = None
    due: datetime | None = None
    accessories: str = Field(default="", max_length=300)
    checks: list[str] = Field(default_factory=list, max_length=3)


def active_people(db):
    return {uid for (uid,) in db.query(User.id).filter(User.is_active.is_(True))}


def authorize(user, item, people):
    if user.role != "admin" and item.get("owner") in people and item["owner"] != user.id:
        raise HTTPException(403, "Solo el responsable o administración pueden cambiar esta tarea.")


@router.get("")
def dashboard(
    days: int = 90, db: Session = Depends(get_db), user: User = Depends(get_current_user)
):
    if days not in (30, 90, 365):
        raise HTTPException(422, "Período no admitido")
    clock = stamp()
    today = datetime.fromisoformat(clock).date()
    people = active_people(db)
    start = today - timedelta(days=days - 1)
    query = (
        db.query(RepairCard, Ops, File)
        .outerjoin(Ops, Ops.card_id == RepairCard.id)
        .outerjoin(File, File.card_id == RepairCard.id)
        .options(defer(RepairCard.image_url))
        .filter(
            RepairCard.deleted_at.is_(None),
            or_(
                RepairCard.status != "listos",
                RepairCard.entregados_date
                >= datetime.combine(start, datetime.min.time()) + timedelta(hours=5),
                File.card_id.isnot(None),
            ),
        )
    )
    rows = []
    for card, ops, file in query:
        row = summary(card, ops, file, user.role == "admin")
        if card.status == "listos":
            if card.entregados_date:
                closed = (card.entregados_date - timedelta(hours=5)).date()
                row["closed"] = closed.isoformat()
            if (row.get("closed") or "") < start.isoformat() and (
                row["expires"] or ""
            ) < today.isoformat():
                continue
        rows.append(plan(row, clock, people))
    return {
        "rows": rows,
        "now": clock,
        "start": start.isoformat(),
        "locations": [
            p.label
            for p in db.query(Directory).filter_by(kind="ubicacion").order_by(Directory.label)
        ],
        "admin": user.role == "admin",
    }


def detail(db, card, user):
    ops = db.get(Ops, card.id)
    file = db.get(File, card.id)
    events = db.query(Event).filter_by(card_id=card.id).order_by(Event.id.desc()).limit(100)
    return {
        "row": plan(summary(card, ops, file, user.role == "admin"), stamp(), active_people(db)),
        "events": [e.data for e in events],
    }


@router.get("/{number}")
def read(number: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return detail(db, get_card(db, number), user)


def commitment(db, body):
    if not body.value or not body.owner or not body.due or body.due.tzinfo:
        raise HTTPException(422, "Indica tarea, responsable y hora local de Colombia.")
    person = db.get(User, body.owner)
    if not person or not person.is_active:
        raise HTTPException(422, "El responsable seleccionado está inactivo.")
    return dict(task=body.value, owner=body.owner, due=body.due.isoformat(timespec="minutes"))


@router.post("/{number}")
async def change(
    number: int, body: Update, db: Session = Depends(get_db), user: User = Depends(get_current_user)
):
    card = get_card(db, number, True)
    file = db.query(File).filter_by(card_id=number).with_for_update().first()
    ops = db.get(Ops, number)
    if (ops.version if ops else 0, file.revision if file else 0, card.status) != (
        body.version,
        body.fileVersion,
        body.status,
    ):
        raise HTTPException(
            409, "Otra persona actualizó esta orden. Recarga para revisar los cambios."
        )
    if card.status == "listos":
        raise HTTPException(409, "Esta orden ya está cerrada.")
    data = project(card, ops, file)
    if not ops:
        ops = Ops(card_id=number, data={}, version=0)
        db.add(ops)
    tasks = list(data.get("tasks", []))
    action = body.action
    if action == "etapa":
        if body.value in ("entregado", "devuelto") and any(not t.get("done") for t in tasks):
            raise HTTPException(409, "Resuelve las tareas pendientes antes de entregar.")
        advance(db, card, data, file, body.value, user, body.note)
    elif action == "reasignar":
        item = data if not body.value else next((t for t in tasks if t["id"] == body.value), None)
        if not item or item.get("done"):
            raise HTTPException(409, "La tarea ya no está disponible.")
        people = active_people(db)
        authorize(user, item, people)
        if body.owner not in people or not body.note:
            raise HTTPException(422, "Selecciona un responsable activo e indica el motivo.")
        if body.owner == item.get("owner"):
            raise HTTPException(409, "La persona ya es responsable.")
        log(db, card, user, "Reasignación", task=item["task"], due=item["due"],
            previousOwner=item.get("owner"), owner=body.owner, note=body.note, taskId=body.value)
        if body.value:
            data["tasks"] = [{**t, "owner": body.owner} if t == item else t for t in tasks]
        else:
            data["owner"] = body.owner
    elif action == "automatico":
        authorize(user, data, active_people(db))
        log(db, card, user, "Restaurar acción automática", previous=data["task"], due=data["due"])
        data["manual"] = False
        data = project(card, Ops(data=data), file)
    elif action == "compromiso":
        authorize(user, data, active_people(db))
        task = commitment(db, body)
        if data["owner"] and data["owner"] != task["owner"]:
            raise HTTPException(409, "Usa Reasignar para registrar el motivo del cambio.")
        log(db, card, user, "Compromiso", previous=data["task"], previousDue=data["due"], **task)
        data.update(task, manual=True)
    elif action == "tarea":
        task = commitment(db, body)
        tasks.append(dict(task, id=str(ops.version + 1)))
        log(db, card, user, "Tarea creada", **task)
        data["tasks"] = tasks
    elif action in ("completar", "deshacer"):
        item = next((t for t in tasks if t["id"] == body.value), None)
        if not item or bool(item.get("done")) != (action == "deshacer"):
            raise HTTPException(409, "Tarea no disponible.")
        authorize(user, item, active_people(db))
        done = stamp() if action == "completar" else None
        data["tasks"] = [{**t, "done": done} if t == item else t for t in tasks]
        log(db, card, user, "Tarea completada" if done else "Tarea reabierta", **item)
    elif action == "custodia":
        if not body.value:
            raise HTTPException(422, "Indica una ubicación.")
        place = body.value.upper()
        identify(db, "ubicacion", place, place)
        log(
            db,
            card,
            user,
            "Ubicación",
            previous=data.get("location"),
            value=place,
            note=body.accessories,
        )
        data.update(location=place, accessories=body.accessories, verified=stamp())
    elif action == "verificar":
        if not data.get("location"):
            raise HTTPException(422, "Registra primero la ubicación.")
        data["verified"] = stamp()
        log(db, card, user, "Inventario verificado", value=data["location"])
    elif action == "calidad":
        if (
            data["phase"] != "calidad"
            or set(body.checks) != {"funcion", "estado", "accesorios"}
            or not body.note
        ):
            raise HTTPException(
                422, "Completa las tres verificaciones y documenta la prueba en control de calidad."
            )
        data["quality"] = {"at": stamp(), "by": user.full_name, "note": body.note}
        log(db, card, user, "Control aprobado", note=body.note, checks=body.checks)
    elif action == "contacto":
        if not body.note:
            raise HTTPException(422, "Describe el resultado del contacto.")
        data.update(contact=stamp(), contactNote=body.note)
        log(db, card, user, "Contacto", note=body.note)
    if action in ("etapa", "contacto", "completar", "calidad"):
        data["activity"] = stamp()
    data.update(identities(db, card, file))
    ops.data = data
    ops.version += 1
    db.commit()
    invalidate_stats()
    result = detail(db, card, user)
    try:
        await sio.emit("operacion", {"id": number})
    except Exception:
        from loguru import logger

        logger.warning("Actualización pendiente del refresco periódico")
    return result
