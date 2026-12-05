import { Maximize2 } from 'lucide-react';
import type { CampusBlueprint, UserProfile, Vec3 } from '../types/campus';
import type { PlayerLocationInfo } from '../physics/collisionEngine';

interface CampusMinimapProps {
  blueprint: CampusBlueprint;
  activeUser: UserProfile;
  playerPos: Vec3;
  playerYaw: number;
  playerLocation: PlayerLocationInfo;
  emergencyActive: boolean;
  onExpandMap: () => void;
}

export function CampusMinimap({
  blueprint,
  activeUser,
  playerPos,
  playerYaw,
  playerLocation,
  emergencyActive,
  onExpandMap,
}: CampusMinimapProps) {
  const extent = 60; // maps [-60, +60] into [0, 180] SVG
  const size = 180;
  const toSvg = (wx: number, wz: number) => ({
    x: ((wx + extent) / (extent * 2)) * size,
    y: ((wz + extent) / (extent * 2)) * size,
  });

  const pSvg = toSvg(playerPos.x, playerPos.z);
  const insideBuilding = playerLocation.building;

  return (
    <div className="pointer-events-auto hud-panel rounded-2xl p-2.5 w-[204px] border border-slate-700/70">
      <div className="flex items-center justify-between mb-1.5 px-0.5">
        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-300">
          {insideBuilding ? `${insideBuilding.short_code} · Floor ${playerLocation.floorNumber}` : 'Campus Minimap'}
        </span>
        <button
          type="button"
          onClick={onExpandMap}
          title="Open Full Campus Map (M)"
          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 bg-slate-800 hover:bg-slate-700 text-[10px] font-semibold text-sky-300 cursor-pointer"
        >
          <Maximize2 className="w-2.5 h-2.5" />
          Map
        </button>
      </div>

      <div className="relative rounded-xl overflow-hidden bg-slate-950 border border-slate-800">
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="block">
          {/* Campus roads / cross avenues */}
          <line x1={90} y1={10} x2={90} y2={170} stroke="#1e293b" strokeWidth={7} />
          <line x1={15} y1={90} x2={165} y2={90} stroke="#1e293b" strokeWidth={7} />
          <line x1={25} y1={54} x2={155} y2={54} stroke="#1e293b" strokeWidth={5} />
          <circle cx={90} cy={90} r={18} fill="#0f172a" stroke="#38bdf8" strokeOpacity={0.4} strokeWidth={1.2} />

          {/* Buildings & Labs */}
          {blueprint.buildings.map((b) => {
            const wb = b.world_bounds;
            const tl = toSvg(wb.minX, wb.minZ);
            const br = toSvg(wb.maxX, wb.maxZ);
            const w = br.x - tl.x;
            const h = br.y - tl.y;

            const isBuildingAuth = activeUser.permissions.authorized_buildings.includes(b.building_id);
            const fill = isBuildingAuth ? 'rgba(34, 197, 94, 0.22)' : 'rgba(239, 68, 68, 0.22)';
            const stroke = isBuildingAuth ? '#22c55e' : '#ef4444';

            const floorLabs =
              insideBuilding?.building_id === b.building_id
                ? blueprint.labs.filter(
                    (l) => l.building_id === b.building_id && l.floor_number === playerLocation.floorNumber,
                  )
                : [];

            return (
              <g key={b.building_id}>
                <rect
                  x={tl.x}
                  y={tl.y}
                  width={w}
                  height={h}
                  rx={3}
                  fill={fill}
                  stroke={stroke}
                  strokeWidth={insideBuilding?.building_id === b.building_id ? 1.8 : 1.1}
                />
                {floorLabs.map((lab) => {
                  const lb = lab.bounds_world;
                  const ltl = toSvg(lb.minX, lb.minZ);
                  const lbr = toSvg(lb.maxX, lb.maxZ);
                  const authFloors = activeUser.permissions.authorized_floors[b.building_id] ?? [];
                  const labAllowed =
                    isBuildingAuth &&
                    authFloors.includes(lab.floor_number) &&
                    activeUser.permissions.authorized_labs.includes(lab.lab_id);
                  return (
                    <rect
                      key={lab.lab_id}
                      x={ltl.x}
                      y={ltl.y}
                      width={lbr.x - ltl.x}
                      height={lbr.y - ltl.y}
                      fill={labAllowed ? 'rgba(16, 185, 129, 0.45)' : 'rgba(244, 63, 94, 0.45)'}
                      stroke={labAllowed ? '#34d399' : '#fb7185'}
                      strokeWidth={0.7}
                    />
                  );
                })}
                <text
                  x={tl.x + w / 2}
                  y={tl.y + h / 2 + 2.5}
                  textAnchor="middle"
                  fontSize="7.5"
                  fontWeight="700"
                  fill="#e2e8f0"
                >
                  {b.short_code}
                </text>
              </g>
            );
          })}

          {/* Emergency exits highlighted when alarm active */}
          {emergencyActive &&
            blueprint.doors
              .filter((d) => d.is_emergency_exit)
              .map((d) => {
                const dp = toSvg(d.world_pos.x, d.world_pos.z);
                return (
                  <circle
                    key={d.door_id}
                    cx={dp.x}
                    cy={dp.y}
                    r={3.8}
                    fill="#10b981"
                    stroke="#ffffff"
                    strokeWidth={1}
                  />
                );
              })}

          {/* Directional Player Marker */}
          <g transform={`translate(${pSvg.x}, ${pSvg.y}) rotate(${(-playerYaw * 180) / Math.PI + 180})`}>
            <polygon points="0,-6 4.2,4.5 0,2.2 -4.2,4.5" fill="#38bdf8" stroke="#ffffff" strokeWidth={0.9} />
          </g>
        </svg>
      </div>

      <div className="mt-1.5 flex items-center justify-between text-[9px] text-slate-400 px-0.5">
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-sm bg-emerald-500" /> Authorized
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-sm bg-rose-500" /> Restricted
        </span>
        <span className="text-sky-300 font-semibold">[M]</span>
      </div>
    </div>
  );
}
