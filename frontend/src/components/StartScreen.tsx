import { Shield, UserCheck, Building2, Radio, Play, Keyboard } from 'lucide-react';
import type { UserProfile } from '../types/campus';

interface StartScreenProps {
  users: UserProfile[];
  selectedUserId: string;
  backendOnline: boolean;
  onSelectUser: (userId: string) => void;
  onStart: () => void;
}

export function StartScreen({
  users,
  selectedUserId,
  backendOnline,
  onSelectUser,
  onStart,
}: StartScreenProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/92 backdrop-blur-xl p-6 overflow-y-auto">
      <div className="max-w-5xl w-full rounded-2xl border border-slate-700/60 bg-slate-900/90 shadow-2xl p-8">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-6">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-sky-500/15 border border-sky-400/30 px-3 py-1 text-xs font-semibold tracking-wider text-sky-300 uppercase mb-3">
              <Shield className="w-3.5 h-3.5" />
              Arduino UNO Q · Face + BLE Security Digital Twin
            </div>
            <h1 className="text-3xl font-bold tracking-tight text-white">
              3D Smart Campus Access-Control Simulation
            </h1>
            <p className="text-slate-400 mt-1.5 text-sm max-w-2xl">
              Explore a 5-building university campus in real-time 3D. Approach smart doors, move across
              floors via stairs or elevators, and test building &amp; laboratory authorization policies.
            </p>
          </div>
          <div className="flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-950/70 px-3.5 py-2 text-xs">
            <span
              className={`h-2.5 w-2.5 rounded-full ${backendOnline ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`}
            />
            <span className="text-slate-300 font-medium">
              {backendOnline ? 'FastAPI Backend Connected' : 'Connecting / Fallback Local'}
            </span>
          </div>
        </div>

        <div className="mt-6">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3 flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-sky-400" />
            Select Demonstration Identity
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {users.map((user) => {
              const selected = user.user_id === selectedUserId;
              const isExpired = new Date(user.permissions.valid_until).getTime() < Date.now();
              return (
                <button
                  key={user.user_id}
                  type="button"
                  onClick={() => onSelectUser(user.user_id)}
                  className={`text-left rounded-xl p-4 border transition-all cursor-pointer ${
                    selected
                      ? 'border-sky-400 bg-sky-500/15 ring-2 ring-sky-400/30'
                      : 'border-slate-800 bg-slate-950/60 hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-white text-sm">{user.name}</span>
                    <span
                      className="h-3 w-3 rounded-full shrink-0"
                      style={{ backgroundColor: user.badge_color }}
                    />
                  </div>
                  <div className="mt-1 flex items-center gap-2 text-xs text-slate-400">
                    <span>{user.role}</span>
                    {isExpired && (
                      <span className="rounded bg-rose-500/20 border border-rose-400/40 px-1.5 py-0.5 text-[10px] font-semibold text-rose-300">
                        EXPIRED
                      </span>
                    )}
                  </div>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {user.permissions.authorized_buildings.map((b) => (
                      <span
                        key={b}
                        className="inline-flex items-center gap-1 rounded bg-slate-800/90 px-2 py-0.5 text-[11px] font-medium text-slate-200"
                      >
                        <Building2 className="w-3 h-3 text-sky-400" />
                        {b}
                      </span>
                    ))}
                  </div>
                  <p className="mt-2 text-[11px] text-slate-400">
                    {user.permissions.authorized_labs.length} authorized labs
                    {user.ble_mac ? ` · BLE ${user.ble_mac}` : ''}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4 items-center rounded-xl border border-slate-800 bg-slate-950/70 p-4">
          <div className="flex items-start gap-3 text-xs text-slate-300">
            <Keyboard className="w-5 h-5 text-sky-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold text-slate-100">3D Simulation Controls</p>
              <p className="text-slate-400">
                <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-200">W A S D</kbd> Move ·{' '}
                <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-200">Mouse Drag</kbd> Orbit Camera ·{' '}
                <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-200">Shift</kbd> Run ·{' '}
                <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-200">Space</kbd> Jump ·{' '}
                <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-200">E</kbd> Door / Elevator ·{' '}
                <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-200">Esc</kbd> Menu
              </p>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3">
            <div className="text-right text-[11px] text-slate-400">
              <div className="inline-flex items-center gap-1 text-amber-300 font-medium">
                <Radio className="w-3.5 h-3.5" />
                SIMULATED HARDWARE MODE
              </div>
              <div>Backend authoritative access engine active</div>
            </div>
            <button
              type="button"
              onClick={onStart}
              className="inline-flex items-center gap-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold px-6 py-3 text-sm transition cursor-pointer shadow-lg shadow-sky-500/25"
            >
              <Play className="w-4 h-4 fill-current" />
              Enter 3D Campus
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
