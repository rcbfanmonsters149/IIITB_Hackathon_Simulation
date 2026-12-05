"""Thread-safe SQLite persistence for campus topology, users, doors, logs, and alerts."""

from __future__ import annotations

import json
import sqlite3
import threading
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from .config import SHARED_BLUEPRINT_PATH
from .models import UserPermissions, UserProfile


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def load_blueprint(blueprint_path: Path = SHARED_BLUEPRINT_PATH) -> dict[str, Any]:
    return json.loads(blueprint_path.read_text(encoding="utf-8"))


class CampusDB:
    """SQLite database managing Smart Campus access control state."""

    def __init__(self, db_path: Path, blueprint_path: Path = SHARED_BLUEPRINT_PATH) -> None:
        self.db_path = db_path
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self.blueprint = load_blueprint(blueprint_path)
        self._lock = threading.RLock()
        self._conn = sqlite3.connect(str(self.db_path), check_same_thread=False)
        self._conn.row_factory = sqlite3.Row
        self._conn.execute("PRAGMA foreign_keys = ON;")
        self._conn.execute("PRAGMA journal_mode = WAL;")
        self._init_schema()
        self._seed_defaults()

    def close(self) -> None:
        with self._lock:
            self._conn.close()

    def _init_schema(self) -> None:
        with self._lock:
            self._conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS users (
                    user_id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    role TEXT NOT NULL,
                    ble_mac TEXT,
                    badge_color TEXT NOT NULL DEFAULT '#38bdf8',
                    active_status TEXT NOT NULL DEFAULT 'ACTIVE',
                    permissions_json TEXT NOT NULL,
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS buildings (
                    building_id TEXT PRIMARY KEY,
                    building_name TEXT NOT NULL,
                    short_code TEXT NOT NULL,
                    floors_count INTEGER NOT NULL,
                    metadata_json TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS labs (
                    lab_id TEXT PRIMARY KEY,
                    building_id TEXT NOT NULL REFERENCES buildings(building_id) ON DELETE CASCADE,
                    floor_number INTEGER NOT NULL,
                    laboratory_name TEXT NOT NULL,
                    security_level TEXT NOT NULL,
                    door_id TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS doors (
                    door_id TEXT PRIMARY KEY,
                    label TEXT NOT NULL,
                    door_type TEXT NOT NULL,
                    building_id TEXT NOT NULL REFERENCES buildings(building_id) ON DELETE CASCADE,
                    floor_number INTEGER NOT NULL,
                    lab_id TEXT,
                    is_emergency_exit INTEGER NOT NULL DEFAULT 0,
                    auto_relock_sec INTEGER NOT NULL DEFAULT 6,
                    current_status TEXT NOT NULL DEFAULT 'LOCKED',
                    last_updated_at TEXT NOT NULL,
                    last_actor_id TEXT
                );

                CREATE TABLE IF NOT EXISTS access_attempts (
                    attempt_id TEXT PRIMARY KEY,
                    user_id TEXT NOT NULL,
                    user_name TEXT NOT NULL,
                    building_id TEXT NOT NULL,
                    floor_number INTEGER NOT NULL,
                    lab_id TEXT,
                    door_id TEXT NOT NULL,
                    timestamp TEXT NOT NULL,
                    hardware_mode TEXT NOT NULL,
                    is_simulated INTEGER NOT NULL DEFAULT 1,
                    face_result TEXT NOT NULL,
                    ble_result TEXT NOT NULL,
                    proximity_result TEXT NOT NULL,
                    authorization_result TEXT NOT NULL,
                    final_decision TEXT NOT NULL,
                    denial_reason TEXT,
                    trajectory_json TEXT
                );

                CREATE TABLE IF NOT EXISTS security_alerts (
                    alert_id TEXT PRIMARY KEY,
                    event_type TEXT NOT NULL,
                    severity TEXT NOT NULL,
                    user_id TEXT,
                    user_name TEXT,
                    building_id TEXT,
                    lab_id TEXT,
                    door_id TEXT,
                    location TEXT NOT NULL,
                    description TEXT NOT NULL,
                    timestamp TEXT NOT NULL,
                    acknowledged_status INTEGER NOT NULL DEFAULT 0,
                    acknowledged_at TEXT
                );

                CREATE TABLE IF NOT EXISTS occupancy (
                    user_id TEXT PRIMARY KEY,
                    user_name TEXT NOT NULL,
                    building_id TEXT,
                    floor_number INTEGER,
                    lab_id TEXT,
                    inside_campus INTEGER NOT NULL DEFAULT 1,
                    updated_at TEXT NOT NULL
                );
                """
            )
            self._conn.commit()

    def _seed_defaults(self) -> None:
        now = utc_now_iso()
        with self._lock:
            for b in self.blueprint["buildings"]:
                self._conn.execute(
                    """
                    INSERT OR IGNORE INTO buildings (building_id, building_name, short_code, floors_count, metadata_json)
                    VALUES (?, ?, ?, ?, ?)
                    """,
                    (
                        b["building_id"],
                        b["building_name"],
                        b["short_code"],
                        b["floors_count"],
                        json.dumps({"accent_color": b["accent_color"], "position": b["position"]}),
                    ),
                )

            for lab in self.blueprint["labs"]:
                self._conn.execute(
                    """
                    INSERT OR IGNORE INTO labs (lab_id, building_id, floor_number, laboratory_name, security_level, door_id)
                    VALUES (?, ?, ?, ?, ?, ?)
                    """,
                    (
                        lab["lab_id"],
                        lab["building_id"],
                        lab["floor_number"],
                        lab["laboratory_name"],
                        lab["security_level"],
                        lab["door_id"],
                    ),
                )

            for door in self.blueprint["doors"]:
                self._conn.execute(
                    """
                    INSERT OR IGNORE INTO doors (
                        door_id, label, door_type, building_id, floor_number,
                        lab_id, is_emergency_exit, auto_relock_sec, current_status, last_updated_at
                    )
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        door["door_id"],
                        door["label"],
                        door["door_type"],
                        door["building_id"],
                        door["floor_number"],
                        door["lab_id"],
                        1 if door["is_emergency_exit"] else 0,
                        door["auto_relock_sec"],
                        "LOCKED" if door["default_locked"] else "UNLOCKED",
                        now,
                    ),
                )

            all_lab_ids = [lab["lab_id"] for lab in self.blueprint["labs"]]
            demo_users = [
                UserProfile(
                    user_id="USR-A",
                    name="User A – Student",
                    role="Student",
                    ble_mac="AA:BB:CC:11:22:01",
                    badge_color="#38bdf8",
                    active_status="ACTIVE",
                    permissions=UserPermissions(
                        authorized_buildings=["ELEC", "CS", "ADMIN"],
                        authorized_floors={"ELEC": [0, 1], "CS": [0], "ADMIN": [0]},
                        authorized_labs=[
                            "LAB-ELEC-EMBEDDED",
                            "LAB-ELEC-IOT",
                            "LAB-ELEC-POWER",
                            "LAB-CS-ATRIUM",
                            "LAB-ADMIN-RECEPTION",
                            "LAB-ADMIN-HELPDESK",
                            "LAB-ADMIN-LOUNGE",
                        ],
                    ),
                ),
                UserProfile(
                    user_id="USR-B",
                    name="User B – Research Student",
                    role="Research Student",
                    ble_mac="AA:BB:CC:11:22:02",
                    badge_color="#818cf8",
                    active_status="ACTIVE",
                    permissions=UserPermissions(
                        authorized_buildings=["CS", "RND", "ADMIN"],
                        authorized_floors={"CS": [0, 1], "RND": [0, 1], "ADMIN": [0]},
                        authorized_labs=[
                            "LAB-CS-AI",
                            "LAB-CS-CV",
                            "LAB-CS-DIST",
                            "LAB-CS-ATRIUM",
                            "LAB-RND-PROTO",
                            "LAB-RND-BRIEF",
                            "LAB-RND-BIONANO",
                            "LAB-RND-SPEC",
                            "LAB-ADMIN-RECEPTION",
                            "LAB-ADMIN-HELPDESK",
                            "LAB-ADMIN-LOUNGE",
                        ],
                    ),
                ),
                UserProfile(
                    user_id="USR-C",
                    name="User C – Professor",
                    role="Professor",
                    ble_mac="AA:BB:CC:11:22:03",
                    badge_color="#10b981",
                    active_status="ACTIVE",
                    permissions=UserPermissions(
                        authorized_buildings=["ELEC", "CS", "MECH", "RND", "ADMIN"],
                        authorized_floors={"ELEC": [0, 1], "CS": [0, 1], "MECH": [0, 1], "RND": [0, 1, 2], "ADMIN": [0, 1]},
                        authorized_labs=all_lab_ids,
                    ),
                ),
                UserProfile(
                    user_id="USR-D",
                    name="User D – Visitor",
                    role="Visitor",
                    ble_mac="AA:BB:CC:11:22:04",
                    badge_color="#f59e0b",
                    active_status="ACTIVE",
                    permissions=UserPermissions(
                        authorized_buildings=["ADMIN"],
                        authorized_floors={"ADMIN": [0]},
                        authorized_labs=[
                            "LAB-ADMIN-RECEPTION",
                            "LAB-ADMIN-HELPDESK",
                            "LAB-ADMIN-LOUNGE",
                        ],
                    ),
                ),
                UserProfile(
                    user_id="USR-E",
                    name="User E – Temp Intern (Expired)",
                    role="Contractor",
                    ble_mac="AA:BB:CC:11:22:05",
                    badge_color="#f43f5e",
                    active_status="ACTIVE",
                    permissions=UserPermissions(
                        authorized_buildings=["ELEC"],
                        authorized_floors={"ELEC": [0]},
                        authorized_labs=["LAB-ELEC-EMBEDDED"],
                        valid_from="2025-01-01T00:00:00+00:00",
                        valid_until="2026-01-15T00:00:00+00:00",
                    ),
                ),
            ]

            for u in demo_users:
                self._conn.execute(
                    """
                    INSERT OR IGNORE INTO users (
                        user_id, name, role, ble_mac, badge_color, active_status, permissions_json, created_at
                    )
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        u.user_id,
                        u.name,
                        u.role,
                        u.ble_mac,
                        u.badge_color,
                        u.active_status,
                        u.permissions.model_dump_json(),
                        now,
                    ),
                )
                self._conn.execute(
                    """
                    INSERT OR IGNORE INTO occupancy (user_id, user_name, building_id, floor_number, lab_id, inside_campus, updated_at)
                    VALUES (?, ?, NULL, 0, NULL, ?, ?)
                    """,
                    (u.user_id, u.name, 1 if u.user_id in ("USR-A", "USR-B", "USR-C") else 0, now),
                )
            self._conn.commit()

    def list_users(self) -> list[dict[str, Any]]:
        with self._lock:
            rows = self._conn.execute("SELECT * FROM users ORDER BY user_id ASC").fetchall()
        return [self._row_to_user(r) for r in rows]

    def get_user(self, user_id: str) -> dict[str, Any] | None:
        with self._lock:
            row = self._conn.execute("SELECT * FROM users WHERE user_id = ?", (user_id,)).fetchone()
        return self._row_to_user(row) if row else None

    @staticmethod
    def _row_to_user(row: sqlite3.Row) -> dict[str, Any]:
        return {
            "user_id": row["user_id"],
            "name": row["name"],
            "role": row["role"],
            "ble_mac": row["ble_mac"],
            "badge_color": row["badge_color"],
            "active_status": row["active_status"],
            "permissions": json.loads(row["permissions_json"]),
            "created_at": row["created_at"],
        }

    def update_user_permissions(self, user_id: str, patch: dict[str, Any]) -> dict[str, Any] | None:
        with self._lock:
            user = self.get_user(user_id)
            if not user:
                return None
            perms = dict(user["permissions"])
            for k in (
                "authorized_buildings",
                "authorized_floors",
                "authorized_labs",
                "valid_from",
                "valid_until",
                "schedule_start_hour",
                "schedule_end_hour",
            ):
                if k in patch and patch[k] is not None:
                    perms[k] = patch[k]
            if patch.get("clear_schedule"):
                perms["schedule_start_hour"] = None
                perms["schedule_end_hour"] = None
            active_status = patch.get("active_status") or user["active_status"]
            if active_status not in ("ACTIVE", "SUSPENDED"):
                raise ValueError(f"Invalid active_status: {active_status}")
            self._conn.execute(
                "UPDATE users SET permissions_json = ?, active_status = ? WHERE user_id = ?",
                (json.dumps(perms), active_status, user_id),
            )
            self._conn.commit()
            return self.get_user(user_id)

    def list_doors(self) -> list[dict[str, Any]]:
        with self._lock:
            rows = self._conn.execute("SELECT * FROM doors ORDER BY building_id, floor_number, door_id").fetchall()
        return [dict(r) for r in rows]

    def get_door(self, door_id: str) -> dict[str, Any] | None:
        with self._lock:
            row = self._conn.execute("SELECT * FROM doors WHERE door_id = ?", (door_id,)).fetchone()
        return dict(row) if row else None

    def set_door_status(self, door_id: str, status: str, actor_id: str | None = None) -> dict[str, Any] | None:
        now = utc_now_iso()
        with self._lock:
            cur = self._conn.execute(
                "UPDATE doors SET current_status = ?, last_updated_at = ?, last_actor_id = ? WHERE door_id = ?",
                (status, now, actor_id, door_id),
            )
            self._conn.commit()
            if cur.rowcount == 0:
                return None
            return self.get_door(door_id)

    def get_building_name(self, building_id: str) -> str:
        with self._lock:
            row = self._conn.execute(
                "SELECT building_name FROM buildings WHERE building_id = ?", (building_id,)
            ).fetchone()
        return row["building_name"] if row else building_id

    def get_lab(self, lab_id: str) -> dict[str, Any] | None:
        with self._lock:
            row = self._conn.execute("SELECT * FROM labs WHERE lab_id = ?", (lab_id,)).fetchone()
        return dict(row) if row else None

    def log_access_attempt(self, entry: dict[str, Any]) -> dict[str, Any]:
        attempt_id = entry.get("attempt_id") or f"ATT-{uuid.uuid4().hex[:8].upper()}"
        with self._lock:
            self._conn.execute(
                """
                INSERT INTO access_attempts (
                    attempt_id, user_id, user_name, building_id, floor_number, lab_id, door_id,
                    timestamp, hardware_mode, is_simulated, face_result, ble_result,
                    proximity_result, authorization_result, final_decision, denial_reason, trajectory_json
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    attempt_id,
                    entry["user_id"],
                    entry["user_name"],
                    entry["building_id"],
                    entry["floor_number"],
                    entry.get("lab_id"),
                    entry["door_id"],
                    entry["timestamp"],
                    entry["hardware_mode"],
                    1 if entry.get("is_simulated", True) else 0,
                    entry["face_result"],
                    entry["ble_result"],
                    entry["proximity_result"],
                    entry["authorization_result"],
                    entry["final_decision"],
                    entry.get("denial_reason"),
                    json.dumps(entry.get("trajectory")) if entry.get("trajectory") else None,
                ),
            )
            self._conn.commit()
        return {**entry, "attempt_id": attempt_id}

    @staticmethod
    def _row_to_attempt(row: sqlite3.Row) -> dict[str, Any]:
        d = dict(row)
        raw_traj = d.pop("trajectory_json", None)
        d["trajectory"] = json.loads(raw_traj) if raw_traj else None
        return d

    def list_access_attempts(self, limit: int = 50) -> list[dict[str, Any]]:
        with self._lock:
            rows = self._conn.execute(
                "SELECT * FROM access_attempts ORDER BY timestamp DESC, rowid DESC LIMIT ?",
                (limit,),
            ).fetchall()
        return [self._row_to_attempt(r) for r in rows]

    def get_access_attempt(self, attempt_id: str) -> dict[str, Any] | None:
        with self._lock:
            row = self._conn.execute(
                "SELECT * FROM access_attempts WHERE attempt_id = ?", (attempt_id,)
            ).fetchone()
        return self._row_to_attempt(row) if row else None

    def set_emergency_exits_status(self, status: str, actor_id: str) -> list[dict[str, Any]]:
        now = utc_now_iso()
        with self._lock:
            self._conn.execute(
                """
                UPDATE doors
                SET current_status = ?, last_updated_at = ?, last_actor_id = ?
                WHERE is_emergency_exit = 1
                """,
                (status, now, actor_id),
            )
            self._conn.commit()
            rows = self._conn.execute(
                "SELECT * FROM doors WHERE is_emergency_exit = 1 ORDER BY building_id"
            ).fetchall()
        return [dict(r) for r in rows]

    def create_security_alert(self, alert: dict[str, Any]) -> dict[str, Any]:
        alert_id = alert.get("alert_id") or f"ALT-{uuid.uuid4().hex[:8].upper()}"
        ts = alert.get("timestamp") or utc_now_iso()
        with self._lock:
            self._conn.execute(
                """
                INSERT INTO security_alerts (
                    alert_id, event_type, severity, user_id, user_name, building_id, lab_id, door_id,
                    location, description, timestamp, acknowledged_status
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
                """,
                (
                    alert_id,
                    alert["event_type"],
                    alert["severity"],
                    alert.get("user_id"),
                    alert.get("user_name"),
                    alert.get("building_id"),
                    alert.get("lab_id"),
                    alert.get("door_id"),
                    alert["location"],
                    alert["description"],
                    ts,
                ),
            )
            self._conn.commit()
        return {**alert, "alert_id": alert_id, "timestamp": ts, "acknowledged_status": 0}

    def list_security_alerts(self, limit: int = 50) -> list[dict[str, Any]]:
        with self._lock:
            rows = self._conn.execute(
                "SELECT * FROM security_alerts ORDER BY timestamp DESC, rowid DESC LIMIT ?",
                (limit,),
            ).fetchall()
        return [dict(r) for r in rows]

    def acknowledge_alert(self, alert_id: str) -> dict[str, Any] | None:
        now = utc_now_iso()
        with self._lock:
            cur = self._conn.execute(
                "UPDATE security_alerts SET acknowledged_status = 1, acknowledged_at = ? WHERE alert_id = ?",
                (now, alert_id),
            )
            self._conn.commit()
            if cur.rowcount == 0:
                return None
            row = self._conn.execute("SELECT * FROM security_alerts WHERE alert_id = ?", (alert_id,)).fetchone()
        return dict(row) if row else None

    def acknowledge_all_alerts(self) -> int:
        now = utc_now_iso()
        with self._lock:
            cur = self._conn.execute(
                "UPDATE security_alerts SET acknowledged_status = 1, acknowledged_at = ? WHERE acknowledged_status = 0",
                (now,),
            )
            self._conn.commit()
            return cur.rowcount

    def list_buildings(self) -> list[dict[str, Any]]:
        with self._lock:
            rows = self._conn.execute("SELECT * FROM buildings ORDER BY building_id ASC").fetchall()
        return [dict(r) for r in rows]

    def list_labs(self) -> list[dict[str, Any]]:
        with self._lock:
            rows = self._conn.execute("SELECT * FROM labs ORDER BY building_id, floor_number, lab_id").fetchall()
        return [dict(r) for r in rows]

    def list_user_attempts(self, user_id: str, limit: int = 30) -> list[dict[str, Any]]:
        with self._lock:
            rows = self._conn.execute(
                "SELECT * FROM access_attempts WHERE user_id = ? ORDER BY timestamp DESC, rowid DESC LIMIT ?",
                (user_id, limit),
            ).fetchall()
        return [self._row_to_attempt(r) for r in rows]

    def update_occupancy(
        self,
        user_id: str,
        user_name: str,
        building_id: str | None,
        floor_number: int | None,
        lab_id: str | None,
        inside_campus: bool = True,
    ) -> dict[str, Any]:
        now = utc_now_iso()
        with self._lock:
            self._conn.execute(
                """
                INSERT OR REPLACE INTO occupancy (user_id, user_name, building_id, floor_number, lab_id, inside_campus, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (user_id, user_name, building_id, floor_number, lab_id, 1 if inside_campus else 0, now),
            )
            self._conn.commit()
        return {
            "user_id": user_id,
            "user_name": user_name,
            "building_id": building_id,
            "floor_number": floor_number,
            "lab_id": lab_id,
            "inside_campus": inside_campus,
            "updated_at": now,
        }

    def get_dashboard_stats(self) -> dict[str, Any]:
        with self._lock:
            total_users = self._conn.execute("SELECT COUNT(*) FROM users").fetchone()[0]
            inside_campus = self._conn.execute(
                "SELECT COUNT(*) FROM occupancy WHERE inside_campus = 1"
            ).fetchone()[0]
            granted_count = self._conn.execute(
                "SELECT COUNT(*) FROM access_attempts WHERE final_decision = 'GRANTED'"
            ).fetchone()[0]
            denied_count = self._conn.execute(
                "SELECT COUNT(*) FROM access_attempts WHERE final_decision = 'DENIED'"
            ).fetchone()[0]
            active_alerts = self._conn.execute(
                "SELECT COUNT(*) FROM security_alerts WHERE acknowledged_status = 0"
            ).fetchone()[0]
            occ_rows = self._conn.execute("SELECT * FROM occupancy WHERE inside_campus = 1").fetchall()

        building_occ: dict[str, int] = {b["building_id"]: 0 for b in self.blueprint["buildings"]}
        lab_occ: dict[str, int] = {lab["lab_id"]: 0 for lab in self.blueprint["labs"]}
        for r in occ_rows:
            if r["building_id"] and r["building_id"] in building_occ:
                building_occ[r["building_id"]] += 1
            if r["lab_id"] and r["lab_id"] in lab_occ:
                lab_occ[r["lab_id"]] += 1

        return {
            "total_users": total_users,
            "users_inside_campus": inside_campus,
            "successful_attempts": granted_count,
            "denied_attempts": denied_count,
            "active_alerts": active_alerts,
            "building_occupancy": building_occ,
            "lab_occupancy": lab_occ,
            "occupants": [dict(r) for r in occ_rows],
        }
