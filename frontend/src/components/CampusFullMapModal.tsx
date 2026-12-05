import { useMemo, useState } from 'react';
import {
  Building2,
  DoorClosed,
  DoorOpen,
  Layers,
  MapPin,
  Navigation,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  CampusBlueprint,
  DashboardStats,
  DoorStatus,
  UserProfile,
  Vec3,
} from '../types/campus';

interface CampusFullMapModalProps {
  blueprint: CampusBlueprint;
  activeUser: UserProfile;
  playerPos: Vec3;
  doorStatuses: Record<string, DoorStatus>;
  stats: DashboardStats;
  emergencyActive: boolean;
  onTeleportToBuilding: (buildingId: string) => void;
  onClose: () => void;
}

export function CampusFullMapModal({
  blueprint,
  activeUser,
  playerPos,
  doorStatuses,
  stats,
  emergencyActive,
  onTeleportToBuilding,
  onClose,
}: CampusFullMapModalProps) {
  const [selectedBuildingId, setSelectedBuildingId] = useState<string>(
    blueprint.buildings[0]?.building_id ?? 'ELEC',
  );
  const [selectedFloor, setSelectedFloor] = useState<number>(0);

  const selectedBuilding = useMemo(
    () => blueprint.buildings.find((b) => b.building_id === selectedBuildingId) ?? blueprint.buildings[0],
    [blueprint.buildings, selectedBuildingId],
  );

  const floorObj = useMemo(
    () =>
      selectedBuilding.floors.find((f) => f.floor_number === selectedFloor) ??
      selectedBuilding.floors[0],
    [selectedBuilding, selectedFloor],
  );

  const extent = 60;
  const svgSize = 440;
  const toSvg = (wx: number, wz: number) => ({
    x: ((wx + extent) / (extent * 2)) * svgSize,
    y: ((wz + extent) / (extent * 2)) * svgSize,
  });
  const pSvg = toSvg(playerPos.x, playerPos.z);

  const isBuildingAuthorized = activeUser.permissions.authorized_buildings.includes(
    selectedBuilding.building_id,
  );
  const allowedFloors =
    activeUser.permissions.authorized_floors[selectedBuilding.building_id] ?? [];
  const isFloorAuthorized =
    isBuildingAuthorized && allowedFloors.includes(floorObj.floor_number);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/88 backdrop-blur-lg p-6">
      <div className="hud-panel rounded-2xl max-w-6xl w-full max-h-[90vh] flex flex-col overflow-hidden border border-slate-700/70">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-900/90">
          <div className="flex items-center gap-3">
            <MapPin className="w-5 h-5 text-sky-400" />
            <div>
              <h2 className="text-base font-bold text-white">
                Interactive Campus Map &amp; Building Floor Inspector
              </h2>
              <p className="text-xs text-slate-400">
                Active Clearance Perspective: <span className="text-white font-semibold">{activeUser.name}</span> · Green = Authorized · Red = Restricted
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-6 p-6 overflow-y-auto">
          {/* Left: Interactive Campus Vector Map */}
          <div className="lg:col-span-6 flex flex-col items-center justify-center rounded-2xl bg-slate-950/90 border border-slate-800 p-4">
            <svg
              width={svgSize}
              height={svgSize}
              viewBox={`0 0 ${svgSize} ${svgSize}`}
              className="max-w-full h-auto"
            >
              {/* Grid lines */}
              <line x1={svgSize / 2} y1={20} x2={svgSize / 2} y2={svgSize - 20} stroke="#1e293b" strokeWidth={12} />
              <line x1={30} y1={svgSize / 2} x2={svgSize - 30} y2={svgSize / 2} stroke="#1e293b" strokeWidth={12} />
              <line x1={55} y1={132} x2={svgSize - 55} y2={132} stroke="#1e293b" strokeWidth={10} />
              <circle cx={svgSize / 2} cy={svgSize / 2} r={44} fill="#0f172a" stroke="#38bdf8" strokeOpacity={0.45} strokeWidth={2} />
              <text x={svgSize / 2} y={svgSize / 2 + 4} textAnchor="middle" fontSize="11" fill="#94a3b8" fontWeight="600">
                QUAD
              </text>

              {blueprint.buildings.map((b) => {
                const wb = b.world_bounds;
                const tl = toSvg(wb.minX, wb.minZ);
                const br = toSvg(wb.maxX, wb.maxZ);
                const w = br.x - tl.x;
                const h = br.y - tl.y;
                const auth = activeUser.permissions.authorized_buildings.includes(b.building_id);
                const isSel = b.building_id === selectedBuilding.building_id;
                const occ = stats.building_occupancy[b.building_id] ?? 0;

                return (
                  <g
                    key={b.building_id}
                    onClick={() => {
                      setSelectedBuildingId(b.building_id);
                      setSelectedFloor(0);
                    }}
                    className="cursor-pointer"
                  >
                    <rect
                      x={tl.x}
                      y={tl.y}
                      width={w}
                      height={h}
                      rx={6}
                      fill={auth ? 'rgba(34, 197, 94, 0.22)' : 'rgba(239, 68, 68, 0.22)'}
                      stroke={isSel ? '#38bdf8' : auth ? '#22c55e' : '#ef4444'}
                      strokeWidth={isSel ? 3 : 1.6}
                    />
                    <text
                      x={tl.x + w / 2}
                      y={tl.y + h / 2 - 4}
                      textAnchor="middle"
                      fontSize="12"
                      fontWeight="700"
                      fill="#ffffff"
                    >
                      {b.short_code}
                    </text>
                    <text
                      x={tl.x + w / 2}
                      y={tl.y + h / 2 + 12}
                      textAnchor="middle"
                      fontSize="9.5"
                      fill={auth ? '#86efac' : '#fda4af'}
                    >
                      {b.floors_count}F · {occ} inside
                    </text>
                  </g>
                );
              })}

              {/* Emergency Exits when fire alarm active */}
              {emergencyActive &&
                blueprint.doors
                  .filter((d) => d.is_emergency_exit)
                  .map((d) => {
                    const dp = toSvg(d.world_pos.x, d.world_pos.z);
                    return (
                      <g key={d.door_id}>
                        <circle cx={dp.x} cy={dp.y} r={6} fill="#10b981" stroke="#ffffff" strokeWidth={1.5} />
                      </g>
                    );
                  })}

              {/* Player Marker */}
              <circle cx={pSvg.x} cy={pSvg.y} r={6.5} fill="#38bdf8" stroke="#ffffff" strokeWidth={2} />
            </svg>
          </div>

          {/* Right: Building Floor & Lab Inspector */}
          <div className="lg:col-span-6 flex flex-col gap-4">
            <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Building2 className="w-4 h-4" style={{ color: selectedBuilding.accent_color }} />
                  <h3 className="text-sm font-bold text-white">{selectedBuilding.building_name}</h3>
                </div>
                <div className="mt-1 flex items-center gap-2 text-xs">
                  <span
                    className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold ${
                      isBuildingAuthorized
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-rose-500/20 text-rose-300'
                    }`}
                  >
                    {isBuildingAuthorized ? (
                      <ShieldCheck className="w-3 h-3" />
                    ) : (
                      <ShieldAlert className="w-3 h-3" />
                    )}
                    Building {isBuildingAuthorized ? 'Authorized' : 'Restricted'}
                  </span>
                  <span className="text-slate-400">
                    Occupancy: {stats.building_occupancy[selectedBuilding.building_id] ?? 0}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  onTeleportToBuilding(selectedBuilding.building_id);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold px-3.5 py-2 text-xs cursor-pointer"
              >
                <Navigation className="w-3.5 h-3.5" />
                Teleport Here
              </button>
            </div>

            {/* Floor Tabs */}
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-slate-400" />
              {selectedBuilding.floors.map((fl) => {
                const flAllowed = isBuildingAuthorized && allowedFloors.includes(fl.floor_number);
                return (
                  <button
                    key={fl.floor_id}
                    type="button"
                    onClick={() => setSelectedFloor(fl.floor_number)}
                    className={`rounded-xl px-3.5 py-2 text-xs font-semibold border transition cursor-pointer flex items-center gap-1.5 ${
                      floorObj.floor_number === fl.floor_number
                        ? 'bg-sky-500 text-slate-950 border-sky-400'
                        : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    <span
                      className={`h-2 w-2 rounded-full ${flAllowed ? 'bg-emerald-400' : 'bg-rose-500'}`}
                    />
                    {fl.label}
                  </button>
                );
              })}
            </div>

            {/* Floor Laboratories & Doors List */}
            <div className="space-y-2.5 overflow-y-auto pr-1">
              <div className="text-xs text-slate-400 flex items-center justify-between">
                <span>
                  Floor {floorObj.floor_number} Clearance:{' '}
                  <strong className={isFloorAuthorized ? 'text-emerald-400' : 'text-rose-400'}>
                    {isFloorAuthorized ? 'AUTHORIZED' : 'RESTRICTED FLOOR'}
                  </strong>
                </span>
                {floorObj.restricted_gate_door_id && (
                  <span className="text-[11px] text-amber-300 font-semibold">
                    Protected by Airlock: {floorObj.restricted_gate_door_id}
                  </span>
                )}
              </div>

              {floorObj.labs.map((lab) => {
                const labAllowed =
                  isFloorAuthorized &&
                  activeUser.permissions.authorized_labs.includes(lab.lab_id);
                const doorStatus = doorStatuses[lab.door_id] ?? 'LOCKED';
                const occ = stats.lab_occupancy[lab.lab_id] ?? 0;

                return (
                  <div
                    key={lab.lab_id}
                    className={`rounded-xl border p-3.5 flex items-center justify-between gap-3 ${
                      labAllowed
                        ? 'border-emerald-500/35 bg-emerald-500/10'
                        : 'border-rose-500/35 bg-rose-500/10'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-bold text-white">{lab.laboratory_name}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        {lab.security_level} · Door: {lab.door_id} · Occupants: {occ}
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                          labAllowed
                            ? 'bg-emerald-500/25 text-emerald-200'
                            : 'bg-rose-500/25 text-rose-200'
                        }`}
                      >
                        {labAllowed ? 'AUTHORIZED' : 'RESTRICTED'}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[10px] text-slate-300">
                        {doorStatus === 'UNLOCKED' ? (
                          <DoorOpen className="w-3 h-3 text-emerald-400" />
                        ) : (
                          <DoorClosed className="w-3 h-3 text-slate-400" />
                        )}
                        {doorStatus}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
