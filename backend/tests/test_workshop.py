from datetime import UTC, datetime

import pytest
from app.models.kanban import KanbanColumn
from app.models.repair_card import RepairCard

from tests.conftest import client


def test_quote_is_private_versioned_and_single_use(auth_headers, sample_tarjeta):
    path = f"/api/v2/orden/{sample_tarjeta.id}"
    assert client.get(path).status_code == 401
    data = {"revision": 0, "ficha": {"serial": "ABC", "precio": 85000, "propuesta": "Revisión"}}
    assert client.post(path, json=data, headers=auth_headers).status_code == 200
    assert client.post(path, json=data, headers=auth_headers).status_code == 409
    link = client.post(path + "/enlace", json={"revision": 1}, headers=auth_headers).json()
    public = "/api/v2/estado/" + link["token"]
    quote = client.get(public).json()
    assert quote["precio"] == 85000
    assert "ABC" not in str(quote)
    assert sample_tarjeta.owner_name not in str(quote)
    response = {"decision": "aprobada", "revision": quote["revision"]}
    assert client.post(public, json=response).json()["decision"] == "aprobada"
    assert client.post(public, json=response).status_code == 409
    data["revision"] = 3
    data["ficha"]["precio"] = 95000
    assert client.post(path, json=data, headers=auth_headers).json()["decision"] == "borrador"
    assert client.get(public).status_code == 404


def test_wip_batch_is_atomic(db_session, auth_headers, sample_tarjeta):
    now = datetime.now(UTC)
    other = RepairCard(status="ingresado", start_date=now, due_date=now, ingresado_date=now)
    db_session.add_all([other, KanbanColumn(key="diagnosticada", title="Diagnóstico", wip_limit=1, position=1)])
    db_session.commit()
    ids = [sample_tarjeta.id, other.id]
    response = client.post("/api/tarjetas/batch", headers=auth_headers,
                           json={"ids": ids, "action": "move", "value": "diagnosticada"})
    assert response.status_code == 400
    db_session.expire_all()
    assert db_session.query(RepairCard).filter_by(status="diagnosticada").count() == 0


def test_stale_card_cannot_overwrite_changes(sample_tarjeta, auth_headers):
    path = f"/api/tarjetas/{sample_tarjeta.id}"
    original = client.get(path, headers=auth_headers).json()
    first = {"revision": original["revision"], "problema": "Cambio confirmado"}
    assert client.put(path, json=first, headers=auth_headers).status_code == 200
    stale = {"revision": original["revision"], "problema": "Versión anterior"}
    assert client.put(path, json=stale, headers=auth_headers).status_code == 409
    assert client.get(path, headers=auth_headers).json()["problema"] == "Cambio confirmado"


def test_creation_rolls_back_when_audit_fails(monkeypatch, db_session):
    from app.api.routes import tarjetas
    from fastapi import HTTPException

    def fail(*args, **kwargs):
        raise HTTPException(409, "Prueba de reversión")

    monkeypatch.setattr(tarjetas, "record_card_audit", fail)
    response = client.post("/api/tarjetas", json={"nombre_propietario": "Rollback"})
    assert response.status_code == 409
    assert db_session.query(RepairCard).count() == 0


def test_parallel_moves_respect_last_slot(db_session, sample_tarjeta, auth_headers):
    from concurrent.futures import ThreadPoolExecutor
    from threading import Barrier

    from app.core.database import SessionLocal
    from app.services.workflow import _move_card_status
    from fastapi import HTTPException

    if db_session.get_bind().dialect.name != "postgresql":
        pytest.skip("Requiere bloqueos reales de PostgreSQL")
    now = datetime.now(UTC)
    other = RepairCard(status="ingresado", start_date=now, due_date=now, ingresado_date=now)
    db_session.add_all([other, KanbanColumn(key="diagnosticada", title="Diagnóstico", wip_limit=1, position=1)])
    db_session.commit()
    ids = (other.id, sample_tarjeta.id)
    barrier = Barrier(2)

    def move(number):
        with SessionLocal() as session:
            card = session.get(RepairCard, number)
            barrier.wait(timeout=5)
            try:
                _move_card_status(session, card, "diagnosticada", None)
                session.commit()
                return 200
            except HTTPException as exc:
                session.rollback()
                return exc.status_code

    with ThreadPoolExecutor(max_workers=2) as pool:
        assert sorted(pool.map(move, ids)) == [200, 400]
    assert db_session.query(RepairCard).filter_by(status="diagnosticada").count() == 1
