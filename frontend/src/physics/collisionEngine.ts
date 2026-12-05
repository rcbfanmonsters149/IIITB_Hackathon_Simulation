import type {
  BuildingSpec,
  CampusBlueprint,
  DoorSpec,
  DoorStatus,
  LabSpec,
  Vec3,
  WorldAABB,
} from '../types/campus';

export const PLAYER_RADIUS = 0.36;
export const PLAYER_HEIGHT = 1.72;
export const STEP_UP_TOLERANCE = 0.6;
export const GRAVITY = 22.0;

const CAMPUS_OUTDOOR_OBSTACLES: WorldAABB[] = [
  // Central quad security monument & fountain pedestal
  {
    id: 'QUAD-FOUNTAIN-BASE',
    minX: -3.1,
    maxX: 3.1,
    minY: 0,
    maxY: 2.2,
    minZ: -3.1,
    maxZ: 3.1,
  },
];

export interface PlayerLocationInfo {
  building: BuildingSpec | null;
  floorNumber: number;
  lab: LabSpec | null;
  nearestDoor: { door: DoorSpec; distance: number } | null;
  inElevator: BuildingSpec['elevator'] | null;
  zoneLabel: string;
}

function circleIntersectsRect(
  cx: number,
  cz: number,
  radius: number,
  box: WorldAABB,
): { hit: boolean; pushX: number; pushZ: number } {
  const closestX = Math.max(box.minX, Math.min(cx, box.maxX));
  const closestZ = Math.max(box.minZ, Math.min(cz, box.maxZ));
  const dx = cx - closestX;
  const dz = cz - closestZ;
  const distSq = dx * dx + dz * dz;
  if (distSq >= radius * radius) {
    return { hit: false, pushX: 0, pushZ: 0 };
  }

  if (distSq > 1e-8) {
    const dist = Math.sqrt(distSq);
    const overlap = radius - dist;
    return {
      hit: true,
      pushX: (dx / dist) * overlap,
      pushZ: (dz / dist) * overlap,
    };
  }

  // Center is inside the box; push out along minimum penetration axis
  const leftPen = cx - box.minX;
  const rightPen = box.maxX - cx;
  const topPen = cz - box.minZ;
  const bottomPen = box.maxZ - cz;
  const minPen = Math.min(leftPen, rightPen, topPen, bottomPen);
  if (minPen === leftPen) return { hit: true, pushX: -(leftPen + radius), pushZ: 0 };
  if (minPen === rightPen) return { hit: true, pushX: rightPen + radius, pushZ: 0 };
  if (minPen === topPen) return { hit: true, pushX: 0, pushZ: -(topPen + radius) };
  return { hit: true, pushX: 0, pushZ: bottomPen + radius };
}

export function collectActiveColliders(
  blueprint: CampusBlueprint,
  doorStatuses: Record<string, DoorStatus>,
): WorldAABB[] {
  const colliders: WorldAABB[] = [...CAMPUS_OUTDOOR_OBSTACLES];
  for (const building of blueprint.buildings) {
    colliders.push(...building.world_colliders);
  }
  for (const door of blueprint.doors) {
    const status = doorStatuses[door.door_id] ?? (door.default_locked ? 'LOCKED' : 'UNLOCKED');
    if (status !== 'UNLOCKED') {
      colliders.push(door.world_aabb);
    }
  }
  return colliders;
}

export function computeSurfaceElevation(
  x: number,
  z: number,
  currentY: number,
  blueprint: CampusBlueprint,
): number {
  let bestY = 0.0; // Campus ground plane

  for (const building of blueprint.buildings) {
    const wb = building.world_bounds;
    if (x < wb.minX - 1 || x > wb.maxX + 1 || z < wb.minZ - 1 || z > wb.maxZ + 1) {
      continue;
    }

    for (const slab of building.world_floors) {
      if (x >= slab.minX && x <= slab.maxX && z >= slab.minZ && z <= slab.maxZ) {
        if (slab.topY <= currentY + STEP_UP_TOLERANCE && slab.topY > bestY) {
          bestY = slab.topY;
        }
      }
    }

    for (const stair of building.world_stairs) {
      if (x >= stair.minX && x <= stair.maxX && z >= stair.minZ && z <= stair.maxZ) {
        const dx = stair.end_point.x - stair.start_point.x;
        const dz = stair.end_point.z - stair.start_point.z;
        const lenSq = dx * dx + dz * dz;
        if (lenSq > 1e-6) {
          const t = Math.max(
            0,
            Math.min(1, ((x - stair.start_point.x) * dx + (z - stair.start_point.z) * dz) / lenSq),
          );
          const rampY = stair.start_y + t * (stair.end_y - stair.start_y);
          if (rampY <= currentY + STEP_UP_TOLERANCE && rampY > bestY) {
            bestY = rampY;
          }
        }
      }
    }
  }

  return bestY;
}

