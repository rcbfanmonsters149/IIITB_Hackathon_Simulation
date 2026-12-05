import { X, Building2, UserCheck, Compass } from 'lucide-react';
import type { BuildingSpec, UserProfile } from '../types/campus';

interface SimulationMenuModalProps {
  users: UserProfile[];
  activeUser: UserProfile;
  buildings: BuildingSpec[];
  onSelectUser: (userId: string) => void;
  onTeleportToBuilding: (buildingId: string) => void;
  onClose: () => void;
}

export function SimulationMenuModal({
  users,
  activeUser,
  buildings,
  onSelectUser,
  onTeleportToBuilding,
  onClose,
}: SimulationMenuModalProps) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 backdrop-blur-md p-6">
      <div className="hud-panel rounded-2xl max-w-3xl w-full p-6 border border-slate-700/70">
        <div className="flex items-center justify-between border-b border-slate-800 pb-4">
          <div>
            <h2 className="text-lg font-bold text-white">Simulation Menu</h2>
            <p className="text-xs text-slate-400">
              Switch active user identity, fast-travel to campus buildings, or resume exploration.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 bg-slate-800/80 hover:bg-slate-700 text-slate-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2.5 flex items-center gap-1.5">
              <UserCheck className="w-4 h-4 text-sky-400" />
              Switch Persona
            </h3>
            <div className="space-y-2">
              {users.map((u) => (
                <button
                  key={u.user_id}
                  type="button"
                  onClick={() => {
                    onSelectUser(u.user_id);
                    onClose();
                  }}
                  className={`w-full text-left rounded-xl px-3.5 py-2.5 border transition cursor-pointer flex items-center justify-between ${
                    u.user_id === activeUser.user_id
                      ? 'border-sky-400 bg-sky-500/15 text-white'
                      : 'border-slate-800 bg-slate-950/60 hover:border-slate-600 text-slate-300'
                  }`}
                >
                  <div>
                    <div className="text-xs font-semibold">{u.name}</div>
                    <div className="text-[11px] text-slate-400">
                      {u.permissions.authorized_buildings.join(', ') || 'None'}
                    </div>
                  </div>
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: u.badge_color }}
                  />
                </button>
              ))}
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2.5 flex items-center gap-1.5">
              <Compass className="w-4 h-4 text-emerald-400" />
              Campus Fast Travel
            </h3>
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => {
                  onTeleportToBuilding('QUAD');
                  onClose();
                }}
                className="w-full text-left rounded-xl px-3.5 py-2.5 border border-slate-800 bg-slate-950/60 hover:border-slate-600 text-slate-200 transition cursor-pointer text-xs font-semibold"
              >
                Central Campus Quad (Spawn)
              </button>
              {buildings.map((b) => (
                <button
                  key={b.building_id}
                  type="button"
                  onClick={() => {
                    onTeleportToBuilding(b.building_id);
                    onClose();
                  }}
                  className="w-full text-left rounded-xl px-3.5 py-2.5 border border-slate-800 bg-slate-950/60 hover:border-slate-600 text-slate-200 transition cursor-pointer flex items-center justify-between"
                >
                  <span className="flex items-center gap-2 text-xs font-semibold">
                    <Building2 className="w-4 h-4" style={{ color: b.accent_color }} />
                    {b.building_name}
                  </span>
                  <span className="text-[11px] text-slate-400">{b.floors_count} Floors</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-between border-t border-slate-800 pt-4">
          <span className="text-[11px] text-slate-400">
            Smart Campus Security Digital Twin · Press M for Campus Map · Esc to Resume
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold px-5 py-2 text-xs cursor-pointer"
          >
            Resume Simulation
          </button>
        </div>
      </div>
    </div>
  );
}
