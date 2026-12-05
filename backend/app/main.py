"""FastAPI Application Entrypoint for 3D Smart Campus Access-Control Simulation."""

from __future__ import annotations

import asyncio
import threading
from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from .auth_engine import AccessAuthEngine
from .config import CORS_ORIGINS, DB_PATH, SHARED_BLUEPRINT_PATH
from .db import CampusDB, utc_now_iso
from .hardware_adapter import HardwareAdapter
from .models import (
    AccessRequestPayload,
    AlertSeverity,
    DoorTamperPayload,
    EmergencyTogglePayload,
    HardwareStateUpdate,
    PermissionCheckPayload,
    PermissionUpdatePayload,
    TailgatingPayload,
)


class ConnectionManager:
    def __init__(self) -> None:
        self._connections: set[WebSocket] = set()
        self._lock = asyncio.Lock()

    async def connect(self, ws: WebSocket) -> None:
        await ws.accept()
        async with self._lock:
            self._connections.add(ws)

    async def disconnect(self, ws: WebSocket) -> None:
        async with self._lock:
            self._connections.discard(ws)

    async def broadcast(self, event_type: str, payload: dict[str, Any]) -> None:
        async with self._lock:
            targets = list(self._connections)
        dead: list[WebSocket] = []
        message = {"type": event_type, "payload": payload}
        for ws in targets:
            try:
                await ws.send_json(message)
            except Exception:
                dead.append(ws)
        if dead:
            async with self._lock:
                for ws in dead:
                    self._connections.discard(ws)


db = CampusDB(DB_PATH, SHARED_BLUEPRINT_PATH)
hardware = HardwareAdapter()
auth_engine = AccessAuthEngine(db, hardware)
ws_manager = ConnectionManager()
_relock_timers: dict[str, threading.Timer] = {}
_relock_lock = threading.Lock()
_main_loop: asyncio.AbstractEventLoop | None = None
_emergency_state: dict[str, Any] = {
    "active": False,
    "activated_at": None,
    "triggered_by": None,
    "policy": "UNLOCK_EMERGENCY_EXITS_ONLY",
}

CCTV_CAMERAS: list[dict[str, Any]] = [
    {
        "camera_id": "CAM-QUAD",
        "label": "Central Quad Security Dome",
        "building_id": "CAMPUS",
        "floor_number": 0,
        "position": {"x": -12.0, "y": 7.5, "z": 12.0},
        "look_at": {"x": 0.0, "y": 1.5, "z": 0.0},
    },
    {
        "camera_id": "CAM-ELEC-MAIN",
        "label": "ECE Main Entrance Gate",
        "building_id": "ELEC",
        "floor_number": 0,
        "position": {"x": -21.5, "y": 4.2, "z": -4.5},
        "look_at": {"x": -29.0, "y": 1.5, "z": 0.0},
    },
    {
        "camera_id": "CAM-CS-AI",
        "label": "CSE · AI Research Lab Corridor",
        "building_id": "CS",
        "floor_number": 0,
        "position": {"x": 38.0, "y": 3.7, "z": -1.5},
        "look_at": {"x": 35.6, "y": 1.4, "z": 8.4},
    },
    {
        "camera_id": "CAM-MECH-MAIN",
        "label": "Mechanical Engineering Entrance",
        "building_id": "MECH",
        "floor_number": 0,
        "position": {"x": -22.5, "y": 4.2, "z": -21.5},
        "look_at": {"x": -28.0, "y": 1.4, "z": -29.0},
    },
    {
        "camera_id": "CAM-RND-F2",
        "label": "R&D Floor 2 Restricted Airlock",
        "building_id": "RND",
        "floor_number": 2,
        "position": {"x": 28.0, "y": 12.6, "z": -36.8},
        "look_at": {"x": 20.5, "y": 10.4, "z": -40.4},
    },
    {
        "camera_id": "CAM-ADMIN-MAIN",
        "label": "Administration Main Entrance",
        "building_id": "ADMIN",
        "floor_number": 0,
        "position": {"x": 5.5, "y": 4.2, "z": 18.0},
        "look_at": {"x": 0.0, "y": 1.4, "z": 25.0},
    },
]


