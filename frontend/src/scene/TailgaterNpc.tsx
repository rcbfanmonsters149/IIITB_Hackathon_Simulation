import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { CampusBlueprint, DoorStatus, Vec3 } from '../types/campus';

interface TailgaterNpcProps {
  enabled: boolean;
  playerPos: Vec3;
  blueprint: CampusBlueprint;
  doorStatuses: Record<string, DoorStatus>;
  onTailgateDetected: (doorId: string, trajectory: Array<{ x: number; y: number; z: number; t: number }>) => void;
}

export function TailgaterNpc({
  enabled,
  playerPos,
  blueprint,
  doorStatuses,
  onTailgateDetected,
}: TailgaterNpcProps) {
  const npcRef = useRef<THREE.Group>(null);
  const posRef = useRef(new THREE.Vector3(playerPos.x + 1.4, playerPos.y, playerPos.z + 1.4));
  const lastTriggeredRef = useRef<Record<string, number>>({});
  const walkPhaseRef = useRef(0);

  useFrame(({ clock }, rawDelta) => {
    if (!enabled || !npcRef.current) return;
    const dt = Math.min(rawDelta, 0.05);

    const target = new THREE.Vector3(playerPos.x, playerPos.y, playerPos.z);
    const offset = posRef.current.clone().sub(target);
    const horizDist = Math.hypot(offset.x, offset.z);

    if (horizDist > 1.55) {
      const dirX = -offset.x / horizDist;
      const dirZ = -offset.z / horizDist;
      const speed = horizDist > 4 ? 7.5 : 4.2;
      posRef.current.x += dirX * speed * dt;
      posRef.current.z += dirZ * speed * dt;
      posRef.current.y = THREE.MathUtils.lerp(posRef.current.y, target.y, dt * 8);
      npcRef.current.rotation.y = Math.atan2(dirX, dirZ);
      walkPhaseRef.current += dt * 9;
    } else {
      posRef.current.y = THREE.MathUtils.lerp(posRef.current.y, target.y, dt * 8);
    }

    npcRef.current.position.copy(posRef.current);

    // Detect when NPC crosses near an UNLOCKED door right behind the player
    const nowMs = Date.now();
    for (const door of blueprint.doors) {
      if (doorStatuses[door.door_id] !== 'UNLOCKED') continue;
      if (Math.abs(posRef.current.y - door.world_pos.y) > 1.5) continue;
      const dNpc = Math.hypot(
        posRef.current.x - door.world_pos.x,
        posRef.current.z - door.world_pos.z,
      );
      if (dNpc < 1.35) {
        const last = lastTriggeredRef.current[door.door_id] ?? 0;
        if (nowMs - last > 8000) {
          lastTriggeredRef.current[door.door_id] = nowMs;
          const nowT = clock.getElapsedTime();
          onTailgateDetected(door.door_id, [
            { x: posRef.current.x - 1.5, y: posRef.current.y, z: posRef.current.z - 1.5, t: nowT - 1.0 },
            { x: door.world_pos.x, y: door.world_pos.y, z: door.world_pos.z, t: nowT },
          ]);
        }
      }
    }
  });

  if (!enabled) return null;

  return (
    <group ref={npcRef} position={[posRef.current.x, posRef.current.y, posRef.current.z]}>
      {/* Red warning ground halo */}
      <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.35, 0.48, 20]} />
        <meshBasicMaterial color="#f43f5e" transparent opacity={0.85} />
      </mesh>
      {/* Legs */}
      <mesh position={[-0.11, 0.42, 0]} castShadow>
        <boxGeometry args={[0.15, 0.72, 0.17]} />
        <meshStandardMaterial color="#111827" />
      </mesh>
      <mesh position={[0.11, 0.42, 0]} castShadow>
        <boxGeometry args={[0.15, 0.72, 0.17]} />
        <meshStandardMaterial color="#111827" />
      </mesh>
      {/* Unverified follower vest */}
      <mesh position={[0, 1.04, 0]} castShadow>
        <boxGeometry args={[0.44, 0.6, 0.25]} />
        <meshStandardMaterial color="#e11d48" roughness={0.5} />
      </mesh>
      {/* Head */}
      <mesh position={[0, 1.52, 0]} castShadow>
        <sphereGeometry args={[0.18, 14, 14]} />
        <meshStandardMaterial color="#d6a57c" />
      </mesh>
      {/* Floating unauthenticated beacon */}
      <mesh position={[0, 2.02, 0]}>
        <octahedronGeometry args={[0.12, 0]} />
        <meshStandardMaterial color="#fb7185" emissive="#f43f5e" emissiveIntensity={2.0} />
      </mesh>
    </group>
  );
}
