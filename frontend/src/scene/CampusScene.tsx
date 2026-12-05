import { Canvas } from '@react-three/fiber';
import { Sky } from '@react-three/drei';
import type {
  AccessAttemptRecord,
  CampusBlueprint,
  CctvCameraSpec,
  DoorStatus,
  TrajectoryPoint,
  UserProfile,
  Vec3,
} from '../types/campus';
import type { PlayerLocationInfo } from '../physics/collisionEngine';
import { CampusGrounds } from './CampusGrounds';
import { BuildingMesh } from './BuildingMesh';
import { SmartDoorMesh } from './SmartDoorMesh';
import { ThirdPersonCharacter } from '../player/ThirdPersonCharacter';
import { CctvCameraMesh } from './CctvCameraMesh';
import { EmergencyEvacuationOverlay } from './EmergencyEvacuationOverlay';
import { TailgaterNpc } from './TailgaterNpc';
import { ReplayGhostAvatar } from './ReplayGhostAvatar';

interface CampusSceneProps {
  blueprint: CampusBlueprint;
  activeUser: UserProfile;
  doorStatuses: Record<string, DoorStatus>;
  playerPos: Vec3;
  playerLocation: PlayerLocationInfo;
  isMenuOpen: boolean;
  teleportTarget: Vec3 | null;
  cctvCameras: CctvCameraSpec[];
  activeCctvCamera: CctvCameraSpec | null;
  emergencyActive: boolean;
  tailgaterEnabled: boolean;
  replayAttempt: AccessAttemptRecord | null;
  replayProgress: number;
  onTailgateDetected: (doorId: string, trajectory: TrajectoryPoint[]) => void;
  onTeleportConsumed: () => void;
  onLocationChange: (
    loc: PlayerLocationInfo,
    pos: Vec3,
    yaw: number,
    trajectory: TrajectoryPoint[],
  ) => void;
  onInteract: (loc: PlayerLocationInfo, trajectory: TrajectoryPoint[]) => void;
  onToggleMenu: () => void;
  onToggleMap: () => void;
}

export function CampusScene({
  blueprint,
  activeUser,
  doorStatuses,
  playerPos,
  playerLocation,
  isMenuOpen,
  teleportTarget,
  cctvCameras,
  activeCctvCamera,
  emergencyActive,
  tailgaterEnabled,
  replayAttempt,
  replayProgress,
  onTailgateDetected,
  onTeleportConsumed,
  onLocationChange,
  onInteract,
  onToggleMenu,
  onToggleMap,
}: CampusSceneProps) {
  let cameraOverride: { position: Vec3; lookAt: Vec3 } | null = null;
  let activeBuildingViewId: string | null = playerLocation.building?.building_id ?? null;
  let activeFloorView = playerLocation.floorNumber;

  if (activeCctvCamera) {
    cameraOverride = {
      position: activeCctvCamera.position,
      lookAt: activeCctvCamera.look_at,
    };
    if (activeCctvCamera.building_id !== 'CAMPUS') {
      activeBuildingViewId = activeCctvCamera.building_id;
      activeFloorView = activeCctvCamera.floor_number;
    } else {
      activeBuildingViewId = null;
    }
  } else if (replayAttempt) {
    const door = blueprint.doors.find((d) => d.door_id === replayAttempt.door_id);
    if (door) {
      const nx = Math.sin(door.world_yaw);
      const nz = Math.cos(door.world_yaw);
      cameraOverride = {
        position: {
          x: door.world_pos.x - nx * 6.5 + nz * 3.5,
          y: door.world_pos.y + 4.2,
          z: door.world_pos.z - nz * 6.5 - nx * 3.5,
        },
        lookAt: {
          x: door.world_pos.x,
          y: door.world_pos.y + 1.2,
          z: door.world_pos.z,
        },
      };
      activeBuildingViewId = replayAttempt.building_id;
      activeFloorView = replayAttempt.floor_number;
    }
  }

  return (
    <Canvas
      shadows
      dpr={[1, 1.75]}
      camera={{ fov: 55, near: 0.2, far: 260, position: [0, 5, 22] }}
      className="h-full w-full"
    >
      <color attach="background" args={['#091326']} />
      <fog attach="fog" args={['#091326', 68, 165]} />

      <Sky
        distance={450000}
        sunPosition={[40, 28, 30]}
        inclination={0.48}
        azimuth={0.22}
        turbidity={6}
        rayleigh={1.2}
      />

      <hemisphereLight args={['#bae6fd', '#0f172a', 0.85]} />
      <directionalLight
        position={[48, 64, 42]}
        intensity={1.55}
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-left={-65}
        shadow-camera-right={65}
        shadow-camera-top={65}
        shadow-camera-bottom={-65}
        shadow-camera-near={5}
        shadow-camera-far={180}
        shadow-bias={-0.0005}
      />
      <directionalLight position={[-40, 30, -35]} intensity={0.45} color="#7dd3fc" />

      <CampusGrounds />

      {blueprint.buildings.map((building) => (
        <BuildingMesh
          key={building.building_id}
          building={building}
          activePlayerBuildingId={activeBuildingViewId}
          playerFloorNumber={activeFloorView}
        />
      ))}

      {blueprint.doors.map((door) => (
        <SmartDoorMesh
          key={door.door_id}
          door={door}
          status={doorStatuses[door.door_id] ?? (door.default_locked ? 'LOCKED' : 'UNLOCKED')}
          isNearest={playerLocation.nearestDoor?.door.door_id === door.door_id}
        />
      ))}

      {cctvCameras.map((cam) => (
        <CctvCameraMesh
          key={cam.camera_id}
          camera={cam}
          isSelected={activeCctvCamera?.camera_id === cam.camera_id}
        />
      ))}

      <EmergencyEvacuationOverlay blueprint={blueprint} active={emergencyActive} />

      <TailgaterNpc
        enabled={tailgaterEnabled && !activeCctvCamera && !replayAttempt}
        playerPos={playerPos}
        blueprint={blueprint}
        doorStatuses={doorStatuses}
        onTailgateDetected={onTailgateDetected}
      />

      <ReplayGhostAvatar
        attempt={replayAttempt}
        progress={replayProgress}
        blueprint={blueprint}
      />

      <ThirdPersonCharacter
        blueprint={blueprint}
        activeUser={activeUser}
        doorStatuses={doorStatuses}
        isMenuOpen={isMenuOpen}
        teleportTarget={teleportTarget}
        cameraOverride={cameraOverride}
        onTeleportConsumed={onTeleportConsumed}
        onLocationChange={onLocationChange}
        onInteract={onInteract}
        onToggleMenu={onToggleMenu}
        onToggleMap={onToggleMap}
      />
    </Canvas>
  );
}
