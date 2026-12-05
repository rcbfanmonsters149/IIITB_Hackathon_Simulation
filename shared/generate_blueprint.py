"""Deterministic generator for shared/campus_blueprint.json.

Produces a single source of truth for all 5 campus buildings, multi-floor slabs,
corridors, labs, doors, stairs, elevators, exterior walls, and demo users so
backend authorization and frontend 3D rendering/collision stay 100% aligned.
"""

from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any

FLOOR_HEIGHT = 4.5
WALL_THICKNESS = 0.35
WALL_HEIGHT = 4.35
DOOR_WIDTH = 2.4
DOOR_HEIGHT = 2.8
CORRIDOR_HALF_W = 2.8
CROSS_HALF_D = 2.4

STAIR_MIN_X = 3.8
STAIR_MAX_X = 9.6
STAIR_MIN_Z = 5.7
STAIR_MAX_Z = 8.8

ELEV_MIN_X = 3.1
ELEV_MAX_X = 5.7
ELEV_MIN_Z = 2.7
ELEV_MAX_Z = 5.4


def local_to_world_point(
    lx: float,
    ly: float,
    lz: float,
    origin: tuple[float, float, float],
    rot_y: float,
) -> dict[str, float]:
    cos_t = math.cos(rot_y)
    sin_t = math.sin(rot_y)
    wx = origin[0] + lx * cos_t + lz * sin_t
    wy = origin[1] + ly
    wz = origin[2] - lx * sin_t + lz * cos_t
    return {"x": round(wx, 4), "y": round(wy, 4), "z": round(wz, 4)}


def local_box_to_world(
    min_x: float,
    max_x: float,
    min_y: float,
    max_y: float,
    min_z: float,
    max_z: float,
    origin: tuple[float, float, float],
    rot_y: float,
) -> dict[str, float]:
    corners = [
        local_to_world_point(x, min_y, z, origin, rot_y)
        for x in (min_x, max_x)
        for z in (min_z, max_z)
    ]
    xs = [c["x"] for c in corners]
    zs = [c["z"] for c in corners]
    return {
        "minX": round(min(xs), 4),
        "maxX": round(max(xs), 4),
        "minY": round(origin[1] + min_y, 4),
        "maxY": round(origin[1] + max_y, 4),
        "minZ": round(min(zs), 4),
        "maxZ": round(max(zs), 4),
    }


def make_wall(
    wall_id: str,
    min_x: float,
    max_x: float,
    min_z: float,
    max_z: float,
    y_base: float,
    height: float = WALL_HEIGHT,
    kind: str = "interior",
    y_offset: float = 0.0,
) -> dict[str, Any]:
    return {
        "id": wall_id,
        "minX": round(min_x, 4),
        "maxX": round(max_x, 4),
        "minY": round(y_base + y_offset, 4),
        "maxY": round(y_base + y_offset + height, 4),
        "minZ": round(min_z, 4),
        "maxZ": round(max_z, 4),
        "kind": kind,
    }


