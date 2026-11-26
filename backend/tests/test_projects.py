"""API проектов и сцены (TASKS 4.6): владелец, 404 для чужого, 409 при конфликте ревизий."""

import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.config import REPO_ROOT
from app.modules.projects import service

FIX = REPO_ROOT / "shared" / "fixtures" / "scene"
PASSWORD = "надёжный-пароль-1"


def scene(name: str = "l-shaped-room") -> dict:
    return json.loads((FIX / "valid" / f"{name}.json").read_text(encoding="utf-8"))


def login_as(client: TestClient, email: str) -> None:
    client.cookies.clear()
    res = client.post("/api/auth/register", json={"email": email, "password": PASSWORD, "name": "Тест"})
    if res.status_code == 409:
        res = client.post("/api/auth/login", json={"email": email, "password": PASSWORD})
    assert res.status_code in (200, 201), res.text


def create(client: TestClient, name: str = "Комната", doc: dict | None = None, **extra: object) -> dict:
    res = client.post("/api/projects", json={"name": name, "scene": doc or scene(), **extra})
    assert res.status_code == 201, res.text
    return res.json()


@pytest.fixture
def anna(client: TestClient) -> TestClient:
    login_as(client, "anna@example.com")
    return client


def test_requires_login(client: TestClient) -> None:
    assert client.get("/api/projects").status_code == 401
    assert client.post("/api/projects", json={"name": "x", "scene": scene()}).status_code == 401


def test_create_and_read(anna: TestClient) -> None:
    p = create(anna, "  Свадьба в зале ", scene("banquet-hall"), eventType="wedding", eventDate="2027-06-12")
    assert p["name"] == "Свадьба в зале"
    assert p["revision"] == 1
    assert (p["spaceType"], p["spaceKind"], p["guests"], p["itemCount"]) == ("banquet_hall", "indoor", 150, 7)
    assert (p["eventType"], p["eventDate"]) == ("wedding", "2027-06-12")
    got = anna.get(f"/api/projects/{p['id']}").json()
    assert got["scene"] == scene("banquet-hall")
    assert got["lastOpenedAt"] is not None
    assert [x["id"] for x in anna.get("/api/projects").json()] == [p["id"]]


@pytest.mark.parametrize("bad", sorted((FIX / "invalid").glob("*.json"))[:12], ids=lambda p: p.stem)
def test_invalid_scene_rejected_with_field_path(anna: TestClient, bad: Path) -> None:
    res = anna.post("/api/projects", json={"name": "x", "scene": json.loads(bad.read_text(encoding="utf-8"))})
    assert res.status_code == 422
    err = res.json()["error"]
    assert err["code"] == "validation_error"
    assert all(k.startswith("scene") for k in err["fields"])


def test_name_and_fields_validated(anna: TestClient) -> None:
    assert anna.post("/api/projects", json={"name": "   ", "scene": scene()}).status_code == 422
    assert anna.post("/api/projects", json={"name": "x" * 101, "scene": scene()}).status_code == 422
    assert anna.post("/api/projects", json={"name": "x", "scene": scene(), "eventType": "funeral"}).status_code == 422
    assert anna.post("/api/projects", json={"name": "x", "scene": scene(), "ownerId": "x"}).status_code == 422


def test_too_large_document(anna: TestClient) -> None:
    doc = scene()
    doc["space"]["floor"]["materialId"] = "x" * 64
    big = {"name": "x", "scene": doc, "pad": "x" * (2 * 1024 * 1024 + 20_000)}
    res = anna.post("/api/projects", content=json.dumps(big), headers={"Content-Type": "application/json"})
    assert res.status_code == 413
    assert res.json()["error"]["code"] == "too_large"


def test_save_scene_with_revision(anna: TestClient) -> None:
    p = create(anna)
    doc = scene()
    doc["event"]["guests"] = 12
    r1 = anna.put(f"/api/projects/{p['id']}/scene", json={"baseRevision": 1, "scene": doc})
    assert r1.status_code == 200 and r1.json()["revision"] == 2
    # Вторая вкладка сохраняет поверх старой ревизии — конфликт, данные первой не теряются.
    stale = scene()
    stale["event"]["guests"] = 99
    r2 = anna.put(f"/api/projects/{p['id']}/scene", json={"baseRevision": 1, "scene": stale})
    assert r2.status_code == 409
    assert r2.json()["error"]["code"] == "revision_conflict"
    cur = anna.get(f"/api/projects/{p['id']}/scene").json()
    assert cur["revision"] == 2 and cur["scene"]["event"]["guests"] == 12
    listed = anna.get("/api/projects").json()[0]
    assert listed["guests"] == 12 and listed["revision"] == 2


