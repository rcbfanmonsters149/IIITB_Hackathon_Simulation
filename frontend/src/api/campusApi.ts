import type {
  AccessAttemptRecord,
  AccessDecisionResponse,
  CctvCameraSpec,
  DashboardStats,
  DoorRuntimeState,
  EmergencyState,
  HardwareState,
  HardwareStateUpdate,
  OccupantRecord,
  PermissionUpdatePayload,
  SecurityAlertRecord,
  TrajectoryPoint,
  UserProfile,
} from '../types/campus';

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? '';

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${url}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers ?? {}),
    },
    ...options,
  });
  if (!response.ok) {
    const text = await response.text().catch(() => response.statusText);
    throw new Error(`API ${response.status}: ${text}`);
  }
  return (await response.json()) as T;
}

export async function fetchHealth(): Promise<{
  status: string;
  buildings_count: number;
  doors_count: number;
  hardware: HardwareState;
  stats: DashboardStats;
}> {
  return requestJson('/api/health');
}

export async function fetchUsers(): Promise<UserProfile[]> {
  const res = await requestJson<{ users: UserProfile[] }>('/api/users');
  return res.users;
}

export async function updateUserPermissions(
  userId: string,
  payload: PermissionUpdatePayload,
): Promise<UserProfile> {
  const res = await requestJson<{ user: UserProfile }>(`/api/users/${userId}/permissions`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  return res.user;
}

export async function fetchUserLogs(userId: string, limit = 25): Promise<AccessAttemptRecord[]> {
  const res = await requestJson<{ attempts: AccessAttemptRecord[] }>(
    `/api/users/${userId}/logs?limit=${limit}`,
  );
  return res.attempts;
}

export async function fetchDoors(): Promise<DoorRuntimeState[]> {
  const res = await requestJson<{ doors: DoorRuntimeState[] }>('/api/doors');
  return res.doors;
}

export async function adminUnlockDoor(doorId: string): Promise<DoorRuntimeState> {
  const res = await requestJson<{ door: DoorRuntimeState }>(`/api/doors/${doorId}/unlock`, {
    method: 'POST',
  });
  return res.door;
}

export async function adminLockDoor(doorId: string): Promise<DoorRuntimeState> {
  const res = await requestJson<{ door: DoorRuntimeState }>(`/api/doors/${doorId}/lock`, {
    method: 'POST',
  });
  return res.door;
}

export async function requestDoorAccess(payload: {
  user_id: string;
  door_id: string;
  position?: { x: number; y: number; z: number };
  trajectory?: TrajectoryPoint[];
  hardware_override?: HardwareStateUpdate;
}): Promise<AccessDecisionResponse> {
  return requestJson<AccessDecisionResponse>('/api/access/request', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function simulateTailgating(payload: {
  door_id: string;
  primary_user_id?: string;
  follower_label?: string;
  trajectory?: TrajectoryPoint[];
}): Promise<{ attempt: AccessAttemptRecord; alert: SecurityAlertRecord }> {
  return requestJson('/api/security/tailgating', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function simulateDoorTamper(payload: {
  door_id: string;
  actor_label?: string;
}): Promise<{ door: DoorRuntimeState; attempt: AccessAttemptRecord; alert: SecurityAlertRecord }> {
  return requestJson('/api/security/tamper', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchEmergencyStatus(): Promise<{
  emergency: EmergencyState;
  occupants_inside_buildings: OccupantRecord[];
}> {
  return requestJson('/api/emergency/status');
}

export async function toggleEmergencyMode(payload: {
  active: boolean;
  triggered_by?: string;
}): Promise<{
  emergency: EmergencyState;
  emergency_exits: DoorRuntimeState[];
  alert: SecurityAlertRecord | null;
  occupants_inside_buildings: OccupantRecord[];
}> {
  return requestJson('/api/emergency/toggle', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchCctvCameras(): Promise<CctvCameraSpec[]> {
  const res = await requestJson<{ cameras: CctvCameraSpec[] }>('/api/cctv/cameras');
  return res.cameras;
}

export async function fetchHardwareState(): Promise<HardwareState> {
  const res = await requestJson<{ hardware: HardwareState }>('/api/hardware/state');
  return res.hardware;
}

export async function updateHardwareState(payload: HardwareStateUpdate): Promise<HardwareState> {
  const res = await requestJson<{ hardware: HardwareState }>('/api/hardware/state', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res.hardware;
}

export async function probeUnoQ(): Promise<{
  probe: { connected: boolean; error?: string };
  hardware: HardwareState;
}> {
  return requestJson('/api/hardware/probe-uno-q', { method: 'POST' });
}

export async function fetchLogs(limit = 80): Promise<AccessAttemptRecord[]> {
  const res = await requestJson<{ attempts: AccessAttemptRecord[] }>(`/api/logs?limit=${limit}`);
  return res.attempts;
}

export async function fetchAlerts(limit = 80): Promise<SecurityAlertRecord[]> {
  const res = await requestJson<{ alerts: SecurityAlertRecord[] }>(`/api/alerts?limit=${limit}`);
  return res.alerts;
}

export async function acknowledgeAlert(alertId: string): Promise<SecurityAlertRecord> {
  const res = await requestJson<{ alert: SecurityAlertRecord }>(
    `/api/alerts/${alertId}/acknowledge`,
    { method: 'POST' },
  );
  return res.alert;
}

export async function acknowledgeAllAlerts(): Promise<{
  acknowledged_count: number;
  alerts: SecurityAlertRecord[];
  stats: DashboardStats;
}> {
  return requestJson('/api/alerts/acknowledge-all', { method: 'POST' });
}

export async function fetchStats(): Promise<DashboardStats> {
  const res = await requestJson<{ stats: DashboardStats }>('/api/stats');
  return res.stats;
}

export async function updateOccupancy(payload: {
  user_id: string;
  building_id: string | null;
  floor_number: number;
  lab_id: string | null;
  inside_campus?: boolean;
}): Promise<DashboardStats> {
  const res = await requestJson<{ stats: DashboardStats }>('/api/occupancy', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res.stats;
}