def build_floor_geometry(
    building_id: str,
    floor_num: int,
    floors_count: int,
    half_w: float,
    half_d: float,
    labs_spec: list[dict[str, Any]],
    floor_gate_spec: dict[str, Any] | None,
) -> dict[str, Any]:
    y_base = floor_num * FLOOR_HEIGHT
    t = WALL_THICKNESS
    ht = t / 2.0
    walls: list[dict[str, Any]] = []
    doors: list[dict[str, Any]] = []
    slabs: list[dict[str, Any]] = []
    stairs: list[dict[str, Any]] = []

    # 1. Floor slabs
    if floor_num == 0:
        slabs.append(
            {
                "id": f"{building_id}-F0-SLAB",
                "minX": -half_w,
                "maxX": half_w,
                "minZ": -half_d,
                "maxZ": half_d,
                "y": 0.0,
                "thickness": 0.2,
            }
        )
    else:
        # Upper floor slab split cleanly around stair void [STAIR_MIN_X..STAIR_MAX_X, STAIR_MIN_Z..STAIR_MAX_Z]
        slabs.extend(
            [
                {
                    "id": f"{building_id}-F{floor_num}-SLAB-WEST",
                    "minX": -half_w,
                    "maxX": STAIR_MIN_X,
                    "minZ": -half_d,
                    "maxZ": half_d,
                    "y": y_base,
                    "thickness": 0.25,
                },
                {
                    "id": f"{building_id}-F{floor_num}-SLAB-NORTH",
                    "minX": STAIR_MIN_X,
                    "maxX": half_w,
                    "minZ": -half_d,
                    "maxZ": STAIR_MIN_Z,
                    "y": y_base,
                    "thickness": 0.25,
                },
                {
                    "id": f"{building_id}-F{floor_num}-SLAB-LANDING",
                    "minX": STAIR_MAX_X,
                    "maxX": half_w,
                    "minZ": STAIR_MIN_Z,
                    "maxZ": half_d,
                    "y": y_base,
                    "thickness": 0.25,
                },
                {
                    "id": f"{building_id}-F{floor_num}-SLAB-REAREDGE",
                    "minX": STAIR_MIN_X,
                    "maxX": STAIR_MAX_X,
                    "minZ": STAIR_MAX_Z,
                    "maxZ": half_d,
                    "y": y_base,
                    "thickness": 0.25,
                },
            ]
        )

    # 2. Exterior walls
    # Front wall Z = -half_d
    if floor_num == 0:
        walls.append(
            make_wall(
                f"{building_id}-F{floor_num}-EXT-FRONT-L",
                -half_w,
                -DOOR_WIDTH / 2,
                -half_d - ht,
                -half_d + ht,
                y_base,
                kind="exterior_glass",
            )
        )
        walls.append(
            make_wall(
                f"{building_id}-F{floor_num}-EXT-FRONT-R",
                DOOR_WIDTH / 2,
                half_w,
                -half_d - ht,
                -half_d + ht,
                y_base,
                kind="exterior_glass",
            )
        )
        walls.append(
            make_wall(
                f"{building_id}-F{floor_num}-EXT-FRONT-LINTEL",
                -DOOR_WIDTH / 2,
                DOOR_WIDTH / 2,
                -half_d - ht,
                -half_d + ht,
                y_base,
                height=WALL_HEIGHT - DOOR_HEIGHT,
                y_offset=DOOR_HEIGHT,
                kind="lintel",
            )
        )
        doors.append(
            {
                "door_id": f"DOOR-{building_id}-MAIN",
                "label": f"{building_id} Main Entrance",
                "door_type": "building_entrance",
                "building_id": building_id,
                "floor_number": 0,
                "lab_id": None,
                "local_pos": {"x": 0.0, "y": y_base, "z": -half_d},
                "axis": "x",
                "width": DOOR_WIDTH,
                "height": DOOR_HEIGHT,
                "is_emergency_exit": False,
                "auto_relock_sec": 6,
                "default_locked": True,
            }
        )
    else:
        walls.append(
            make_wall(
                f"{building_id}-F{floor_num}-EXT-FRONT",
                -half_w,
                half_w,
                -half_d - ht,
                -half_d + ht,
                y_base,
                kind="exterior_glass",
            )
        )

    # Rear wall Z = +half_d
    if floor_num == 0:
        walls.append(
            make_wall(
                f"{building_id}-F{floor_num}-EXT-REAR-L",
                -half_w,
                -DOOR_WIDTH / 2,
                half_d - ht,
                half_d + ht,
                y_base,
                kind="exterior",
            )
        )
        walls.append(
            make_wall(
                f"{building_id}-F{floor_num}-EXT-REAR-R",
                DOOR_WIDTH / 2,
                half_w,
                half_d - ht,
                half_d + ht,
                y_base,
                kind="exterior",
            )
        )
        walls.append(
            make_wall(
                f"{building_id}-F{floor_num}-EXT-REAR-LINTEL",
                -DOOR_WIDTH / 2,
                DOOR_WIDTH / 2,
                half_d - ht,
                half_d + ht,
                y_base,
                height=WALL_HEIGHT - DOOR_HEIGHT,
                y_offset=DOOR_HEIGHT,
                kind="lintel",
            )
        )
        doors.append(
            {
                "door_id": f"DOOR-{building_id}-EXIT",
                "label": f"{building_id} Emergency Exit",
                "door_type": "emergency_exit",
                "building_id": building_id,
                "floor_number": 0,
                "lab_id": None,
                "local_pos": {"x": 0.0, "y": y_base, "z": half_d},
                "axis": "x",
                "width": DOOR_WIDTH,
                "height": DOOR_HEIGHT,
                "is_emergency_exit": True,
                "auto_relock_sec": 6,
                "default_locked": True,
            }
        )
    else:
        walls.append(
            make_wall(
                f"{building_id}-F{floor_num}-EXT-REAR",
                -half_w,
                half_w,
                half_d - ht,
                half_d + ht,
                y_base,
                kind="exterior",
            )
        )

    # Side exterior walls
    walls.append(
        make_wall(
            f"{building_id}-F{floor_num}-EXT-WEST",
            -half_w - ht,
            -half_w + ht,
            -half_d,
            half_d,
            y_base,
            kind="exterior_window",
        )
    )
    walls.append(
        make_wall(
            f"{building_id}-F{floor_num}-EXT-EAST",
            half_w - ht,
            half_w + ht,
            -half_d,
            half_d,
            y_base,
            kind="exterior_window",
        )
    )

    # 3. Interior corridor & lab walls + lab doors
    x_left_door = (-half_w - CORRIDOR_HALF_W) / 2.0
    x_right_door = (CORRIDOR_HALF_W + half_w) / 2.0

    slot_map = {lab["slot"]: lab for lab in labs_spec}

    # Spine corridor left wall X = -CORRIDOR_HALF_W (solid front & rear segments)
    walls.append(
        make_wall(
            f"{building_id}-F{floor_num}-SPINE-W-FRONT",
            -CORRIDOR_HALF_W - ht,
            -CORRIDOR_HALF_W + ht,
            -half_d + ht,
            -CROSS_HALF_D,
            y_base,
        )
    )
    walls.append(
        make_wall(
            f"{building_id}-F{floor_num}-SPINE-W-REAR",
            -CORRIDOR_HALF_W - ht,
            -CORRIDOR_HALF_W + ht,
            CROSS_HALF_D,
            half_d - ht,
            y_base,
        )
    )

    # Spine corridor right wall X = +CORRIDOR_HALF_W
    # Front segment separates Front-Right lab from vestibule
    walls.append(
        make_wall(
            f"{building_id}-F{floor_num}-SPINE-E-FRONT",
            CORRIDOR_HALF_W - ht,
            CORRIDOR_HALF_W + ht,
            -half_d + ht,
            -CROSS_HALF_D,
            y_base,
        )
    )
    # Rear segment along Elevator shaft side (Z: +2.4 .. +5.6), leaving Z: +5.6 .. +8.8 OPEN for stair entry!
    walls.append(
        make_wall(
            f"{building_id}-F{floor_num}-SPINE-E-ELEV",
            CORRIDOR_HALF_W - ht,
            CORRIDOR_HALF_W + ht,
            CROSS_HALF_D,
            5.6,
            y_base,
        )
    )

    # Cross-corridor North wall (Z = -CROSS_HALF_D) with Front-Left & Front-Right doors
    fl_lab = slot_map["front_left"]
    walls.extend(
        [
            make_wall(
                f"{building_id}-F{floor_num}-NORTH-FL-1",
                -half_w + ht,
                x_left_door - DOOR_WIDTH / 2,
                -CROSS_HALF_D - ht,
                -CROSS_HALF_D + ht,
                y_base,
            ),
            make_wall(
                f"{building_id}-F{floor_num}-NORTH-FL-2",
                x_left_door + DOOR_WIDTH / 2,
                -CORRIDOR_HALF_W,
                -CROSS_HALF_D - ht,
                -CROSS_HALF_D + ht,
                y_base,
            ),
            make_wall(
                f"{building_id}-F{floor_num}-NORTH-FL-LINTEL",
                x_left_door - DOOR_WIDTH / 2,
                x_left_door + DOOR_WIDTH / 2,
                -CROSS_HALF_D - ht,
                -CROSS_HALF_D + ht,
                y_base,
                height=WALL_HEIGHT - DOOR_HEIGHT,
                y_offset=DOOR_HEIGHT,
                kind="lintel",
            ),
        ]
    )
    doors.append(
        {
            "door_id": fl_lab["door_id"],
            "label": fl_lab["laboratory_name"],
            "door_type": "lab_door",
            "building_id": building_id,
            "floor_number": floor_num,
            "lab_id": fl_lab["lab_id"],
            "local_pos": {"x": round(x_left_door, 4), "y": y_base, "z": -CROSS_HALF_D},
            "axis": "x",
            "width": DOOR_WIDTH,
            "height": DOOR_HEIGHT,
            "is_emergency_exit": False,
            "auto_relock_sec": 6,
            "default_locked": True,
        }
    )

    fr_lab = slot_map["front_right"]
    walls.extend(
        [
            make_wall(
                f"{building_id}-F{floor_num}-NORTH-FR-1",
                CORRIDOR_HALF_W,
                x_right_door - DOOR_WIDTH / 2,
                -CROSS_HALF_D - ht,
                -CROSS_HALF_D + ht,
                y_base,
            ),
            make_wall(
                f"{building_id}-F{floor_num}-NORTH-FR-2",
                x_right_door + DOOR_WIDTH / 2,
                half_w - ht,
                -CROSS_HALF_D - ht,
                -CROSS_HALF_D + ht,
                y_base,
            ),
            make_wall(
                f"{building_id}-F{floor_num}-NORTH-FR-LINTEL",
                x_right_door - DOOR_WIDTH / 2,
                x_right_door + DOOR_WIDTH / 2,
                -CROSS_HALF_D - ht,
                -CROSS_HALF_D + ht,
                y_base,
                height=WALL_HEIGHT - DOOR_HEIGHT,
                y_offset=DOOR_HEIGHT,
                kind="lintel",
            ),
        ]
    )
    doors.append(
        {
            "door_id": fr_lab["door_id"],
            "label": fr_lab["laboratory_name"],
            "door_type": "lab_door",
            "building_id": building_id,
            "floor_number": floor_num,
            "lab_id": fr_lab["lab_id"],
            "local_pos": {"x": round(x_right_door, 4), "y": y_base, "z": -CROSS_HALF_D},
            "axis": "x",
            "width": DOOR_WIDTH,
            "height": DOOR_HEIGHT,
            "is_emergency_exit": False,
            "auto_relock_sec": 6,
            "default_locked": True,
        }
    )

    # Cross-corridor South wall (Z = +CROSS_HALF_D)
    # Left side: Rear-Left Lab
    rl_lab = slot_map["rear_left"]
    walls.extend(
        [
            make_wall(
                f"{building_id}-F{floor_num}-SOUTH-RL-1",
                -half_w + ht,
                x_left_door - DOOR_WIDTH / 2,
                CROSS_HALF_D - ht,
                CROSS_HALF_D + ht,
                y_base,
            ),
            make_wall(
                f"{building_id}-F{floor_num}-SOUTH-RL-2",
                x_left_door + DOOR_WIDTH / 2,
                -CORRIDOR_HALF_W,
                CROSS_HALF_D - ht,
                CROSS_HALF_D + ht,
                y_base,
            ),
            make_wall(
                f"{building_id}-F{floor_num}-SOUTH-RL-LINTEL",
                x_left_door - DOOR_WIDTH / 2,
                x_left_door + DOOR_WIDTH / 2,
                CROSS_HALF_D - ht,
                CROSS_HALF_D + ht,
                y_base,
                height=WALL_HEIGHT - DOOR_HEIGHT,
                y_offset=DOOR_HEIGHT,
                kind="lintel",
            ),
        ]
    )
    doors.append(
        {
            "door_id": rl_lab["door_id"],
            "label": rl_lab["laboratory_name"],
            "door_type": "lab_door",
            "building_id": building_id,
            "floor_number": floor_num,
            "lab_id": rl_lab["lab_id"],
            "local_pos": {"x": round(x_left_door, 4), "y": y_base, "z": CROSS_HALF_D},
            "axis": "x",
            "width": DOOR_WIDTH,
            "height": DOOR_HEIGHT,
            "is_emergency_exit": False,
            "auto_relock_sec": 6,
            "default_locked": True,
        }
    )

    # Right side of Z = +CROSS_HALF_D: Elevator opening [3.1..5.7] + Upper Stair Return Gallery
    # Elevator back & right walls
    walls.append(
        make_wall(
            f"{building_id}-F{floor_num}-ELEV-BACK",
            ELEV_MIN_X - ht,
            ELEV_MAX_X + ht,
            ELEV_MAX_Z,
            ELEV_MAX_Z + t,
            y_base,
        )
    )
    walls.append(
        make_wall(
            f"{building_id}-F{floor_num}-ELEV-RIGHT",
            ELEV_MAX_X,
            ELEV_MAX_X + t,
            CROSS_HALF_D,
            ELEV_MAX_Z + t,
            y_base,
        )
    )
    # Upper return gallery divider (Z = +5.55, X: +5.9 .. STAIR_MAX_X)
    if floor_num > 0:
        # Safety railing on upper floor along stairwell opening Z = 5.55
        walls.append(
            make_wall(
                f"{building_id}-F{floor_num}-STAIR-RAIL",
                ELEV_MAX_X + t,
                STAIR_MAX_X,
                5.45,
                5.70,
                y_base,
                height=1.1,
                kind="railing",
            )
        )

    # Cross-corridor wall east of elevator (X: 6.0 .. half_w)
    if floor_num == 0:
        # Ground floor: closed wall under upper return gallery
        walls.append(
            make_wall(
                f"{building_id}-F0-SOUTH-STAIRBASE",
                ELEV_MAX_X + t,
                half_w - ht,
                CROSS_HALF_D - ht,
                CROSS_HALF_D + ht,
                y_base,
            )
        )
    else:
        # Upper floor: open landing doorway X in [6.3 .. 8.7] (2.4m wide) + optional floor gate door!
        gate_x = 7.5
        walls.append(
            make_wall(
                f"{building_id}-F{floor_num}-SOUTH-STAIR-L",
                ELEV_MAX_X + t,
                gate_x - DOOR_WIDTH / 2,
                CROSS_HALF_D - ht,
                CROSS_HALF_D + ht,
                y_base,
            )
        )
        walls.append(
            make_wall(
                f"{building_id}-F{floor_num}-SOUTH-STAIR-R",
                gate_x + DOOR_WIDTH / 2,
                half_w - ht,
                CROSS_HALF_D - ht,
                CROSS_HALF_D + ht,
                y_base,
            )
        )
        walls.append(
            make_wall(
                f"{building_id}-F{floor_num}-SOUTH-STAIR-LINTEL",
                gate_x - DOOR_WIDTH / 2,
                gate_x + DOOR_WIDTH / 2,
                CROSS_HALF_D - ht,
                CROSS_HALF_D + ht,
                y_base,
                height=WALL_HEIGHT - DOOR_HEIGHT,
                y_offset=DOOR_HEIGHT,
                kind="lintel",
            )
        )
        if floor_gate_spec is not None:
            doors.append(
                {
                    "door_id": floor_gate_spec["door_id"],
                    "label": floor_gate_spec["label"],
                    "door_type": "floor_gate",
                    "building_id": building_id,
                    "floor_number": floor_num,
                    "lab_id": None,
                    "local_pos": {"x": gate_x, "y": y_base, "z": CROSS_HALF_D},
                    "axis": "x",
                    "width": DOOR_WIDTH,
                    "height": DOOR_HEIGHT,
                    "is_emergency_exit": False,
                    "auto_relock_sec": 6,
                    "default_locked": True,
                }
            )

    # Safety railing on TOP floor at X = STAIR_MIN_X so player cannot fall from top floor into lower stair void
    if floor_num == floors_count - 1 and floors_count > 1:
        walls.append(
            make_wall(
                f"{building_id}-F{floor_num}-TOP-VOID-RAIL",
                STAIR_MIN_X - 0.15,
                STAIR_MIN_X + 0.1,
                STAIR_MIN_Z,
                STAIR_MAX_Z,
                y_base,
                height=1.15,
                kind="railing",
            )
        )

    # Stair flight connecting floor_num -> floor_num + 1
    if floor_num < floors_count - 1:
        stairs.append(
            {
                "id": f"{building_id}-STAIR-{floor_num}-{floor_num + 1}",
                "from_floor": floor_num,
                "to_floor": floor_num + 1,
                "minX": STAIR_MIN_X,
                "maxX": STAIR_MAX_X,
                "minZ": STAIR_MIN_Z,
                "maxZ": STAIR_MAX_Z,
                "start_y": y_base,
                "end_y": (floor_num + 1) * FLOOR_HEIGHT,
                "steps": 18,
            }
        )

    # Structured lab metadata with local bounds
    labs_out: list[dict[str, Any]] = []
    for lab in labs_spec:
        slot = lab["slot"]
        if slot == "front_left":
            bounds = {"minX": -half_w + t, "maxX": -CORRIDOR_HALF_W - ht, "minZ": -half_d + t, "maxZ": -CROSS_HALF_D - ht}
        elif slot == "front_right":
            bounds = {"minX": CORRIDOR_HALF_W + ht, "maxX": half_w - t, "minZ": -half_d + t, "maxZ": -CROSS_HALF_D - ht}
        elif slot == "rear_left":
            bounds = {"minX": -half_w + t, "maxX": -CORRIDOR_HALF_W - ht, "minZ": CROSS_HALF_D + ht, "maxZ": half_d - t}
        else:
            raise ValueError(f"Unknown lab slot: {slot}")

        labs_out.append(
            {
                "lab_id": lab["lab_id"],
                "building_id": building_id,
                "floor_number": floor_num,
                "laboratory_name": lab["laboratory_name"],
                "short_name": lab["short_name"],
                "prop_theme": lab["prop_theme"],
                "security_level": lab["security_level"],
                "door_id": lab["door_id"],
                "bounds_local": {k: round(v, 4) for k, v in bounds.items()},
            }
        )

    return {
        "floor_id": f"{building_id}-F{floor_num}",
        "floor_number": floor_num,
        "label": "Ground Floor" if floor_num == 0 else f"Floor {floor_num}",
        "elevation_y": y_base,
        "restricted_gate_door_id": floor_gate_spec["door_id"] if floor_gate_spec else None,
        "slabs": slabs,
        "walls": walls,
        "stairs": stairs,
        "labs": labs_out,
        "doors": doors,
    }


