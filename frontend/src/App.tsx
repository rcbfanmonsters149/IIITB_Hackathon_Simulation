import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import rawBlueprint from '@shared/campus_blueprint.json';
import type {
  AccessAttemptRecord,
  AccessDecisionResponse,
  BuildingSpec,
  CampusBlueprint,
  CctvCameraSpec,
  DashboardStats,
  DoorStatus,
  HardwareState,
  HardwareStateUpdate,
  PermissionUpdatePayload,
  SecurityAlertRecord,
  TrajectoryPoint,
  UserProfile,
  Vec3,
} from './types/campus';
import {
  acknowledgeAlert,
  acknowledgeAllAlerts,
  adminLockDoor,
  adminUnlockDoor,
  fetchAlerts,
  fetchCctvCameras,
  fetchDoors,
  fetchEmergencyStatus,
  fetchHardwareState,
  fetchHealth,
  fetchLogs,
  fetchStats,
  fetchUsers,
  probeUnoQ,
  requestDoorAccess,
  simulateDoorTamper,
  simulateTailgating,
  toggleEmergencyMode,
  updateHardwareState,
  updateOccupancy,
  updateUserPermissions,
} from './api/campusApi';
import { detectPlayerLocation, type PlayerLocationInfo } from './physics/collisionEngine';
import { CampusScene } from './scene/CampusScene';
import { StartScreen } from './components/StartScreen';
import { SimulationHUD } from './components/SimulationHUD';
import { SimulationMenuModal } from './components/SimulationMenuModal';
import { AdminDashboard } from './components/AdminDashboard';
import { CampusFullMapModal } from './components/CampusFullMapModal';
import { playAccessDeniedSound, playAccessGrantedSound } from './utils/soundEffects';

const blueprint = rawBlueprint as CampusBlueprint;

const DEFAULT_HARDWARE_STATE: HardwareState = {
  mode: 'SIMULATED',
  is_simulated: true,
  label: 'SIMULATED',
  face_status: 'MATCHED',
  ble_phone_status: 'AUTHORIZED_PHONE_DETECTED',
  proximity_status: 'WITHIN_RANGE',
  simulated_rssi_dbm: -45.0,
  simulated_confidence: 0.72,
  uno_q_connected: false,
  uno_q_url: 'http://127.0.0.1:7000',
};

const DEFAULT_STATS: DashboardStats = {
  total_users: 5,
  users_inside_campus: 3,
  successful_attempts: 0,
  denied_attempts: 0,
  active_alerts: 0,
  building_occupancy: {},
  lab_occupancy: {},
  occupants: [],
};

const FALLBACK_USERS: UserProfile[] = [
  {
    user_id: 'USR-A',
    name: 'User A – Student',
    role: 'Student',
    ble_mac: 'AA:BB:CC:11:22:01',
    badge_color: '#38bdf8',
    active_status: 'ACTIVE',
    permissions: {
      authorized_buildings: ['ELEC', 'CS', 'ADMIN'],
      authorized_floors: { ELEC: [0, 1], CS: [0], ADMIN: [0] },
      authorized_labs: ['LAB-ELEC-EMBEDDED', 'LAB-ELEC-IOT', 'LAB-CS-ATRIUM', 'LAB-ADMIN-RECEPTION'],
      valid_from: '2026-01-01T00:00:00+00:00',
      valid_until: '2027-12-31T23:59:59+00:00',
      schedule_start_hour: null,
      schedule_end_hour: null,
    },
  },
];

function getBuildingEntranceApproachPoint(building: BuildingSpec): Vec3 {
  const halfD = building.depth / 2;
  // Local approach point 3.2m outside the front entrance (-Z_local)
  const lx = 0;
  const lz = -(halfD + 3.2);
  const cosT = Math.cos(building.rotation_y);
  const sinT = Math.sin(building.rotation_y);
  return {
    x: building.position.x + lx * cosT + lz * sinT,
    y: 0,
    z: building.position.z - lx * sinT + lz * cosT,
  };
}

