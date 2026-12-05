import { useMemo } from 'react';
import type { BuildingSpec } from '../types/campus';
import { getSignTexture } from './signTextures';
import { LabInteriorProps } from './LabInteriorProps';

interface BuildingMeshProps {
  building: BuildingSpec;
  activePlayerBuildingId: string | null;
  playerFloorNumber: number;
}

export function BuildingMesh({
  building,
  activePlayerBuildingId,
  playerFloorNumber,
}: BuildingMeshProps) {
  const isPlayerInside = activePlayerBuildingId === building.building_id;
  const halfW = building.width / 2;
  const halfD = building.depth / 2;
  const totalH = building.floors_count * 4.5;

  const frontSignTex = useMemo(
    () =>
      getSignTexture(
        building.building_name.toUpperCase(),
        `${building.short_code} · ${building.floors_count} FLOORS · SMART ACCESS`,
        building.accent_color,
        768,
        160,
      ),
    [building.building_name, building.short_code, building.floors_count, building.accent_color],
  );

  const elevSignTex = useMemo(
    () => getSignTexture('SMART ELEVATOR', 'PRESS E FOR FLOORS', building.accent_color, 384, 128),
    [building.accent_color],
  );

  return (
    <group
      name={`building-${building.building_id}`}
      position={[building.position.x, building.position.y, building.position.z]}
      rotation={[0, building.rotation_y, 0]}
    >
      {/* Architectural plinth / foundation apron */}
      <mesh position={[0, -0.05, 0]} receiveShadow>
        <boxGeometry args={[building.width + 1.4, 0.14, building.depth + 1.4]} />
        <meshStandardMaterial color="#0f172a" roughness={0.75} metalness={0.2} />
      </mesh>

      {/* Main Front Entrance Canopy */}
      <group position={[0, 3.35, -halfD - 1.15]}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[6.4, 0.22, 2.5]} />
          <meshStandardMaterial color="#1e293b" metalness={0.75} roughness={0.3} />
        </mesh>
        <mesh position={[0, -0.08, 1.1]}>
          <boxGeometry args={[6.0, 0.05, 0.12]} />
          <meshStandardMaterial
            color={building.accent_color}
            emissive={building.accent_color}
            emissiveIntensity={1.5}
          />
        </mesh>
        {/* Support columns */}
        <mesh position={[-2.9, -1.65, -0.95]} castShadow>
          <cylinderGeometry args={[0.14, 0.16, 3.3, 12]} />
          <meshStandardMaterial color="#334155" metalness={0.8} roughness={0.25} />
        </mesh>
        <mesh position={[2.9, -1.65, -0.95]} castShadow>
          <cylinderGeometry args={[0.14, 0.16, 3.3, 12]} />
          <meshStandardMaterial color="#334155" metalness={0.8} roughness={0.25} />
        </mesh>
      </group>

      {/* Exterior Building Name Signboard above entrance */}
      <mesh position={[0, totalH - 0.9, -halfD - 0.24]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[10.5, 2.0]} />
        <meshBasicMaterial map={frontSignTex} />
      </mesh>
      {/* Wait: front exterior faces -Z_local, so normal should face -Z -> rotation Y = Math.PI! */}

      {/* Corner vertical architectural fins */}
      {[-halfW - 0.15, halfW + 0.15].map((cx) =>
        [-halfD - 0.15, halfD + 0.15].map((cz) => (
          <mesh key={`fin-${cx}-${cz}`} position={[cx, totalH / 2, cz]} castShadow>
            <boxGeometry args={[0.45, totalH + 0.4, 0.45]} />
            <meshStandardMaterial color="#0f172a" metalness={0.7} roughness={0.35} />
          </mesh>
        )),
      )}

      {/* Horizontal accent trim bands at each floor */}
      {building.floors.map((floor) => {
        const yBand = (floor.floor_number + 1) * 4.5 - 0.12;
        return (
          <mesh key={`band-${floor.floor_id}`} position={[0, yBand, 0]}>
            <boxGeometry args={[building.width + 0.45, 0.16, building.depth + 0.45]} />
            <meshStandardMaterial
              color={building.accent_color}
              emissive={building.accent_color}
              emissiveIntensity={0.45}
              metalness={0.6}
              roughness={0.3}
            />
          </mesh>
        );
      })}

      {/* Per-Floor Slabs, Walls, Stairs, and Lab Interiors */}
      {building.floors.map((floor) => {
        const yBase = floor.elevation_y;
        const hideUpperForIndoorVisibility =
          isPlayerInside && floor.floor_number > playerFloorNumber;

        return (
          <group key={floor.floor_id}>
            {/* Floor walkable slabs */}
            {floor.slabs.map((slab) => {
              const sw = slab.maxX - slab.minX;
              const sd = slab.maxZ - slab.minZ;
              return (
                <mesh
                  key={slab.id}
                  position={[(slab.minX + slab.maxX) / 2, slab.y - slab.thickness / 2, (slab.minZ + slab.maxZ) / 2]}
                  receiveShadow
                >
                  <boxGeometry args={[sw, slab.thickness, sd]} />
                  <meshStandardMaterial
                    color={floor.floor_number === 0 ? '#1e293b' : '#263347'}
                    roughness={0.68}
                    metalness={0.18}
                  />
                </mesh>
              );
            })}

            {/* Corridor LED ceiling strip */}
            {!hideUpperForIndoorVisibility && (
              <mesh position={[0, yBase + 4.22, 0]}>
                <boxGeometry args={[0.9, 0.05, building.depth - 2.5]} />
                <meshStandardMaterial color="#e0f2fe" emissive="#7dd3fc" emissiveIntensity={0.7} />
              </mesh>
            )}

            {/* Walls */}
            {floor.walls.map((wall) => {
              const ww = wall.maxX - wall.minX;
              const wh = wall.maxY - wall.minY;
              const wd = wall.maxZ - wall.minZ;
              const wx = (wall.minX + wall.maxX) / 2;
              const wy = (wall.minY + wall.maxY) / 2;
              const wz = (wall.minZ + wall.maxZ) / 2;

              const isGlass = wall.kind === 'exterior_glass' || wall.kind === 'exterior_window';
              const isRail = wall.kind === 'railing';

              return (
                <mesh key={wall.id} position={[wx, wy, wz]} castShadow={!isGlass} receiveShadow>
                  <boxGeometry args={[ww, wh, wd]} />
                  {isGlass ? (
                    <meshStandardMaterial
                      color={building.facade_tint}
                      transparent
                      opacity={0.34}
                      metalness={0.55}
                      roughness={0.12}
                    />
                  ) : isRail ? (
                    <meshStandardMaterial color="#94a3b8" metalness={0.85} roughness={0.25} />
                  ) : (
                    <meshStandardMaterial
                      color={wall.kind === 'exterior' ? '#1e293b' : '#334155'}
                      roughness={0.62}
                      metalness={0.2}
                    />
                  )}
                </mesh>
              );
            })}

            {/* Staircase flights (18 steps per flight) */}
            {floor.stairs.map((stair) => {
              const stepCount = stair.steps;
              const run = stair.maxX - stair.minX;
              const rise = stair.end_y - stair.start_y;
              const width = stair.maxZ - stair.minZ;
              const cz = (stair.minZ + stair.maxZ) / 2;
              const stepW = run / stepCount;
              const stepH = rise / stepCount;

              return (
                <group key={stair.id}>
                  {Array.from({ length: stepCount }).map((_, idx) => {
                    const sx = stair.minX + (idx + 0.5) * stepW;
                    const sy = stair.start_y + (idx + 0.5) * stepH;
                    return (
                      <mesh key={idx} position={[sx, sy, cz]} castShadow receiveShadow>
                        <boxGeometry args={[stepW + 0.04, stepH, width - 0.1]} />
                        <meshStandardMaterial color="#475569" roughness={0.55} metalness={0.25} />
                      </mesh>
                    );
                  })}
                </group>
              );
            })}

            {/* Lab interior furnishings */}
            {floor.labs.map((lab) => (
              <LabInteriorProps
                key={lab.lab_id}
                lab={lab}
                floorElevation={yBase}
                accentColor={building.accent_color}
              />
            ))}
          </group>
        );
      })}

      {/* Elevator Cabin & Portal Sign */}
      <group
        position={[
          (building.elevator.local_bounds.minX + building.elevator.local_bounds.maxX) / 2,
          0,
          (building.elevator.local_bounds.minZ + building.elevator.local_bounds.maxZ) / 2,
        ]}
      >
        {/* Glowing elevator floor pad on every floor */}
        {building.floors.map((floor) => (
          <group key={`elev-${floor.floor_id}`} position={[0, floor.elevation_y, 0]}>
            <mesh position={[0, 0.03, 0]}>
              <boxGeometry args={[2.2, 0.04, 2.2]} />
              <meshStandardMaterial
                color={building.accent_color}
                emissive={building.accent_color}
                emissiveIntensity={0.65}
              />
            </mesh>
            <mesh position={[0, 3.05, -1.38]} rotation={[0, Math.PI, 0]}>
              <planeGeometry args={[1.9, 0.6]} />
              <meshBasicMaterial map={elevSignTex} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Rooftop Slab + Solar Panels & Rooftop Equipment */}
      {!isPlayerInside && (
        <group position={[0, building.roof_slab.y, 0]}>
          <mesh position={[0, 0.18, 0]} castShadow receiveShadow>
            <boxGeometry args={[building.width + 0.6, 0.36, building.depth + 0.6]} />
            <meshStandardMaterial color="#0f172a" roughness={0.65} metalness={0.3} />
          </mesh>
          {/* Rooftop parapet */}
          <mesh position={[0, 0.55, -halfD - 0.1]}>
            <boxGeometry args={[building.width + 0.6, 0.5, 0.3]} />
            <meshStandardMaterial color="#1e293b" metalness={0.6} roughness={0.35} />
          </mesh>
          {/* Solar panel array */}
          {[-5, 0, 5].map((sx) => (
            <mesh key={sx} position={[sx, 0.52, -2.5]} rotation={[0.22, 0, 0]} castShadow>
              <boxGeometry args={[3.6, 0.08, 4.2]} />
              <meshStandardMaterial color="#1d4ed8" metalness={0.85} roughness={0.18} />
            </mesh>
          ))}
        </group>
      )}
    </group>
  );
}