def test_invalid_scene_not_saved(anna: TestClient) -> None:
    p = create(anna)
    bad = scene()
    bad["layers"] = []
    assert anna.put(f"/api/projects/{p['id']}/scene", json={"baseRevision": 1, "scene": bad}).status_code == 422
    assert anna.get(f"/api/projects/{p['id']}/scene").json()["revision"] == 1


def test_foreign_project_is_not_found(client: TestClient) -> None:
    login_as(client, "anna@example.com")
    p = create(client)
    login_as(client, "boris@example.com")
    pid = p["id"]
    assert client.get("/api/projects").json() == []
    for method, url, body in [
        ("GET", f"/api/projects/{pid}", None),
        ("GET", f"/api/projects/{pid}/scene", None),
        ("PUT", f"/api/projects/{pid}/scene", {"baseRevision": 1, "scene": scene()}),
        ("PATCH", f"/api/projects/{pid}", {"name": "Моё"}),
        ("DELETE", f"/api/projects/{pid}", None),
        ("POST", f"/api/projects/{pid}/duplicate", None),
        ("POST", f"/api/projects/{pid}/restore", None),
    ]:
        res = client.request(method, url, json=body)
        assert res.status_code == 404, (method, url, res.status_code)
    login_as(client, "anna@example.com")
    assert client.get(f"/api/projects/{pid}").json()["name"] == "Комната"


def test_unknown_and_malformed_id(anna: TestClient) -> None:
    assert anna.get("/api/projects/00000000-0000-0000-0000-000000000000").status_code == 404
    assert anna.get("/api/projects/not-a-uuid").status_code == 422


def test_patch_trash_restore_duplicate(anna: TestClient) -> None:
    p = create(anna, eventType="birthday", eventDate="2027-01-01")
    pid = p["id"]
    r = anna.patch(f"/api/projects/{pid}", json={"name": "День рождения"}).json()
    assert r["name"] == "День рождения" and r["eventType"] == "birthday"
    r = anna.patch(f"/api/projects/{pid}", json={"eventDate": None}).json()
    assert r["eventDate"] is None and r["eventType"] == "birthday"

    dup = anna.post(f"/api/projects/{pid}/duplicate")
    assert dup.status_code == 201
    assert dup.json()["name"] == "Копия — День рождения" and dup.json()["revision"] == 1

    assert anna.delete(f"/api/projects/{pid}").status_code == 204
    assert anna.get(f"/api/projects/{pid}").status_code == 404
    assert anna.put(f"/api/projects/{pid}/scene", json={"baseRevision": 1, "scene": scene()}).status_code == 404
    assert [x["id"] for x in anna.get("/api/projects", params={"trash": True}).json()] == [pid]
    assert pid not in [x["id"] for x in anna.get("/api/projects").json()]

    restored = anna.post(f"/api/projects/{pid}/restore")
    assert restored.status_code == 200 and restored.json()["deletedAt"] is None
    assert anna.get(f"/api/projects/{pid}").status_code == 200


def test_project_quota(anna: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(service, "PROJECTS_PER_USER_MAX", 2)
    create(anna)
    create(anna)
    res = anna.post("/api/projects", json={"name": "третий", "scene": scene()})
    assert res.status_code == 409 and res.json()["error"]["code"] == "too_many_projects"


def test_list_sorted_by_last_change(anna: TestClient) -> None:
    a = create(anna, "А")
    b = create(anna, "Б")
    anna.put(f"/api/projects/{a['id']}/scene", json={"baseRevision": 1, "scene": scene()})
    assert [x["name"] for x in anna.get("/api/projects").json()] == ["А", "Б"]
    assert b["id"]


def test_deleting_account_deletes_projects(anna: TestClient) -> None:
    create(anna)
    assert anna.request("DELETE", "/api/me", json={"password": PASSWORD}).status_code == 204
    login_as(anna, "anna@example.com")
    assert anna.get("/api/projects").json() == []
