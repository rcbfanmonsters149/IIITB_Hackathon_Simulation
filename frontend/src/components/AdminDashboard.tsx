import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Building2,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  DoorClosed,
  DoorOpen,
  Flame,
  History,
  Lock,
  Map as MapIcon,
  Pause,
  Play,
  RotateCcw,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Unlock,
  UserCog,
  Users,
  Video,
  X,
  XCircle,
} from 'lucide-react';
import type {
  AccessAttemptRecord,
  AlertSeverity,
  CampusBlueprint,
  CctvCameraSpec,
  DashboardStats,
  DoorStatus,
  PermissionUpdatePayload,
  SecurityAlertRecord,
  UserProfile,
} from '../types/campus';
import { fetchUserLogs } from '../api/campusApi';

interface AdminDashboardProps {
  blueprint: CampusBlueprint;
  users: UserProfile[];
  stats: DashboardStats;
  alerts: SecurityAlertRecord[];
  attempts: AccessAttemptRecord[];
  doorStatuses: Record<string, DoorStatus>;
  cctvCameras: CctvCameraSpec[];
  activeCctvCamera: CctvCameraSpec | null;
  emergencyActive: boolean;
  replayAttempt: AccessAttemptRecord | null;
  replayProgress: number;
  replayPlaying: boolean;
  wsConnected: boolean;
  onAcknowledgeAlert: (alertId: string) => Promise<void>;
  onAcknowledgeAllAlerts: () => Promise<void>;
  onUpdatePermissions: (userId: string, patch: PermissionUpdatePayload) => Promise<void>;
  onAdminUnlockDoor: (doorId: string) => Promise<void>;
  onAdminLockDoor: (doorId: string) => Promise<void>;
  onSimulateTamperDoor: (doorId: string) => Promise<void>;
  onSelectCctvCamera: (cam: CctvCameraSpec | null) => void;
  onToggleEmergency: () => Promise<void>;
  onStartReplay: (attempt: AccessAttemptRecord) => void;
  onStopReplay: () => void;
  onReplayPlayToggle: () => void;
  onReplayScrub: (progress: number) => void;
  onOpenFullMap: () => void;
  onSwitchTo3D: () => void;
}

type AdminTab = 'overview' | 'doors' | 'history' | 'permissions' | 'cctv';

function severityBadgeClass(sev: AlertSeverity): string {
  switch (sev) {
    case 'Critical':
      return 'bg-rose-600/30 text-rose-200 border-rose-500';
    case 'High':
      return 'bg-orange-500/25 text-orange-200 border-orange-400/60';
    case 'Medium':
      return 'bg-amber-500/20 text-amber-200 border-amber-400/50';
    case 'Low':
    default:
      return 'bg-sky-500/20 text-sky-200 border-sky-400/50';
  }
}