export function stepCharacterPhysics(params: {
  pos: Vec3;
  vy: number;
  desiredMoveX: number;
  desiredMoveZ: number;
  jumpRequested: boolean;
  dt: number;
  blueprint: CampusBlueprint;
  doorStatuses: Record<string, DoorStatus>;
}): { pos: Vec3; vy: number; isGrounded: boolean } {
  const { pos, desiredMoveX, desiredMoveZ, jumpRequested, dt, blueprint, doorStatuses } = params;
  let nextX = pos.x;
  let nextZ = pos.z;
  let nextY = pos.y;
  let vy = params.vy;

  const limit = blueprint.constants.campus_half_extent - 1.0;
  const colliders = collectActiveColliders(blueprint, doorStatuses);
  const footY = nextY + 0.35; // allow gentle stair/curb clearance
  const headY = nextY + PLAYER_HEIGHT - 0.05;

  // Sub-step horizontal movement (<= 0.12m per step) to guarantee zero wall/door tunneling
  const totalMove = Math.hypot(desiredMoveX, desiredMoveZ);
  const substeps = Math.max(1, Math.ceil(totalMove / 0.12));
  const stepX = desiredMoveX / substeps;
  const stepZ = desiredMoveZ / substeps;

  for (let s = 0; s < substeps; s++) {
    nextX = Math.max(-limit, Math.min(limit, nextX + stepX));
    nextZ = Math.max(-limit, Math.min(limit, nextZ + stepZ));

    // Iterative circle-vs-AABB resolution for smooth wall sliding
    for (let pass = 0; pass < 2; pass++) {
      for (const box of colliders) {
        if (box.maxY <= footY || box.minY >= headY) {
          continue;
        }
        const res = circleIntersectsRect(nextX, nextZ, PLAYER_RADIUS, box);
        if (res.hit) {
          nextX += res.pushX;
          nextZ += res.pushZ;
        }
      }
    }
  }

  // Vertical floor & staircase ramp resolution
  const groundY = computeSurfaceElevation(nextX, nextZ, nextY, blueprint);
  let isGrounded = false;

  if (jumpRequested && Math.abs(nextY - groundY) < 0.08 && vy <= 0.1) {
    vy = 7.6;
  }

  vy -= GRAVITY * dt;
  nextY += vy * dt;

  if (nextY <= groundY + 0.05 && vy <= 0) {
    nextY = groundY;
    vy = 0;
    isGrounded = true;
  } else if (nextY < groundY) {
    nextY = groundY;
    vy = 0;
    isGrounded = true;
  }

  return {
    pos: { x: nextX, y: nextY, z: nextZ },
    vy,
    isGrounded,
  };
}

export function detectPlayerLocation(pos: Vec3, blueprint: CampusBlueprint): PlayerLocationInfo {
  const floorH = blueprint.constants.floor_height;
  let activeBuilding: BuildingSpec | null = null;
  let activeLab: LabSpec | null = null;
  let inElevator: BuildingSpec['elevator'] | null = null;

  for (const b of blueprint.buildings) {
    const wb = b.world_bounds;
    if (pos.x >= wb.minX && pos.x <= wb.maxX && pos.z >= wb.minZ && pos.z <= wb.maxZ) {
      activeBuilding = b;
      const eb = b.elevator.world_bounds;
      if (pos.x >= eb.minX && pos.x <= eb.maxX && pos.z >= eb.minZ && pos.z <= eb.maxZ) {
        inElevator = b.elevator;
      }
      break;
    }
  }

  const floorNumber = activeBuilding
    ? Math.max(0, Math.min(activeBuilding.floors_count - 1, Math.round(pos.y / floorH)))
    : 0;

  if (activeBuilding) {
    for (const lab of blueprint.labs) {
      if (lab.building_id !== activeBuilding.building_id || lab.floor_number !== floorNumber) {
        continue;
      }
      const lb = lab.bounds_world;
      if (pos.x >= lb.minX && pos.x <= lb.maxX && pos.z >= lb.minZ && pos.z <= lb.maxZ) {
        activeLab = lab;
        break;
      }
    }
  }

  let nearestDoor: { door: DoorSpec; distance: number } | null = null;
  for (const door of blueprint.doors) {
    const dy = Math.abs(pos.y - door.world_pos.y);
    if (dy > 1.8) continue;
    const dx = pos.x - door.world_pos.x;
    const dz = pos.z - door.world_pos.z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    if (dist <= 3.3 && (!nearestDoor || dist < nearestDoor.distance)) {
      nearestDoor = { door, distance: dist };
    }
  }

  let zoneLabel = 'Central Campus Quad';
  if (activeBuilding) {
    if (activeLab) {
      zoneLabel = `${activeBuilding.short_code} · Floor ${floorNumber} · ${activeLab.laboratory_name}`;
    } else if (inElevator) {
      zoneLabel = `${activeBuilding.short_code} · Floor ${floorNumber} · Smart Elevator`;
    } else {
      zoneLabel = `${activeBuilding.short_code} · Floor ${floorNumber} · Corridor`;
    }
  }

  return {
    building: activeBuilding,
    floorNumber,
    lab: activeLab,
    nearestDoor,
    inElevator,
    zoneLabel,
  };
}
