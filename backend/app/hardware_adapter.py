"""Hardware Abstraction Layer (HAL) for Mock Hardware Mode and Arduino UNO Q bridge."""

from __future__ import annotations

import threading
from typing import Any

import httpx

from .config import UNO_Q_BRIDGE_URL
from .models import (
    BlePhoneStatus,
    FaceRecognitionStatus,
    HardwareMode,
    HardwareState,
    HardwareStateUpdate,
    ProximityZoneStatus,
)


class HardwareAdapter:
    """Separates simulated mock hardware inputs from physical Arduino UNO Q prototype calls."""

    def __init__(self, uno_q_url: str = UNO_Q_BRIDGE_URL) -> None:
        self._lock = threading.RLock()
        self._state = HardwareState(
            mode=HardwareMode.SIMULATED,
            is_simulated=True,
            label="SIMULATED",
            face_status=FaceRecognitionStatus.MATCHED,
            ble_phone_status=BlePhoneStatus.AUTHORIZED_PHONE_DETECTED,
            proximity_status=ProximityZoneStatus.WITHIN_RANGE,
            simulated_rssi_dbm=-45.0,
            simulated_confidence=0.72,
            uno_q_connected=False,
            uno_q_url=uno_q_url,
        )

    def get_state(self) -> HardwareState:
        with self._lock:
            return self._state.model_copy(deep=True)

    def update_state(self, patch: HardwareStateUpdate) -> HardwareState:
        with self._lock:
            data = self._state.model_dump()
            if patch.mode is not None:
                data["mode"] = patch.mode
                data["is_simulated"] = patch.mode == HardwareMode.SIMULATED
                data["label"] = "SIMULATED" if data["is_simulated"] else "UNO_Q_LIVE"
            if patch.face_status is not None:
                data["face_status"] = patch.face_status
                if patch.simulated_confidence is None:
                    if patch.face_status == FaceRecognitionStatus.MATCHED:
                        data["simulated_confidence"] = 0.72
                    elif patch.face_status == FaceRecognitionStatus.NOT_MATCHED:
                        data["simulated_confidence"] = 0.24
                    else:
                        data["simulated_confidence"] = 0.12
            if patch.ble_phone_status is not None:
                data["ble_phone_status"] = patch.ble_phone_status
            if patch.proximity_status is not None:
                data["proximity_status"] = patch.proximity_status
                if patch.simulated_rssi_dbm is None:
                    if patch.proximity_status == ProximityZoneStatus.NEAR:
                        data["simulated_rssi_dbm"] = -38.0
                    elif patch.proximity_status == ProximityZoneStatus.WITHIN_RANGE:
                        data["simulated_rssi_dbm"] = -46.0
                    else:
                        data["simulated_rssi_dbm"] = -79.0
            if patch.simulated_rssi_dbm is not None:
                rssi = round(float(patch.simulated_rssi_dbm), 1)
                data["simulated_rssi_dbm"] = rssi
                if patch.proximity_status is None:
                    if rssi >= -42.0:
                        data["proximity_status"] = ProximityZoneStatus.NEAR
                    elif rssi >= -65.0:
                        data["proximity_status"] = ProximityZoneStatus.WITHIN_RANGE
                    else:
                        data["proximity_status"] = ProximityZoneStatus.OUT_OF_RANGE
            if patch.simulated_confidence is not None:
                conf = round(max(0.0, min(1.0, float(patch.simulated_confidence))), 3)
                data["simulated_confidence"] = conf
                if patch.face_status is None:
                    data["face_status"] = (
                        FaceRecognitionStatus.MATCHED
                        if conf >= 0.38
                        else FaceRecognitionStatus.NOT_MATCHED
                    )

            self._state = HardwareState(**data)
            return self._state.model_copy(deep=True)

    def resolve_effective_state(self, override: HardwareStateUpdate | None) -> HardwareState:
        with self._lock:
            base = self._state.model_copy(deep=True)
        if override is None:
            return base
        merged = base.model_dump()
        for key, value in override.model_dump(exclude_none=True).items():
            merged[key] = value
        merged["is_simulated"] = merged["mode"] == HardwareMode.SIMULATED
        merged["label"] = "SIMULATED" if merged["is_simulated"] else "UNO_Q_LIVE"
        return HardwareState(**merged)

    def probe_uno_q_health(self) -> dict[str, Any]:
        """Non-blocking probe to check whether the physical Arduino UNO Q FastAPI server is reachable."""
        with self._lock:
            url = self._state.uno_q_url
        try:
            with httpx.Client(timeout=1.2) as client:
                resp = client.get(f"{url}/api/health")
                if resp.status_code == 200:
                    with self._lock:
                        self._state.uno_q_connected = True
                    return {"connected": True, "payload": resp.json()}
        except Exception as exc:
            with self._lock:
                self._state.uno_q_connected = False
            return {"connected": False, "error": str(exc)}
        with self._lock:
            self._state.uno_q_connected = False
        return {"connected": False, "error": "Non-200 status"}

    def dispatch_gate_command(self, action: str, user_name: str = "") -> dict[str, Any]:
        """Forward door command to physical Arduino UNO Q when in UNO_Q_BRIDGE mode; no-op in SIMULATED mode."""
        state = self.get_state()
        if state.mode == HardwareMode.SIMULATED:
            return {
                "dispatched": False,
                "mode": "SIMULATED",
                "command": action,
                "note": f"Simulated hardware action: {action} ({user_name})",
            }
        # Real UNO Q endpoint mapping matching IIIB_Finals/python/main.py
        endpoint = "/api/door/unlock" if action == "unlock_door" else "/api/door/lock"
        try:
            with httpx.Client(timeout=1.5) as client:
                resp = client.post(f"{state.uno_q_url}{endpoint}")
                return {
                    "dispatched": resp.status_code == 200,
                    "mode": "UNO_Q_BRIDGE",
                    "status_code": resp.status_code,
                }
        except Exception as exc:
            return {
                "dispatched": False,
                "mode": "UNO_Q_BRIDGE",
                "error": str(exc),
            }
