"""Reglas comunes para movimientos individuales y masivos."""
import json
from datetime import UTC, datetime

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.kanban import KanbanColumn
from app.models.repair_card import RepairCard
from app.models.user import User
from app.services.audit_service import ACTION_STATUS_CHANGED, record_card_audit
from app.services.notification_service import notificar_cambio_estado

# Map status to the date field that tracks when the card entered that status
_STATUS_DATE_FIELDS = {
    "ingresado": "ingresado_date",
    "diagnosticada": "diagnosticada_date",
    "para_entregar": "para_entregar_date",
    "listos": "entregados_date",
}


def _calcular_dias_en_columna(card: RepairCard) -> int:
    """Calculate days a card has been in its current column."""
    now = datetime.now(UTC)
    field = _STATUS_DATE_FIELDS.get(card.status)
    if field:
        dt = getattr(card, field, None)
        if dt:
            # Handle both naive and aware datetimes from DB
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=UTC)
            return (now - dt).days
    return 0


def _apply_status_transition(card: RepairCard, new_status: str) -> None:
    """Apply date fields for a status transition."""
    if new_status == "diagnosticada" and not card.diagnosticada_date:
        card.diagnosticada_date = datetime.now(UTC)
    elif new_status == "para_entregar" and not card.para_entregar_date:
        card.para_entregar_date = datetime.now(UTC)
    elif new_status == "listos":
        card.entregados_date = datetime.now(UTC)


def _get_valid_statuses(db: Session) -> list[str]:
    """Obtiene estados válidos de las columnas configuradas."""
    cols = db.query(KanbanColumn).order_by(KanbanColumn.position).all()
    if cols:
        return [str(c.key) for c in cols]
    return ["ingresado", "diagnosticada", "para_entregar", "listos"]


def _check_wip_limit(db: Session, column_key: str, exclude_card_id: int | None = None) -> None:
    """Check WIP limit for a column. Raises HTTPException if exceeded."""
    col = db.query(KanbanColumn).filter(KanbanColumn.key == column_key).with_for_update().first()
    if col and col.wip_limit:
        q = db.query(RepairCard).filter(
            RepairCard.status == column_key,
            RepairCard.deleted_at.is_(None),
        )
        if exclude_card_id:
            q = q.filter(RepairCard.id != exclude_card_id)
        db.flush()
        if q.count() >= col.wip_limit:
            raise HTTPException(
                status_code=400,
                detail=f"Límite WIP alcanzado en '{col.title}' ({col.wip_limit} máximo)"
            )


def _ensure_not_blocked(card: RepairCard) -> None:
    if card.blocked_at is not None:
        reason = (card.blocked_reason or "").strip()
        detail = f"Tarjeta bloqueada{f': {reason}' if reason else ''}"
        raise HTTPException(status_code=400, detail=detail)


def _required_field_ok(card: RepairCard, field: str) -> bool:
    checks: dict[str, bool] = {
        "nombre_propietario": bool((card.owner_name or "").strip()),
        "problema": bool((card.problem or "").strip()) and (card.problem or "").strip() != "Sin descripción",
        "whatsapp": bool((card.whatsapp_number or "").strip()),
        "diagnosticada": card.diagnosticada_date is not None,
        "costo_estimado": card.estimated_cost is not None,
        "notas_tecnicas": bool((card.technical_notes or "").strip()),
        "asignado_a": card.assigned_to is not None,
    }
    return checks.get(field, True)


def _check_required_fields_for_column(db: Session, card: RepairCard, column_key: str) -> None:
    col = db.query(KanbanColumn).filter(KanbanColumn.key == column_key).first()
    if not col or not col.required_fields:
        return
    try:
        required = json.loads(str(col.required_fields))
    except (json.JSONDecodeError, TypeError):
        return
    if not isinstance(required, list):
        return
    missing = [f for f in required if isinstance(f, str) and not _required_field_ok(card, f)]
    if missing:
        raise HTTPException(
            status_code=400,
            detail=f"Faltan campos requeridos para '{column_key}': {', '.join(missing)}",
        )


def _check_allowed_transition(db: Session, card: RepairCard, new_status: str) -> None:
    if card.status == new_status:
        return
    col = db.query(KanbanColumn).filter(KanbanColumn.key == card.status).first()
    if not col or not col.allowed_destinations:
        return
    try:
        allowed = json.loads(str(col.allowed_destinations))
    except (json.JSONDecodeError, TypeError):
        return
    if isinstance(allowed, list) and allowed and new_status not in allowed:
        raise HTTPException(
            status_code=400,
            detail=f"Transición no permitida: {card.status} → {new_status}",
        )


def _move_card_status(
    db: Session,
    card: RepairCard,
    new_status: str,
    user: User | None,
    *,
    guided: bool = False,
    notify: bool = True,
    client_ip: str | None = None,
) -> str | None:
    """Aplica cambio de columna con reglas Kanban. Retorna old_status si hubo cambio."""
    _ensure_not_blocked(card)
    valid_statuses = _get_valid_statuses(db)
    if new_status not in valid_statuses:
        raise HTTPException(status_code=400, detail=f"Estado no válido. Permitidos: {valid_statuses}")

    old_status = card.status
    if old_status == new_status:
        return None

    if not guided and new_status in ("para_entregar", "listos") and old_status != "listos":
        from app.services.operations import Ops
        from app.services.workshop import File

        op = db.get(Ops, card.id)
        sheet = db.get(File, card.id)
        if (op and (op.data.get("phase") or op.data.get("tasks"))) or (
            sheet and sheet.decision in ("pendiente", "rechazada")
        ):
            raise HTTPException(409, "Usa Operación para verificar y avanzar esta orden.")

    _check_allowed_transition(db, card, new_status)
    _check_required_fields_for_column(db, card, new_status)
    _check_wip_limit(db, new_status, exclude_card_id=card.id)

    record_card_audit(
        db,
        tarjeta_id=card.id,
        action=ACTION_STATUS_CHANGED,
        details=json.dumps({"responsable": card.assigned_to, "importe": card.final_cost}),
        old_status=old_status,
        new_status=new_status,
        client_ip=client_ip,
        user=user,
    )
    if notify:
        notificar_cambio_estado(db, card, old_status, new_status)

    card.status = new_status
    _apply_status_transition(card, new_status)
    return old_status
