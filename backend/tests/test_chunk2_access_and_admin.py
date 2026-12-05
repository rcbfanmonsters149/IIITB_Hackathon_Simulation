"""Chunk 2 tests: access-control hierarchy, hardware simulation, admin overrides, and WebSocket alerts."""

from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from app.auth_engine import AccessAuthEngine
from app.db import CampusDB
from app.hardware_adapter import HardwareAdapter
import app.main as main_mod


def _fresh_client(tmp_path: Path) -> TestClient:
    test_db = CampusDB(tmp_path / "test_chunk2.db")
    test_hw = HardwareAdapter()
    test_engine = AccessAuthEngine(test_db, test_hw)
    main_mod.db = test_db
    main_mod.hardware = test_hw
    main_mod.auth_engine = test_engine
    return TestClient(main_mod.app)


def test_hardware_simulation_failures_face_phone_proximity(tmp_path: Path):
    client = _fresh_client(tmp_path)

    # Test 3: Face mismatch fails even on authorized lab
    client.post("/api/hardware/state", json={"face_status": "NOT_MATCHED"})
    r_face = client.post("/api/access/request", json={"user_id": "USR-A", "door_id": "DOOR-ELEC-EMB"})
    assert r_face.status_code == 200
    assert r_face.json()["final_decision"] == "DENIED"
    assert "face" in r_face.json()["denial_reason"].lower()

    # Low confidence slider below 0.38 also switches simulated face status to NOT_MATCHED
    r_slider = client.post("/api/hardware/state", json={"simulated_confidence": 0.25})
    assert r_slider.json()["hardware"]["face_status"] == "NOT_MATCHED"

    # Test 4: Phone missing
    client.post(
        "/api/hardware/state",
        json={"face_status": "MATCHED", "ble_phone_status": "NO_PHONE_DETECTED"},
    )
    r_phone = client.post("/api/access/request", json={"user_id": "USR-A", "door_id": "DOOR-ELEC-EMB"})
    assert r_phone.json()["final_decision"] == "DENIED"
    assert "phone" in r_phone.json()["denial_reason"].lower()

    # Test 5: Proximity out of range
    client.post(
        "/api/hardware/state",
        json={
            "face_status": "MATCHED",
            "ble_phone_status": "AUTHORIZED_PHONE_DETECTED",
            "proximity_status": "OUT_OF_RANGE",
        },
    )
    r_prox = client.post("/api/access/request", json={"user_id": "USR-A", "door_id": "DOOR-ELEC-EMB"})
    assert r_prox.json()["final_decision"] == "DENIED"
    assert "proximity" in r_prox.json()["denial_reason"].lower()
    assert r_prox.json()["alert_generated"]["severity"] == "Low"


def test_admin_permission_grant_schedule_suspend_and_alert_ack(tmp_path: Path):
    client = _fresh_client(tmp_path)
    client.post(
        "/api/hardware/state",
        json={
            "face_status": "MATCHED",
            "ble_phone_status": "AUTHORIZED_PHONE_DETECTED",
            "proximity_status": "WITHIN_RANGE",
        },
    )

    # Test 2: Initially Student A cannot access AI Research Lab
    denied = client.post("/api/access/request", json={"user_id": "USR-A", "door_id": "DOOR-CS-AI"}).json()
    assert denied["final_decision"] == "DENIED"
    alert_id = denied["alert_generated"]["alert_id"]

    # Acknowledge alert via admin endpoint
    ack = client.post(f"/api/alerts/{alert_id}/acknowledge")
    assert ack.status_code == 200
    assert ack.json()["alert"]["acknowledged_status"] == 1

    # Test 7: Admin grants Student A access to AI Research Lab -> retry succeeds
    user_a = client.get("/api/users/USR-A").json()["user"]
    updated_labs = [*user_a["permissions"]["authorized_labs"], "LAB-CS-AI"]
    upd = client.put("/api/users/USR-A/permissions", json={"authorized_labs": updated_labs})
    assert upd.status_code == 200

    granted = client.post("/api/access/request", json={"user_id": "USR-A", "door_id": "DOOR-CS-AI"}).json()
    assert granted["final_decision"] == "GRANTED"
    assert granted["door_status"] == "UNLOCKED"

    # Schedule enforcement via /api/permissions/check
    client.put(
        "/api/users/USR-A/permissions",
        json={"schedule_start_hour": 9, "schedule_end_hour": 17},
    )
    chk_in = client.post(
        "/api/permissions/check",
        json={"user_id": "USR-A", "building_id": "ELEC", "floor_number": 0, "lab_id": "LAB-ELEC-EMBEDDED", "check_hour": 12},
    ).json()
    chk_out = client.post(
        "/api/permissions/check",
        json={"user_id": "USR-A", "building_id": "ELEC", "floor_number": 0, "lab_id": "LAB-ELEC-EMBEDDED", "check_hour": 22},
    ).json()
    assert chk_in["authorized"] is True
    assert chk_out["authorized"] is False
    assert chk_out["schedule_ok"] is False

    # Clear schedule and test suspension
    client.put("/api/users/USR-A/permissions", json={"clear_schedule": True, "active_status": "SUSPENDED"})
    suspended = client.post("/api/access/request", json={"user_id": "USR-A", "door_id": "DOOR-ELEC-EMB"}).json()
    assert suspended["final_decision"] == "DENIED"
    assert "suspended" in suspended["denial_reason"].lower()


def test_realtime_websocket_broadcast_on_unauthorized_entry(tmp_path: Path):
    client = _fresh_client(tmp_path)
    with client.websocket_connect("/ws/events") as ws:
        resp = client.post("/api/access/request", json={"user_id": "USR-A", "door_id": "DOOR-MECH-MAIN"})
        assert resp.status_code == 200
        assert resp.json()["final_decision"] == "DENIED"

        received_types = []
        for _ in range(4):
            msg = ws.receive_json()
            received_types.append(msg["type"])
        assert "door_status" in received_types
        assert "access_attempt" in received_types
        assert "security_alert" in received_types
        assert "stats_update" in received_types


def test_admin_manual_door_override_and_logs(tmp_path: Path):
    client = _fresh_client(tmp_path)
    u = client.post("/api/doors/DOOR-RND-MAIN/unlock")
    assert u.status_code == 200
    assert u.json()["door"]["current_status"] == "UNLOCKED"

    l = client.post("/api/doors/DOOR-RND-MAIN/lock")
    assert l.status_code == 200
    assert l.json()["door"]["current_status"] == "LOCKED"

    # Non-existent door returns 404
    missing = client.post("/api/doors/DOOR-DOES-NOT-EXIST/lock")
    assert missing.status_code == 404