export function AdminDashboard({
  blueprint,
  users,
  stats,
  alerts,
  attempts,
  doorStatuses,
  cctvCameras,
  activeCctvCamera,
  emergencyActive,
  replayAttempt,
  replayProgress,
  replayPlaying,
  wsConnected,
  onAcknowledgeAlert,
  onAcknowledgeAllAlerts,
  onUpdatePermissions,
  onAdminUnlockDoor,
  onAdminLockDoor,
  onSimulateTamperDoor,
  onSelectCctvCamera,
  onToggleEmergency,
  onStartReplay,
  onStopReplay,
  onReplayPlayToggle,
  onReplayScrub,
  onOpenFullMap,
  onSwitchTo3D,
}: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [showOnlyUnack, setShowOnlyUnack] = useState(false);
  const [doorFilterBuilding, setDoorFilterBuilding] = useState<string>('ALL');
  const [historyFilterDecision, setHistoryFilterDecision] = useState<'ALL' | 'GRANTED' | 'DENIED'>('ALL');
  const [selectedUserId, setSelectedUserId] = useState<string>(users[0]?.user_id ?? 'USR-A');
  const [userLogs, setUserLogs] = useState<AccessAttemptRecord[]>([]);
  const [savingMsg, setSavingMsg] = useState<string | null>(null);
  const [schedStart, setSchedStart] = useState<string>('8');
  const [schedEnd, setSchedEnd] = useState<string>('18');

  const selectedUser = useMemo(
    () => users.find((u) => u.user_id === selectedUserId) ?? users[0],
    [users, selectedUserId],
  );

  useEffect(() => {
    if (!selectedUser) return;
    setSchedStart(
      selectedUser.permissions.schedule_start_hour !== null
        ? String(selectedUser.permissions.schedule_start_hour)
        : '8',
    );
    setSchedEnd(
      selectedUser.permissions.schedule_end_hour !== null
        ? String(selectedUser.permissions.schedule_end_hour)
        : '18',
    );
    fetchUserLogs(selectedUser.user_id, 20)
      .then(setUserLogs)
      .catch(() => setUserLogs([]));
  }, [selectedUser, attempts.length]);

  const filteredAlerts = useMemo(
    () => (showOnlyUnack ? alerts.filter((a) => a.acknowledged_status === 0) : alerts),
    [alerts, showOnlyUnack],
  );

  const filteredDoors = useMemo(
    () =>
      doorFilterBuilding === 'ALL'
        ? blueprint.doors
        : blueprint.doors.filter((d) => d.building_id === doorFilterBuilding),
    [blueprint.doors, doorFilterBuilding],
  );

  const filteredAttempts = useMemo(
    () =>
      historyFilterDecision === 'ALL'
        ? attempts
        : attempts.filter((a) => a.final_decision === historyFilterDecision),
    [attempts, historyFilterDecision],
  );

  const applyPermissionPatch = async (userId: string, patch: PermissionUpdatePayload, label: string) => {
    await onUpdatePermissions(userId, patch);
    setSavingMsg(label);
    window.setTimeout(() => setSavingMsg(null), 2400);
  };

  const toggleBuilding = (user: UserProfile, buildingId: string) => {
    const current = user.permissions.authorized_buildings;
    const exists = current.includes(buildingId);
    const nextBuildings = exists ? current.filter((b) => b !== buildingId) : [...current, buildingId];
    const nextFloors = { ...user.permissions.authorized_floors };
    const bSpec = blueprint.buildings.find((b) => b.building_id === buildingId);
    if (!exists && (!nextFloors[buildingId] || nextFloors[buildingId].length === 0)) {
      nextFloors[buildingId] = bSpec ? bSpec.floors.map((f) => f.floor_number) : [0];
    }
    applyPermissionPatch(
      user.user_id,
      { authorized_buildings: nextBuildings, authorized_floors: nextFloors },
      `${buildingId} ${exists ? 'revoked' : 'granted'}`,
    );
  };

  const toggleFloor = (user: UserProfile, buildingId: string, floorNum: number) => {
    const nextFloors = { ...user.permissions.authorized_floors };
    const arr = nextFloors[buildingId] ?? [];
    const exists = arr.includes(floorNum);
    nextFloors[buildingId] = exists ? arr.filter((f) => f !== floorNum) : [...arr, floorNum].sort();
    applyPermissionPatch(
      user.user_id,
      { authorized_floors: nextFloors },
      `${buildingId} F${floorNum} ${exists ? 'revoked' : 'granted'}`,
    );
  };

  const toggleLab = (user: UserProfile, labId: string) => {
    const current = user.permissions.authorized_labs;
    const exists = current.includes(labId);
    const nextLabs = exists ? current.filter((l) => l !== labId) : [...current, labId];
    applyPermissionPatch(
      user.user_id,
      { authorized_labs: nextLabs },
      `${labId} ${exists ? 'revoked' : 'granted'}`,
    );
  };

  const is3DViewportOpen = activeTab === 'cctv' || replayAttempt !== null;
  const occupantsInsideBuildings = useMemo(
    () => stats.occupants.filter((o) => Boolean(o.building_id)),
    [stats.occupants],
  );

  return (
    <div
      className={`fixed inset-0 z-30 flex flex-col text-slate-100 overflow-hidden ${
        is3DViewportOpen ? 'bg-transparent pointer-events-none' : 'bg-slate-950'
      }`}
    >
      {/* Top SOC Header */}
      <header className="pointer-events-auto flex flex-wrap items-center justify-between gap-3 px-6 py-3.5 bg-slate-900/95 border-b border-slate-800 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-xl bg-sky-500/20 border border-sky-400/40 flex items-center justify-center">
            <Shield className="w-5 h-5 text-sky-400" />
          </div>
          <div>
            <h1 className="text-base font-bold tracking-tight text-white">
              Campus Security Operations Center (Administrator Mode)
            </h1>
            <div className="flex items-center gap-3 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <span
                  className={`h-2 w-2 rounded-full ${
                    wsConnected ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
                  }`}
                />
                {wsConnected ? 'Live WebSocket Stream Connected' : 'Polling Fallback Active'}
              </span>
              <span>·</span>
              <span>Backend Authoritative Access Engine</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['overview', 'Live Alerts & Occupancy', Activity],
              ['doors', 'Door Controls', DoorClosed],
              ['history', 'Access History', History],
              ['permissions', 'Users & Permissions', UserCog],
              ['cctv', 'Virtual CCTV', Video],
            ] as Array<[AdminTab, string, typeof Activity]>
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                onStopReplay();
                setActiveTab(id);
                if (id === 'cctv') {
                  onSelectCctvCamera(activeCctvCamera ?? cctvCameras[0] ?? null);
                } else {
                  onSelectCctvCamera(null);
                }
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition cursor-pointer ${
                activeTab === id && !replayAttempt
                  ? 'bg-sky-500 text-slate-950'
                  : 'bg-slate-800/80 hover:bg-slate-800 text-slate-300 border border-slate-700/60'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
              {id === 'overview' && stats.active_alerts > 0 && (
                <span className="ml-1 rounded-full bg-rose-500 text-white px-1.5 py-0.2 text-[10px] font-bold">
                  {stats.active_alerts}
                </span>
              )}
            </button>
          ))}

          <button
            type="button"
            onClick={onOpenFullMap}
            className="rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sky-300 px-3 py-2 text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5"
          >
            <MapIcon className="w-3.5 h-3.5" />
            Campus Map
          </button>

          <button
            type="button"
            onClick={onToggleEmergency}
            className={`rounded-xl px-3 py-2 text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5 border ${
              emergencyActive
                ? 'bg-rose-600 border-rose-400 text-white animate-pulse'
                : 'bg-rose-500/15 hover:bg-rose-500/25 border-rose-500/45 text-rose-200'
            }`}
          >
            <Flame className="w-3.5 h-3.5" />
            {emergencyActive ? 'Clear Fire Alarm' : 'Fire Alarm'}
          </button>

          <button
            type="button"
            onClick={() => {
              onStopReplay();
              onSelectCctvCamera(null);
              onSwitchTo3D();
            }}
            className="ml-1 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 px-3.5 py-2 text-xs font-semibold cursor-pointer"
          >
            Back to 3D Campus
          </button>
        </div>
      </header>

      {/* KPI Cards Strip (hidden during full 3D CCTV / Replay viewports) */}
      {!is3DViewportOpen && (
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 px-6 py-4 border-b border-slate-800/80 bg-slate-900/40">
        <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3.5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Registered Users</span>
            <Users className="w-4 h-4 text-sky-400" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-white">{stats.total_users}</div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3.5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Inside Campus</span>
            <Building2 className="w-4 h-4 text-indigo-400" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-white">{stats.users_inside_campus}</div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3.5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Successful Access</span>
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-emerald-400">{stats.successful_attempts}</div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3.5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Denied Attempts</span>
            <XCircle className="w-4 h-4 text-amber-400" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-amber-300">{stats.denied_attempts}</div>
        </div>
        <div
          className={`rounded-xl border p-3.5 ${
            stats.active_alerts > 0
              ? 'border-rose-500/60 bg-rose-950/35'
              : 'border-slate-800 bg-slate-900/80'
          }`}
        >
          <div className="flex items-center justify-between text-xs text-slate-300">
            <span>Active Security Alerts</span>
            <ShieldAlert
              className={`w-4 h-4 ${stats.active_alerts > 0 ? 'text-rose-400 animate-pulse' : 'text-slate-500'}`}
            />
          </div>
          <div className={`mt-1.5 text-2xl font-bold ${stats.active_alerts > 0 ? 'text-rose-400' : 'text-white'}`}>
            {stats.active_alerts}
          </div>
        </div>
      </div>
      )}

      {/* Event Replay Theatre Overlay */}
      {replayAttempt && (
        <div className="flex-1 flex flex-col justify-between p-5 pointer-events-none">
          <div className="pointer-events-auto self-start hud-panel rounded-2xl p-4 max-w-md border border-sky-400/40">
            <div className="flex items-center justify-between gap-4">
              <div className="text-xs font-bold text-sky-300 uppercase tracking-wider">
                3D Event Replay · {replayAttempt.attempt_id}
              </div>
              <button
                type="button"
                onClick={onStopReplay}
                className="rounded-lg p-1 bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="mt-2 text-sm font-bold text-white">{replayAttempt.user_name}</div>
            <div className="text-xs text-slate-300">
              {replayAttempt.building_id} Floor {replayAttempt.floor_number} · {replayAttempt.lab_id ?? replayAttempt.door_id}
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
              <span className="rounded bg-slate-800 px-2 py-0.5 text-slate-200">
                Face: {replayAttempt.face_result}
              </span>
              <span className="rounded bg-slate-800 px-2 py-0.5 text-slate-200">
                BLE: {replayAttempt.ble_result}
              </span>
              <span
                className={`rounded px-2 py-0.5 font-bold ${
                  replayAttempt.final_decision === 'GRANTED'
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-rose-500/20 text-rose-300'
                }`}
              >
                {replayAttempt.final_decision}
              </span>
            </div>
            {replayAttempt.denial_reason && (
              <p className="mt-1.5 text-xs text-rose-300">{replayAttempt.denial_reason}</p>
            )}
          </div>

          <div className="pointer-events-auto mx-auto hud-panel rounded-2xl px-5 py-3.5 w-full max-w-xl border border-slate-700 flex items-center gap-4">
            <button
              type="button"
              onClick={onReplayPlayToggle}
              className="rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 p-2 cursor-pointer"
            >
              {replayPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => onReplayScrub(0)}
              className="rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 p-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <input
              aria-label="Replay timeline scrubber"
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={replayProgress}
              onChange={(e) => onReplayScrub(Number(e.target.value))}
              className="flex-1 accent-sky-400 cursor-pointer"
            />
            <span className="text-xs font-mono text-slate-300 w-12 text-right">
              {Math.round(replayProgress * 100)}%
            </span>
          </div>
        </div>
      )}

      {/* Virtual CCTV Live Perspective Viewport */}
      {!replayAttempt && activeTab === 'cctv' && (
        <div className="flex-1 flex items-stretch justify-between p-5 pointer-events-none">
          <div className="pointer-events-auto hud-panel rounded-2xl w-72 p-4 flex flex-col gap-3 border border-slate-700/70 self-start">
            <div className="flex items-center gap-2 text-xs font-bold text-white uppercase tracking-wider">
              <Camera className="w-4 h-4 text-sky-400" />
              Select Virtual CCTV Feed
            </div>
            <div className="space-y-1.5">
              {cctvCameras.map((cam) => {
                const selected = activeCctvCamera?.camera_id === cam.camera_id;
                return (
                  <button
                    key={cam.camera_id}
                    type="button"
                    onClick={() => onSelectCctvCamera(cam)}
                    className={`w-full text-left rounded-xl px-3 py-2.5 border transition cursor-pointer ${
                      selected
                        ? 'bg-sky-500/20 border-sky-400 text-white'
                        : 'bg-slate-900/80 border-slate-800 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span>{cam.camera_id}</span>
                      <span className={`h-2 w-2 rounded-full ${selected ? 'bg-rose-500 animate-pulse' : 'bg-emerald-500'}`} />
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">{cam.label}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {activeCctvCamera && (
            <div className="hud-panel rounded-xl px-4 py-2.5 self-start flex items-center gap-3 border border-rose-500/40">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-500 animate-pulse" />
              <div className="text-xs">
                <div className="font-mono font-bold text-white">
                  REC · {activeCctvCamera.camera_id} · {activeCctvCamera.label}
                </div>
                <div className="text-[10px] text-slate-400 font-mono">
                  LIVE 3D SURVEILLANCE FEED · {new Date().toLocaleTimeString()}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Main Content Body */}
      {!is3DViewportOpen && (
      <div className="flex-1 overflow-y-auto p-6">
        {activeTab === 'overview' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {emergencyActive && (
              <div className="lg:col-span-3 rounded-2xl border border-rose-500 bg-rose-950/50 p-4 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <Flame className="w-6 h-6 text-rose-400 animate-pulse" />
                  <div>
                    <h2 className="text-sm font-bold text-white">
                      EMERGENCY EVACUATION MODE ACTIVE — Emergency Exits Unlocked
                    </h2>
                    <p className="text-xs text-rose-200">
                      Personnel currently remaining inside buildings:{' '}
                      {occupantsInsideBuildings.length === 0
                        ? 'None (All evacuated to Quad)'
                        : occupantsInsideBuildings
                            .map((o) => `${o.user_name} (${o.building_id} F${o.floor_number ?? 0})`)
                            .join(', ')}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onToggleEmergency}
                  className="rounded-xl bg-rose-600 hover:bg-rose-500 text-white px-4 py-2 text-xs font-semibold cursor-pointer"
                >
                  Deactivate Alarm &amp; Re-Lock Exits
                </button>
              </div>
            )}
            {/* Live Security Alerts Feed */}
            <div className="lg:col-span-2 rounded-2xl border border-slate-800 bg-slate-900/75 flex flex-col overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-slate-800">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-400" />
                  <h2 className="text-sm font-bold text-white">Live Security Alerts</h2>
                </div>
                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showOnlyUnack}
                      onChange={(e) => setShowOnlyUnack(e.target.checked)}
                      className="accent-sky-400"
                    />
                    Unacknowledged only
                  </label>
                  <button
                    type="button"
                    onClick={onAcknowledgeAllAlerts}
                    className="rounded-lg bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-200 cursor-pointer"
                  >
                    Acknowledge All
                  </button>
                </div>
              </div>

              <div className="divide-y divide-slate-800/80 max-h-[540px] overflow-y-auto">
                {filteredAlerts.length === 0 ? (
                  <div className="p-10 text-center text-sm text-slate-400">
                    No security alerts matching filter. Attempt an unauthorized entry in 3D mode to observe live alerts.
                  </div>
                ) : (
                  filteredAlerts.map((alert) => (
                    <div
                      key={alert.alert_id}
                      className={`p-4 transition ${
                        alert.acknowledged_status === 0 ? 'bg-rose-950/15' : 'opacity-70'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className={`rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase ${severityBadgeClass(
                              alert.severity,
                            )}`}
                          >
                            {alert.severity}
                          </span>
                          <span className="text-xs font-bold tracking-wide text-rose-300">
                            SECURITY ALERT · {alert.event_type.replace(/_/g, ' ')}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] text-slate-400 font-mono">
                            {new Date(alert.timestamp).toLocaleString()}
                          </span>
                          {alert.acknowledged_status === 0 ? (
                            <button
                              type="button"
                              onClick={() => onAcknowledgeAlert(alert.alert_id)}
                              className="inline-flex items-center gap-1 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 px-2.5 py-1 text-[11px] font-semibold text-sky-200 cursor-pointer"
                            >
                              <Check className="w-3 h-3" />
                              Acknowledge
                            </button>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400 font-medium">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Acknowledged
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="mt-2 grid grid-cols-1 md:grid-cols-2 gap-1 text-xs">
                        <div>
                          <span className="text-slate-400">User:</span>{' '}
                          <span className="text-white font-semibold">{alert.user_name ?? 'Unknown'}</span>
                        </div>
                        <div>
                          <span className="text-slate-400">Location:</span>{' '}
                          <span className="text-slate-200">{alert.location}</span>
                        </div>
                      </div>
                      <p className="mt-1.5 text-xs text-rose-200/90">
                        <span className="text-slate-400">Reason:</span> {alert.description}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Building-wise & Lab-wise Occupancy */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-5 space-y-5">
              <div>
                <h2 className="text-sm font-bold text-white flex items-center gap-2 mb-3">
                  <Building2 className="w-4 h-4 text-sky-400" />
                  Building &amp; Lab Occupancy
                </h2>
                <div className="space-y-3">
                  {blueprint.buildings.map((b) => {
                    const count = stats.building_occupancy[b.building_id] ?? 0;
                    const activeLabs = blueprint.labs.filter(
                      (l) => l.building_id === b.building_id && (stats.lab_occupancy[l.lab_id] ?? 0) > 0,
                    );
                    return (
                      <div key={b.building_id} className="rounded-xl bg-slate-950/70 border border-slate-800 p-3">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-white">{b.building_name}</span>
                          <span className="font-bold text-sky-300">{count} inside</span>
                        </div>
                        {activeLabs.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {activeLabs.map((l) => (
                              <span
                                key={l.lab_id}
                                className="rounded bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[10px] text-emerald-200"
                              >
                                {l.short_name}: {stats.lab_occupancy[l.lab_id]}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="border-t border-slate-800 pt-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2.5">
                  Active Campus Personnel
                </h3>
                <div className="space-y-2 max-h-56 overflow-y-auto">
                  {stats.occupants.map((occ) => (
                    <div
                      key={occ.user_id}
                      className="flex items-center justify-between rounded-lg bg-slate-950/70 border border-slate-800 px-3 py-2 text-xs"
                    >
                      <span className="font-semibold text-white">{occ.user_name}</span>
                      <span className="text-[11px] text-slate-400">
                        {occ.building_id ? `${occ.building_id} · F${occ.floor_number ?? 0}` : 'Campus Quad'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'doors' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-bold text-white">
                All Campus Door Statuses ({filteredDoors.length} Doors)
              </h2>
              <div className="flex flex-wrap gap-1.5">
                {['ALL', ...blueprint.buildings.map((b) => b.building_id)].map((bid) => (
                  <button
                    key={bid}
                    type="button"
                    onClick={() => setDoorFilterBuilding(bid)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                      doorFilterBuilding === bid
                        ? 'bg-sky-500 text-slate-950'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {bid}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {filteredDoors.map((door) => {
                const st = doorStatuses[door.door_id] ?? 'LOCKED';
                const unlocked = st === 'UNLOCKED';
                return (
                  <div
                    key={door.door_id}
                    className="rounded-xl border border-slate-800 bg-slate-900/75 p-4 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="text-xs font-bold text-white">{door.label}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        {door.building_id} · Floor {door.floor_number} · {door.door_id}
                      </div>
                      <span
                        className={`mt-2 inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold ${
                          unlocked
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                            : 'bg-slate-800 text-slate-300 border border-slate-700'
                        }`}
                      >
                        {unlocked ? <DoorOpen className="w-3 h-3" /> : <DoorClosed className="w-3 h-3" />}
                        {st}
                      </span>
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <button
                        type="button"
                        onClick={() => onAdminUnlockDoor(door.door_id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 cursor-pointer"
                      >
                        <Unlock className="w-3 h-3" />
                        Unlock
                      </button>
                      <button
                        type="button"
                        onClick={() => onAdminLockDoor(door.door_id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 px-2.5 py-1 text-[11px] font-semibold text-slate-200 cursor-pointer"
                      >
                        <Lock className="w-3 h-3" />
                        Lock
                      </button>
                      <button
                        type="button"
                        onClick={() => onSimulateTamperDoor(door.door_id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-orange-500/20 hover:bg-orange-500/30 border border-orange-500/45 px-2.5 py-1 text-[11px] font-semibold text-orange-200 cursor-pointer"
                      >
                        <AlertTriangle className="w-3 h-3" />
                        Tamper
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === 'history' && (
          <div className="rounded-2xl border border-slate-800 bg-slate-900/75 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-slate-800">
              <h2 className="text-sm font-bold text-white">Recent Access History</h2>
              <div className="flex gap-1.5">
                {(['ALL', 'GRANTED', 'DENIED'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setHistoryFilterDecision(f)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                      historyFilterDecision === f
                        ? 'bg-sky-500 text-slate-950'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-950/70 text-slate-400 uppercase text-[10px]">
                  <tr>
                    <th className="px-4 py-3">Timestamp</th>
                    <th className="px-4 py-3">User</th>
                    <th className="px-4 py-3">Location / Door</th>
                    <th className="px-4 py-3">Hardware</th>
                    <th className="px-4 py-3">Decision</th>
                    <th className="px-4 py-3">Reason</th>
                    <th className="px-4 py-3 text-right">3D Replay</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {filteredAttempts.map((att) => (
                    <tr key={att.attempt_id} className="hover:bg-slate-800/35">
                      <td className="px-4 py-3 font-mono text-[11px] text-slate-400">
                        {new Date(att.timestamp).toLocaleTimeString()}
                      </td>
                      <td className="px-4 py-3 font-semibold text-white">{att.user_name}</td>
                      <td className="px-4 py-3 text-slate-300">
                        {att.building_id} F{att.floor_number} · {att.lab_id ?? att.door_id}
                      </td>
                      <td className="px-4 py-3 text-[11px] text-slate-300">
                        <span className="rounded bg-amber-500/15 text-amber-300 px-1.5 py-0.5 text-[10px] font-semibold mr-1.5">
                          {att.is_simulated ? 'SIMULATED' : 'UNO Q'}
                        </span>
                        {att.face_result} / {att.proximity_result}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                            att.final_decision === 'GRANTED'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-rose-500/20 text-rose-300'
                          }`}
                        >
                          {att.final_decision}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-400 max-w-xs truncate">
                        {att.denial_reason ?? 'All checks passed'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => onStartReplay(att)}
                          className="inline-flex items-center gap-1 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 px-2.5 py-1 text-[11px] font-semibold text-sky-200 cursor-pointer"
                        >
                          <Play className="w-3 h-3" />
                          Replay
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'permissions' && selectedUser && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* User Selector List */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4 space-y-2.5">
              <h2 className="text-sm font-bold text-white mb-2">Registered Users</h2>
              {users.map((u) => (
                <button
                  key={u.user_id}
                  type="button"
                  onClick={() => setSelectedUserId(u.user_id)}
                  className={`w-full text-left rounded-xl p-3.5 border transition cursor-pointer ${
                    u.user_id === selectedUser.user_id
                      ? 'border-sky-400 bg-sky-500/15'
                      : 'border-slate-800 bg-slate-950/60 hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-sm text-white">{u.name}</span>
                    <span
                      className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                        u.active_status === 'ACTIVE'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-rose-500/20 text-rose-300'
                      }`}
                    >
                      {u.active_status}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">
                    {u.role} · {u.permissions.authorized_buildings.length} buildings ·{' '}
                    {u.permissions.authorized_labs.length} labs
                  </div>
                </button>
              ))}
            </div>

            {/* Selected User Permission Matrix */}
            <div className="lg:col-span-2 space-y-5">
              <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
                  <div>
                    <h2 className="text-base font-bold text-white">{selectedUser.name}</h2>
                    <p className="text-xs text-slate-400">
                      ID: {selectedUser.user_id} · BLE MAC: {selectedUser.ble_mac ?? 'Unassigned'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {savingMsg && (
                      <span className="rounded-lg bg-emerald-500/20 border border-emerald-400/40 px-2.5 py-1 text-xs font-semibold text-emerald-300">
                        Saved: {savingMsg}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        applyPermissionPatch(
                          selectedUser.user_id,
                          {
                            active_status:
                              selectedUser.active_status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE',
                          },
                          selectedUser.active_status === 'ACTIVE' ? 'User suspended' : 'User activated',
                        )
                      }
                      className={`rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer ${
                        selectedUser.active_status === 'ACTIVE'
                          ? 'bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/50 text-rose-200'
                          : 'bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/50 text-emerald-200'
                      }`}
                    >
                      {selectedUser.active_status === 'ACTIVE' ? 'Suspend User' : 'Activate User'}
                    </button>
                  </div>
                </div>

                {/* Validity & Optional Schedule */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 rounded-xl bg-slate-950/70 border border-slate-800 p-3.5 text-xs">
                  <div className="space-y-2">
                    <div className="font-semibold text-slate-300 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-sky-400" />
                      Credential Validity Window
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Valid until: <span className="text-slate-200">{selectedUser.permissions.valid_until}</span>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          applyPermissionPatch(
                            selectedUser.user_id,
                            { valid_until: '2026-01-01T00:00:00+00:00' },
                            'Set credential expired',
                          )
                        }
                        className="rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 px-2.5 py-1 text-[11px] font-semibold text-rose-200 cursor-pointer"
                      >
                        Set Expired
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          applyPermissionPatch(
                            selectedUser.user_id,
                            { valid_until: '2027-12-31T23:59:59+00:00' },
                            'Extended validity',
                          )
                        }
                        className="rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 cursor-pointer"
                      >
                        Restore Valid (2027)
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="font-semibold text-slate-300">
                      Daily Access Schedule (Hours 0–23)
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={0}
                        max={23}
                        value={schedStart}
                        onChange={(e) => setSchedStart(e.target.value)}
                        className="w-16 rounded-lg bg-slate-900 border border-slate-700 px-2 py-1 text-xs text-white"
                      />
                      <span className="text-slate-400">to</span>
                      <input
                        type="number"
                        min={0}
                        max={23}
                        value={schedEnd}
                        onChange={(e) => setSchedEnd(e.target.value)}
                        className="w-16 rounded-lg bg-slate-900 border border-slate-700 px-2 py-1 text-xs text-white"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          applyPermissionPatch(
                            selectedUser.user_id,
                            {
                              schedule_start_hour: Number(schedStart),
                              schedule_end_hour: Number(schedEnd),
                            },
                            `Schedule ${schedStart}:00–${schedEnd}:00`,
                          )
                        }
                        className="rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 px-2.5 py-1 text-[11px] font-semibold text-sky-200 cursor-pointer"
                      >
                        Apply
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          applyPermissionPatch(
                            selectedUser.user_id,
                            { clear_schedule: true },
                            'Cleared schedule (24/7)',
                          )
                        }
                        className="rounded-lg bg-slate-800 hover:bg-slate-700 px-2.5 py-1 text-[11px] font-semibold text-slate-300 cursor-pointer"
                      >
                        24/7
                      </button>
                    </div>
                  </div>
                </div>

                {/* Building, Floor, and Lab Hierarchy Matrix */}
                <div className="space-y-3">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Building, Floor &amp; Laboratory Permissions
                  </h3>
                  {blueprint.buildings.map((b) => {
                    const hasBuilding = selectedUser.permissions.authorized_buildings.includes(
                      b.building_id,
                    );
                    const floorsAllowed =
                      selectedUser.permissions.authorized_floors[b.building_id] ?? [];
                    const buildingLabs = blueprint.labs.filter((l) => l.building_id === b.building_id);

                    return (
                      <div
                        key={b.building_id}
                        className="rounded-xl border border-slate-800 bg-slate-950/65 p-3.5 space-y-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => toggleBuilding(selectedUser, b.building_id)}
                            className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-bold border cursor-pointer ${
                              hasBuilding
                                ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                                : 'bg-slate-900 border-slate-700 text-slate-400'
                            }`}
                          >
                            <Building2 className="w-3.5 h-3.5" />
                            {b.building_name} ({hasBuilding ? 'GRANTED' : 'DENIED'})
                          </button>

                          <div className="flex items-center gap-1.5">
                            <span className="text-[11px] text-slate-400 mr-1">Floors:</span>
                            {b.floors.map((fl) => {
                              const hasFloor = hasBuilding && floorsAllowed.includes(fl.floor_number);
                              return (
                                <button
                                  key={fl.floor_id}
                                  type="button"
                                  disabled={!hasBuilding}
                                  onClick={() =>
                                    toggleFloor(selectedUser, b.building_id, fl.floor_number)
                                  }
                                  className={`rounded-md px-2 py-1 text-[11px] font-semibold border cursor-pointer disabled:opacity-40 ${
                                    hasFloor
                                      ? 'bg-sky-500/20 border-sky-400/50 text-sky-200'
                                      : 'bg-slate-900 border-slate-700 text-slate-400'
                                  }`}
                                >
                                  F{fl.floor_number}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 pt-1">
                          {buildingLabs.map((lab) => {
                            const hasLab = selectedUser.permissions.authorized_labs.includes(lab.lab_id);
                            return (
                              <button
                                key={lab.lab_id}
                                type="button"
                                onClick={() => toggleLab(selectedUser, lab.lab_id)}
                                className={`text-left rounded-lg px-2.5 py-1.5 text-[11px] font-medium border transition cursor-pointer flex items-center justify-between gap-1 ${
                                  hasLab
                                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                                    : 'bg-slate-900/80 border-slate-800 text-slate-400 hover:border-slate-600'
                                }`}
                              >
                                <span className="truncate">
                                  F{lab.floor_number} · {lab.laboratory_name}
                                </span>
                                <span className="text-[9px] font-bold shrink-0">
                                  {hasLab ? 'ON' : 'OFF'}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Selected User Recent Access History */}
              <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4">
                <h3 className="text-xs font-bold text-white uppercase tracking-wider mb-3">
                  {selectedUser.name} — Personal Access Log
                </h3>
                {userLogs.length === 0 ? (
                  <p className="text-xs text-slate-400">No recorded attempts for this user yet.</p>
                ) : (
                  <div className="space-y-1.5 max-h-48 overflow-y-auto">
                    {userLogs.map((l) => (
                      <div
                        key={l.attempt_id}
                        className="flex items-center justify-between rounded-lg bg-slate-950/70 border border-slate-800 px-3 py-2 text-xs"
                      >
                        <span className="text-slate-200">
                          {l.building_id} F{l.floor_number} · {l.lab_id ?? l.door_id}
                        </span>
                        <span
                          className={`font-bold ${
                            l.final_decision === 'GRANTED' ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {l.final_decision}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
      )}
    </div>
  );
}
