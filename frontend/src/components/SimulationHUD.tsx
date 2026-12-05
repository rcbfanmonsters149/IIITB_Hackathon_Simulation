import {
  Building2,
  DoorOpen,
  SlidersHorizontal,
  ArrowUpDown,
  MapPin,
  Cpu,
  Shield,
  Volume2,
  VolumeX,
  Flame,
  Map as MapIcon,
} from 'lucide-react';
import type {
  AccessDecisionResponse,
  BuildingSpec,
  HardwareState,
  HardwareStateUpdate,
  OccupantRecord,
  UserProfile,
  Vec3,
} from '../types/campus';
import type { PlayerLocationInfo } from '../physics/collisionEngine';
import { DoorAuthScannerPanel } from './DoorAuthScannerPanel';
import { HardwareTestPanel } from './HardwareTestPanel';
import { CampusMinimap } from './CampusMinimap';
import rawBlueprint from '@shared/campus_blueprint.json';
import type { CampusBlueprint } from '../types/campus';

const blueprint = rawBlueprint as CampusBlueprint;

interface SimulationHUDProps {
  activeUser: UserProfile;
  users: UserProfile[];
  buildings: BuildingSpec[];
  playerPos: Vec3;
  playerYaw: number;
  playerLocation: PlayerLocationInfo;
  backendOnline: boolean;
  lastDecision: AccessDecisionResponse | null;
  isRequestingAccess: boolean;
  scanningDoorLabel: string | null;
  hardwareState: HardwareState;
  showHardwarePanel: boolean;
  autoDistanceRssi: boolean;
  tailgaterEnabled: boolean;
  emergencyActive: boolean;
  occupantsInsideBuildings: OccupantRecord[];
  activeAlertsCount: number;
  soundMuted: boolean;
  onToggleSoundMuted: () => void;
  onToggleHardwarePanel: () => void;
  onToggleAutoDistanceRssi: (enabled: boolean) => void;
  onToggleTailgater: () => void;
  onSimulateTamper: () => void;
  onToggleEmergency: () => void;
  onUpdateHardware: (patch: HardwareStateUpdate) => void;
  onProbeUnoQ: () => Promise<void>;
  onDismissDecision: () => void;
  onSelectUser: (userId: string) => void;
  onInteract: () => void;
  onElevatorFloorSelect: (building: BuildingSpec, targetFloor: number) => void;
  onTeleportToBuilding: (buildingId: string) => void;
  onOpenFullMap: () => void;
  onSwitchToAdmin: () => void;
  onOpenMenu: () => void;
}

