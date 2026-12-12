from datetime import UTC, datetime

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
