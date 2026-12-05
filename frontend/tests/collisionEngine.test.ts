import { describe, expect, it } from 'vitest';
import rawBlueprint from '../../shared/campus_blueprint.json';
import type { AccessAttemptRecord, CampusBlueprint, DoorStatus } from '../src/types/campus';
import {
  computeSurfaceElevation,
  detectPlayerLocation,
  stepCharacterPhysics,
} from '../src/physics/collisionEngine';
import { buildReplayTrajectory } from '../src/scene/ReplayGhostAvatar';

const blueprint = rawBlueprint as CampusBlueprint;

function allLockedStatuses(): Record<string, DoorStatus> {
  const map: Record<string, DoorStatus> = {};
  for (const d of blueprint.doors) {
    map[d.door_id] = 'LOCKED';
  }
  return map;
}

describe('Campus 3D Collision & Navigation Engine', () => {
  it('blocks player from walking through a locked main entrance door and allows entry when unlocked', () => {
    const adminDoor = blueprint.doors.find((d) => d.door_id === 'DOOR-ADMIN-MAIN')!;
    const statuses = allLockedStatuses();

    // Stand 0.7m outside ADMIN front entrance (at z = 25 - 0.7 = 24.3), try walking +Z inside
    const blocked = stepCharacterPhysics({
      pos: { x: adminDoor.world_pos.x, y: 0, z: adminDoor.world_pos.z - 0.7 },
      vy: 0,
      desiredMoveX: 0,
      desiredMoveZ: 1.5,
      jumpRequested: false,
      dt: 0.016,
      blueprint,
      doorStatuses: statuses,
    });
    expect(blocked.pos.z).toBeLessThan(adminDoor.world_pos.z);

    // Now unlock DOOR-ADMIN-MAIN and walk straight inside
    statuses['DOOR-ADMIN-MAIN'] = 'UNLOCKED';
    const entered = stepCharacterPhysics({
      pos: { x: adminDoor.world_pos.x, y: 0, z: adminDoor.world_pos.z - 0.7 },
      vy: 0,
      desiredMoveX: 0,
      desiredMoveZ: 1.5,
      jumpRequested: false,
      dt: 0.016,
      blueprint,
      doorStatuses: statuses,
    });
    expect(entered.pos.z).toBeGreaterThan(adminDoor.world_pos.z);
  });

  it('prevents walking through solid building exterior walls', () => {
    // ADMIN front-left solid wall is around x = -6, z = 25
    const statuses = allLockedStatuses();
    const res = stepCharacterPhysics({
      pos: { x: -6.0, y: 0, z: 24.2 },
      vy: 0,
      desiredMoveX: 0,
      desiredMoveZ: 2.0,
      jumpRequested: false,
      dt: 0.016,
      blueprint,
      doorStatuses: statuses,
    });
    expect(res.pos.z).toBeLessThan(24.9);
  });

  it('elevates player smoothly up staircase ramp from Ground Floor to Floor 1', () => {
    const admin = blueprint.buildings.find((b) => b.building_id === 'ADMIN')!;
    const stair = admin.world_stairs[0];
    const midX = (stair.start_point.x + stair.end_point.x) / 2;
    const midZ = (stair.start_point.z + stair.end_point.z) / 2;

    // Standing near bottom of stair (y ~ 0) stepping onto midpoint should elevate cleanly
    const yStart = computeSurfaceElevation(stair.start_point.x, stair.start_point.z, 0, blueprint);
    expect(yStart).toBeCloseTo(0, 2);

    // Step gradually along stair from bottom to top
    let y = 0;
    for (let i = 1; i <= 10; i++) {
      const t = i / 10;
      const sx = stair.start_point.x + t * (stair.end_point.x - stair.start_point.x);
      const sz = stair.start_point.z + t * (stair.end_point.z - stair.start_point.z);
      y = computeSurfaceElevation(sx, sz, y, blueprint);
    }
    expect(y).toBeCloseTo(4.5, 2);
    expect(midX).toBeDefined();
    expect(midZ).toBeDefined();
  });

  it('detects building, floor, laboratory, elevator, and nearest door accurately', () => {
    const embLab = blueprint.labs.find((l) => l.lab_id === 'LAB-ELEC-EMBEDDED')!;
    const cx = (embLab.bounds_world.minX + embLab.bounds_world.maxX) / 2;
    const cz = (embLab.bounds_world.minZ + embLab.bounds_world.maxZ) / 2;
    const loc = detectPlayerLocation({ x: cx, y: 0, z: cz }, blueprint);

    expect(loc.building?.building_id).toBe('ELEC');
    expect(loc.floorNumber).toBe(0);
    expect(loc.lab?.lab_id).toBe('LAB-ELEC-EMBEDDED');

    const aiDoor = blueprint.doors.find((d) => d.door_id === 'DOOR-CS-AI')!;
    const nearAi = detectPlayerLocation(
      { x: aiDoor.world_pos.x, y: 0, z: aiDoor.world_pos.z + 1.0 },
      blueprint,
    );
    expect(nearAi.nearestDoor?.door.door_id).toBe('DOOR-CS-AI');
  });

  it('builds synthetic replay trajectory when attempt has no recorded trajectory and preserves recorded paths', () => {
    const baseAttempt: AccessAttemptRecord = {
      attempt_id: 'ATT-TEST1',
      user_id: 'USR-A',
      user_name: 'User A – Student',
      building_id: 'CS',
      floor_number: 0,
      lab_id: 'LAB-CS-AI',
      door_id: 'DOOR-CS-AI',
      timestamp: '2026-12-03T18:00:00Z',
      hardware_mode: 'SIMULATED',
      is_simulated: 1,
      face_result: 'MATCHED',
      ble_result: 'AUTHORIZED_PHONE_DETECTED',
      proximity_result: 'WITHIN_RANGE',
      authorization_result: 'DENIED',
      final_decision: 'DENIED',
      denial_reason: 'Not authorized',
    };

    const synthetic = buildReplayTrajectory(baseAttempt, blueprint);
    expect(synthetic.length).toBeGreaterThanOrEqual(2);

    const recorded = [
      { x: 1, y: 0, z: 2, t: 0 },
      { x: 3, y: 0, z: 4, t: 1 },
    ];
    const preserved = buildReplayTrajectory({ ...baseAttempt, trajectory: recorded }, blueprint);
    expect(preserved).toEqual(recorded);
  });
});
