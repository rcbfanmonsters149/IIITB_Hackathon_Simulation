export type DoorStatus = 'LOCKED' | 'UNLOCKED' | 'DENIED' | 'TAMPERED';
export type HardwareMode = 'SIMULATED' | 'UNO_Q_BRIDGE';
export type FaceRecognitionStatus = 'MATCHED' | 'NOT_MATCHED' | 'UNKNOWN_PERSON';
export type BlePhoneStatus =
  | 'AUTHORIZED_PHONE_DETECTED'
  | 'UNAUTHORIZED_PHONE_DETECTED'
  | 'NO_PHONE_DETECTED';
export type ProximityZoneStatus = 'NEAR' | 'WITHIN_RANGE' | 'OUT_OF_RANGE';
export type AlertSeverity = 'Low' | 'Medium' | 'High' | 'Critical';

export interface HardwareState {
  mode: HardwareMode;
  is_simulated: boolean;
  label: string;
  face_status: FaceRecognitionStatus;
  ble_phone_status: BlePhoneStatus;
  proximity_status: ProximityZoneStatus;
  simulated_rssi_dbm: number;
  simulated_confidence: number;
  uno_q_connected: boolean;
  uno_q_url: string;
}

export interface HardwareStateUpdate {
  mode?: HardwareMode;
  face_status?: FaceRecognitionStatus;
  ble_phone_status?: BlePhoneStatus;
  proximity_status?: ProximityZoneStatus;
  simulated_rssi_dbm?: number;
  simulated_confidence?: number;
}

export interface TrajectoryPoint {
  x: number;
  y: number;
  z: number;
  t: number;
}

export interface AccessAttemptRecord {
  attempt_id: string;
  user_id: string;
  user_name: string;
  building_id: string;
  floor_number: number;
  lab_id: string | null;
  door_id: string;
  timestamp: string;
  hardware_mode: HardwareMode;
  is_simulated: number;
  face_result: string;
  ble_result: string;
  proximity_result: string;
  authorization_result: string;
  final_decision: 'GRANTED' | 'DENIED';
  denial_reason: string | null;
  trajectory?: TrajectoryPoint[] | null;
}

export interface EmergencyState {
  active: boolean;
  activated_at: string | null;
  triggered_by: string | null;
  policy: string;
}

export interface CctvCameraSpec {
  camera_id: string;
  label: string;
  building_id: string;
  floor_number: number;
  position: { x: number; y: number; z: number };
  look_at: { x: number; y: number; z: number };
}

export interface SecurityAlertRecord {
  alert_id: string;
  event_type: string;
  severity: AlertSeverity;
  user_id: string | null;
  user_name: string | null;
  building_id: string | null;
  lab_id: string | null;
  door_id: string | null;
  location: string;
  description: string;
  timestamp: string;
  acknowledged_status: number;
  acknowledged_at: string | null;
}

export interface OccupantRecord {
  user_id: string;
  user_name: string;
  building_id: string | null;
  floor_number: number | null;
  lab_id: string | null;
  inside_campus: number;
  updated_at: string;
}

export interface DashboardStats {
  total_users: number;
  users_inside_campus: number;
  successful_attempts: number;
  denied_attempts: number;
  active_alerts: number;
  building_occupancy: Record<string, number>;
  lab_occupancy: Record<string, number>;
  occupants: OccupantRecord[];
}

