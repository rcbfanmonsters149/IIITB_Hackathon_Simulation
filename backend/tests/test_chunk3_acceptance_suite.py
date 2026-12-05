"""Full Acceptance Suite covering Tests 1-10 and Advanced Security Scenarios A-F."""

from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from app.auth_engine import AccessAuthEngine
from app.db import CampusDB
from app.hardware_adapter import HardwareAdapter
import app.main as main_mod


def _fresh_client(tmp_path: Path) -> TestClient:
    test_db = CampusDB(tmp_path / "test_acceptance.db")
    test_hw = HardwareAdapter()
    test_engine = AccessAuthEngine(test_db, test_hw)
    main_mod.db = test_db
    main_mod.hardware = test_hw
    main_mod.auth_engine = test_engine
    main_mod._emergency_state["active"] = False
    main_mod._emergency_state["activated_at"] = None
    main_mod._emergency_state["triggered_by"] = None
    return TestClient(main_mod.app)


def test_acceptance_tests_1_through_10_end_to_end(tmp_path: Path):
    client = _fresh_client(tmp_path)

    # Reset simulated hardware to valid baseline
    client.post(
        "/api/hardware/state",
        json={
            "mode": "SIMULATED",
            "face_status": "MATCHED",
            "ble_phone_status": "AUTHORIZED_PHONE_DETECTED",
            "proximity_status": "WITHIN_RANGE",
        },
    )

    # Test 1: Successful access (Student A -> Embedded Systems Lab)
    t1 = client.post("/api/access/request", json={"user_id": "USR-A", "door_id": "DOOR-ELEC-EMB"}).json()
    assert t1["final_decision"] == "GRANTED"
    assert t1["door_status"] == "UNLOCKED"

    # Test 2: Unauthorized laboratory (Student A -> AI Research Lab)
    t2 = client.post("/api/access/request", json={"user_id": "USR-A", "door_id": "DOOR-CS-AI"}).json()
    assert t2["final_decision"] == "DENIED"
    assert t2["door_status"] == "LOCKED"
    assert t2["lab_authorized"] is False
    assert t2["alert_generated"] is not None

    # Test 3: Face mismatch (Student A -> Embedded Systems Lab)
    client.post("/api/hardware/state", json={"face_status": "NOT_MATCHED"})
    t3 = client.post("/api/access/request", json={"user_id": "USR-A", "door_id": "DOOR-ELEC-EMB"}).json()
    assert t3["final_decision"] == "DENIED"
    assert t3["door_status"] == "LOCKED"

    # Test 4: Phone missing
    client.post("/api/hardware/state", json={"face_status": "MATCHED", "ble_phone_status": "NO_PHONE_DETECTED"})
    t4 = client.post("/api/access/request", json={"user_id": "USR-A", "door_id": "DOOR-ELEC-EMB"}).json()
    assert t4["final_decision"] == "DENIED"
    assert t4["door_status"] == "LOCKED"

    # Test 5: Proximity failure
    client.post(
        "/api/hardware/state",
        json={"ble_phone_status": "AUTHORIZED_PHONE_DETECTED", "proximity_status": "OUT_OF_RANGE"},
    )
    t5 = client.post("/api/access/request", json={"user_id": "USR-A", "door_id": "DOOR-ELEC-EMB"}).json()
    assert t5["final_decision"] == "DENIED"
    assert t5["door_status"] == "LOCKED"

    # Restore valid hardware for Tests 6-10
    client.post("/api/hardware/state", json={"proximity_status": "WITHIN_RANGE"})

    # Test 6: Unauthorized building (Student A -> Mechanical Engineering Building)
    t6 = client.post("/api/access/request", json={"user_id": "USR-A", "door_id": "DOOR-MECH-MAIN"}).json()
    assert t6["final_decision"] == "DENIED"
    assert t6["building_authorized"] is False
    assert t6["alert_generated"] is not None

    # Test 7: Administrator grants Student A access to AI Research Lab -> retry succeeds
    user_a = client.get("/api/users/USR-A").json()["user"]
    new_labs = [*user_a["permissions"]["authorized_labs"], "LAB-CS-AI"]
    client.put("/api/users/USR-A/permissions", json={"authorized_labs": new_labs})
    t7 = client.post("/api/access/request", json={"user_id": "USR-A", "door_id": "DOOR-CS-AI"}).json()
    assert t7["final_decision"] == "GRANTED"
    assert t7["door_status"] == "UNLOCKED"

    # Test 8: Expired access (User E -> Embedded Systems Lab)
    t8 = client.post("/api/access/request", json={"user_id": "USR-E", "door_id": "DOOR-ELEC-EMB"}).json()
    assert t8["final_decision"] == "DENIED"
    assert "expired" in t8["denial_reason"].lower()

    # Test 9: Door tampering -> Critical security alert
    t9 = client.post("/api/security/tamper", json={"door_id": "DOOR-ELEC-VLSI", "actor_label": "Intruder"}).json()
    assert t9["door"]["current_status"] == "TAMPERED"
    assert t9["alert"]["severity"] == "Critical"
    assert t9["alert"]["event_type"] == "DOOR_TAMPERING"

    # Test 10: Real-time WebSocket receives unauthorized entry alert without page refresh
    with client.websocket_connect("/ws/events") as ws:
        t10 = client.post("/api/access/request", json={"user_id": "USR-D", "door_id": "DOOR-RND-MAIN"})
        assert t10.status_code == 200
        assert t10.json()["final_decision"] == "DENIED"
        events = [ws.receive_json() for _ in range(4)]
        alert_msgs = [e for e in events if e["type"] == "security_alert"]
        assert len(alert_msgs) == 1
        assert alert_msgs[0]["payload"]["user_id"] == "USR-D"


