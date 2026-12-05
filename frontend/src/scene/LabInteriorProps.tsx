import type { LabSpec } from '../types/campus';

interface LabInteriorProps {
  lab: LabSpec;
  floorElevation: number;
  accentColor: string;
}

export function LabInteriorProps({ lab, floorElevation, accentColor }: LabInteriorProps) {
  const b = lab.bounds_local;
  const cx = (b.minX + b.maxX) / 2;
  const cz = (b.minZ + b.maxZ) / 2;
  const theme = lab.prop_theme;

  return (
    <group position={[cx, floorElevation, cz]}>
      {/* Overhead recessed LED lighting panel */}
      <mesh position={[0, 4.18, 0]}>
        <boxGeometry args={[3.2, 0.06, 1.4]} />
        <meshStandardMaterial color="#e2e8f0" emissive="#bae6fd" emissiveIntensity={0.85} />
      </mesh>

      {/* Distinct floor mat / laboratory zone pad */}
      <mesh position={[0, 0.015, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[4.4, 3.2]} />
        <meshStandardMaterial color="#0f172a" roughness={0.6} />
      </mesh>

      {(theme === 'ai' || theme === 'distributed' || theme === 'cyber' || theme === 'vision') && (
        <group>
          {/* Twin GPU / Edge AI Server Racks along back wall */}
          {[-1.8, 1.8].map((rx) => (
            <group key={rx} position={[rx, 1.05, 0]}>
              <mesh castShadow receiveShadow>
                <boxGeometry args={[0.9, 2.1, 1.2]} />
                <meshStandardMaterial color="#0f172a" metalness={0.75} roughness={0.3} />
              </mesh>
              <mesh position={[0, 0.4, 0.61]}>
                <boxGeometry args={[0.7, 0.08, 0.02]} />
                <meshStandardMaterial color={accentColor} emissive={accentColor} emissiveIntensity={1.6} />
              </mesh>
              <mesh position={[0, -0.2, 0.61]}>
                <boxGeometry args={[0.7, 0.08, 0.02]} />
                <meshStandardMaterial color="#22c55e" emissive="#22c55e" emissiveIntensity={1.2} />
              </mesh>
            </group>
          ))}
          {/* Central workstation console */}
          <mesh position={[0, 0.42, 0]} castShadow>
            <boxGeometry args={[1.6, 0.84, 0.85]} />
            <meshStandardMaterial color="#334155" metalness={0.4} roughness={0.5} />
          </mesh>
          <mesh position={[0, 1.08, -0.15]}>
            <boxGeometry args={[1.1, 0.48, 0.06]} />
            <meshStandardMaterial color="#0284c7" emissive="#38bdf8" emissiveIntensity={0.9} />
          </mesh>
        </group>
      )}

      {(theme === 'embedded' || theme === 'iot' || theme === 'dsp' || theme === 'vlsi' || theme === 'rf' || theme === 'proto') && (
        <group>
          {/* Electronics lab benches with oscilloscopes & UNO Q dev rigs */}
          {[-1.5, 1.5].map((bx) => (
            <group key={bx} position={[bx, 0, 0]}>
              <mesh position={[0, 0.45, 0]} castShadow receiveShadow>
                <boxGeometry args={[1.5, 0.9, 0.9]} />
                <meshStandardMaterial color="#1e293b" metalness={0.45} roughness={0.5} />
              </mesh>
              <mesh position={[0, 0.92, 0]}>
                <boxGeometry args={[1.56, 0.06, 0.96]} />
                <meshStandardMaterial color="#475569" roughness={0.4} />
              </mesh>
              {/* Oscilloscope / Logic Analyzer */}
              <mesh position={[-0.35, 1.16, -0.18]} castShadow>
                <boxGeometry args={[0.42, 0.34, 0.28]} />
                <meshStandardMaterial color="#0f172a" roughness={0.4} />
              </mesh>
              <mesh position={[-0.35, 1.18, -0.03]}>
                <planeGeometry args={[0.3, 0.2]} />
                <meshStandardMaterial color="#22c55e" emissive="#22c55e" emissiveIntensity={1.1} />
              </mesh>
            </group>
          ))}
        </group>
      )}

      {(theme === 'robotics' || theme === 'drone' || theme === 'cad' || theme === 'thermo') && (
        <group>
          {/* Industrial Robotics Pedestal & Articulated Arm */}
          <mesh position={[0, 0.25, 0]} castShadow>
            <cylinderGeometry args={[0.75, 0.9, 0.5, 16]} />
            <meshStandardMaterial color="#1f2937" metalness={0.7} roughness={0.35} />
          </mesh>
          <mesh position={[0, 0.9, 0]} castShadow>
            <boxGeometry args={[0.32, 0.9, 0.32]} />
            <meshStandardMaterial color="#f59e0b" metalness={0.5} roughness={0.35} />
          </mesh>
          <mesh position={[0.42, 1.38, 0]} rotation={[0, 0, -0.45]} castShadow>
            <boxGeometry args={[0.95, 0.22, 0.24]} />
            <meshStandardMaterial color="#fbbf24" metalness={0.55} roughness={0.3} />
          </mesh>
          <mesh position={[-1.9, 0.65, 0]} castShadow>
            <boxGeometry args={[1.0, 1.3, 1.0]} />
            <meshStandardMaterial color="#334155" metalness={0.65} roughness={0.4} />
          </mesh>
        </group>
      )}

      {(theme === 'quantum' || theme === 'crypto' || theme === 'bionano' || theme === 'cleanroom') && (
        <group>
          {/* Golden Quantum Dilution Cryostat / Bio-Cleanroom Isolator */}
          <mesh position={[0, 1.4, 0]} castShadow>
            <cylinderGeometry args={[0.68, 0.52, 2.2, 20]} />
            <meshStandardMaterial color="#d97706" metalness={0.88} roughness={0.22} />
          </mesh>
          <mesh position={[0, 2.6, 0]}>
            <cylinderGeometry args={[0.95, 0.95, 0.25, 20]} />
            <meshStandardMaterial color="#334155" metalness={0.8} roughness={0.25} />
          </mesh>
          <mesh position={[0, 0.12, 0]}>
            <cylinderGeometry args={[1.35, 1.45, 0.24, 24]} />
            <meshStandardMaterial color="#0f172a" emissive={accentColor} emissiveIntensity={0.35} />
          </mesh>
        </group>
      )}

      {(theme === 'reception' || theme === 'helpdesk' || theme === 'soc' || theme === 'dean' || theme === 'briefing') && (
        <group>
          {/* Executive / SOC Desk + Security Wall Monitor */}
          <mesh position={[0, 0.45, 0.2]} castShadow>
            <boxGeometry args={[2.4, 0.9, 0.9]} />
            <meshStandardMaterial color="#1e293b" metalness={0.4} roughness={0.45} />
          </mesh>
          <mesh position={[0, 1.55, -1.6]} castShadow>
            <boxGeometry args={[2.8, 1.2, 0.1]} />
            <meshStandardMaterial color="#020617" metalness={0.7} roughness={0.2} />
          </mesh>
          <mesh position={[0, 1.55, -1.53]}>
            <planeGeometry args={[2.55, 0.98]} />
            <meshStandardMaterial color="#0ea5e9" emissive="#0284c7" emissiveIntensity={0.8} />
          </mesh>
        </group>
      )}
    </group>
  );
}
