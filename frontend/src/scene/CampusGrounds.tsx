import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getSignTexture } from './signTextures';

const TREE_POSITIONS: Array<[number, number, number]> = [
  [-18, 0, 14],
  [-22, 0, 22],
  [18, 0, 14],
  [22, 0, 22],
  [-18, 0, -18],
  [18, 0, -18],
  [-48, 0, -22],
  [-48, 0, 22],
  [48, 0, -22],
  [48, 0, 22],
  [-10, 0, -48],
  [10, 0, -48],
  [-24, 0, 44],
  [24, 0, 44],
  [-46, 0, -52],
  [46, 0, -52],
];

const LAMP_POSITIONS: Array<[number, number]> = [
  [-11, 10],
  [11, 10],
  [-11, -10],
  [11, -10],
  [-22, -4],
  [-22, 4],
  [22, -4],
  [22, 4],
  [-5, 21],
  [5, 21],
  [-28, -22],
  [28, -22],
];

const BOLLARD_POSITIONS: Array<[number, number]> = [
  [-4.5, 23.5],
  [4.5, 23.5],
  [-26.5, -4.5],
  [-26.5, 4.5],
  [26.5, -4.5],
  [26.5, 4.5],
  [-24.5, -26.5],
  [-31.5, -26.5],
  [24.5, -26.5],
  [31.5, -26.5],
];

function StylizedTree({ position, scale = 1 }: { position: [number, number, number]; scale?: number }) {
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 1.3, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.16, 0.24, 2.6, 8]} />
        <meshStandardMaterial color="#4a3728" roughness={0.9} />
      </mesh>
      <mesh position={[0, 3.0, 0]} castShadow receiveShadow>
        <dodecahedronGeometry args={[1.45, 1]} />
        <meshStandardMaterial color="#14532d" roughness={0.8} />
      </mesh>
      <mesh position={[0.45, 3.6, -0.3]} castShadow>
        <dodecahedronGeometry args={[1.0, 1]} />
        <meshStandardMaterial color="#166534" roughness={0.75} />
      </mesh>
      <mesh position={[-0.4, 3.8, 0.35]} castShadow>
        <dodecahedronGeometry args={[0.92, 1]} />
        <meshStandardMaterial color="#15803d" roughness={0.75} />
      </mesh>
    </group>
  );
}

function StreetLamp({ x, z }: { x: number; z: number }) {
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 2.3, 0]} castShadow>
        <cylinderGeometry args={[0.07, 0.11, 4.6, 8]} />
        <meshStandardMaterial color="#334155" metalness={0.75} roughness={0.35} />
      </mesh>
      <mesh position={[0, 4.65, 0]}>
        <boxGeometry args={[0.42, 0.14, 0.42]} />
        <meshStandardMaterial color="#0f172a" metalness={0.7} roughness={0.3} />
      </mesh>
      <mesh position={[0, 4.55, 0]}>
        <boxGeometry args={[0.32, 0.08, 0.32]} />
        <meshStandardMaterial color="#e0f2fe" emissive="#38bdf8" emissiveIntensity={1.6} />
      </mesh>
    </group>
  );
}

