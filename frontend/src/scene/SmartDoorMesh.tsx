import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { DoorSpec, DoorStatus } from '../types/campus';
import { getSignTexture } from './signTextures';

interface SmartDoorMeshProps {
  door: DoorSpec;
  status: DoorStatus;
  isNearest: boolean;
}

export function SmartDoorMesh({ door, status, isNearest }: SmartDoorMeshProps) {
  const leftLeafRef = useRef<THREE.Mesh>(null);
  const rightLeafRef = useRef<THREE.Mesh>(null);
  const openProgressRef = useRef(status === 'UNLOCKED' ? 1 : 0);

  const isUnlocked = status === 'UNLOCKED';
  const isTampered = status === 'TAMPERED';
  const isDenied = status === 'DENIED' || isTampered;

  const statusColor = isUnlocked ? '#22c55e' : isDenied ? '#ef4444' : '#38bdf8';
  const leafTint = door.is_emergency_exit
    ? '#065f46'
    : isUnlocked
      ? '#14532d'
      : isDenied
        ? '#7f1d1d'
        : '#0c4a6e';

  const doorSignTex = useMemo(() => {
    const sub = door.is_emergency_exit
      ? 'EMERGENCY EXIT'
      : door.door_type === 'building_entrance'
        ? 'MAIN ACCESS GATE'
        : door.door_type === 'floor_gate'
          ? 'FLOOR SECURITY AIRLOCK'
          : 'ACCESS CONTROLLED LAB';
    const accent = door.is_emergency_exit ? '#10b981' : isDenied ? '#ef4444' : '#38bdf8';
    return getSignTexture(door.label, sub, accent, 512, 128);
  }, [door.label, door.door_type, door.is_emergency_exit, isDenied]);

  useFrame(({ clock }, delta) => {
    const target = isUnlocked ? 1 : isTampered ? 0.28 + Math.sin(clock.getElapsedTime() * 14) * 0.04 : 0;
    openProgressRef.current = THREE.MathUtils.lerp(openProgressRef.current, target, Math.min(1, delta * 7.5));
    const slide = openProgressRef.current * (door.width * 0.44);
    const baseHalf = door.width * 0.25;
    if (leftLeafRef.current) {
      leftLeafRef.current.position.x = -(baseHalf + slide);
    }
    if (rightLeafRef.current) {
      rightLeafRef.current.position.x = baseHalf + slide;
    }
  });

  const halfW = door.width / 2;
  const h = door.height;

  return (
    <group position={[door.world_pos.x, door.world_pos.y, door.world_pos.z]} rotation={[0, door.world_yaw, 0]}>
      {/* Metallic portal jambs and header */}
      <mesh position={[-halfW - 0.08, h / 2, 0]} castShadow>
        <boxGeometry args={[0.16, h, 0.44]} />
        <meshStandardMaterial color="#1e293b" metalness={0.8} roughness={0.3} />
      </mesh>
      <mesh position={[halfW + 0.08, h / 2, 0]} castShadow>
        <boxGeometry args={[0.16, h, 0.44]} />
        <meshStandardMaterial color="#1e293b" metalness={0.8} roughness={0.3} />
      </mesh>
      <mesh position={[0, h + 0.08, 0]} castShadow>
        <boxGeometry args={[door.width + 0.32, 0.16, 0.46]} />
        <meshStandardMaterial color="#0f172a" metalness={0.8} roughness={0.3} />
      </mesh>

      {/* Overhead LED status strip on both sides */}
      <mesh position={[0, h + 0.02, 0.24]}>
        <boxGeometry args={[door.width - 0.15, 0.08, 0.04]} />
        <meshStandardMaterial color={statusColor} emissive={statusColor} emissiveIntensity={1.9} />
      </mesh>
      <mesh position={[0, h + 0.02, -0.24]}>
        <boxGeometry args={[door.width - 0.15, 0.08, 0.04]} />
        <meshStandardMaterial color={statusColor} emissive={statusColor} emissiveIntensity={1.9} />
      </mesh>

      {/* Door Identification Plaque above transom */}
      <mesh position={[0, h + 0.56, 0.21]}>
        <planeGeometry args={[2.1, 0.52]} />
        <meshBasicMaterial map={doorSignTex} />
      </mesh>
      <mesh position={[0, h + 0.56, -0.21]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[2.1, 0.52]} />
        <meshBasicMaterial map={doorSignTex} />
      </mesh>

      {/* Dual sliding tempered-glass leaves */}
      <mesh ref={leftLeafRef} position={[-door.width * 0.25, h / 2, 0]} castShadow>
        <boxGeometry args={[door.width * 0.48, h - 0.08, 0.08]} />
        <meshStandardMaterial
          color={leafTint}
          transparent
          opacity={0.72}
          metalness={0.35}
          roughness={0.15}
        />
      </mesh>
      <mesh ref={rightLeafRef} position={[door.width * 0.25, h / 2, 0]} castShadow>
        <boxGeometry args={[door.width * 0.48, h - 0.08, 0.08]} />
        <meshStandardMaterial
          color={leafTint}
          transparent
          opacity={0.72}
          metalness={0.35}
          roughness={0.15}
        />
      </mesh>

      {/* Arduino UNO Q Face + BLE Wall Reader Units (both sides of jamb) */}
      {[0.25, -0.25].map((zOff, idx) => (
        <group key={idx} position={[halfW + 0.26, 1.38, zOff]} rotation={[0, zOff < 0 ? Math.PI : 0, 0]}>
          <mesh castShadow>
            <boxGeometry args={[0.18, 0.34, 0.07]} />
            <meshStandardMaterial color="#0f172a" metalness={0.7} roughness={0.3} />
          </mesh>
          {/* Camera lens */}
          <mesh position={[0, 0.09, 0.04]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.032, 0.032, 0.02, 12]} />
            <meshStandardMaterial color="#020617" metalness={0.9} roughness={0.1} />
          </mesh>
          {/* Status LED bezel */}
          <mesh position={[0, -0.05, 0.04]}>
            <boxGeometry args={[0.11, 0.11, 0.015]} />
            <meshStandardMaterial color={statusColor} emissive={statusColor} emissiveIntensity={2.0} />
          </mesh>
        </group>
      ))}

      {/* Subtle proximity highlight floor ring when player is near */}
      {isNearest && (
        <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.15, 1.35, 32]} />
          <meshBasicMaterial color={statusColor} transparent opacity={0.85} side={THREE.DoubleSide} />
        </mesh>
      )}
    </group>
  );
}