def generate_blueprint() -> dict[str, Any]:
    building_specs = [
        {
            "building_id": "ELEC",
            "building_name": "Electronics and Communication Building",
            "short_code": "ECE",
            "accent_color": "#0ea5e9",
            "facade_tint": "#1e293b",
            "position": {"x": -38.0, "y": 0.0, "z": 0.0},
            "rotation_y": -math.pi / 2.0,  # Faces +X toward Quad
            "width": 28.0,
            "depth": 18.0,
            "floors": [
                {
                    "floor_number": 0,
                    "gate": None,
                    "labs": [
                        {
                            "slot": "front_left",
                            "lab_id": "LAB-ELEC-EMBEDDED",
                            "door_id": "DOOR-ELEC-EMB",
                            "laboratory_name": "Embedded Systems Lab",
                            "short_name": "Embedded Lab",
                            "prop_theme": "embedded",
                            "security_level": "Standard Restricted",
                        },
                        {
                            "slot": "front_right",
                            "lab_id": "LAB-ELEC-DSP",
                            "door_id": "DOOR-ELEC-DSP",
                            "laboratory_name": "Signal Processing Lab",
                            "short_name": "DSP Lab",
                            "prop_theme": "dsp",
                            "security_level": "Standard Restricted",
                        },
                        {
                            "slot": "rear_left",
                            "lab_id": "LAB-ELEC-IOT",
                            "door_id": "DOOR-ELEC-IOT",
                            "laboratory_name": "IoT & Hardware Showcase",
                            "short_name": "IoT Showcase",
                            "prop_theme": "iot",
                            "security_level": "Open Academic",
                        },
                    ],
                },
                {
                    "floor_number": 1,
                    "gate": None,
                    "labs": [
                        {
                            "slot": "front_left",
                            "lab_id": "LAB-ELEC-VLSI",
                            "door_id": "DOOR-ELEC-VLSI",
                            "laboratory_name": "VLSI Design Lab",
                            "short_name": "VLSI Lab",
                            "prop_theme": "vlsi",
                            "security_level": "High Security",
                        },
                        {
                            "slot": "front_right",
                            "lab_id": "LAB-ELEC-RF",
                            "door_id": "DOOR-ELEC-RF",
                            "laboratory_name": "RF & Antenna Lab",
                            "short_name": "RF Lab",
                            "prop_theme": "rf",
                            "security_level": "High Security",
                        },
                        {
                            "slot": "rear_left",
                            "lab_id": "LAB-ELEC-POWER",
                            "door_id": "DOOR-ELEC-POWER",
                            "laboratory_name": "Power Electronics Lab",
                            "short_name": "Power Lab",
                            "prop_theme": "embedded",
                            "security_level": "Standard Restricted",
                        },
                    ],
                },
            ],
        },
        {
            "building_id": "CS",
            "building_name": "Computer Science Building",
            "short_code": "CSE",
            "accent_color": "#6366f1",
            "facade_tint": "#172554",
            "position": {"x": 38.0, "y": 0.0, "z": 0.0},
            "rotation_y": math.pi / 2.0,  # Faces -X toward Quad
            "width": 28.0,
            "depth": 18.0,
            "floors": [
                {
                    "floor_number": 0,
                    "gate": None,
                    "labs": [
                        {
                            "slot": "front_left",
                            "lab_id": "LAB-CS-AI",
                            "door_id": "DOOR-CS-AI",
                            "laboratory_name": "AI Research Lab",
                            "short_name": "AI Research Lab",
                            "prop_theme": "ai",
                            "security_level": "High Security",
                        },
                        {
                            "slot": "front_right",
                            "lab_id": "LAB-CS-CYBER",
                            "door_id": "DOOR-CS-CYBER",
                            "laboratory_name": "Cybersecurity Lab",
                            "short_name": "Cyber Lab",
                            "prop_theme": "cyber",
                            "security_level": "High Security",
                        },
                        {
                            "slot": "rear_left",
                            "lab_id": "LAB-CS-ATRIUM",
                            "door_id": "DOOR-CS-ATRIUM",
                            "laboratory_name": "CS Innovation Atrium",
                            "short_name": "CS Atrium",
                            "prop_theme": "vision",
                            "security_level": "Open Academic",
                        },
                    ],
                },
                {
                    "floor_number": 1,
                    "gate": None,
                    "labs": [
                        {
                            "slot": "front_left",
                            "lab_id": "LAB-CS-DIST",
                            "door_id": "DOOR-CS-DIST",
                            "laboratory_name": "Distributed Systems Lab",
                            "short_name": "Systems Lab",
                            "prop_theme": "distributed",
                            "security_level": "Standard Restricted",
                        },
                        {
                            "slot": "front_right",
                            "lab_id": "LAB-CS-CV",
                            "door_id": "DOOR-CS-CV",
                            "laboratory_name": "Computer Vision & Edge Lab",
                            "short_name": "Vision Lab",
                            "prop_theme": "vision",
                            "security_level": "Standard Restricted",
                        },
                        {
                            "slot": "rear_left",
                            "lab_id": "LAB-CS-HPC",
                            "door_id": "DOOR-CS-HPC",
                            "laboratory_name": "Cloud & HPC Cluster Room",
                            "short_name": "HPC Cluster",
                            "prop_theme": "ai",
                            "security_level": "High Security",
                        },
                    ],
                },
            ],
        },
        {
            "building_id": "MECH",
            "building_name": "Mechanical Engineering Building",
            "short_code": "MECH",
            "accent_color": "#f59e0b",
            "facade_tint": "#292524",
            "position": {"x": -28.0, "y": 0.0, "z": -38.0},
            "rotation_y": math.pi,  # Faces +Z toward Quad
            "width": 24.0,
            "depth": 18.0,
            "floors": [
                {
                    "floor_number": 0,
                    "gate": None,
                    "labs": [
                        {
                            "slot": "front_left",
                            "lab_id": "LAB-MECH-ROBOTICS",
                            "door_id": "DOOR-MECH-ROB",
                            "laboratory_name": "Robotics & Mechatronics Lab",
                            "short_name": "Robotics Lab",
                            "prop_theme": "robotics",
                            "security_level": "Department Restricted",
                        },
                        {
                            "slot": "front_right",
                            "lab_id": "LAB-MECH-THERMO",
                            "door_id": "DOOR-MECH-THERM",
                            "laboratory_name": "Thermofluids & Propulsion Lab",
                            "short_name": "Thermo Lab",
                            "prop_theme": "thermo",
                            "security_level": "Department Restricted",
                        },
                        {
                            "slot": "rear_left",
                            "lab_id": "LAB-MECH-MAT",
                            "door_id": "DOOR-MECH-MAT",
                            "laboratory_name": "Materials Testing Bay",
                            "short_name": "Materials Bay",
                            "prop_theme": "cad",
                            "security_level": "Department Restricted",
                        },
                    ],
                },
                {
                    "floor_number": 1,
                    "gate": None,
                    "labs": [
                        {
                            "slot": "front_left",
                            "lab_id": "LAB-MECH-CAD",
                            "door_id": "DOOR-MECH-CAD",
                            "laboratory_name": "CAD/CAM Fabrication Studio",
                            "short_name": "CAD/CAM Studio",
                            "prop_theme": "cad",
                            "security_level": "Department Restricted",
                        },
                        {
                            "slot": "front_right",
                            "lab_id": "LAB-MECH-DRONE",
                            "door_id": "DOOR-MECH-DRONE",
                            "laboratory_name": "Autonomous Drone Testing Bay",
                            "short_name": "Drone Bay",
                            "prop_theme": "drone",
                            "security_level": "High Security",
                        },
                        {
                            "slot": "rear_left",
                            "lab_id": "LAB-MECH-3DPRINT",
                            "door_id": "DOOR-MECH-3DPRINT",
                            "laboratory_name": "Additive Manufacturing Lab",
                            "short_name": "3D Print Lab",
                            "prop_theme": "robotics",
                            "security_level": "Department Restricted",
                        },
                    ],
                },
            ],
        },
        {
            "building_id": "RND",
            "building_name": "Research and Development Centre",
            "short_code": "R&D",
            "accent_color": "#10b981",
            "facade_tint": "#0f2922",
            "position": {"x": 28.0, "y": 0.0, "z": -38.0},
            "rotation_y": math.pi,  # Faces +Z toward Quad
            "width": 24.0,
            "depth": 18.0,
            "floors": [
                {
                    "floor_number": 0,
                    "gate": None,
                    "labs": [
                        {
                            "slot": "front_left",
                            "lab_id": "LAB-RND-PROTO",
                            "door_id": "DOOR-RND-PROTO",
                            "laboratory_name": "Prototyping & Integration Lab",
                            "short_name": "Prototyping Lab",
                            "prop_theme": "proto",
                            "security_level": "Research Clearance",
                        },
                        {
                            "slot": "front_right",
                            "lab_id": "LAB-RND-BRIEF",
                            "door_id": "DOOR-RND-BRIEF",
                            "laboratory_name": "R&D Innovation Briefing Hall",
                            "short_name": "Briefing Hall",
                            "prop_theme": "briefing",
                            "security_level": "Research Clearance",
                        },
                        {
                            "slot": "rear_left",
                            "lab_id": "LAB-RND-SENSOR",
                            "door_id": "DOOR-RND-SENSOR",
                            "laboratory_name": "Sensor Calibration Bay",
                            "short_name": "Sensor Bay",
                            "prop_theme": "embedded",
                            "security_level": "Research Clearance",
                        },
                    ],
                },
                {
                    "floor_number": 1,
                    "gate": None,
                    "labs": [
                        {
                            "slot": "front_left",
                            "lab_id": "LAB-RND-BIONANO",
                            "door_id": "DOOR-RND-BIONANO",
                            "laboratory_name": "Bio-Nano Sensor Lab",
                            "short_name": "Bio-Nano Lab",
                            "prop_theme": "bionano",
                            "security_level": "High Security",
                        },
                        {
                            "slot": "front_right",
                            "lab_id": "LAB-RND-CLEAN",
                            "door_id": "DOOR-RND-CLEAN",
                            "laboratory_name": "ISO-5 Cleanroom Lab",
                            "short_name": "Cleanroom Lab",
                            "prop_theme": "cleanroom",
                            "security_level": "High Security",
                        },
                        {
                            "slot": "rear_left",
                            "lab_id": "LAB-RND-SPEC",
                            "door_id": "DOOR-RND-SPEC",
                            "laboratory_name": "Materials Spectroscopy Lab",
                            "short_name": "Spectroscopy Lab",
                            "prop_theme": "bionano",
                            "security_level": "High Security",
                        },
                    ],
                },
                {
                    "floor_number": 2,
                    "gate": {
                        "door_id": "DOOR-RND-F2-GATE",
                        "label": "R&D Floor 2 Restricted Airlock",
                    },
                    "labs": [
                        {
                            "slot": "front_left",
                            "lab_id": "LAB-RND-QUANTUM",
                            "door_id": "DOOR-RND-QUANTUM",
                            "laboratory_name": "Quantum Computing Vault",
                            "short_name": "Quantum Vault",
                            "prop_theme": "quantum",
                            "security_level": "Classified Top Tier",
                        },
                        {
                            "slot": "front_right",
                            "lab_id": "LAB-RND-CRYPTO",
                            "door_id": "DOOR-RND-CRYPTO",
                            "laboratory_name": "Secure Cryptography Core",
                            "short_name": "Crypto Core",
                            "prop_theme": "crypto",
                            "security_level": "Classified Top Tier",
                        },
                        {
                            "slot": "rear_left",
                            "lab_id": "LAB-RND-ARCHIVE",
                            "door_id": "DOOR-RND-ARCHIVE",
                            "laboratory_name": "Classified Telemetry Archive",
                            "short_name": "Telemetry Vault",
                            "prop_theme": "crypto",
                            "security_level": "Classified Top Tier",
                        },
                    ],
                },
            ],
        },
        {
            "building_id": "ADMIN",
            "building_name": "Administration Building",
            "short_code": "ADMIN",
            "accent_color": "#38bdf8",
            "facade_tint": "#1e293b",
            "position": {"x": 0.0, "y": 0.0, "z": 34.0},
            "rotation_y": 0.0,  # Faces -Z toward Quad
            "width": 24.0,
            "depth": 18.0,
            "floors": [
                {
                    "floor_number": 0,
                    "gate": None,
                    "labs": [
                        {
                            "slot": "front_left",
                            "lab_id": "LAB-ADMIN-RECEPTION",
                            "door_id": "DOOR-ADMIN-REC",
                            "laboratory_name": "Visitor Reception Hall",
                            "short_name": "Reception Hall",
                            "prop_theme": "reception",
                            "security_level": "Public Access",
                        },
                        {
                            "slot": "front_right",
                            "lab_id": "LAB-ADMIN-HELPDESK",
                            "door_id": "DOOR-ADMIN-HELP",
                            "laboratory_name": "Campus Helpdesk & ID Center",
                            "short_name": "Helpdesk",
                            "prop_theme": "helpdesk",
                            "security_level": "Public Access",
                        },
                        {
                            "slot": "rear_left",
                            "lab_id": "LAB-ADMIN-LOUNGE",
                            "door_id": "DOOR-ADMIN-LOUNGE",
                            "laboratory_name": "Campus Briefing Lounge",
                            "short_name": "Briefing Lounge",
                            "prop_theme": "briefing",
                            "security_level": "Public Access",
                        },
                    ],
                },
                {
                    "floor_number": 1,
                    "gate": {
                        "door_id": "DOOR-ADMIN-F1-GATE",
                        "label": "Admin Floor 1 Executive Gate",
                    },
                    "labs": [
                        {
                            "slot": "front_left",
                            "lab_id": "LAB-ADMIN-SOC",
                            "door_id": "DOOR-ADMIN-SOC",
                            "laboratory_name": "Security Operations Center",
                            "short_name": "Security SOC",
                            "prop_theme": "soc",
                            "security_level": "Executive Restricted",
                        },
                        {
                            "slot": "front_right",
                            "lab_id": "LAB-ADMIN-DEAN",
                            "door_id": "DOOR-ADMIN-DEAN",
                            "laboratory_name": "Dean's Office",
                            "short_name": "Dean's Office",
                            "prop_theme": "dean",
                            "security_level": "Executive Restricted",
                        },
                        {
                            "slot": "rear_left",
                            "lab_id": "LAB-ADMIN-ARCHIVE",
                            "door_id": "DOOR-ADMIN-ARCHIVE",
                            "laboratory_name": "Records & Audit Archive",
                            "short_name": "Audit Archive",
                            "prop_theme": "dean",
                            "security_level": "Executive Restricted",
                        },
                    ],
                },
            ],
        },
    ]

    buildings_out: list[dict[str, Any]] = []
    all_doors: list[dict[str, Any]] = []
    all_labs: list[dict[str, Any]] = []

    for spec in building_specs:
        bid = spec["building_id"]
        width = spec["width"]
        depth = spec["depth"]
        half_w = width / 2.0
        half_d = depth / 2.0
        origin = (spec["position"]["x"], spec["position"]["y"], spec["position"]["z"])
        rot_y = spec["rotation_y"]
        floors_count = len(spec["floors"])

        floors_out: list[dict[str, Any]] = []
        world_colliders: list[dict[str, Any]] = []
        world_stairs: list[dict[str, Any]] = []
        world_floors: list[dict[str, Any]] = []

        for floor_spec in spec["floors"]:
            fnum = floor_spec["floor_number"]
            geom = build_floor_geometry(
                building_id=bid,
                floor_num=fnum,
                floors_count=floors_count,
                half_w=half_w,
                half_d=half_d,
                labs_spec=floor_spec["labs"],
                floor_gate_spec=floor_spec["gate"],
            )

            # Transform walls, slabs, stairs, labs, and doors to world space
            for wall in geom["walls"]:
                wb = local_box_to_world(
                    wall["minX"],
                    wall["maxX"],
                    wall["minY"],
                    wall["maxY"],
                    wall["minZ"],
                    wall["maxZ"],
                    origin,
                    rot_y,
                )
                wb["id"] = wall["id"]
                wb["kind"] = wall["kind"]
                wb["building_id"] = bid
                wb["floor_number"] = fnum
                world_colliders.append(wb)

            for slab in geom["slabs"]:
                sb = local_box_to_world(
                    slab["minX"],
                    slab["maxX"],
                    slab["y"] - slab["thickness"],
                    slab["y"],
                    slab["minZ"],
                    slab["maxZ"],
                    origin,
                    rot_y,
                )
                sb["id"] = slab["id"]
                sb["topY"] = round(slab["y"], 4)
                sb["floor_number"] = fnum
                world_floors.append(sb)

            for stair in geom["stairs"]:
                p0 = local_to_world_point(stair["minX"], stair["start_y"], (stair["minZ"] + stair["maxZ"]) / 2.0, origin, rot_y)
                p1 = local_to_world_point(stair["maxX"], stair["end_y"], (stair["minZ"] + stair["maxZ"]) / 2.0, origin, rot_y)
                sb = local_box_to_world(
                    stair["minX"],
                    stair["maxX"],
                    stair["start_y"],
                    stair["end_y"],
                    stair["minZ"],
                    stair["maxZ"],
                    origin,
                    rot_y,
                )
                sb.update(
                    {
                        "id": stair["id"],
                        "building_id": bid,
                        "from_floor": stair["from_floor"],
                        "to_floor": stair["to_floor"],
                        "start_point": p0,
                        "end_point": p1,
                        "start_y": stair["start_y"],
                        "end_y": stair["end_y"],
                    }
                )
                world_stairs.append(sb)

            for lab in geom["labs"]:
                b = lab["bounds_local"]
                wb = local_box_to_world(
                    b["minX"],
                    b["maxX"],
                    fnum * FLOOR_HEIGHT,
                    (fnum + 1) * FLOOR_HEIGHT,
                    b["minZ"],
                    b["maxZ"],
                    origin,
                    rot_y,
                )
                lab["bounds_world"] = wb
                all_labs.append(lab)

            for door in geom["doors"]:
                lp = door["local_pos"]
                wp = local_to_world_point(lp["x"], lp["y"], lp["z"], origin, rot_y)
                door["world_pos"] = wp
                # World-space closed collision AABB
                hw = door["width"] / 2.0
                ht = 0.22
                if door["axis"] == "x":
                    d_min_x, d_max_x = lp["x"] - hw, lp["x"] + hw
                    d_min_z, d_max_z = lp["z"] - ht, lp["z"] + ht
                else:
                    d_min_x, d_max_x = lp["x"] - ht, lp["x"] + ht
                    d_min_z, d_max_z = lp["z"] - hw, lp["z"] + hw
                door["world_aabb"] = local_box_to_world(
                    d_min_x,
                    d_max_x,
                    lp["y"],
                    lp["y"] + door["height"],
                    d_min_z,
                    d_max_z,
                    origin,
                    rot_y,
                )
                # World orientation angle for 3D rendering
                door["world_yaw"] = round(rot_y + (0.0 if door["axis"] == "x" else math.pi / 2.0), 4)
                all_doors.append(door)

            floors_out.append(geom)

        # Elevator world location & bounds
        elev_world_box = local_box_to_world(
            ELEV_MIN_X,
            ELEV_MAX_X,
            0.0,
            floors_count * FLOOR_HEIGHT,
            ELEV_MIN_Z,
            ELEV_MAX_Z,
            origin,
            rot_y,
        )
        elev_center = local_to_world_point(
            (ELEV_MIN_X + ELEV_MAX_X) / 2.0,
            0.0,
            (ELEV_MIN_Z + ELEV_MAX_Z) / 2.0,
            origin,
            rot_y,
        )
        elev_entry = local_to_world_point(
            (ELEV_MIN_X + ELEV_MAX_X) / 2.0,
            0.0,
            CROSS_HALF_D - 0.8,
            origin,
            rot_y,
        )

        # Roof slab
        roof_y = floors_count * FLOOR_HEIGHT
        roof_slab = {
            "minX": -half_w - 0.4,
            "maxX": half_w + 0.4,
            "minZ": -half_d - 0.4,
            "maxZ": half_d + 0.4,
            "y": roof_y,
            "thickness": 0.35,
        }

        world_bounds = local_box_to_world(-half_w, half_w, 0.0, roof_y, -half_d, half_d, origin, rot_y)

        buildings_out.append(
            {
                "building_id": bid,
                "building_name": spec["building_name"],
                "short_code": spec["short_code"],
                "accent_color": spec["accent_color"],
                "facade_tint": spec["facade_tint"],
                "position": spec["position"],
                "rotation_y": round(rot_y, 6),
                "width": width,
                "depth": depth,
                "floors_count": floors_count,
                "roof_slab": roof_slab,
                "elevator": {
                    "elevator_id": f"ELEV-{bid}",
                    "building_id": bid,
                    "local_bounds": {
                        "minX": ELEV_MIN_X,
                        "maxX": ELEV_MAX_X,
                        "minZ": ELEV_MIN_Z,
                        "maxZ": ELEV_MAX_Z,
                    },
                    "world_bounds": elev_world_box,
                    "world_center": elev_center,
                    "world_entry": elev_entry,
                    "floors_count": floors_count,
                },
                "world_bounds": world_bounds,
                "world_colliders": world_colliders,
                "world_floors": world_floors,
                "world_stairs": world_stairs,
                "floors": floors_out,
            }
        )

    blueprint = {
        "schema_version": "1.0.0",
        "constants": {
            "floor_height": FLOOR_HEIGHT,
            "wall_thickness": WALL_THICKNESS,
            "wall_height": WALL_HEIGHT,
            "door_width": DOOR_WIDTH,
            "door_height": DOOR_HEIGHT,
            "campus_half_extent": 62.0,
            "spawn_point": {"x": 0.0, "y": 0.0, "z": 16.0},
            "emergency_assembly_point": {"x": 0.0, "y": 0.0, "z": 0.0},
        },
        "buildings": buildings_out,
        "labs": all_labs,
        "doors": all_doors,
    }
    return blueprint


if __name__ == "__main__":
    out_path = Path(__file__).resolve().parent / "campus_blueprint.json"
    data = generate_blueprint()
    out_path.write_text(json.dumps(data, indent=2), encoding="utf-8")
    print(
        f"Generated {out_path} with {len(data['buildings'])} buildings, "
        f"{len(data['labs'])} labs, {len(data['doors'])} doors."
    )
