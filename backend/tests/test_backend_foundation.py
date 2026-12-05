"""Backend foundation & blueprint verification tests for Chunk 1."""

from __future__ import annotations

import os
from pathlib import Path

import pytest
from fastapi.testclient import TestClient


def _fresh_client(tmp_path: Path) -> TestClient:
    os.environ["CAMPUS_DB_PATH"] = str(tmp_path / "test_campus.db")
    # Import inside helper after env var is set, or re-init cleanly
    from app.main import app, auth_engine, db, hardware
    from app.db import CampusDB
    from app.hardware_adapter import HardwareAdapter
    from app.auth_engine import AccessAuthEngine
    import app.main as main_mod

    test_db = CampusDB(tmp_path / "test_campus.db")
    test_hw = HardwareAdapter()
    test_engine = AccessAuthEngine(test_db, test_hw)
    main_mod.db = test_db
    main_mod.hardware = test_hw
    main_mod.auth_engine = test_engine
    return TestClient(app)


def test_health_and_seeded_campus(tmp_path: Path):
    client = _fresh_client(tmp_path)
    resp = client.get("/api/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok"
    assert body["buildings_count"] == 5
    assert body["labs_count"] == 33
    assert body["doors_count"] == 45
    assert body["hardware"]["is_simulated"] is True
    assert body["hardware"]["label"] == "SIMULATED"


def test_campus_blueprint_non_overlapping_buildings(tmp_path: Path):
    client = _fresh_client(tmp_path)
    campus = client.get("/api/campus").json()
    buildings = campus["blueprint"]["buildings"]
    assert {b["building_id"] for b in buildings} == {"ELEC", "CS", "MECH", "RND", "ADMIN"}

    # Ensure no two buildings overlap horizontally
    for i in range(len(buildings)):
        for j in range(i + 1, len(buildings)):
            a = buildings[i]["world_bounds"]
            b = buildings[j]["world_bounds"]
            overlap_x = a["minX"] < b["maxX"] and a["maxX"] > b["minX"]
            overlap_z = a["minZ"] < b["maxZ"] and a["maxZ"] > b["minZ"]
            assert not (overlap_x and overlap_z), f"{buildings[i]['building_id']} overlaps {buildings[j]['building_id']}"


def test_seeded_users_and_chunk1_access_smoke(tmp_path: Path):
    client = _fresh_client(tmp_path)
    users = client.get("/api/users").json()["users"]
    user_ids = {u["user_id"] for u in users}
    assert {"USR-A", "USR-B", "USR-C", "USR-D", "USR-E"}.issubset(user_ids)

    # Test 1 smoke: Student A enters Embedded Systems Lab -> GRANTED
    r1 = client.post("/api/access/request", json={"user_id": "USR-A", "door_id": "DOOR-ELEC-EMB"})
    assert r1.status_code == 200
    assert r1.json()["final_decision"] == "GRANTED"
    assert r1.json()["door_status"] == "UNLOCKED"

    # Test 2 smoke: Student A approaches AI Research Lab -> DENIED + alert
    r2 = client.post("/api/access/request", json={"user_id": "USR-A", "door_id": "DOOR-CS-AI"})
    assert r2.status_code == 200
    assert r2.json()["final_decision"] == "DENIED"
    assert r2.json()["door_status"] == "LOCKED"
    assert r2.json()["building_authorized"] is True
    assert r2.json()["lab_authorized"] is False
    assert r2.json()["alert_generated"] is not None

    # Test 6 smoke: Student A approaches Mechanical Engineering Building -> DENIED
    r3 = client.post("/api/access/request", json={"user_id": "USR-A", "door_id": "DOOR-MECH-MAIN"})
    assert r3.status_code == 200
    assert r3.json()["final_decision"] == "DENIED"
    assert r3.json()["building_authorized"] is False

    # Test 8 smoke: Expired User E -> DENIED
    r4 = client.post("/api/access/request", json={"user_id": "USR-E", "door_id": "DOOR-ELEC-EMB"})
    assert r4.status_code == 200
    assert r4.json()["final_decision"] == "DENIED"
    assert "expired" in r4.json()["denial_reason"].lower()
