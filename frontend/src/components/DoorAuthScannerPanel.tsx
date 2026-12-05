import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  Loader2,
  ScanFace,
  Smartphone,
  Radio,
  Building2,
  FlaskConical,
  ShieldCheck,
  ShieldAlert,
  X,
} from 'lucide-react';
import type { AccessDecisionResponse } from '../types/campus';

interface DoorAuthScannerPanelProps {
  isScanning: boolean;
  scanningDoorLabel: string | null;
  decision: AccessDecisionResponse | null;
  onDismiss: () => void;
}

const CHECK_ICONS: Record<string, typeof ScanFace> = {
  face: ScanFace,
  phone: Smartphone,
  proximity: Radio,
  building: Building2,
  lab: FlaskConical,
};

export function DoorAuthScannerPanel({
  isScanning,
  scanningDoorLabel,
  decision,
  onDismiss,
}: DoorAuthScannerPanelProps) {
  const [revealedCount, setRevealedCount] = useState(0);
  const [relockRemainingSec, setRelockRemainingSec] = useState(0);

  // Staggered animation revealing the 5 authentication checks cleanly
  useEffect(() => {
    if (isScanning) {
      setRevealedCount(0);
      return;
    }
    if (!decision) return;
    setRevealedCount(0);
    const total = decision.checks.length;
    const timers: number[] = [];
    for (let i = 1; i <= total; i++) {
      const id = window.setTimeout(() => setRevealedCount(i), i * 110);
      timers.push(id);
    }
    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [isScanning, decision]);

  // Countdown bar when door is unlocked
  useEffect(() => {
    if (!decision || decision.final_decision !== 'GRANTED' || isScanning) {
      setRelockRemainingSec(0);
      return;
    }
    const start = Date.now();
    const totalMs = decision.unlock_duration_sec * 1000;
    setRelockRemainingSec(decision.unlock_duration_sec);
    const interval = window.setInterval(() => {
      const elapsed = Date.now() - start;
      const left = Math.max(0, (totalMs - elapsed) / 1000);
      setRelockRemainingSec(left);
      if (left <= 0) window.clearInterval(interval);
    }, 100);
    return () => window.clearInterval(interval);
  }, [decision, isScanning]);

  if (!isScanning && !decision) return null;

  const isAllRevealed = !isScanning && decision && revealedCount >= decision.checks.length;
  const granted = decision?.final_decision === 'GRANTED';

  return (
    <div
      className={`pointer-events-auto hud-panel rounded-2xl w-96 overflow-hidden border transition-all duration-300 ${
        isScanning
          ? 'border-sky-400/50'
          : isAllRevealed
            ? granted
              ? 'border-emerald-400/60 shadow-emerald-500/20'
              : 'border-rose-500/70 shadow-rose-500/25'
            : 'border-slate-700/70'
      }`}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 bg-slate-900/90 border-b border-slate-800">
        <div className="flex items-center gap-2">
          {isScanning || !isAllRevealed ? (
            <Loader2 className="w-4 h-4 text-sky-400 animate-spin" />
          ) : granted ? (
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
          ) : (
            <ShieldAlert className="w-4 h-4 text-rose-400" />
          )}
          <div>
            <div className="text-xs font-bold tracking-wider text-white uppercase">
              Gate Auth Terminal
            </div>
            <div className="text-[11px] text-slate-400 truncate max-w-[230px]">
              {isScanning
                ? scanningDoorLabel ?? 'Authenticating...'
                : decision?.laboratory_name ?? decision?.building_name}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="rounded bg-amber-500/15 border border-amber-400/30 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
            {decision?.is_simulated ?? true ? 'SIMULATED' : 'UNO Q'}
          </span>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Close auth panel"
            className="rounded-md p-1 text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Checks Body */}
      <div className="p-4 space-y-2">
        {isScanning ? (
          <div className="py-5 text-center space-y-2">
            <div className="text-xs font-semibold text-sky-300 tracking-wide animate-pulse">
              VERIFYING BIOMETRICS, BLE PHONE &amp; PERMISSIONS...
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
              <div className="h-full w-1/2 bg-sky-400 rounded-full animate-pulse" />
            </div>
          </div>
        ) : (
          decision?.checks.map((chk, idx) => {
            const visible = idx < revealedCount;
            const Icon = CHECK_ICONS[chk.key] ?? ShieldCheck;
            return (
              <div
                key={chk.key}
                className={`flex items-center justify-between rounded-lg px-3 py-2 border text-xs transition-all duration-200 ${
                  !visible
                    ? 'border-slate-800/70 bg-slate-950/40 opacity-50'
                    : chk.passed
                      ? 'border-emerald-500/35 bg-emerald-500/10'
                      : 'border-rose-500/45 bg-rose-500/12'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Icon
                    className={`w-3.5 h-3.5 ${
                      !visible
                        ? 'text-slate-500'
                        : chk.passed
                          ? 'text-emerald-400'
                          : 'text-rose-400'
                    }`}
                  />
                  <span className="font-semibold text-slate-200 text-[11px]">{chk.label}</span>
                  {chk.is_simulated && (
                    <span className="text-[9px] font-semibold text-amber-300/90 bg-amber-500/10 px-1 rounded">
                      SIM
                    </span>
                  )}
                </div>

                {!visible ? (
                  <Loader2 className="w-3.5 h-3.5 text-sky-400 animate-spin" />
                ) : (
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`text-[11px] font-bold ${
                        chk.passed ? 'text-emerald-300' : 'text-rose-300'
                      }`}
                    >
                      {chk.status_text}
                    </span>
                    {chk.passed ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <XCircle className="w-3.5 h-3.5 text-rose-400" />
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}

        {/* Final Decision Banner */}
        {isAllRevealed && decision && (
          <div
            className={`mt-3 rounded-xl px-3.5 py-2.5 border ${
              granted
                ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-200'
                : 'bg-rose-500/15 border-rose-500/50 text-rose-200'
            }`}
          >
            <div className="flex items-center justify-between text-xs font-extrabold tracking-wider">
              <span>FINAL DECISION: ACCESS {decision.final_decision}</span>
              <span className="text-[11px] font-semibold">
                {granted ? 'DOOR UNLOCKED' : 'DOOR LOCKED'}
              </span>
            </div>
            {decision.denial_reason && (
              <p className="mt-1 text-[11px] text-rose-200/95">{decision.denial_reason}</p>
            )}
            {granted && relockRemainingSec > 0 && (
              <div className="mt-2">
                <div className="flex justify-between text-[10px] text-emerald-300 mb-1">
                  <span>Auto-relock timer active</span>
                  <span>{relockRemainingSec.toFixed(1)}s</span>
                </div>
                <div className="h-1 w-full rounded-full bg-emerald-950 overflow-hidden">
                  <div
                    className="h-full bg-emerald-400 transition-all duration-100"
                    style={{
                      width: `${Math.min(
                        100,
                        (relockRemainingSec / Math.max(1, decision.unlock_duration_sec)) * 100,
                      )}%`,
                    }}
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
