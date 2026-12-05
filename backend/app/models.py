"""Pydantic schemas for users, campus entities, hardware inputs, and access decisions."""

from __future__ import annotations

from enum import Enum
from typing import Any
from pydantic import BaseModel, Field


class HardwareMode(str, Enum):
    SIMULATED = "SIMULATED"
    UNO_Q_BRIDGE = "UNO_Q_BRIDGE"


class FaceRecognitionStatus(str, Enum):
    MATCHED = "MATCHED"
    NOT_MATCHED = "NOT_MATCHED"
    UNKNOWN_PERSON = "UNKNOWN_PERSON"


class BlePhoneStatus(str, Enum):
    AUTHORIZED_PHONE_DETECTED = "AUTHORIZED_PHONE_DETECTED"
    UNAUTHORIZED_PHONE_DETECTED = "UNAUTHORIZED_PHONE_DETECTED"
    NO_PHONE_DETECTED = "NO_PHONE_DETECTED"


class ProximityZoneStatus(str, Enum):
    NEAR = "NEAR"
    WITHIN_RANGE = "WITHIN_RANGE"
    OUT_OF_RANGE = "OUT_OF_RANGE"


class AlertSeverity(str, Enum):
    LOW = "Low"
    MEDIUM = "Medium"
    HIGH = "High"
    CRITICAL = "Critical"


class UserPermissions(BaseModel):
    authorized_buildings: list[str] = Field(default_factory=list)
    authorized_floors: dict[str, list[int]] = Field(default_factory=dict)
    authorized_labs: list[str] = Field(default_factory=list)
    valid_from: str = "2026-01-01T00:00:00+00:00"
    valid_until: str = "2027-12-31T23:59:59+00:00"
    schedule_start_hour: int | None = None
    schedule_end_hour: int | None = None


class UserProfile(BaseModel):
    user_id: str
    name: str
    role: str
    ble_mac: str | None = None
    badge_color: str = "#38bdf8"
    active_status: str = "ACTIVE"  # ACTIVE | SUSPENDED
    permissions: UserPermissions


class HardwareStateUpdate(BaseModel):
    mode: HardwareMode | None = None
    face_status: FaceRecognitionStatus | None = None
    ble_phone_status: BlePhoneStatus | None = None
    proximity_status: ProximityZoneStatus | None = None
    simulated_rssi_dbm: float | None = None
    simulated_confidence: float | None = None


class HardwareState(BaseModel):
    mode: HardwareMode = HardwareMode.SIMULATED
    is_simulated: bool = True
    label: str = "SIMULATED"
    face_status: FaceRecognitionStatus = FaceRecognitionStatus.MATCHED
    ble_phone_status: BlePhoneStatus = BlePhoneStatus.AUTHORIZED_PHONE_DETECTED
    proximity_status: ProximityZoneStatus = ProximityZoneStatus.WITHIN_RANGE
    simulated_rssi_dbm: float = -45.0
    simulated_confidence: float = 0.72
    uno_q_connected: bool = False
    uno_q_url: str = "http://127.0.0.1:7000"


class AccessRequestPayload(BaseModel):
    user_id: str
    door_id: str
    position: dict[str, float] | None = None
    trajectory: list[dict[str, float]] | None = None
    hardware_override: HardwareStateUpdate | None = None


class CheckDetail(BaseModel):
    key: str
    label: str
    passed: bool
    status_text: str
    is_simulated: bool = False


class AccessDecisionResponse(BaseModel):
    attempt_id: str
    timestamp: str
    user_id: str
    user_name: str
    door_id: str
    building_id: str
    building_name: str
    floor_number: int
    lab_id: str | None = None
    laboratory_name: str | None = None
    hardware_mode: HardwareMode
    is_simulated: bool
    face_result: str
    ble_result: str
    proximity_result: str
    building_authorized: bool
    floor_authorized: bool
    lab_authorized: bool
    final_decision: str  # GRANTED | DENIED
    door_status: str     # UNLOCKED | LOCKED
    unlock_duration_sec: int = 6
    denial_reason: str | None = None
    checks: list[CheckDetail]
    alert_generated: dict[str, Any] | None = None


class PermissionUpdatePayload(BaseModel):
    authorized_buildings: list[str] | None = None
    authorized_floors: dict[str, list[int]] | None = None
    authorized_labs: list[str] | None = None
    valid_from: str | None = None
    valid_until: str | None = None
    schedule_start_hour: int | None = None
    schedule_end_hour: int | None = None
    clear_schedule: bool = False
    active_status: str | None = None


class PermissionCheckPayload(BaseModel):
    user_id: str
    building_id: str
    floor_number: int = 0
    lab_id: str | None = None
    check_hour: int | None = None


class TailgatingPayload(BaseModel):
    door_id: str
    primary_user_id: str | None = None
    follower_label: str = "Unauthenticated Follower"
    trajectory: list[dict[str, float]] | None = None


class DoorTamperPayload(BaseModel):
    door_id: str
    actor_label: str = "Unknown Intruder"


class EmergencyTogglePayload(BaseModel):
    active: bool
    triggered_by: str = "Administrator"


