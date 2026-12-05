# 3D Smart Campus Access-Control Simulation

Interactive 3D digital twin for a Face-Recognition and BLE Proximity security access-control system, architecturally aligned with the Arduino UNO Q prototype (`IIIB_Finals`) and BLE RSSI path-loss simulation (`IIITB_BLsimulation`).

## Implemented Architecture & Features

### Backend (`backend/`)
- **FastAPI + SQLite + WebSocket Server**: Single-source-of-truth access-control engine (`app/auth_engine.py`, `app/db.py`, `app/hardware_adapter.py`, `app/main.py`) consuming `shared/campus_blueprint.json`.
- **5 Buildings, 11 Floors, 33 Labs, 45 Doors**: Electronics & Communication (`ELEC`), Computer Science (`CS`), Mechanical Engineering (`MECH`), Research & Development Centre (`RND` — 3 floors including restricted Floor 2 airlock), and Administration (`ADMIN`).
- **Hierarchical Authorization**: Account active/suspended state, validity window, optional daily schedule, building/floor/laboratory clearance, and independent emergency exit policy.
- **Mock Hardware Mode (`SIMULATED`) & UNO Q Bridge (`UNO_Q_BRIDGE`)**: Simulated readings are explicitly tagged `SIMULATED` and cleanly separated from live Arduino UNO Q endpoints.
- **Advanced Security APIs**: Anti-tailgating detection, door tampering (`Critical` alerts), floor-specific gate enforcement, virtual CCTV camera feed metadata, emergency fire-alarm evacuation toggle, and full trajectory logging for 3D event replay.

### Frontend (`frontend/`)
- **3D Smart Campus (`@react-three/fiber` + `@react-three/drei` + Three.js)**: Campus quad, walkways, streetlamps, trees, multi-floor architectural glass buildings, themed lab equipment, 18-step staircases, smart elevators, and sliding access-controlled glass doors with wall readers.
- **Controllable 3rd-Person Character**: `W/A/S/D` movement, `Mouse Drag` orbit, `Scroll` zoom, `Shift` run, `Space` jump, `E` door/elevator interact, `M` full campus map, `Esc` menu, with sub-stepped collision preventing wall or locked-door clipping.
- **Animated 5-Check Door Scanner & Hardware Test Panel**: Real-time staggered checks (`FACE RECOGNITION`, `AUTHORIZED PHONE`, `BLE PROXIMITY`, `BUILDING AUTHORIZATION`, `LAB AUTHORIZATION`), optional Web Audio cues, and interactive `SIMULATED` hardware controls.
- **Real-Time WebSocket Administrator Mode**: Live KPI metrics, severity-coded security alerts (`Low`/`Medium`/`High`/`Critical`), building/lab occupancy, manual door lock/unlock/tamper controls, access history with 3D Event Replay Theatre, user permission matrix, live Virtual CCTV camera perspectives, and Emergency Fire-Alarm Mode.
- **Campus Minimap & Full Map Inspector**: Green/red clearance indicators per user, building, and floor.

## Quick Start

### 1. Install Dependencies (first time)
```powershell
cd backend
pip install -r requirements.txt

cd ..\frontend
npm install
```

### 2. Start the Backend (Port 8000)
```powershell
cd backend
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

### 3. Start the Frontend (Port 5173)
```powershell
cd frontend
npm run dev -- --host 127.0.0.1 --port 5173
```

Open `http://127.0.0.1:5173` in your browser.

## Verification & Acceptance Tests
```powershell
# Backend tests (includes Acceptance Criteria Tests 1-10 + Chunk 1-3 suites)
cd backend
python -m pytest -v

# Frontend tests & production build
cd frontend
npm run test
npm run build
```