export function SimulationHUD({
  activeUser,
  users,
  buildings,
  playerPos,
  playerYaw,
  playerLocation,
  backendOnline,
  lastDecision,
  isRequestingAccess,
  scanningDoorLabel,
  hardwareState,
  showHardwarePanel,
  autoDistanceRssi,
  tailgaterEnabled,
  emergencyActive,
  occupantsInsideBuildings,
  activeAlertsCount,
  soundMuted,
  onToggleSoundMuted,
  onToggleHardwarePanel,
  onToggleAutoDistanceRssi,
  onToggleTailgater,
  onSimulateTamper,
  onToggleEmergency,
  onUpdateHardware,
  onProbeUnoQ,
  onDismissDecision,
  onSelectUser,
  onInteract,
  onElevatorFloorSelect,
  onTeleportToBuilding,
  onOpenFullMap,
  onSwitchToAdmin,
  onOpenMenu,
}: SimulationHUDProps) {
  const nearestDoor = playerLocation.nearestDoor?.door ?? null;
  const activeBuilding = playerLocation.building;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4">
      {/* Top Bar */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        {/* Top-Left: Active User & Current Building / Lab */}
        <div className="pointer-events-auto hud-panel rounded-xl px-4 py-3 flex flex-col gap-2 max-w-md">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span
              className="h-3 w-3 rounded-full shrink-0"
              style={{ backgroundColor: activeUser.badge_color }}
            />
            <select
              aria-label="Active simulation user"
              value={activeUser.user_id}
              onChange={(e) => onSelectUser(e.target.value)}
              className="bg-slate-900/90 border border-slate-700 rounded-lg px-2.5 py-1 text-xs font-semibold text-white focus:outline-none focus:border-sky-400 cursor-pointer"
            >
              {users.map((u) => (
                <option key={u.user_id} value={u.user_id}>
                  {u.name} ({u.role})
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={onToggleHardwarePanel}
              title="Toggle Hardware Simulation Test Panel"
              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold tracking-wider border cursor-pointer transition ${
                showHardwarePanel
                  ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                  : 'bg-amber-500/15 border-amber-400/30 text-amber-300 hover:bg-amber-500/25'
              }`}
            >
              <Cpu className="w-3 h-3" />
              {hardwareState.is_simulated ? 'SIMULATED' : 'UNO Q'}
            </button>

            <span
              className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                backendOnline ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              <span className={`h-2 w-2 rounded-full ${backendOnline ? 'bg-emerald-400' : 'bg-rose-400'}`} />
              {backendOnline ? 'API' : 'Offline'}
            </span>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-300 border-t border-slate-800/80 pt-2">
            <MapPin className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span className="font-medium truncate">{playerLocation.zoneLabel}</span>
          </div>
        </div>

        {/* Top-Right: Quick Building Jump, Admin Mode & Menu */}
        <div className="pointer-events-auto hud-panel rounded-xl px-3 py-2 flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onTeleportToBuilding('QUAD')}
            className="rounded-lg px-2.5 py-1.5 text-[11px] font-medium bg-slate-800/80 hover:bg-slate-700 text-slate-200 transition cursor-pointer"
          >
            Quad
          </button>
          {buildings.map((b) => (
            <button
              key={b.building_id}
              type="button"
              onClick={() => onTeleportToBuilding(b.building_id)}
              title={`Teleport outside ${b.building_name}`}
              className="rounded-lg px-2.5 py-1.5 text-[11px] font-semibold bg-slate-800/80 hover:bg-slate-700 text-slate-100 border border-slate-700/70 transition cursor-pointer flex items-center gap-1"
            >
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: b.accent_color }} />
              {b.short_code}
            </button>
          ))}

          <button
            type="button"
            onClick={onOpenFullMap}
            title="Open Full Campus Map (M)"
            className="rounded-lg px-2.5 py-1.5 text-[11px] font-semibold bg-slate-800/80 hover:bg-slate-700 text-sky-300 border border-slate-700/70 transition cursor-pointer flex items-center gap-1"
          >
            <MapIcon className="w-3.5 h-3.5" />
            Map
          </button>

          <button
            type="button"
            onClick={onSwitchToAdmin}
            className="ml-1 rounded-lg px-3 py-1.5 text-[11px] font-semibold bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/45 text-indigo-200 transition cursor-pointer flex items-center gap-1.5"
          >
            <Shield className="w-3.5 h-3.5" />
            Admin SOC
            {activeAlertsCount > 0 && (
              <span className="rounded-full bg-rose-500 text-white px-1.5 text-[10px] font-bold animate-pulse">
                {activeAlertsCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onToggleSoundMuted}
            title={soundMuted ? 'Unmute audio feedback' : 'Mute audio feedback'}
            className="rounded-lg p-1.5 bg-slate-800/80 hover:bg-slate-700 text-slate-300 transition cursor-pointer"
          >
            {soundMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5 text-sky-400" />}
          </button>

          <button
            type="button"
            onClick={onOpenMenu}
            className="rounded-lg px-3 py-1.5 text-[11px] font-semibold bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-200 transition cursor-pointer flex items-center gap-1.5"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Menu
          </button>
        </div>
      </div>

      {/* Emergency Evacuation Banner */}
      {emergencyActive && (
        <div className="mx-auto pointer-events-auto rounded-xl bg-rose-950/90 border border-rose-500 px-5 py-2.5 flex items-center gap-3 shadow-lg shadow-rose-900/50 animate-pulse">
          <Flame className="w-5 h-5 text-rose-400 shrink-0" />
          <div className="text-xs">
            <div className="font-extrabold tracking-wider text-rose-200">
              FIRE ALARM ACTIVE · EMERGENCY EXITS UNLOCKED
            </div>
            <div className="text-[11px] text-emerald-300">
              Follow green evacuation arrows to rear exits · {occupantsInsideBuildings.length} occupant(s) inside buildings
            </div>
          </div>
        </div>
      )}

      {/* Middle Row: Left Hardware Simulation Test Panel + Right Animated Door Auth Scanner */}
      <div className="flex items-start justify-between gap-4 my-auto">
        <div>
          {showHardwarePanel && (
            <HardwareTestPanel
              hardwareState={hardwareState}
              nearestDoorDistanceM={playerLocation.nearestDoor?.distance ?? null}
              nearestDoorLabel={nearestDoor?.label ?? null}
              autoDistanceRssi={autoDistanceRssi}
              tailgaterEnabled={tailgaterEnabled}
              emergencyActive={emergencyActive}
              onToggleAutoDistanceRssi={onToggleAutoDistanceRssi}
              onToggleTailgater={onToggleTailgater}
              onSimulateTamper={onSimulateTamper}
              onToggleEmergency={onToggleEmergency}
              onUpdateHardware={onUpdateHardware}
              onProbeUnoQ={onProbeUnoQ}
            />
          )}
        </div>

        <div>
          <DoorAuthScannerPanel
            isScanning={isRequestingAccess}
            scanningDoorLabel={scanningDoorLabel}
            decision={lastDecision}
            onDismiss={onDismissDecision}
          />
        </div>
      </div>

      {/* Bottom Area: Left Minimap + Center Door Prompt / Elevator + Controls Hint */}
      <div className="flex items-end justify-between gap-4">
        <CampusMinimap
          blueprint={blueprint}
          activeUser={activeUser}
          playerPos={playerPos}
          playerYaw={playerYaw}
          playerLocation={playerLocation}
          emergencyActive={emergencyActive}
          onExpandMap={onOpenFullMap}
        />

        <div className="flex-1 flex flex-col items-center gap-2.5">
          {playerLocation.inElevator && activeBuilding && (
            <div className="pointer-events-auto hud-panel rounded-xl px-4 py-2.5 flex items-center gap-3 border-sky-400/40">
              <ArrowUpDown className="w-4 h-4 text-sky-400" />
              <span className="text-xs font-semibold text-white">
                {activeBuilding.short_code} Elevator · Select Floor:
              </span>
              <div className="flex items-center gap-1.5">
                {activeBuilding.floors.map((fl) => {
                  const isCurrent = fl.floor_number === playerLocation.floorNumber;
                  return (
                    <button
                      key={fl.floor_id}
                      type="button"
                      onClick={() => onElevatorFloorSelect(activeBuilding, fl.floor_number)}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                        isCurrent
                          ? 'bg-sky-500 text-slate-950'
                          : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                      }`}
                    >
                      F{fl.floor_number}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {nearestDoor && (
            <button
              type="button"
              onClick={onInteract}
              disabled={isRequestingAccess}
              className="pointer-events-auto hud-panel rounded-xl px-5 py-2.5 flex items-center gap-3 border-sky-400/50 hover:border-sky-300 transition cursor-pointer"
            >
              <DoorOpen className="w-4 h-4 text-sky-400" />
              <div className="text-left">
                <div className="text-xs font-semibold text-white">
                  {isRequestingAccess ? 'Authenticating...' : 'Press E to request access'}
                </div>
                <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                  <Building2 className="w-3 h-3" />
                  {nearestDoor.label} · Floor {nearestDoor.floor_number}
                </div>
              </div>
            </button>
          )}

          <div className="hud-panel rounded-full px-4 py-1.5 text-[11px] text-slate-400">
            WASD Move · Mouse Drag Orbit · Scroll Zoom · Shift Run · Space Jump · E Interact · M Map · Esc Menu
          </div>
        </div>

        <div className="w-[204px] hidden lg:block" />
      </div>
    </div>
  );
}
