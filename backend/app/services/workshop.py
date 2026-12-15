"""Extensión aditiva. No comparte la secuencia ni las migraciones de V1."""
import hashlib
from datetime import UTC, datetime

from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import JSON, DateTime, Engine, ForeignKey, Integer, String, Table, inspect
from sqlalchemy.orm import Mapped, Query, Session, mapped_column

from app.core.database import Base
from app.models.repair_card import RepairCard


class File(Base):
    __tablename__ = "nano_v2_workshop"
    card_id: Mapped[int] = mapped_column(ForeignKey("repair_cards.id", ondelete="CASCADE"), primary_key=True)
    revision: Mapped[int] = mapped_column(Integer, default=0)
    serial: Mapped[str | None] = mapped_column(String(100), index=True)
    data: Mapped[dict] = mapped_column(JSON, default=dict)
    decision: Mapped[str] = mapped_column(String(20), default="borrador")
    decided: Mapped[datetime | None] = mapped_column(DateTime)
    link: Mapped[str | None] = mapped_column(String(64), unique=True)
    expires: Mapped[datetime | None] = mapped_column(DateTime)


def ensure_schema(engine: Engine):
    with engine.begin() as conn:
        if not inspect(conn).has_table("repair_cards"):
            raise RuntimeError("No existe el esquema original de reparaciones")
        table = File.__table__
        assert isinstance(table, Table)
        table.create(conn, checkfirst=True)
        from app.services.operations import create_tables
        create_tables(conn)


class Part(BaseModel):
    nombre: str = Field(min_length=1, max_length=120)
    cantidad: int = Field(ge=1, le=1000)
    costo: int = Field(ge=0, le=1_000_000_000)


class Sheet(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    marca: str = Field(default="", max_length=60)
    modelo: str = Field(default="", max_length=100)
    serial: str = Field(default="", max_length=100)
    ingreso: str = Field(default="", max_length=1500)
    entrega: str = Field(default="", max_length=1500)
    propuesta: str = Field(default="", max_length=1500)
    precio: int = Field(default=0, ge=0, le=1_000_000_000)
    mano_obra: int = Field(default=0, ge=0, le=1_000_000_000)
    transporte: int = Field(default=0, ge=0, le=1_000_000_000)
    insumos: int = Field(default=0, ge=0, le=1_000_000_000)
    minutos: int = Field(default=0, ge=0, le=1000000)
    pagado: int | None = Field(default=None, ge=0, le=1_000_000_000)
    garantia: int = Field(default=0, ge=0, le=3650)
    origen: int | None = Field(default=None, gt=0)
    repuestos: list[Part] = Field(default_factory=list, max_length=80)
    factura: str = Field(default="", max_length=50)


def now() -> datetime:
    return datetime.now(UTC).replace(tzinfo=None)


def digest(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def get_card(db: Session, number: int, lock: bool = False) -> RepairCard:
    query = db.query(RepairCard).filter(RepairCard.id == number, RepairCard.deleted_at.is_(None))
    card = (query.with_for_update() if lock else query).first()
    if card is None:
        raise HTTPException(404, "Orden no disponible")
    return card


def current(db: Session, number: int, revision: int) -> File:
    file = db.query(File).filter_by(card_id=number).with_for_update().first()
    if file is None:
        file = File(card_id=number, revision=0, decision="borrador", data={})
        db.add(file)
    if file.revision != revision:
        raise HTTPException(409, "Cambió el expediente. Recarga antes de guardar.")
    return file


def history(db: Session, card: RepairCard, serial: str | None):
    query: Query = db.query(RepairCard.id, RepairCard.start_date, RepairCard.problem, RepairCard.status)
    query = query.filter(RepairCard.deleted_at.is_(None), RepairCard.id != card.id)
    by_phone = query.filter(RepairCard.whatsapp_number == card.whatsapp_number)
    by_serial = query.join(File, File.card_id == RepairCard.id).filter(File.serial == serial)

    def rows(q):
        return [dict(id=n, fecha=dt.date(), problema=problem, estado=status)
                for n, dt, problem, status in q.order_by(RepairCard.start_date.desc()).limit(30)]

    return {"cliente": rows(by_phone) if card.whatsapp_number else [],
            "equipo": rows(by_serial) if serial else []}
