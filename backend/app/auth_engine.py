"""Backend Single-Source-of-Truth Access Authorization Engine."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from .db import CampusDB, utc_now_iso
from .hardware_adapter import HardwareAdapter
from .models import (
    AccessDecisionResponse,
    AlertSeverity,
    BlePhoneStatus,
    CheckDetail,
    FaceRecognitionStatus,
    HardwareStateUpdate,
    ProximityZoneStatus,
)


def _parse_iso(ts: str) -> datetime:
    dt = datetime.fromisoformat(ts.replace("Z", "+00:00"))
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt


class AccessAuthEngine:
    """Evaluates hardware authentication + multi-level campus/building/floor/lab permissions."""

    def __init__(self, db: CampusDB, hardware: HardwareAdapter) -> None:
        self.db = db
        self.hardware = hardware

    def _evaluate_policy(
        self,
        user: dict[str, Any],
        building_id: str,
        floor_number: int,
        lab_id: str | None,
        now: datetime,
        check_hour: int | None = None,
    ) -> dict[str, Any]:
        perms = user["permissions"]
        is_active = user["active_status"] == "ACTIVE"
        valid_from = _parse_iso(perms.get("valid_from", "2026-01-01T00:00:00+00:00"))
        valid_until = _parse_iso(perms.get("valid_until", "2027-12-31T23:59:59+00:00"))
        within_validity = valid_from <= now <= valid_until

        schedule_ok = True
        sched_start = perms.get("schedule_start_hour")
        sched_end = perms.get("schedule_end_hour")
        if sched_start is not None and sched_end is not None:
            local_hour = check_hour if check_hour is not None else now.astimezone().hour
            if sched_start <= sched_end:
                schedule_ok = sched_start <= local_hour < sched_end
            else:
                schedule_ok = local_hour >= sched_start or local_hour < sched_end

        auth_buildings = perms.get("authorized_buildings", [])
        auth_floors_map = perms.get("authorized_floors", {})
        auth_labs = perms.get("authorized_labs", [])

        building_ok = is_active and within_validity and schedule_ok and (building_id in auth_buildings)
        allowed_floors = [int(f) for f in auth_floors_map.get(building_id, [])]
        floor_ok = building_ok and (floor_number in allowed_floors)
        lab_ok = (floor_ok and (lab_id in auth_labs)) if lab_id else floor_ok

        return {
            "is_active": is_active,
            "within_validity": within_validity,
            "schedule_ok": schedule_ok,
            "sched_start": sched_start,
            "sched_end": sched_end,
            "valid_until": perms.get("valid_until"),
            "building_ok": building_ok,
            "floor_ok": floor_ok,
            "lab_ok": lab_ok,
        }

    def check_permissions(
        self,
        user_id: str,
        building_id: str,
        floor_number: int = 0,
        lab_id: str | None = None,
        now_dt: datetime | None = None,
        check_hour: int | None = None,
    ) -> dict[str, Any]:
        """Non-mutating backend permission inspection for admin & UI verification."""
        user = self.db.get_user(user_id)
        if user is None:
            raise KeyError(f"Unknown user_id: {user_id}")
        now = now_dt or datetime.now(timezone.utc)
        policy = self._evaluate_policy(user, building_id, floor_number, lab_id, now, check_hour=check_hour)
        authorized = policy["building_ok"] and policy["floor_ok"] and policy["lab_ok"]
        return {
            "user_id": user_id,
            "building_id": building_id,
            "floor_number": floor_number,
            "lab_id": lab_id,
            "authorized": authorized,
            **policy,
        }

    def evaluate_access(
        self,
        user_id: str,
        door_id: str,
        hardware_override: HardwareStateUpdate | None = None,
        now_dt: datetime | None = None,
        trajectory: list[dict[str, float]] | None = None,
    ) -> AccessDecisionResponse:
        now = now_dt or datetime.now(timezone.utc)
        ts_iso = utc_now_iso()

        user = self.db.get_user(user_id)
        if user is None:
            raise KeyError(f"Unknown user_id: {user_id}")

        door = self.db.get_door(door_id)
        if door is None:
            raise KeyError(f"Unknown door_id: {door_id}")

        building_id = door["building_id"]
        building_name = self.db.get_building_name(building_id)
        floor_number = int(door["floor_number"])
        lab_id = door.get("lab_id")
        lab = self.db.get_lab(lab_id) if lab_id else None
        lab_name = lab["laboratory_name"] if lab else None

        hw = self.hardware.resolve_effective_state(hardware_override)
        policy = self._evaluate_policy(user, building_id, floor_number, lab_id, now)

        # 1. Hardware verification checks
        face_ok = hw.face_status == FaceRecognitionStatus.MATCHED
        ble_ok = hw.ble_phone_status == BlePhoneStatus.AUTHORIZED_PHONE_DETECTED
        prox_ok = hw.proximity_status in (ProximityZoneStatus.NEAR, ProximityZoneStatus.WITHIN_RANGE)

        is_active = policy["is_active"]
        within_validity = policy["within_validity"]
        schedule_ok = policy["schedule_ok"]
        sched_start = policy["sched_start"]
        sched_end = policy["sched_end"]
        building_ok = policy["building_ok"]
        floor_ok = policy["floor_ok"]
        lab_ok = policy["lab_ok"]

        # 2. Compute exact denial reason if any check failed
        denial_reason: str | None = None
        if not is_active:
            denial_reason = f"User account {user['name']} is suspended."
        elif not within_validity:
            denial_reason = f"Access credentials expired (valid until {policy['valid_until']})."
        elif not schedule_ok:
            denial_reason = f"Outside permitted access schedule ({sched_start:02d}:00–{sched_end:02d}:00)."
        elif not face_ok:
            denial_reason = f"Face recognition failed ({hw.face_status.value.replace('_', ' ')})."
        elif not ble_ok:
            denial_reason = f"Authorized BLE phone check failed ({hw.ble_phone_status.value.replace('_', ' ')})."
        elif not prox_ok:
            denial_reason = f"BLE proximity too far ({hw.proximity_status.value.replace('_', ' ')}, {hw.simulated_rssi_dbm} dBm)."
        elif not building_ok:
            denial_reason = f"User is not authorized to enter {building_name}."
        elif not floor_ok:
            denial_reason = f"User is not authorized for Floor {floor_number} of {building_name}."
        elif lab_id and not lab_ok:
            denial_reason = f"User is not authorized to enter {lab_name}."

        granted = denial_reason is None
        final_decision = "GRANTED" if granted else "DENIED"
        new_door_status = "UNLOCKED" if granted else "LOCKED"

        # Update door state + hardware bridge
        self.db.set_door_status(door_id, new_door_status, actor_id=user_id)
        if granted:
            self.hardware.dispatch_gate_command("unlock_door", user["name"])
        else:
            self.hardware.dispatch_gate_command("deny_access", user["name"])

        # Log access attempt
        attempt_record = self.db.log_access_attempt(
            {
                "user_id": user_id,
                "user_name": user["name"],
                "building_id": building_id,
                "floor_number": floor_number,
                "lab_id": lab_id,
                "door_id": door_id,
                "timestamp": ts_iso,
                "hardware_mode": hw.mode.value,
                "is_simulated": hw.is_simulated,
                "face_result": hw.face_status.value,
                "ble_result": hw.ble_phone_status.value,
                "proximity_result": hw.proximity_status.value,
                "authorization_result": "AUTHORIZED" if (building_ok and floor_ok and lab_ok) else "DENIED",
                "final_decision": final_decision,
                "denial_reason": denial_reason,
                "trajectory": trajectory,
            }
        )

        # Generate security alert when denied using 4-tier severity scale
        alert_generated: dict[str, Any] | None = None
        if not granted:
            if not is_active or not within_validity or not schedule_ok or not building_ok or not floor_ok:
                severity = AlertSeverity.HIGH.value
            elif not face_ok or not ble_ok or (lab_id and not lab_ok):
                severity = AlertSeverity.MEDIUM.value
            else:
                severity = AlertSeverity.LOW.value

            location_text = f"{building_name} - {lab_name}" if lab_name else f"{building_name} (Floor {floor_number})"
            alert_generated = self.db.create_security_alert(
                {
                    "event_type": "UNAUTHORIZED_ACCESS_ATTEMPT",
                    "severity": severity,
                    "user_id": user_id,
                    "user_name": user["name"],
                    "building_id": building_id,
                    "lab_id": lab_id,
                    "door_id": door_id,
                    "location": location_text,
                    "description": denial_reason,
                    "timestamp": ts_iso,
                }
            )

        checks = [
            CheckDetail(
                key="face",
                label="FACE RECOGNITION",
                passed=face_ok,
                status_text=hw.face_status.value.replace("_", " "),
                is_simulated=hw.is_simulated,
            ),
            CheckDetail(
                key="phone",
                label="AUTHORIZED PHONE",
                passed=ble_ok,
                status_text="DETECTED" if ble_ok else hw.ble_phone_status.value.replace("_", " "),
                is_simulated=hw.is_simulated,
            ),
            CheckDetail(
                key="proximity",
                label="BLE PROXIMITY",
                passed=prox_ok,
                status_text=f"{hw.proximity_status.value.replace('_', ' ')} ({hw.simulated_rssi_dbm:.0f} dBm)",
                is_simulated=hw.is_simulated,
            ),
            CheckDetail(
                key="building",
                label="BUILDING AUTHORIZATION",
                passed=building_ok and floor_ok,
                status_text="GRANTED" if (building_ok and floor_ok) else "DENIED",
                is_simulated=False,
            ),
            CheckDetail(
                key="lab",
                label="LAB AUTHORIZATION",
                passed=lab_ok,
                status_text="GRANTED" if lab_ok else "DENIED",
                is_simulated=False,
            ),
        ]

        return AccessDecisionResponse(
            attempt_id=attempt_record["attempt_id"],
            timestamp=ts_iso,
            user_id=user_id,
            user_name=user["name"],
            door_id=door_id,
            building_id=building_id,
            building_name=building_name,
            floor_number=floor_number,
            lab_id=lab_id,
            laboratory_name=lab_name,
            hardware_mode=hw.mode,
            is_simulated=hw.is_simulated,
            face_result=hw.face_status.value,
            ble_result=hw.ble_phone_status.value,
            proximity_result=hw.proximity_status.value,
            building_authorized=building_ok and floor_ok,
            floor_authorized=floor_ok,
            lab_authorized=lab_ok,
            final_decision=final_decision,
            door_status=new_door_status,
            unlock_duration_sec=int(door["auto_relock_sec"]),
            denial_reason=denial_reason,
            checks=checks,
            alert_generated=alert_generated,
        )