def test_advanced_scenarios_tailgating_floor_gate_emergency_cctv_replay(tmp_path: Path):
    client = _fresh_client(tmp_path)

    # Scenario C: Floor-specific restriction (User B allowed RND F0/F1, denied RND Floor 2 gate)
    r_f1 = client.post("/api/access/request", json={"user_id": "USR-B", "door_id": "DOOR-RND-BIONANO"}).json()
    r_f2 = client.post("/api/access/request", json={"user_id": "USR-B", "door_id": "DOOR-RND-F2-GATE"}).json()
    assert r_f1["final_decision"] == "GRANTED"
    assert r_f2["final_decision"] == "DENIED"

    # Scenario A: Anti-tailgating (open door first, then unauthenticated follower crosses)
    trajectory = [
        {"x": -35.0, "y": 0.0, "z": 0.5, "t": 1.0},
        {"x": -35.0, "y": 0.0, "z": -1.2, "t": 1.5},
        {"x": -35.0, "y": 0.0, "z": -2.4, "t": 2.0},
    ]
    opened = client.post(
        "/api/access/request",
        json={"user_id": "USR-A", "door_id": "DOOR-ELEC-EMB", "trajectory": trajectory},
    ).json()
    assert opened["door_status"] == "UNLOCKED"

    tailgate = client.post(
        "/api/security/tailgating",
        json={"door_id": "DOOR-ELEC-EMB", "primary_user_id": "USR-A", "trajectory": trajectory},
    )
    assert tailgate.status_code == 200
    assert tailgate.json()["alert"]["event_type"] == "TAILGATING_DETECTED"
    assert tailgate.json()["alert"]["severity"] == "High"

    # Scenario F: Event Replay preserves recorded trajectory
    attempt_id = opened["attempt_id"]
    replayed = client.get(f"/api/attempts/{attempt_id}").json()["attempt"]
    assert len(replayed["trajectory"]) == 3

    # Scenario D: Virtual CCTV cameras list
    cams = client.get("/api/cctv/cameras").json()["cameras"]
    assert len(cams) == 6
    assert {c["camera_id"] for c in cams}.issuperset({"CAM-QUAD", "CAM-CS-AI", "CAM-RND-F2"})

    # Scenario E: Emergency Mode unlocks emergency exits independently of ordinary lab permissions
    client.post("/api/doors/DOOR-ELEC-VLSI/lock")
    emerg_on = client.post("/api/emergency/toggle", json={"active": True, "triggered_by": "Admin"}).json()
    assert emerg_on["emergency"]["active"] is True
    assert emerg_on["alert"]["event_type"] == "FIRE_ALARM_ACTIVATED"
    assert all(d["current_status"] == "UNLOCKED" for d in emerg_on["emergency_exits"])

    # Verify restricted lab DOOR-ELEC-VLSI remained LOCKED under emergency policy
    vlsi_door = next(d for d in client.get("/api/doors").json()["doors"] if d["door_id"] == "DOOR-ELEC-VLSI")
    assert vlsi_door["current_status"] == "LOCKED"

    # Deactivate emergency mode re-locks emergency exits
    emerg_off = client.post("/api/emergency/toggle", json={"active": False, "triggered_by": "Admin"}).json()
    assert emerg_off["emergency"]["active"] is False
    assert all(d["current_status"] == "LOCKED" for d in emerg_off["emergency_exits"])
