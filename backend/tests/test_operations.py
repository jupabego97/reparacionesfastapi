from app.api.routes.kanban import _ensure_default_columns
from app.services.operations import Ops

from tests.conftest import client

ROOT = "/api/v2/operaciones"


def change(headers, card, action, expected=200, **kwargs):
    url = f"{ROOT}/{card.id}"
    row = client.get(url, headers=headers).json()["row"]
    data = {k: row[k] for k in ("version", "fileVersion", "status")}
    response = client.post(url, json={**data, "action": action, **kwargs}, headers=headers)
    assert response.status_code == expected, response.text
    return response.json().get("row")


def test_dashboard_is_read_only(sample_tarjeta, auth_headers, tech_headers, db_session):
    assert client.get(ROOT).status_code == 401
    report = client.get(ROOT, headers=auth_headers).json()
    assert report["rows"][0]["phase"] == "recibido"
    assert "cost" not in client.get(ROOT, headers=tech_headers).json()["rows"][0]
    assert db_session.query(Ops).count() == 0


def test_custody_revision_and_audit(sample_tarjeta, auth_headers):
    card = sample_tarjeta
    first = change(auth_headers, card, "custodia", value="a-03", accessories="Funda")
    assert first["location"] == "A-03"
    change(auth_headers, card, "custodia", expected=409, value="mesa", version=0)
    second = change(auth_headers, card, "custodia", value="mesa", accessories="Funda")
    assert second["client"] == first["client"]
    change(auth_headers, card, "verificar")
    events = client.get(f"{ROOT}/{card.id}", headers=auth_headers).json()["events"]
    assert events[1]["previous"] == "A-03"
    assert len(events) == 3


def test_task_quality_and_delivery(sample_tarjeta, auth_headers, admin_user):
    def act(action, **kw):
        return change(auth_headers, sample_tarjeta, action, **kw)

    row = act("tarea", owner=admin_user[0].id, due="2027-02-01T14:00", value="Revisar cable")
    task_id = row["tasks"][0]["id"]
    for stage in ("diagnostico", "reparacion", "calidad"):
        act("etapa", value=stage)
    act("etapa", value="entrega", expected=409)
    act("calidad", expected=422, checks=["funcion"], note="Pendiente")
    act("calidad", checks=["funcion", "estado", "accesorios"], note="Prueba de encendido")
    assert act("etapa", value="entrega")["status"] == "para_entregar"
    act("etapa", value="entregado", expected=409)
    act("completar", value=task_id)
    act("deshacer", value=task_id)
    act("completar", value=task_id)
    assert act("etapa", value="entregado")["status"] == "listos"


def test_rejected_quote_and_returns(sample_tarjeta, auth_headers, db_session):
    _ensure_default_columns(db_session)
    card = sample_tarjeta
    change(auth_headers, card, "etapa", value="diagnostico")
    path = f"/api/v2/orden/{card.id}"
    sheet = {"propuesta": "Ampliar memoria", "precio": 150000, "serial": "123ABC"}
    client.post(path, headers=auth_headers, json={"revision": 0, "ficha": sheet}).raise_for_status()
    link = client.post(path + "/enlace", headers=auth_headers, json={"revision": 1}).json()["token"]
    change(auth_headers, card, "etapa", value="reparacion", expected=409)
    client.post(
        "/api/v2/estado/" + link, json={"decision": "rechazada", "revision": 2}
    ).raise_for_status()
    change(auth_headers, card, "etapa", value="devolucion", expected=422)
    change(auth_headers, card, "etapa", value="devolucion", note="Cliente rechaza")
    result = change(auth_headers, card, "etapa", value="devuelto")
    assert result["phase"] == "devuelto"
    assert result["device"]


def test_board_cannot_skip_quality(auth_headers, sample_tarjeta, db_session):
    _ensure_default_columns(db_session)
    change(auth_headers, sample_tarjeta, "etapa", value="diagnostico")
    response = client.put(
        "/api/tarjetas/batch/positions",
        json={"items": [{"id": sample_tarjeta.id, "columna": "para_entregar", "posicion": 0}]},
        headers=auth_headers,
    )
    assert response.status_code == 409, response.text
