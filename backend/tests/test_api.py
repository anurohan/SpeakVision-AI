import os, tempfile, json, datetime as dt
from pathlib import Path

temp = tempfile.TemporaryDirectory()
os.environ["DATABASE_URL"] = "sqlite:///" + (Path(temp.name) / "test.db").as_posix()
os.environ.update(CHAT_URL="", TTS_URL="", WHISPER="0")
from fastapi.testclient import TestClient
from main import app, meta, engine, progress, zone, rates
from seed import seed
import pytest


@pytest.fixture
def client():
    rates.clear()
    meta.drop_all(engine)
    meta.create_all(engine)
    seed()
    with TestClient(app) as c:
        assert (
            c.post(
                "/api/auth/register",
                json=dict(
                    email="a@example.org", password="test only 123", zone="Asia/Kolkata"
                ),
            ).status_code
            == 200
        )
        yield c


def test_auth(client):
    assert client.get("/api/home").json()["email"] == "a@example.org"
    client.post("/api/logout")
    assert client.get("/api/home").status_code == 401
    assert (
        client.post(
            "/api/auth/login", json=dict(email="a@example.org", password="incorrect")
        ).status_code
        == 401
    )
    assert (
        client.post(
            "/api/auth/login",
            json=dict(email="a@example.org", password="test only 123"),
        ).status_code
        == 200
    )
    assert client.put("/api/profile", json={"goal": 0}).status_code == 422
    assert client.put("/api/profile", json={"zone": "Invalid"}).status_code == 422
    assert (
        client.get("/api/home", headers={"Origin": "https://example.org"}).status_code
        == 403
    )


def test_coach_options(client):
    coaches = client.get("/api/home").json()["coaches"]
    assert len({c["name"] for c in coaches}) == 10
    assert sum(c["gender"] == "Female" for c in coaches) == 5
    for c in coaches:
        assert client.put("/api/profile", json={"avatar":c["name"], "visual":"Halo"}).status_code == 200
    assert client.get("/api/home").json()["profile"]["visual"] == "Halo"
    assert client.put("/api/profile",json={"avatar":"Unknown"}).status_code == 422
    assert client.post("/api/voice",json={"text":"Test","which":10}).status_code == 422


def test_catalog(client):
    seed()
    assert len(client.get("/api/topics").json()) == 180
    for l in ["Easy", "Medium", "Hard"]:
        assert len(client.get("/api/topics?level=" + l).json()) == 60
    assert all(
        "college" in t["title"].lower()
        for t in client.get("/api/topics?q=college").json()
    )


def test_session(client):
    data = dict(
        topic=1,
        mode="Practice",
        seconds=60,
        spoken=40,
        segments=[dict(t=4, text="Um I has a pen")],
        events=[],
        messages=[],
        retain=True,
    )

    def post():
        return client.post(
            "/api/sessions", content=json.dumps(data).encode() + b"\n\x1aE\xdf\xa3test"
        )

    sid = post().json()
    assert isinstance(sid, int)
    # Drop pooled connections and reopen the on-disk database as on relaunch.
    engine.dispose()
    seed()
    response = client.get("/api/home").json()
    r = response["rows"][0]["report"]
    assert (
        r["fillers"] == 1
        and r["wpm"] == 5
        and len(r["mistakes"]) == 2
        and r["segments"] == data["segments"]
    )
    assert response["progress"]["streak"] == 1
    path = f"/api/media/{sid}"
    assert client.get(path).status_code == 200
    with TestClient(app) as other:
        other.post("/api/auth/guest", json={})
        assert other.get(path).status_code == 404
    client.delete(path)
    assert client.get(path).status_code == 404
    data["spoken"] = 99
    assert post().status_code == 422
    data.update(spoken=0, retain=False)
    post()
    assert not client.get("/api/home").json()["rows"][0]["saved"]
    client.delete("/api/account")
    assert client.get("/api/home").status_code == 401


def test_empty_recording_warning(client):
    data = dict(topic=1, mode="Practice", seconds=1, spoken=0,
                segments=[], events=[], messages=[], retain=True)
    result = client.post("/api/sessions", content=json.dumps(data).encode() + b"\n")
    assert result.status_code == 200
    row = client.get("/api/home").json()["rows"][0]
    assert not row["saved"]
    assert "No recording was captured" in row["report"]["notes"][0]


def test_boundary():
    now = dt.datetime(2026, 1, 1, 18, 30, tzinfo=dt.timezone.utc)
    assert now.astimezone(zone("Asia/Kolkata")).day == 2
    rows = [dict(day="2026-01-01", spoken=15)] * 2 + [dict(day="2026-01-02", spoken=31)]
    assert progress(rows, dt.date(2026, 1, 3))["streak"] == 2
    assert progress(rows, dt.date(2026, 1, 4))["streak"] == 0
    assert progress(rows, dt.date(2026, 1, 4))["best"] == 2


def test_conversation(client):
    with client.websocket_connect("/api/live") as ws:
        for n in range(8):
            ws.send_json({"messages": [{"role": "user", "content": str(n)}]})
            result = ws.receive_json()
            assert str(n) in result["text"] and not result["ai"]


def teardown_module():
    engine.dispose()
