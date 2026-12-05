"""Configuration constants for the 3D Smart Campus Access-Control Backend."""

from __future__ import annotations

import os
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
PROJECT_ROOT = BACKEND_DIR.parent
SHARED_BLUEPRINT_PATH = PROJECT_ROOT / "shared" / "campus_blueprint.json"
DATA_DIR = BACKEND_DIR / "data"
DB_PATH = Path(os.getenv("CAMPUS_DB_PATH", str(DATA_DIR / "campus_security.db")))

# Align defaults with sibling Arduino UNO Q prototype (IIIB_Finals) & BLE simulation (IIITB_BLsimulation)
DEFAULT_UNLOCK_DURATION_SEC = int(os.getenv("GATE_UNLOCK_DURATION_SEC", "6"))
DEFAULT_SIMILARITY_THRESHOLD = float(os.getenv("GATE_SIMILARITY_THRESHOLD", "0.38"))
BLE_IMMEDIATE_RSSI_DBM = -48.0
BLE_APPROACH_RSSI_DBM = -65.0
BLE_DETECTION_RSSI_DBM = -82.0

UNO_Q_BRIDGE_URL = os.getenv("UNO_Q_BRIDGE_URL", "http://127.0.0.1:7000")
CORS_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:4173",
    "http://127.0.0.1:4173",
]
