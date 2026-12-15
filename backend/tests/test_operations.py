from app.api.routes.kanban import _ensure_default_columns
from app.services.commitments import plan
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


def test_escalation_is_deterministic():
    row = dict(
        status="diagnosticada", activity="2026-12-12T09:00", priority="media",
        owner=7, due="2026-12-15T18:00", blocked=None,
        tasks=[dict(owner=7, due="2026-12-13T09:00"), dict(owner=9, due="2026-12-14T11:00")],
    )
    before = plan(dict(row), "2026-12-14T08:59", {7})
    assert before["attention"]["rank"] == 4
    assert before["tasks"][0]["attention"]["rank"] == 1
    after = plan(dict(row), "2026-12-14T09:00", {7})
    assert after["attention"]["idle"]
    assert after["tasks"][0]["attention"]["escalated"]
    assert after["tasks"][1]["attention"]["orphan"]
    assert after["tasks"][1]["attention"]["rank"] == 2
    assert plan(dict(row, status="listos"), "2026-12-14T09:00", {7}).get("attention") is None


def test_transfer_keeps_due_and_audit(sample_tarjeta, auth_headers, tech_headers, tech_user, admin_user):
    card = sample_tarjeta
    due = "2027-01-01T15:00"
    admin = admin_user[0].id
    tech = tech_user[0].id
    row = change(auth_headers, card, "compromiso", owner=admin, due=due, value="Llamar")
    assert row["manual"]
    change(tech_headers, card, "reasignar", 403, owner=tech, note="Cambio")
    change(auth_headers, card, "reasignar", 422, owner=tech)
    row = change(auth_headers, card, "reasignar", owner=tech, note="Cambio de turno")
    assert row["owner"] == tech and row["due"] == due
    events = client.get(f"{ROOT}/{card.id}", headers=auth_headers).json()["events"]
    assert events[0]["previousOwner"] == admin
    assert events[0]["note"] == "Cambio de turno"
    assert not change(tech_headers, card, "automatico")["manual"]


def test_secondary_task_permissions(sample_tarjeta, auth_headers, tech_headers, tech_user, admin_user):
    card = sample_tarjeta
    row = change(auth_headers, card, "tarea", owner=admin_user[0].id,
                 due="2027-02-01T10:00", value="Recoger pieza")
    task = row["tasks"][0]["id"]
    change(tech_headers, card, "completar", 403, value=task)
    change(auth_headers, card, "reasignar", value=task, owner=tech_user[0].id, note="Ruta")
    result = change(tech_headers, card, "completar", value=task)
    assert result["tasks"][0]["done"]
    change(auth_headers, card, "reasignar", 409, value=task, owner=admin_user[0].id, note="Ruta")


def test_automatic_action_preserves_custom_due(sample_tarjeta, auth_headers, admin_user):
    card = sample_tarjeta
    owner = admin_user[0].id
    due = "2027-01-01T14:00"
    row = change(auth_headers, card, "compromiso", owner=owner, value="Revisar puerto", due=due)
    first_version = row["version"]
    updated = change(auth_headers, card, "verificar", expected=422)
    assert updated is None
    saved = change(auth_headers, card, "custodia", value="Mesa 2")
    assert saved["due"] == due and saved["task"] == "Revisar puerto"
    change(auth_headers, card, "automatico", expected=409, version=first_version)
    result = change(auth_headers, card, "automatico")
    assert result["due"] == result["deadline"] + "T18:00"
    assert result["owner"] == owner