export function App() {
  const [users, setUsers] = useState<UserProfile[]>(FALLBACK_USERS);
  const [selectedUserId, setSelectedUserId] = useState<string>('USR-A');
  const [hasStarted, setHasStarted] = useState(false);
  const [appMode, setAppMode] = useState<'user' | 'admin'>('user');
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [backendOnline, setBackendOnline] = useState(false);
  const [wsConnected, setWsConnected] = useState(false);
  const [hardwareState, setHardwareState] = useState<HardwareState>(DEFAULT_HARDWARE_STATE);
  const [showHardwarePanel, setShowHardwarePanel] = useState(true);
  const [autoDistanceRssi, setAutoDistanceRssi] = useState(false);
  const [soundMuted, setSoundMuted] = useState(false);
  const [stats, setStats] = useState<DashboardStats>(DEFAULT_STATS);
  const [alerts, setAlerts] = useState<SecurityAlertRecord[]>([]);
  const [attempts, setAttempts] = useState<AccessAttemptRecord[]>([]);
  const [scanningDoorLabel, setScanningDoorLabel] = useState<string | null>(null);
  const [showFullMap, setShowFullMap] = useState(false);
  const [tailgaterEnabled, setTailgaterEnabled] = useState(false);
  const [emergencyActive, setEmergencyActive] = useState(false);
  const [cctvCameras, setCctvCameras] = useState<CctvCameraSpec[]>([]);
  const [activeCctvCamera, setActiveCctvCamera] = useState<CctvCameraSpec | null>(null);
  const [replayAttempt, setReplayAttempt] = useState<AccessAttemptRecord | null>(null);
  const [replayProgress, setReplayProgress] = useState(0);
  const [replayPlaying, setReplayPlaying] = useState(false);
  const [playerPos, setPlayerPos] = useState<Vec3>({ ...blueprint.constants.spawn_point });
  const [playerYaw, setPlayerYaw] = useState<number>(Math.PI);
  const [doorStatuses, setDoorStatuses] = useState<Record<string, DoorStatus>>(() => {
    const initial: Record<string, DoorStatus> = {};
    for (const door of blueprint.doors) {
      initial[door.door_id] = door.default_locked ? 'LOCKED' : 'UNLOCKED';
    }
    return initial;
  });

  const [playerLocation, setPlayerLocation] = useState<PlayerLocationInfo>(() =>
    detectPlayerLocation(blueprint.constants.spawn_point, blueprint),
  );
  const [teleportTarget, setTeleportTarget] = useState<Vec3 | null>(null);
  const [lastDecision, setLastDecision] = useState<AccessDecisionResponse | null>(null);
  const [isRequestingAccess, setIsRequestingAccess] = useState(false);
  const relockTimeoutRef = useRef<Record<string, number>>({});

  const activeUser = useMemo(
    () => users.find((u) => u.user_id === selectedUserId) ?? users[0],
    [users, selectedUserId],
  );

  // Replay animation ticker
  useEffect(() => {
    if (!replayAttempt || !replayPlaying) return;
    const interval = window.setInterval(() => {
      setReplayProgress((prev) => {
        if (prev >= 1) {
          setReplayPlaying(false);
          return 1;
        }
        return Math.min(1, prev + 0.025);
      });
    }, 60);
    return () => window.clearInterval(interval);
  }, [replayAttempt, replayPlaying]);

  // Initial backend sync + WebSocket real-time hub
  useEffect(() => {
    let active = true;

    async function syncInitial() {
      try {
        await fetchHealth();
        const [
          loadedUsers,
          loadedDoors,
          loadedHw,
          loadedStats,
          loadedAlerts,
          loadedLogs,
          loadedCctv,
          loadedEmerg,
        ] = await Promise.all([
          fetchUsers(),
          fetchDoors(),
          fetchHardwareState(),
          fetchStats(),
          fetchAlerts(80),
          fetchLogs(80),
          fetchCctvCameras(),
          fetchEmergencyStatus(),
        ]);
        if (!active) return;
        if (loadedUsers.length > 0) setUsers(loadedUsers);
        const statusMap: Record<string, DoorStatus> = {};
        for (const d of loadedDoors) {
          statusMap[d.door_id] = d.current_status;
        }
        setDoorStatuses((prev) => ({ ...prev, ...statusMap }));
        setHardwareState(loadedHw);
        setStats(loadedStats);
        setAlerts(loadedAlerts);
        setAttempts(loadedLogs);
        setCctvCameras(loadedCctv);
        setEmergencyActive(loadedEmerg.emergency.active);
        setBackendOnline(true);
      } catch {
        if (active) setBackendOnline(false);
      }
    }

    syncInitial();

    const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${wsProtocol}//${window.location.host}/ws/events`;
    let ws: WebSocket | null = null;
    try {
      ws = new WebSocket(wsUrl);
      ws.onopen = () => {
        if (active) setWsConnected(true);
      };
      ws.onclose = () => {
        if (active) setWsConnected(false);
      };
      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data);
          if (msg.type === 'door_status' && msg.payload?.door_id) {
            setDoorStatuses((prev) => ({
              ...prev,
              [msg.payload.door_id]: msg.payload.current_status,
            }));
          } else if (msg.type === 'hardware_state' && msg.payload) {
            setHardwareState(msg.payload);
          } else if (msg.type === 'stats_update' && msg.payload) {
            setStats(msg.payload);
          } else if (msg.type === 'emergency_mode' && msg.payload) {
            setEmergencyActive(Boolean(msg.payload.active));
          } else if (msg.type === 'security_alert' && msg.payload) {
            setAlerts((prev) => [msg.payload, ...prev.filter((a) => a.alert_id !== msg.payload.alert_id)]);
          } else if (msg.type === 'alert_acknowledged' && msg.payload) {
            setAlerts((prev) =>
              prev.map((a) => (a.alert_id === msg.payload.alert_id ? msg.payload : a)),
            );
          } else if (msg.type === 'alerts_bulk_acknowledged') {
            setAlerts((prev) => prev.map((a) => ({ ...a, acknowledged_status: 1 })));
          } else if (msg.type === 'user_updated' && msg.payload) {
            setUsers((prev) =>
              prev.map((u) => (u.user_id === msg.payload.user_id ? msg.payload : u)),
            );
          } else if (msg.type === 'access_attempt' && msg.payload) {
            fetchLogs(80)
              .then((logs) => {
                if (active) setAttempts(logs);
              })
              .catch(() => {});
          }
        } catch {
          // Ignore malformed ws message
        }
      };
    } catch {
      setWsConnected(false);
    }

    return () => {
      active = false;
      ws?.close();
    };
  }, []);

  const handleLocationChange = useCallback(
    (loc: PlayerLocationInfo, pos: Vec3, yaw: number) => {
      setPlayerLocation(loc);
      setPlayerPos(pos);
      setPlayerYaw(yaw);
    },
    [],
  );

  // Sync occupancy when user changes building/floor/lab
  const lastOccKeyRef = useRef('');
  useEffect(() => {
    if (!hasStarted || !backendOnline) return;
    const key = `${activeUser.user_id}|${playerLocation.building?.building_id ?? ''}|${playerLocation.floorNumber}|${playerLocation.lab?.lab_id ?? ''}`;
    if (key === lastOccKeyRef.current) return;
    lastOccKeyRef.current = key;
    updateOccupancy({
      user_id: activeUser.user_id,
      building_id: playerLocation.building?.building_id ?? null,
      floor_number: playerLocation.floorNumber,
      lab_id: playerLocation.lab?.lab_id ?? null,
      inside_campus: true,
    }).catch(() => {});
  }, [hasStarted, backendOnline, activeUser.user_id, playerLocation.building, playerLocation.floorNumber, playerLocation.lab]);

  const handleInteract = useCallback(
    async (loc: PlayerLocationInfo, trajectory: TrajectoryPoint[] = []) => {
      if (isRequestingAccess) return;
      const door = loc.nearestDoor?.door;
      if (door) {
        setIsRequestingAccess(true);
        setScanningDoorLabel(door.label);
        try {
          let hwOverride: HardwareStateUpdate | undefined = undefined;
          if (autoDistanceRssi && loc.nearestDoor) {
            const dist = Math.max(0.25, loc.nearestDoor.distance);
            const rssi = Math.round((-40.0 - 24.0 * Math.log10(dist)) * 10) / 10;
            const prox =
              rssi >= -42.0 ? 'NEAR' : rssi >= -65.0 ? 'WITHIN_RANGE' : 'OUT_OF_RANGE';
            hwOverride = { simulated_rssi_dbm: rssi, proximity_status: prox };
          }
          const decision = await requestDoorAccess({
            user_id: activeUser.user_id,
            door_id: door.door_id,
            trajectory,
            hardware_override: hwOverride,
          });
          setLastDecision(decision);
          setDoorStatuses((prev) => ({
            ...prev,
            [decision.door_id]: decision.door_status,
          }));
          setBackendOnline(true);

          if (decision.final_decision === 'GRANTED') {
            playAccessGrantedSound(soundMuted);
            window.clearTimeout(relockTimeoutRef.current[decision.door_id]);
            relockTimeoutRef.current[decision.door_id] = window.setTimeout(() => {
              setDoorStatuses((prev) => {
                if (emergencyActive && door.is_emergency_exit) return prev;
                return { ...prev, [decision.door_id]: 'LOCKED' };
              });
            }, decision.unlock_duration_sec * 1000 + 250);
          } else {
            playAccessDeniedSound(soundMuted);
          }
        } catch {
          setBackendOnline(false);
        } finally {
          setIsRequestingAccess(false);
          setScanningDoorLabel(null);
        }
        return;
      }

      // If standing inside an elevator and no door is closer, cycle to next floor
      if (loc.inElevator && loc.building) {
        const nextFloor = (loc.floorNumber + 1) % loc.building.floors_count;
        const gateDoor = loc.building.floors[nextFloor]?.restricted_gate_door_id;
        if (gateDoor) {
          const decision = await requestDoorAccess({
            user_id: activeUser.user_id,
            door_id: gateDoor,
            trajectory,
          }).catch(() => null);
          if (decision && decision.final_decision !== 'GRANTED') {
            setLastDecision(decision);
            playAccessDeniedSound(soundMuted);
            return;
          }
        }
        setTeleportTarget({
          x: loc.inElevator.world_center.x,
          y: nextFloor * blueprint.constants.floor_height,
          z: loc.inElevator.world_center.z,
        });
      }
    },
    [activeUser.user_id, autoDistanceRssi, emergencyActive, isRequestingAccess, soundMuted],
  );

  const handleUpdateHardware = useCallback(async (patch: HardwareStateUpdate) => {
    try {
      const updated = await updateHardwareState(patch);
      setHardwareState(updated);
    } catch {
      // Fallback local preview update
      setHardwareState((prev) => ({ ...prev, ...patch }));
    }
  }, []);

  const handleProbeUnoQ = useCallback(async () => {
    const res = await probeUnoQ();
    setHardwareState(res.hardware);
  }, []);

  const handleAcknowledgeAlert = useCallback(async (alertId: string) => {
    const updated = await acknowledgeAlert(alertId);
    setAlerts((prev) => prev.map((a) => (a.alert_id === alertId ? updated : a)));
    const freshStats = await fetchStats();
    setStats(freshStats);
  }, []);

  const handleAcknowledgeAllAlerts = useCallback(async () => {
    const res = await acknowledgeAllAlerts();
    setAlerts(res.alerts);
    setStats(res.stats);
  }, []);

  const handleUpdatePermissions = useCallback(
    async (userId: string, patch: PermissionUpdatePayload) => {
      const updated = await updateUserPermissions(userId, patch);
      setUsers((prev) => prev.map((u) => (u.user_id === userId ? updated : u)));
    },
    [],
  );

  const handleAdminUnlockDoor = useCallback(async (doorId: string) => {
    const door = await adminUnlockDoor(doorId);
    setDoorStatuses((prev) => ({ ...prev, [doorId]: door.current_status }));
  }, []);

  const handleAdminLockDoor = useCallback(async (doorId: string) => {
    const door = await adminLockDoor(doorId);
    setDoorStatuses((prev) => ({ ...prev, [doorId]: door.current_status }));
  }, []);

  const handleSimulateTamperDoor = useCallback(
    async (doorId: string) => {
      const res = await simulateDoorTamper({
        door_id: doorId,
        actor_label: `${activeUser.name} (Forced Attempt)`,
      });
      setDoorStatuses((prev) => ({ ...prev, [doorId]: res.door.current_status }));
      playAccessDeniedSound(soundMuted);
    },
    [activeUser.name, soundMuted],
  );

  const handleTailgateDetected = useCallback(
    async (doorId: string, trajectory: TrajectoryPoint[]) => {
      try {
        await simulateTailgating({
          door_id: doorId,
          primary_user_id: activeUser.user_id,
          follower_label: 'Unauthenticated Follower',
          trajectory,
        });
        playAccessDeniedSound(soundMuted);
      } catch {
        // Ignore if door relocked right before crossing
      }
    },
    [activeUser.user_id, soundMuted],
  );

  const handleToggleEmergency = useCallback(async () => {
    const res = await toggleEmergencyMode({
      active: !emergencyActive,
      triggered_by: appMode === 'admin' ? 'Security Administrator' : activeUser.name,
    });
    setEmergencyActive(res.emergency.active);
    setDoorStatuses((prev) => {
      const next = { ...prev };
      for (const exitDoor of res.emergency_exits) {
        next[exitDoor.door_id] = exitDoor.current_status;
      }
      return next;
    });
    if (res.emergency.active) {
      playAccessDeniedSound(soundMuted);
    }
  }, [emergencyActive, appMode, activeUser.name, soundMuted]);

  const handleElevatorFloorSelect = useCallback(
    async (building: BuildingSpec, targetFloor: number) => {
      const gateDoor = building.floors[targetFloor]?.restricted_gate_door_id;
      if (gateDoor) {
        try {
          const decision = await requestDoorAccess({
            user_id: activeUser.user_id,
            door_id: gateDoor,
          });
          setLastDecision(decision);
          if (decision.final_decision !== 'GRANTED') {
            return;
          }
        } catch {
          // Ignore network error in fallback
        }
      }
      setTeleportTarget({
        x: building.elevator.world_center.x,
        y: targetFloor * blueprint.constants.floor_height,
        z: building.elevator.world_center.z,
      });
    },
    [activeUser.user_id],
  );

  const handleTeleportToBuilding = useCallback((buildingId: string) => {
    if (buildingId === 'QUAD') {
      setTeleportTarget({ ...blueprint.constants.spawn_point });
      return;
    }
    const building = blueprint.buildings.find((b) => b.building_id === buildingId);
    if (building) {
      setTeleportTarget(getBuildingEntranceApproachPoint(building));
    }
  }, []);

  const handleTeleportConsumed = useCallback(() => {
    setTeleportTarget(null);
  }, []);

  const handleToggleMenu = useCallback(() => {
    if (!hasStarted) return;
    setIsMenuOpen((prev) => !prev);
  }, [hasStarted]);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-slate-950">
      <CampusScene
        blueprint={blueprint}
        activeUser={activeUser}
        doorStatuses={doorStatuses}
        playerPos={playerPos}
        playerLocation={playerLocation}
        isMenuOpen={!hasStarted || isMenuOpen || appMode === 'admin' || showFullMap}
        teleportTarget={teleportTarget}
        cctvCameras={cctvCameras}
        activeCctvCamera={appMode === 'admin' ? activeCctvCamera : null}
        emergencyActive={emergencyActive}
        tailgaterEnabled={tailgaterEnabled}
        replayAttempt={appMode === 'admin' ? replayAttempt : null}
        replayProgress={replayProgress}
        onTailgateDetected={handleTailgateDetected}
        onTeleportConsumed={handleTeleportConsumed}
        onLocationChange={handleLocationChange}
        onInteract={handleInteract}
        onToggleMenu={handleToggleMenu}
        onToggleMap={() => {
          if (hasStarted) setShowFullMap((m) => !m);
        }}
      />

      {!hasStarted && (
        <StartScreen
          users={users}
          selectedUserId={selectedUserId}
          backendOnline={backendOnline}
          onSelectUser={setSelectedUserId}
          onStart={() => setHasStarted(true)}
        />
      )}

      {hasStarted && appMode === 'user' && (
        <SimulationHUD
          activeUser={activeUser}
          users={users}
          buildings={blueprint.buildings}
          playerPos={playerPos}
          playerYaw={playerYaw}
          playerLocation={playerLocation}
          backendOnline={backendOnline}
          lastDecision={lastDecision}
          isRequestingAccess={isRequestingAccess}
          scanningDoorLabel={scanningDoorLabel}
          hardwareState={hardwareState}
          showHardwarePanel={showHardwarePanel}
          autoDistanceRssi={autoDistanceRssi}
          tailgaterEnabled={tailgaterEnabled}
          emergencyActive={emergencyActive}
          occupantsInsideBuildings={stats.occupants.filter((o) => Boolean(o.building_id))}
          activeAlertsCount={stats.active_alerts}
          soundMuted={soundMuted}
          onToggleSoundMuted={() => setSoundMuted((m) => !m)}
          onToggleHardwarePanel={() => setShowHardwarePanel((p) => !p)}
          onToggleAutoDistanceRssi={setAutoDistanceRssi}
          onToggleTailgater={() => setTailgaterEnabled((t) => !t)}
          onSimulateTamper={() =>
            handleSimulateTamperDoor(
              playerLocation.nearestDoor?.door.door_id ?? 'DOOR-ELEC-VLSI',
            )
          }
          onToggleEmergency={handleToggleEmergency}
          onUpdateHardware={handleUpdateHardware}
          onProbeUnoQ={handleProbeUnoQ}
          onDismissDecision={() => setLastDecision(null)}
          onSelectUser={setSelectedUserId}
          onInteract={() => handleInteract(playerLocation, [])}
          onElevatorFloorSelect={handleElevatorFloorSelect}
          onTeleportToBuilding={handleTeleportToBuilding}
          onOpenFullMap={() => setShowFullMap(true)}
          onSwitchToAdmin={() => {
            setIsMenuOpen(false);
            setAppMode('admin');
            Promise.all([fetchStats(), fetchAlerts(80), fetchLogs(80)])
              .then(([s, a, l]) => {
                setStats(s);
                setAlerts(a);
                setAttempts(l);
              })
              .catch(() => {});
          }}
          onOpenMenu={() => setIsMenuOpen(true)}
        />
      )}

      {hasStarted && appMode === 'admin' && (
        <AdminDashboard
          blueprint={blueprint}
          users={users}
          stats={stats}
          alerts={alerts}
          attempts={attempts}
          doorStatuses={doorStatuses}
          cctvCameras={cctvCameras}
          activeCctvCamera={activeCctvCamera}
          emergencyActive={emergencyActive}
          replayAttempt={replayAttempt}
          replayProgress={replayProgress}
          replayPlaying={replayPlaying}
          wsConnected={wsConnected}
          onAcknowledgeAlert={handleAcknowledgeAlert}
          onAcknowledgeAllAlerts={handleAcknowledgeAllAlerts}
          onUpdatePermissions={handleUpdatePermissions}
          onAdminUnlockDoor={handleAdminUnlockDoor}
          onAdminLockDoor={handleAdminLockDoor}
          onSimulateTamperDoor={handleSimulateTamperDoor}
          onSelectCctvCamera={setActiveCctvCamera}
          onToggleEmergency={handleToggleEmergency}
          onStartReplay={(att) => {
            setActiveCctvCamera(null);
            setReplayAttempt(att);
            setReplayProgress(0);
            setReplayPlaying(true);
          }}
          onStopReplay={() => {
            setReplayAttempt(null);
            setReplayPlaying(false);
          }}
          onReplayPlayToggle={() => {
            if (replayProgress >= 1) setReplayProgress(0);
            setReplayPlaying((p) => !p);
          }}
          onReplayScrub={(prog) => {
            setReplayPlaying(false);
            setReplayProgress(prog);
          }}
          onOpenFullMap={() => setShowFullMap(true)}
          onSwitchTo3D={() => {
            setActiveCctvCamera(null);
            setReplayAttempt(null);
            setAppMode('user');
          }}
        />
      )}

      {hasStarted && appMode === 'user' && isMenuOpen && (
        <SimulationMenuModal
          users={users}
          activeUser={activeUser}
          buildings={blueprint.buildings}
          onSelectUser={setSelectedUserId}
          onTeleportToBuilding={handleTeleportToBuilding}
          onClose={() => setIsMenuOpen(false)}
        />
      )}

      {hasStarted && showFullMap && (
        <CampusFullMapModal
          blueprint={blueprint}
          activeUser={activeUser}
          playerPos={playerPos}
          doorStatuses={doorStatuses}
          stats={stats}
          emergencyActive={emergencyActive}
          onTeleportToBuilding={(bid) => {
            setAppMode('user');
            setActiveCctvCamera(null);
            setReplayAttempt(null);
            handleTeleportToBuilding(bid);
          }}
          onClose={() => setShowFullMap(false)}
        />
      )}
    </div>
  );
}

export default App;