export function CampusGrounds() {
  const holoRingRef = useRef<THREE.Mesh>(null);

  const gateSign = useMemo(
    () => getSignTexture('SMART CAMPUS SECURITY', 'FACE + BLE ACCESS-CONTROL DIGITAL TWIN', '#38bdf8', 768, 160),
    [],
  );
  const quadWayfinder = useMemo(
    () => getSignTexture('CENTRAL QUAD', 'ECE (W) · CSE (E) · MECH (NW) · R&D (NE)', '#10b981', 640, 160),
    [],
  );

  useFrame(({ clock }) => {
    if (holoRingRef.current) {
      holoRingRef.current.rotation.y = clock.getElapsedTime() * 0.55;
      holoRingRef.current.position.y = 3.2 + Math.sin(clock.getElapsedTime() * 1.8) * 0.12;
    }
  });

  return (
    <group name="campus-grounds">
      {/* Main campus lawn base */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.04, 0]} receiveShadow>
        <planeGeometry args={[160, 160]} />
        <meshStandardMaterial color="#0d231d" roughness={0.95} />
      </mesh>

      {/* Outer perimeter perimeter asphalt ring road */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
        <ringGeometry args={[52, 59, 64]} />
        <meshStandardMaterial color="#1e2430" roughness={0.85} />
      </mesh>

      {/* Central Quad stone plaza */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 0]} receiveShadow>
        <circleGeometry args={[14.5, 48]} />
        <meshStandardMaterial color="#1e293b" roughness={0.72} metalness={0.12} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
        <ringGeometry args={[14.2, 14.6, 48]} />
        <meshStandardMaterial color="#38bdf8" emissive="#0ea5e9" emissiveIntensity={0.45} />
      </mesh>

      {/* Pedestrian paved avenues to each building entrance */}
      {/* East-West main walkway connecting ELEC (-29) to CS (+29) */}
      <mesh position={[0, 0.004, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[58, 5.2]} />
        <meshStandardMaterial color="#273244" roughness={0.78} />
      </mesh>
      {/* South walkway from Quad to ADMIN (+25) & South Gate (+58) */}
      <mesh position={[0, 0.004, 30]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[5.6, 56]} />
        <meshStandardMaterial color="#273244" roughness={0.78} />
      </mesh>
      {/* North avenue between Quad and MECH / R&D */}
      <mesh position={[0, 0.004, -18]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[5.2, 24]} />
        <meshStandardMaterial color="#273244" roughness={0.78} />
      </mesh>
      {/* Cross avenue at Z = -24 connecting MECH (-28) and R&D (+28) */}
      <mesh position={[0, 0.004, -24]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[62, 4.4]} />
        <meshStandardMaterial color="#273244" roughness={0.78} />
      </mesh>
      {/* Spurs directly to MECH (-28) and R&D (+28) entrances (Z = -24 to -29) */}
      <mesh position={[-28, 0.004, -26.5]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[5.2, 5.5]} />
        <meshStandardMaterial color="#273244" roughness={0.78} />
      </mesh>
      <mesh position={[28, 0.004, -26.5]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[5.2, 5.5]} />
        <meshStandardMaterial color="#273244" roughness={0.78} />
      </mesh>

      {/* Central Security Fountain & Spire Monument (0,0,0) */}
      <group position={[0, 0, 0]}>
        <mesh position={[0, 0.35, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[3.0, 3.2, 0.7, 24]} />
          <meshStandardMaterial color="#0f172a" roughness={0.45} metalness={0.35} />
        </mesh>
        {/* Glowing cyan water basin */}
        <mesh position={[0, 0.68, 0]}>
          <cylinderGeometry args={[2.55, 2.55, 0.08, 24]} />
          <meshStandardMaterial color="#0284c7" emissive="#0ea5e9" emissiveIntensity={0.6} roughness={0.15} metalness={0.2} />
        </mesh>
        {/* Central architectural spire */}
        <mesh position={[0, 1.85, 0]} castShadow>
          <cylinderGeometry args={[0.25, 0.65, 2.4, 8]} />
          <meshStandardMaterial color="#1e293b" metalness={0.8} roughness={0.25} />
        </mesh>
        <mesh ref={holoRingRef} position={[0, 3.2, 0]}>
          <torusGeometry args={[0.85, 0.07, 12, 32]} />
          <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={1.6} />
        </mesh>
      </group>

      {/* Quad Wayfinding Totem */}
      <group position={[0, 0, 11.5]}>
        <mesh position={[0, 1.35, 0]} castShadow>
          <boxGeometry args={[3.6, 1.1, 0.28]} />
          <meshStandardMaterial color="#0f172a" metalness={0.6} roughness={0.35} />
        </mesh>
        <mesh position={[0, 0.45, 0]} castShadow>
          <boxGeometry args={[0.6, 0.9, 0.24]} />
          <meshStandardMaterial color="#334155" metalness={0.7} roughness={0.3} />
        </mesh>
        <mesh position={[0, 1.35, 0.15]}>
          <planeGeometry args={[3.4, 0.92]} />
          <meshBasicMaterial map={quadWayfinder} />
        </mesh>
        <mesh position={[0, 1.35, -0.15]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[3.4, 0.92]} />
          <meshBasicMaterial map={quadWayfinder} />
        </mesh>
      </group>

      {/* South Campus Entrance Archway */}
      <group position={[0, 0, 52]}>
        <mesh position={[-5.2, 2.6, 0]} castShadow>
          <boxGeometry args={[0.7, 5.2, 0.7]} />
          <meshStandardMaterial color="#1e293b" metalness={0.75} roughness={0.3} />
        </mesh>
        <mesh position={[5.2, 2.6, 0]} castShadow>
          <boxGeometry args={[0.7, 5.2, 0.7]} />
          <meshStandardMaterial color="#1e293b" metalness={0.75} roughness={0.3} />
        </mesh>
        <mesh position={[0, 5.2, 0]} castShadow>
          <boxGeometry args={[11.4, 1.4, 0.9]} />
          <meshStandardMaterial color="#0f172a" metalness={0.75} roughness={0.3} />
        </mesh>
        <mesh position={[0, 5.2, 0.47]}>
          <planeGeometry args={[8.4, 1.15]} />
          <meshBasicMaterial map={gateSign} />
        </mesh>
        <mesh position={[0, 5.2, -0.47]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[8.4, 1.15]} />
          <meshBasicMaterial map={gateSign} />
        </mesh>
      </group>

      {/* Perimeter security fence pillars */}
      {[-56, -38, -20, 20, 38, 56].map((x) => (
        <group key={`fence-s-${x}`}>
          <mesh position={[x, 0.85, 58]} castShadow>
            <boxGeometry args={[0.35, 1.7, 0.35]} />
            <meshStandardMaterial color="#334155" metalness={0.7} roughness={0.4} />
          </mesh>
          <mesh position={[x, 0.85, -58]} castShadow>
            <boxGeometry args={[0.35, 1.7, 0.35]} />
            <meshStandardMaterial color="#334155" metalness={0.7} roughness={0.4} />
          </mesh>
        </group>
      ))}

      {/* Security Bollards near building approaches */}
      {BOLLARD_POSITIONS.map(([x, z], idx) => (
        <group key={`bollard-${idx}`} position={[x, 0, z]}>
          <mesh position={[0, 0.45, 0]} castShadow>
            <cylinderGeometry args={[0.14, 0.16, 0.9, 10]} />
            <meshStandardMaterial color="#1e293b" metalness={0.8} roughness={0.3} />
          </mesh>
          <mesh position={[0, 0.82, 0]}>
            <cylinderGeometry args={[0.145, 0.145, 0.08, 10]} />
            <meshStandardMaterial color="#38bdf8" emissive="#0ea5e9" emissiveIntensity={1.2} />
          </mesh>
        </group>
      ))}

      {/* Streetlamps */}
      {LAMP_POSITIONS.map(([x, z], idx) => (
        <StreetLamp key={`lamp-${idx}`} x={x} z={z} />
      ))}

      {/* Campus Trees */}
      {TREE_POSITIONS.map((pos, idx) => (
        <StylizedTree key={`tree-${idx}`} position={pos} scale={0.9 + (idx % 3) * 0.16} />
      ))}
    </group>
  );
}