def _broadcast_sync(event_type: str, payload: dict[str, Any]) -> None:
    if _main_loop and _main_loop.is_running():
        asyncio.run_coroutine_threadsafe(ws_manager.broadcast(event_type, payload), _main_loop)


def _schedule_door_relock(door_id: str, delay_sec: int) -> None:
    def _relock() -> None:
        door_now = db.get_door(door_id)
        if door_now and door_now["is_emergency_exit"] == 1 and _emergency_state["active"]:
            return
        updated = db.set_door_status(door_id, "LOCKED", actor_id="AUTO_RELOCK")
        if updated:
            hardware.dispatch_gate_command("lock_now", "Auto-Relock")
            _broadcast_sync("door_status", updated)

    with _relock_lock:
        old = _relock_timers.get(door_id)
        if old is not None:
            old.cancel()
        timer = threading.Timer(max(1.0, float(delay_sec)), _relock)
        timer.daemon = True
        _relock_timers[door_id] = timer
        timer.start()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    global _main_loop
    _main_loop = asyncio.get_running_loop()
    yield
    with _relock_lock:
        for timer in _relock_timers.values():
            timer.cancel()
        _relock_timers.clear()


app = FastAPI(
    title="3D Smart Campus Access-Control Backend",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
async def api_health():
    hw = hardware.get_state()
    return {
        "status": "ok",
        "buildings_count": len(db.blueprint["buildings"]),
        "labs_count": len(db.blueprint["labs"]),
        "doors_count": len(db.blueprint["doors"]),
        "hardware": hw.model_dump(),
        "stats": db.get_dashboard_stats(),
    }


@app.get("/api/campus")
async def api_campus():
    return {
        "blueprint": db.blueprint,
        "doors": db.list_doors(),
    }


@app.get("/api/users")
async def api_list_users():
    return {"users": db.list_users()}


@app.get("/api/buildings")
async def api_list_buildings():
    return {"buildings": db.list_buildings()}


@app.get("/api/labs")
async def api_list_labs():
    return {"labs": db.list_labs()}


@app.post("/api/permissions/check")
async def api_check_permissions(payload: PermissionCheckPayload):
    try:
        return auth_engine.check_permissions(
            user_id=payload.user_id,
            building_id=payload.building_id,
            floor_number=payload.floor_number,
            lab_id=payload.lab_id,
            check_hour=payload.check_hour,
        )
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.get("/api/users/{user_id}")
async def api_get_user(user_id: str):
    user = db.get_user(user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return {"user": user}


@app.get("/api/users/{user_id}/logs")
async def api_get_user_logs(user_id: str, limit: int = 30):
    user = db.get_user(user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return {"attempts": db.list_user_attempts(user_id, limit=limit)}


@app.put("/api/users/{user_id}/permissions")
async def api_update_user_permissions(user_id: str, payload: PermissionUpdatePayload):
    try:
        updated = db.update_user_permissions(user_id, payload.model_dump(exclude_none=True))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    if not updated:
        raise HTTPException(status_code=404, detail="User not found")
    await ws_manager.broadcast("user_updated", updated)
    return {"user": updated}


@app.get("/api/doors")
async def api_list_doors():
    return {"doors": db.list_doors()}


@app.post("/api/doors/{door_id}/unlock")
async def api_admin_unlock_door(door_id: str):
    door = db.set_door_status(door_id, "UNLOCKED", actor_id="ADMIN_OVERRIDE")
    if not door:
        raise HTTPException(status_code=404, detail="Door not found")
    hardware.dispatch_gate_command("unlock_door", "Admin Override")
    _schedule_door_relock(door_id, int(door["auto_relock_sec"]))
    await ws_manager.broadcast("door_status", door)
    return {"door": door}


@app.post("/api/doors/{door_id}/lock")
async def api_lock_door(door_id: str):
    with _relock_lock:
        old = _relock_timers.pop(door_id, None)
        if old:
            old.cancel()
    door = db.set_door_status(door_id, "LOCKED", actor_id="ADMIN")
    if not door:
        raise HTTPException(status_code=404, detail="Door not found")
    hardware.dispatch_gate_command("lock_now", "Manual Lock")
    await ws_manager.broadcast("door_status", door)
    return {"door": door}


@app.get("/api/hardware/state")
async def api_get_hardware_state():
    return {"hardware": hardware.get_state().model_dump()}


@app.post("/api/hardware/state")
async def api_update_hardware_state(payload: HardwareStateUpdate):
    updated = hardware.update_state(payload)
    await ws_manager.broadcast("hardware_state", updated.model_dump())
    return {"hardware": updated.model_dump()}


@app.post("/api/hardware/probe-uno-q")
async def api_probe_uno_q():
    result = hardware.probe_uno_q_health()
    return {"probe": result, "hardware": hardware.get_state().model_dump()}


@app.post("/api/access/request")
async def api_request_access(payload: AccessRequestPayload):
    try:
        decision = auth_engine.evaluate_access(
            user_id=payload.user_id,
            door_id=payload.door_id,
            hardware_override=payload.hardware_override,
            trajectory=payload.trajectory,
        )
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc

    if decision.final_decision == "GRANTED":
        _schedule_door_relock(decision.door_id, decision.unlock_duration_sec)

    door = db.get_door(decision.door_id)
    if door:
        await ws_manager.broadcast("door_status", door)
    await ws_manager.broadcast("access_attempt", decision.model_dump())
    if decision.alert_generated:
        await ws_manager.broadcast("security_alert", decision.alert_generated)
    await ws_manager.broadcast("stats_update", db.get_dashboard_stats())
    return decision.model_dump()


@app.post("/api/occupancy")
async def api_update_occupancy(payload: dict[str, Any]):
    user_id = str(payload.get("user_id", "")).strip()
    user = db.get_user(user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    occ = db.update_occupancy(
        user_id=user_id,
        user_name=user["name"],
        building_id=payload.get("building_id"),
        floor_number=payload.get("floor_number"),
        lab_id=payload.get("lab_id"),
        inside_campus=bool(payload.get("inside_campus", True)),
    )
    stats = db.get_dashboard_stats()
    await ws_manager.broadcast("stats_update", stats)
    return {"occupancy": occ, "stats": stats}


@app.get("/api/logs")
async def api_get_logs(limit: int = 50):
    return {"attempts": db.list_access_attempts(limit=limit)}


@app.get("/api/alerts")
async def api_get_alerts(limit: int = 50):
    return {"alerts": db.list_security_alerts(limit=limit)}


@app.post("/api/alerts/{alert_id}/acknowledge")
async def api_acknowledge_alert(alert_id: str):
    updated = db.acknowledge_alert(alert_id)
    if not updated:
        raise HTTPException(status_code=404, detail="Alert not found")
    await ws_manager.broadcast("alert_acknowledged", updated)
    await ws_manager.broadcast("stats_update", db.get_dashboard_stats())
    return {"alert": updated}


@app.post("/api/alerts/acknowledge-all")
async def api_acknowledge_all_alerts():
    count = db.acknowledge_all_alerts()
    alerts = db.list_security_alerts(limit=50)
    stats = db.get_dashboard_stats()
    await ws_manager.broadcast("alerts_bulk_acknowledged", {"count": count})
    await ws_manager.broadcast("stats_update", stats)
    return {"acknowledged_count": count, "alerts": alerts, "stats": stats}


@app.get("/api/stats")
async def api_get_stats():
    return {"stats": db.get_dashboard_stats(), "emergency": _emergency_state}


@app.get("/api/attempts/{attempt_id}")
async def api_get_attempt(attempt_id: str):
    attempt = db.get_access_attempt(attempt_id)
    if not attempt:
        raise HTTPException(status_code=404, detail="Access attempt not found")
    return {"attempt": attempt}


@app.post("/api/security/tailgating")
async def api_simulate_tailgating(payload: TailgatingPayload):
    door = db.get_door(payload.door_id)
    if not door:
        raise HTTPException(status_code=404, detail="Door not found")
    if door["current_status"] != "UNLOCKED":
        raise HTTPException(
            status_code=400,
            detail="Tailgating requires an open/unlocked door from a primary authorized entry.",
        )

    ts = utc_now_iso()
    building_name = db.get_building_name(door["building_id"])
    lab = db.get_lab(door["lab_id"]) if door.get("lab_id") else None
    location_text = (
        f"{building_name} - {lab['laboratory_name']}"
        if lab
        else f"{building_name} (Floor {door['floor_number']})"
    )
    primary_actor = payload.primary_user_id or door.get("last_actor_id") or "Authorized User"
    desc = (
        f"Anti-tailgating violation: {payload.follower_label} entered {door['label']} "
        f"behind {primary_actor} without independent face/BLE authentication."
    )

    attempt = db.log_access_attempt(
        {
            "user_id": "TAILGATE-UNAUTH",
            "user_name": payload.follower_label,
            "building_id": door["building_id"],
            "floor_number": door["floor_number"],
            "lab_id": door.get("lab_id"),
            "door_id": door["door_id"],
            "timestamp": ts,
            "hardware_mode": hardware.get_state().mode.value,
            "is_simulated": hardware.get_state().is_simulated,
            "face_result": "NOT_SCANNED_TAILGATE",
            "ble_result": "NO_PHONE_DETECTED",
            "proximity_result": "TAILGATE_FOLLOW",
            "authorization_result": "DENIED",
            "final_decision": "DENIED",
            "denial_reason": desc,
            "trajectory": payload.trajectory,
        }
    )

    alert = db.create_security_alert(
        {
            "event_type": "TAILGATING_DETECTED",
            "severity": AlertSeverity.HIGH.value,
            "user_id": "TAILGATE-UNAUTH",
            "user_name": payload.follower_label,
            "building_id": door["building_id"],
            "lab_id": door.get("lab_id"),
            "door_id": door["door_id"],
            "location": location_text,
            "description": desc,
            "timestamp": ts,
        }
    )

    await ws_manager.broadcast("access_attempt", attempt)
    await ws_manager.broadcast("security_alert", alert)
    await ws_manager.broadcast("stats_update", db.get_dashboard_stats())
    return {"attempt": attempt, "alert": alert}


@app.post("/api/security/tamper")
async def api_simulate_door_tamper(payload: DoorTamperPayload):
    door = db.get_door(payload.door_id)
    if not door:
        raise HTTPException(status_code=404, detail="Door not found")

    with _relock_lock:
        old = _relock_timers.pop(payload.door_id, None)
        if old:
            old.cancel()

    updated_door = db.set_door_status(payload.door_id, "TAMPERED", actor_id="TAMPER_SENSOR")
    hardware.dispatch_gate_command("deny_access", "Door Tampering")
    ts = utc_now_iso()
    building_name = db.get_building_name(door["building_id"])
    lab = db.get_lab(door["lab_id"]) if door.get("lab_id") else None
    location_text = (
        f"{building_name} - {lab['laboratory_name']}"
        if lab
        else f"{building_name} (Floor {door['floor_number']})"
    )
    desc = f"CRITICAL: Forced entry / door tampering detected on locked door {door['label']} by {payload.actor_label}."

    attempt = db.log_access_attempt(
        {
            "user_id": "TAMPER-ALERT",
            "user_name": payload.actor_label,
            "building_id": door["building_id"],
            "floor_number": door["floor_number"],
            "lab_id": door.get("lab_id"),
            "door_id": door["door_id"],
            "timestamp": ts,
            "hardware_mode": hardware.get_state().mode.value,
            "is_simulated": hardware.get_state().is_simulated,
            "face_result": "FORCED_BYPASS",
            "ble_result": "NO_PHONE_DETECTED",
            "proximity_result": "TAMPER_SENSOR_TRIPPED",
            "authorization_result": "DENIED",
            "final_decision": "DENIED",
            "denial_reason": desc,
        }
    )

    alert = db.create_security_alert(
        {
            "event_type": "DOOR_TAMPERING",
            "severity": AlertSeverity.CRITICAL.value,
            "user_id": "TAMPER-ALERT",
            "user_name": payload.actor_label,
            "building_id": door["building_id"],
            "lab_id": door.get("lab_id"),
            "door_id": door["door_id"],
            "location": location_text,
            "description": desc,
            "timestamp": ts,
        }
    )

    if updated_door:
        await ws_manager.broadcast("door_status", updated_door)
    await ws_manager.broadcast("access_attempt", attempt)
    await ws_manager.broadcast("security_alert", alert)
    await ws_manager.broadcast("stats_update", db.get_dashboard_stats())
    return {"door": updated_door, "attempt": attempt, "alert": alert}


@app.get("/api/emergency/status")
async def api_emergency_status():
    stats = db.get_dashboard_stats()
    inside_buildings = [o for o in stats["occupants"] if o.get("building_id")]
    return {
        "emergency": _emergency_state,
        "occupants_inside_buildings": inside_buildings,
    }


@app.post("/api/emergency/toggle")
async def api_toggle_emergency(payload: EmergencyTogglePayload):
    ts = utc_now_iso()
    _emergency_state["active"] = payload.active
    _emergency_state["activated_at"] = ts if payload.active else None
    _emergency_state["triggered_by"] = payload.triggered_by if payload.active else None

    target_status = "UNLOCKED" if payload.active else "LOCKED"
    updated_exits = db.set_emergency_exits_status(
        target_status,
        actor_id="EMERGENCY_POLICY" if payload.active else "EMERGENCY_RESET",
    )

    alert = None
    if payload.active:
        alert = db.create_security_alert(
            {
                "event_type": "FIRE_ALARM_ACTIVATED",
                "severity": AlertSeverity.CRITICAL.value,
                "user_id": "SYSTEM",
                "user_name": payload.triggered_by,
                "building_id": "CAMPUS",
                "lab_id": None,
                "door_id": None,
                "location": "All Campus Buildings",
                "description": (
                    "FIRE ALARM ACTIVATED: Emergency Exit Policy active — all designated emergency exits "
                    "unlocked independently of laboratory permissions. Restricted labs remain secured."
                ),
                "timestamp": ts,
            }
        )

    for exit_door in updated_exits:
        await ws_manager.broadcast("door_status", exit_door)
    await ws_manager.broadcast("emergency_mode", _emergency_state)
    if alert:
        await ws_manager.broadcast("security_alert", alert)
    stats = db.get_dashboard_stats()
    await ws_manager.broadcast("stats_update", stats)

    return {
        "emergency": _emergency_state,
        "emergency_exits": updated_exits,
        "alert": alert,
        "occupants_inside_buildings": [o for o in stats["occupants"] if o.get("building_id")],
    }


@app.get("/api/cctv/cameras")
async def api_list_cctv_cameras():
    return {"cameras": CCTV_CAMERAS}


@app.websocket("/ws/events")
async def websocket_events(ws: WebSocket):
    await ws_manager.connect(ws)
    try:
        while True:
            await ws.receive_text()
    except WebSocketDisconnect:
        await ws_manager.disconnect(ws)
