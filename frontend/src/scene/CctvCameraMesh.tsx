import { useMemo } from 'react';
import * as THREE from 'three';
import type { CctvCameraSpec } from '../types/campus';

interface CctvCameraMeshProps {
  camera: CctvCameraSpec;
  isSelected: boolean;
}

export function CctvCameraMesh({ camera, isSelected }: CctvCameraMeshProps) {
  const quat = useMemo(() => {
    const pos = new THREE.Vector3(camera.position.x, camera.position.y, camera.position.z);
    const target = new THREE.Vector3(camera.look_at.x, camera.look_at.y, camera.look_at.z);
    const mat = new THREE.Matrix4().lookAt(pos, target, new THREE.Vector3(0, 1, 0));
    return new THREE.Quaternion().setFromRotationMatrix(mat);
  }, [camera.position, camera.look_at]);

  return (
    <group position={[camera.position.x, camera.position.y, camera.position.z]} quaternion={quat}>
      {/* Camera mount bracket */}
      <mesh position={[0, 0.12, 0.18]}>
        <boxGeometry args={[0.12, 0.12, 0.25]} />
        <meshStandardMaterial color="#334155" metalness={0.8} roughness={0.3} />
      </mesh>
      {/* Camera housing body (points along -Z in lookAt space) */}
      <mesh position={[0, 0, -0.05]} castShadow>
        <boxGeometry args={[0.24, 0.2, 0.42]} />
        <meshStandardMaterial color="#e2e8f0" metalness={0.5} roughness={0.35} />
      </mesh>
      {/* Lens shroud */}
      <mesh position={[0, -0.01, -0.28]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.075, 0.085, 0.08, 14]} />
        <meshStandardMaterial color="#0f172a" metalness={0.9} roughness={0.15} />
      </mesh>
      {/* Active recording LED */}
      <mesh position={[0.09, 0.06, -0.22]}>
        <sphereGeometry args={[0.025, 8, 8]} />
        <meshStandardMaterial
          color={isSelected ? '#38bdf8' : '#ef4444'}
          emissive={isSelected ? '#38bdf8' : '#ef4444'}
          emissiveIntensity={2.2}
        />
      </mesh>
    </group>
  );
}
