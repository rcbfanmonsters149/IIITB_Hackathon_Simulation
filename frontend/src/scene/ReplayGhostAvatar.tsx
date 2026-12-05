import { useMemo } from 'react';
import { Line } from '@react-three/drei';
import type { AccessAttemptRecord, CampusBlueprint, TrajectoryPoint } from '../types/campus';

interface ReplayGhostAvatarProps {
  attempt: AccessAttemptRecord | null;
  progress: number; // 0..1
  blueprint: CampusBlueprint;
}

export function buildReplayTrajectory(
  attempt: AccessAttemptRecord,
  blueprint: CampusBlueprint,
): TrajectoryPoint[] {
  if (attempt.trajectory && attempt.trajectory.length >= 2) {
    return attempt.trajectory;
  }
  const door = blueprint.doors.find((d) => d.door_id === attempt.door_id);
  if (!door) {
    return [
      { x: 0, y: 0, z: 4, t: 0 },
      { x: 0, y: 0, z: 0, t: 1 },
    ];
  }
  // Synthesize approach from 4m outside along door normal
  const nx = Math.sin(door.world_yaw);
  const nz = Math.cos(door.world_yaw);
  return [
    { x: door.world_pos.x - nx * 4.2, y: door.world_pos.y, z: door.world_pos.z - nz * 4.2, t: 0 },
    { x: door.world_pos.x - nx * 2.1, y: door.world_pos.y, z: door.world_pos.z - nz * 2.1, t: 0.5 },
    { x: door.world_pos.x - nx * 0.7, y: door.world_pos.y, z: door.world_pos.z - nz * 0.7, t: 1.0 },
  ];
}

export function ReplayGhostAvatar({ attempt, progress, blueprint }: ReplayGhostAvatarProps) {
  const points = useMemo(
    () => (attempt ? buildReplayTrajectory(attempt, blueprint) : []),
    [attempt, blueprint],
  );

  if (!attempt || points.length < 2) return null;

  const clamped = Math.max(0, Math.min(1, progress));
  const scaled = clamped * (points.length - 1);
  const idx = Math.min(points.length - 2, Math.floor(scaled));
  const frac = scaled - idx;
  const p0 = points[idx];
  const p1 = points[idx + 1];

  const x = p0.x + (p1.x - p0.x) * frac;
  const y = p0.y + (p1.y - p0.y) * frac;
  const z = p0.z + (p1.z - p0.z) * frac;
  const yaw = Math.atan2(p1.x - p0.x, p1.z - p0.z);

  const color = attempt.final_decision === 'GRANTED' ? '#22c55e' : '#f43f5e';
  const linePts = points.map((pt) => [pt.x, pt.y + 0.15, pt.z] as [number, number, number]);

  return (
    <group name="event-replay-ghost">
      <Line points={linePts} color={color} lineWidth={3} dashed dashSize={0.35} gapSize={0.2} />
      <group position={[x, y, z]} rotation={[0, yaw, 0]}>
        <mesh position={[0, 0.95, 0]}>
          <capsuleGeometry args={[0.26, 0.9, 6, 12]} />
          <meshStandardMaterial
            color={color}
            emissive={color}
            emissiveIntensity={1.4}
            transparent
            opacity={0.72}
          />
        </mesh>
        <mesh position={[0, 1.68, 0]}>
          <sphereGeometry args={[0.2, 12, 12]} />
          <meshStandardMaterial color="#f8fafc" emissive={color} emissiveIntensity={1.2} />
        </mesh>
      </group>
    </group>
  );
}
