import { Cpu, Radio, ScanFace, Smartphone, Wifi, Sparkles, ChevronDown, ChevronUp, Users, Flame, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import type {
  BlePhoneStatus,
  FaceRecognitionStatus,
  HardwareMode,
  HardwareState,
  HardwareStateUpdate,
  ProximityZoneStatus,
} from '../types/campus';

interface HardwareTestPanelProps {
  hardwareState: HardwareState;
  nearestDoorDistanceM: number | null;
  nearestDoorLabel: string | null;
  autoDistanceRssi: boolean;
  tailgaterEnabled: boolean;
  emergencyActive: boolean;
  onToggleAutoDistanceRssi: (enabled: boolean) => void;
  onToggleTailgater: () => void;
  onSimulateTamper: () => void;
  onToggleEmergency: () => void;
  onUpdateHardware: (patch: HardwareStateUpdate) => void;
  onProbeUnoQ: () => Promise<void>;
}

export function HardwareTestPanel({
  hardwareState,
  nearestDoorDistanceM,
  nearestDoorLabel,
  autoDistanceRssi,
  tailgaterEnabled,
  emergencyActive,
  onToggleAutoDistanceRssi,
  onToggleTailgater,
  onSimulateTamper,
  onToggleEmergency,
  onUpdateHardware,
  onProbeUnoQ,
}: HardwareTestPanelProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [probing, setProbing] = useState(false);

  const handleProbe = async () => {
    setProbing(true);
    try {
      await onProbeUnoQ();
    } finally {
      setProbing(false);
    }
  };

  return (
    <div className="pointer-events-auto hud-panel rounded-2xl w-80 overflow-hidden border border-slate-700/70">
      <button
        type="button"
        onClick={() => setCollapsed((p) => !p)}
        className="w-full flex items-center justify-between px-4 py-2.5 bg-slate-900/90 border-b border-slate-800 cursor-pointer"
      >
        <div className="flex items-center gap-2">
          <Cpu className="w-4 h-4 text-amber-400" />
          <span className="text-xs font-bold tracking-wide text-white">Hardware Test Panel</span>
          <span className="rounded bg-amber-500/20 border border-amber-400/40 px-1.5 py-0.5 text-[9px] font-bold text-amber-300">
            {hardwareState.is_simulated ? 'SIMULATED' : 'UNO Q LIVE'}
          </span>
        </div>
        {collapsed ? (
          <ChevronUp className="w-4 h-4 text-slate-400" />
        ) : (
          <ChevronDown className="w-4 h-4 text-slate-400" />
        )}
      </button>

      {!collapsed && (
        <div className="p-3.5 space-y-3 text-xs max-h-[65vh] overflow-y-auto">
          {/* Hardware Abstraction Mode Switch */}
          <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-2.5 space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-400 font-semibold">Hardware Mode</span>
              <span
                className={`font-semibold ${
                  hardwareState.uno_q_connected ? 'text-emerald-400' : 'text-slate-400'
                }`}
              >
                UNO Q: {hardwareState.uno_q_connected ? 'Connected' : 'Standby'}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {(['SIMULATED', 'UNO_Q_BRIDGE'] as HardwareMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onUpdateHardware({ mode })}
                  className={`rounded-lg py-1.5 text-[11px] font-semibold border transition cursor-pointer ${
                    hardwareState.mode === mode
                      ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {mode === 'SIMULATED' ? 'Mock (SIMULATED)' : 'Arduino UNO Q'}
                </button>
              ))}
            </div>
            {hardwareState.mode === 'UNO_Q_BRIDGE' && (
              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-[10px] text-slate-400 truncate">{hardwareState.uno_q_url}</span>
                <button
                  type="button"
                  onClick={handleProbe}
                  disabled={probing}
                  className="inline-flex items-center gap-1 rounded bg-slate-800 hover:bg-slate-700 px-2 py-1 text-[10px] font-semibold text-sky-300 cursor-pointer shrink-0"
                >
                  <Wifi className="w-3 h-3" />
                  {probing ? 'Probing...' : 'Probe UNO Q'}
                </button>
              </div>
            )}
          </div>

          {/* Face Recognition Input */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="flex items-center gap-1.5 font-semibold text-slate-300">
                <ScanFace className="w-3.5 h-3.5 text-sky-400" />
                Face Recognition
              </span>
              <span className="text-[10px] font-semibold text-amber-300">
                SIMULATED · {(hardwareState.simulated_confidence * 100).toFixed(0)}%
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  ['MATCHED', 'Matched'],
                  ['NOT_MATCHED', 'Mismatch'],
                  ['UNKNOWN_PERSON', 'Unknown'],
                ] as Array<[FaceRecognitionStatus, string]>
              ).map(([val, lbl]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => onUpdateHardware({ face_status: val })}
                  className={`rounded-lg py-1.5 px-1 text-[10px] font-semibold border transition cursor-pointer ${
                    hardwareState.face_status === val
                      ? val === 'MATCHED'
                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                        : 'bg-rose-500/20 border-rose-400 text-rose-200'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
            <input
              aria-label="Simulated face confidence"
              type="range"
              min={0.1}
              max={0.95}
              step={0.02}
              value={hardwareState.simulated_confidence}
              onChange={(e) => onUpdateHardware({ simulated_confidence: Number(e.target.value) })}
              className="w-full accent-sky-400 cursor-pointer"
            />
          </div>

          {/* BLE Phone Detection Input */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="flex items-center gap-1.5 font-semibold text-slate-300">
                <Smartphone className="w-3.5 h-3.5 text-indigo-400" />
                BLE Phone Detection
              </span>
              <span className="text-[10px] font-semibold text-amber-300">SIMULATED</span>
            </div>
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  ['AUTHORIZED_PHONE_DETECTED', 'Authorized'],
                  ['UNAUTHORIZED_PHONE_DETECTED', 'Unauth Phone'],
                  ['NO_PHONE_DETECTED', 'No Phone'],
                ] as Array<[BlePhoneStatus, string]>
              ).map(([val, lbl]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => onUpdateHardware({ ble_phone_status: val })}
                  className={`rounded-lg py-1.5 px-1 text-[10px] font-semibold border transition cursor-pointer ${
                    hardwareState.ble_phone_status === val
                      ? val === 'AUTHORIZED_PHONE_DETECTED'
                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                        : 'bg-rose-500/20 border-rose-400 text-rose-200'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          {/* BLE Proximity Input */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="flex items-center gap-1.5 font-semibold text-slate-300">
                <Radio className="w-3.5 h-3.5 text-emerald-400" />
                BLE Proximity
              </span>
              <span className="text-[10px] font-semibold text-amber-300">
                SIMULATED · {hardwareState.simulated_rssi_dbm.toFixed(0)} dBm
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  ['NEAR', 'Near (-38)'],
                  ['WITHIN_RANGE', 'In Range'],
                  ['OUT_OF_RANGE', 'Out Range'],
                ] as Array<[ProximityZoneStatus, string]>
              ).map(([val, lbl]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => {
                    onToggleAutoDistanceRssi(false);
                    onUpdateHardware({ proximity_status: val });
                  }}
                  className={`rounded-lg py-1.5 px-1 text-[10px] font-semibold border transition cursor-pointer ${
                    hardwareState.proximity_status === val
                      ? val !== 'OUT_OF_RANGE'
                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                        : 'bg-rose-500/20 border-rose-400 text-rose-200'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            <label className="flex items-center justify-between rounded-lg bg-slate-950/60 border border-slate-800 px-2.5 py-1.5 text-[10px] text-slate-300 cursor-pointer">
              <span>
                Auto-RSSI from 3D door distance
                {nearestDoorDistanceM !== null ? ` (${nearestDoorDistanceM.toFixed(1)}m)` : ''}
              </span>
              <input
                type="checkbox"
                checked={autoDistanceRssi}
                onChange={(e) => onToggleAutoDistanceRssi(e.target.checked)}
                className="accent-sky-400"
              />
            </label>
          </div>

          {/* 1-Click Scenario Presets */}
          <div className="border-t border-slate-800 pt-2.5">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
              <Sparkles className="w-3 h-3 text-sky-400" />
              Quick Hardware Test Scenarios
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  onToggleAutoDistanceRssi(false);
                  onUpdateHardware({
                    face_status: 'MATCHED',
                    ble_phone_status: 'AUTHORIZED_PHONE_DETECTED',
                    proximity_status: 'WITHIN_RANGE',
                  });
                }}
                className="rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 py-1.5 text-[10px] font-semibold text-emerald-200 cursor-pointer"
              >
                All Hardware Valid
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdateHardware({
                    face_status: 'NOT_MATCHED',
                    ble_phone_status: 'AUTHORIZED_PHONE_DETECTED',
                    proximity_status: 'WITHIN_RANGE',
                  })
                }
                className="rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 py-1.5 text-[10px] font-semibold text-slate-200 cursor-pointer"
              >
                Face Mismatch
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdateHardware({
                    face_status: 'MATCHED',
                    ble_phone_status: 'NO_PHONE_DETECTED',
                    proximity_status: 'WITHIN_RANGE',
                  })
                }
                className="rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 py-1.5 text-[10px] font-semibold text-slate-200 cursor-pointer"
              >
                Phone Missing
              </button>
              <button
                type="button"
                onClick={() => {
                  onToggleAutoDistanceRssi(false);
                  onUpdateHardware({
                    face_status: 'MATCHED',
                    ble_phone_status: 'AUTHORIZED_PHONE_DETECTED',
                    proximity_status: 'OUT_OF_RANGE',
                  });
                }}
                className="rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 py-1.5 text-[10px] font-semibold text-slate-200 cursor-pointer"
              >
                Proximity Fail
              </button>
            </div>
          </div>

          {/* Advanced Security Scenarios (Tailgating, Tampering, Fire Alarm) */}
          <div className="border-t border-slate-800 pt-2.5 space-y-1.5">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              <ShieldAlert className="w-3 h-3 text-rose-400" />
              Security Scenarios
            </div>
            <button
              type="button"
              onClick={onToggleTailgater}
              className={`w-full rounded-lg py-1.5 px-2.5 text-[10px] font-semibold border transition cursor-pointer flex items-center justify-between ${
                tailgaterEnabled
                  ? 'bg-rose-500/20 border-rose-400 text-rose-200'
                  : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-600'
              }`}
            >
              <span className="flex items-center gap-1.5">
                <Users className="w-3 h-3" />
                Anti-Tailgating Follower NPC
              </span>
              <span>{tailgaterEnabled ? 'ACTIVE' : 'OFF'}</span>
            </button>
            <button
              type="button"
              onClick={onSimulateTamper}
              className="w-full rounded-lg py-1.5 px-2.5 text-[10px] font-semibold border border-orange-500/45 bg-orange-500/15 hover:bg-orange-500/25 text-orange-200 transition cursor-pointer flex items-center justify-between"
            >
              <span>Force / Tamper {nearestDoorLabel ? 'Nearest Door' : 'Lab Door'}</span>
              <span>CRITICAL</span>
            </button>
            <button
              type="button"
              onClick={onToggleEmergency}
              className={`w-full rounded-lg py-1.5 px-2.5 text-[10px] font-semibold border transition cursor-pointer flex items-center justify-between ${
                emergencyActive
                  ? 'bg-rose-600/35 border-rose-400 text-white animate-pulse'
                  : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-rose-500/50'
              }`}
            >
              <span className="flex items-center gap-1.5">
                <Flame className="w-3 h-3 text-rose-400" />
                Fire Alarm / Emergency Mode
              </span>
              <span>{emergencyActive ? 'CLEAR' : 'TRIGGER'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