export interface PermissionUpdatePayload {
  authorized_buildings?: string[];
  authorized_floors?: Record<string, number[]>;
  authorized_labs?: string[];
  valid_from?: string;
  valid_until?: string;
  schedule_start_hour?: number | null;
  schedule_end_hour?: number | null;
  clear_schedule?: boolean;
  active_status?: 'ACTIVE' | 'SUSPENDED';
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface WorldAABB {
  id: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  kind?: string;
  building_id?: string;
  floor_number?: number;
}

export interface WorldFloorSlab {
  id: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  topY: number;
  floor_number: number;
}

export interface WorldStair {
  id: string;
  building_id: string;
  from_floor: number;
  to_floor: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  start_point: Vec3;
  end_point: Vec3;
  start_y: number;
  end_y: number;
}

export interface LabSpec {
  lab_id: string;
  building_id: string;
  floor_number: number;
  laboratory_name: string;
  short_name: string;
  prop_theme: string;
  security_level: string;
  door_id: string;
  bounds_local: {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
  };
  bounds_world: WorldAABB;
}

export interface DoorSpec {
  door_id: string;
  label: string;
  door_type: 'building_entrance' | 'lab_door' | 'floor_gate' | 'emergency_exit';
  building_id: string;
  floor_number: number;
  lab_id: string | null;
  local_pos: Vec3;
  world_pos: Vec3;
  axis: 'x' | 'z';
  width: number;
  height: number;
  is_emergency_exit: boolean;
  auto_relock_sec: number;
  default_locked: boolean;
  world_aabb: WorldAABB;
  world_yaw: number;
}

export interface FloorSpec {
  floor_id: string;
  floor_number: number;
  label: string;
  elevation_y: number;
  restricted_gate_door_id: string | null;
  slabs: Array<{
    id: string;
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
    y: number;
    thickness: number;
  }>;
  walls: WorldAABB[];
  stairs: Array<{
    id: string;
    from_floor: number;
    to_floor: number;
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
    start_y: number;
    end_y: number;
    steps: number;
  }>;
  labs: LabSpec[];
  doors: DoorSpec[];
}

export interface BuildingSpec {
  building_id: string;
  building_name: string;
  short_code: string;
  accent_color: string;
  facade_tint: string;
  position: Vec3;
  rotation_y: number;
  width: number;
  depth: number;
  floors_count: number;
  roof_slab: {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
    y: number;
    thickness: number;
  };
  elevator: {
    elevator_id: string;
    building_id: string;
    local_bounds: {
      minX: number;
      maxX: number;
      minZ: number;
      maxZ: number;
    };
    world_bounds: WorldAABB;
    world_center: Vec3;
    world_entry: Vec3;
    floors_count: number;
  };
  world_bounds: WorldAABB;
  world_colliders: WorldAABB[];
  world_floors: WorldFloorSlab[];
  world_stairs: WorldStair[];
  floors: FloorSpec[];
}

export interface CampusBlueprint {
  schema_version: string;
  constants: {
    floor_height: number;
    wall_thickness: number;
    wall_height: number;
    door_width: number;
    door_height: number;
    campus_half_extent: number;
    spawn_point: Vec3;
    emergency_assembly_point: Vec3;
  };
  buildings: BuildingSpec[];
  labs: LabSpec[];
  doors: DoorSpec[];
}

export interface UserPermissions {
  authorized_buildings: string[];
  authorized_floors: Record<string, number[]>;
  authorized_labs: string[];
  valid_from: string;
  valid_until: string;
  schedule_start_hour: number | null;
  schedule_end_hour: number | null;
}

export interface UserProfile {
  user_id: string;
  name: string;
  role: string;
  ble_mac: string | null;
  badge_color: string;
  active_status: 'ACTIVE' | 'SUSPENDED';
  permissions: UserPermissions;
}

export interface DoorRuntimeState {
  door_id: string;
  label: string;
  door_type: string;
  building_id: string;
  floor_number: number;
  lab_id: string | null;
  is_emergency_exit: number;
  auto_relock_sec: number;
  current_status: DoorStatus;
  last_updated_at: string;
  last_actor_id: string | null;
}

export interface CheckDetail {
  key: string;
  label: string;
  passed: boolean;
  status_text: string;
  is_simulated: boolean;
}

export interface AccessDecisionResponse {
  attempt_id: string;
  timestamp: string;
  user_id: string;
  user_name: string;
  door_id: string;
  building_id: string;
  building_name: string;
  floor_number: number;
  lab_id: string | null;
  laboratory_name: string | null;
  hardware_mode: HardwareMode;
  is_simulated: boolean;
  face_result: string;
  ble_result: string;
  proximity_result: string;
  building_authorized: boolean;
  floor_authorized: boolean;
  lab_authorized: boolean;
  final_decision: 'GRANTED' | 'DENIED';
  door_status: DoorStatus;
  unlock_duration_sec: number;
  denial_reason: string | null;
  checks: CheckDetail[];
  alert_generated: Record<string, unknown> | null;
}
