import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { CampusBlueprint } from '../types/campus';

interface EmergencyEvacuationOverlayProps {
  blueprint: CampusBlueprint;
  active: boolean;
}

export function EmergencyEvacuationOverlay({
  blueprint,
  active,
}: EmergencyEvacuationOverlayProps) {
  const pulseRef = useRef<THREE.Group>(null);

  useFrame(({ clock }) => {
    if (!active || !pulseRef.current) return;
    const pulse = 0.65 + 0.35 * Math.sin(clock.getElapsedTime() * 6.0);
    pulseRef.current.children.forEach((child) => {
      const mat = (child as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (mat && 'emissiveIntensity' in mat) {
        mat.emissiveIntensity = 1.0 + pulse * 1.4;
      }
    });
  });

  if (!active) return null;

  const exitDoors = blueprint.doors.filter((d) => d.is_emergency_exit);

  return (
    <group ref={pulseRef} name="emergency-evacuation-overlay">
      {/* Glowing floor evacuation strips along every building spine toward rear emergency exit */}
      {blueprint.buildings.map((b) => {
        const halfD = b.depth / 2;
        return (
          <group
            key={`evac-${b.building_id}`}
            position={[b.position.x, 0.04, b.position.z]}
            rotation={[0, b.rotation_y, 0]}
          >
            {/* Central corridor evacuation strip on Ground Floor */}
            <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[0.75, b.depth - 1.0]} />
              <meshStandardMaterial color="#10b981" emissive="#10b981" emissiveIntensity={1.6} />
            </mesh>
            {/* Directional chevrons pointing toward +Z_local emergency exit */}
            {[-4.5, 0, 4.5].map((zOff) => (
              <mesh
                key={zOff}
                position={[0, 0.04, zOff]}
                rotation={[-Math.PI / 2, 0, 0]}
              >
                <coneGeometry args={[0.55, 0.9, 3]} />
                <meshStandardMaterial color="#6ee7b7" emissive="#34d399" emissiveIntensity={2.0} />
              </mesh>
            ))}
            {/* Outdoor emergency exit beacon */}
            <mesh position={[0, 2.2, halfD + 1.4]}>
              <cylinderGeometry args={[0.3, 0.3, 4.4, 12]} />
              <meshStandardMaterial
                color="#10b981"
                emissive="#10b981"
                emissiveIntensity={1.8}
                transparent
                opacity={0.45}
              />
            </mesh>
          </group>
        );
      })}

      {/* Ground highlight rings at each emergency exit */}
      {exitDoors.map((d) => (
        <mesh
          key={`evac-ring-${d.door_id}`}
          position={[d.world_pos.x, 0.05, d.world_pos.z]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <ringGeometry args={[1.4, 1.85, 24]} />
          <meshStandardMaterial color="#10b981" emissive="#10b981" emissiveIntensity={2.0} />
        </mesh>
      ))}

      {/* Central Quad Emergency Assembly Point Marker */}
      <mesh position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[11.2, 11.8, 48]} />
        <meshStandardMaterial color="#10b981" emissive="#10b981" emissiveIntensity={1.7} />
      </mesh>
    </group>
  );
}
