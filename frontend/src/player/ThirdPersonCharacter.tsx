import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type {
  CampusBlueprint,
  DoorStatus,
  TrajectoryPoint,
  UserProfile,
  Vec3,
} from '../types/campus';
import { detectPlayerLocation, type PlayerLocationInfo, stepCharacterPhysics } from '../physics/collisionEngine';

interface ThirdPersonCharacterProps {
  blueprint: CampusBlueprint;
  activeUser: UserProfile;
  doorStatuses: Record<string, DoorStatus>;
  isMenuOpen: boolean;
  teleportTarget: Vec3 | null;
  cameraOverride: { position: Vec3; lookAt: Vec3 } | null;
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

export function ThirdPersonCharacter({
  blueprint,
  activeUser,
  doorStatuses,
  isMenuOpen,
  teleportTarget,
  cameraOverride,
  onTeleportConsumed,
  onLocationChange,
  onInteract,
  onToggleMenu,
  onToggleMap,
}: ThirdPersonCharacterProps) {
  const { camera, gl } = useThree();

  const groupRef = useRef<THREE.Group>(null);
  const leftLegRef = useRef<THREE.Mesh>(null);
  const rightLegRef = useRef<THREE.Mesh>(null);
  const leftArmRef = useRef<THREE.Mesh>(null);
  const rightArmRef = useRef<THREE.Mesh>(null);

  const posRef = useRef<Vec3>({ ...blueprint.constants.spawn_point });
  const vyRef = useRef(0);
  const facingYawRef = useRef(Math.PI); // face -Z (toward Quad)
  const camYawRef = useRef(0);
  const camPitchRef = useRef(0.38);
  const camDistRef = useRef(6.2);
  const camCurrentPosRef = useRef(new THREE.Vector3(0, 4.5, 22));
  const walkPhaseRef = useRef(0);

  const keysRef = useRef<Set<string>>(new Set());
  const jumpQueuedRef = useRef(false);
  const draggingRef = useRef(false);
  const lastMouseRef = useRef({ x: 0, y: 0 });
  const lastLocationEmitRef = useRef(0);
  const lastTrajSampleRef = useRef(0);
  const trajectoryRef = useRef<TrajectoryPoint[]>([]);
  const latestLocationRef = useRef<PlayerLocationInfo>(
    detectPlayerLocation(blueprint.constants.spawn_point, blueprint),
  );

  // Store callbacks in refs so keyboard listeners never go stale
  const onInteractRef = useRef(onInteract);
  onInteractRef.current = onInteract;
  const onToggleMenuRef = useRef(onToggleMenu);
  onToggleMenuRef.current = onToggleMenu;
  const onToggleMapRef = useRef(onToggleMap);
  onToggleMapRef.current = onToggleMap;
  const isMenuOpenRef = useRef(isMenuOpen);
  isMenuOpenRef.current = isMenuOpen;

  useEffect(() => {
    if (teleportTarget) {
      posRef.current = { ...teleportTarget };
      vyRef.current = 0;
      trajectoryRef.current = [{ ...teleportTarget, t: 0 }];
      const loc = detectPlayerLocation(posRef.current, blueprint);
      latestLocationRef.current = loc;
      onLocationChange(loc, { ...posRef.current }, facingYawRef.current, [...trajectoryRef.current]);
      onTeleportConsumed();
    }
  }, [teleportTarget, blueprint, onLocationChange, onTeleportConsumed]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) {
        return;
      }
      const code = e.code;
      if (code === 'Escape') {
        e.preventDefault();
        onToggleMenuRef.current();
        return;
      }
      if (code === 'KeyM' && !e.repeat) {
        e.preventDefault();
        onToggleMapRef.current();
        return;
      }
      if (isMenuOpenRef.current) return;

      if (code === 'Space') {
        e.preventDefault();
        jumpQueuedRef.current = true;
      }
      if (code === 'KeyE' && !e.repeat) {
        e.preventDefault();
        onInteractRef.current(latestLocationRef.current, [...trajectoryRef.current]);
      }
      keysRef.current.add(code);
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
    };

    const handleBlur = () => {
      keysRef.current.clear();
      draggingRef.current = false;
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, []);

  useEffect(() => {
    const dom = gl.domElement;

    const handleMouseDown = (e: MouseEvent) => {
      if (isMenuOpenRef.current) return;
      draggingRef.current = true;
      lastMouseRef.current = { x: e.clientX, y: e.clientY };
    };

    const handleMouseMove = (e: MouseEvent) => {
      if (isMenuOpenRef.current) return;
      if (document.pointerLockElement === dom) {
        camYawRef.current -= e.movementX * 0.0042;
        camPitchRef.current = THREE.MathUtils.clamp(
          camPitchRef.current + e.movementY * 0.0036,
          0.08,
          1.15,
        );
        return;
      }
      if (!draggingRef.current) return;
      const dx = e.clientX - lastMouseRef.current.x;
      const dy = e.clientY - lastMouseRef.current.y;
      lastMouseRef.current = { x: e.clientX, y: e.clientY };
      camYawRef.current -= dx * 0.0055;
      camPitchRef.current = THREE.MathUtils.clamp(camPitchRef.current + dy * 0.0045, 0.08, 1.15);
    };

    const handleMouseUp = () => {
      draggingRef.current = false;
    };

    const handleWheel = (e: WheelEvent) => {
      if (isMenuOpenRef.current) return;
      camDistRef.current = THREE.MathUtils.clamp(camDistRef.current + e.deltaY * 0.004, 2.8, 14.0);
    };

    dom.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    dom.addEventListener('wheel', handleWheel, { passive: true });
    return () => {
      dom.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      dom.removeEventListener('wheel', handleWheel);
    };
  }, [gl]);

  useFrame(({ clock }, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const keys = keysRef.current;

    let forwardInput = 0;
    let strafeInput = 0;
    if (!isMenuOpen) {
      if (keys.has('KeyW') || keys.has('ArrowUp')) forwardInput += 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) forwardInput -= 1;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) strafeInput -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) strafeInput += 1;
    }

    const isRunning = keys.has('ShiftLeft') || keys.has('ShiftRight');
    const speed = isRunning ? 9.2 : 4.9;

    // Camera forward vector on XZ plane (camera looks from +sin(yaw), +cos(yaw) back toward player)
    const forwardX = -Math.sin(camYawRef.current);
    const forwardZ = -Math.cos(camYawRef.current);
    const rightX = Math.cos(camYawRef.current);
    const rightZ = -Math.sin(camYawRef.current);

    let moveX = forwardX * forwardInput + rightX * strafeInput;
    let moveZ = forwardZ * forwardInput + rightZ * strafeInput;
    const moveLen = Math.hypot(moveX, moveZ);
    const isMoving = moveLen > 0.01;
    if (isMoving) {
      moveX = (moveX / moveLen) * speed * dt;
      moveZ = (moveZ / moveLen) * speed * dt;
      const targetYaw = Math.atan2(moveX, moveZ);
      // Shortest-angle lerp for character heading
      let diff = targetYaw - facingYawRef.current;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      facingYawRef.current += diff * Math.min(1, dt * 12);
    }

    const jumpReq = jumpQueuedRef.current;
    jumpQueuedRef.current = false;

    const physics = stepCharacterPhysics({
      pos: posRef.current,
      vy: vyRef.current,
      desiredMoveX: moveX,
      desiredMoveZ: moveZ,
      jumpRequested: jumpReq,
      dt,
      blueprint,
      doorStatuses,
    });

    posRef.current = physics.pos;
    vyRef.current = physics.vy;

    // Update character transform & procedural limbs
    if (groupRef.current) {
      groupRef.current.position.set(physics.pos.x, physics.pos.y, physics.pos.z);
      groupRef.current.rotation.y = facingYawRef.current;
    }

    if (isMoving && physics.isGrounded) {
      walkPhaseRef.current += dt * (isRunning ? 13.5 : 8.5);
      const swing = Math.sin(walkPhaseRef.current) * (isRunning ? 0.68 : 0.45);
      if (leftLegRef.current) leftLegRef.current.rotation.x = swing;
      if (rightLegRef.current) rightLegRef.current.rotation.x = -swing;
      if (leftArmRef.current) leftArmRef.current.rotation.x = -swing * 0.85;
      if (rightArmRef.current) rightArmRef.current.rotation.x = swing * 0.85;
    } else {
      if (leftLegRef.current) leftLegRef.current.rotation.x = THREE.MathUtils.lerp(leftLegRef.current.rotation.x, 0, dt * 10);
      if (rightLegRef.current) rightLegRef.current.rotation.x = THREE.MathUtils.lerp(rightLegRef.current.rotation.x, 0, dt * 10);
      if (leftArmRef.current) leftArmRef.current.rotation.x = THREE.MathUtils.lerp(leftArmRef.current.rotation.x, 0, dt * 10);
      if (rightArmRef.current) rightArmRef.current.rotation.x = THREE.MathUtils.lerp(rightArmRef.current.rotation.x, 0, dt * 10);
    }

    // Record trajectory points (~5.5 Hz, last 30 points) for Event Replay
    const nowSec = clock.getElapsedTime();
    if (nowSec - lastTrajSampleRef.current > 0.18) {
      lastTrajSampleRef.current = nowSec;
      const pts = trajectoryRef.current;
      const lastPt = pts[pts.length - 1];
      if (
        !lastPt ||
        Math.hypot(physics.pos.x - lastPt.x, physics.pos.z - lastPt.z) > 0.15 ||
        Math.abs(physics.pos.y - lastPt.y) > 0.1
      ) {
        pts.push({
          x: Number(physics.pos.x.toFixed(3)),
          y: Number(physics.pos.y.toFixed(3)),
          z: Number(physics.pos.z.toFixed(3)),
          t: Number(nowSec.toFixed(2)),
        });
        if (pts.length > 30) pts.shift();
      }
    }

    // Location & proximity update throttled cleanly (~12 Hz)
    if (nowSec - lastLocationEmitRef.current > 0.08) {
      lastLocationEmitRef.current = nowSec;
      const loc = detectPlayerLocation(physics.pos, blueprint);
      latestLocationRef.current = loc;
      onLocationChange(loc, { ...physics.pos }, facingYawRef.current, [...trajectoryRef.current]);
    }

    // Apply CCTV / Replay Camera Override or Smooth Third-Person Camera
    if (cameraOverride) {
      const ovPos = new THREE.Vector3(
        cameraOverride.position.x,
        cameraOverride.position.y,
        cameraOverride.position.z,
      );
      camCurrentPosRef.current.lerp(ovPos, Math.min(1, dt * 10));
      camera.position.copy(camCurrentPosRef.current);
      camera.lookAt(
        cameraOverride.lookAt.x,
        cameraOverride.lookAt.y,
        cameraOverride.lookAt.z,
      );
      return;
    }

    const isInside = latestLocationRef.current.building !== null;
    const desiredDist = isInside ? Math.min(camDistRef.current, 4.1) : camDistRef.current;
    const horizDist = desiredDist * Math.cos(camPitchRef.current);
    const vertDist = desiredDist * Math.sin(camPitchRef.current);

    const targetCamPos = new THREE.Vector3(
      physics.pos.x + Math.sin(camYawRef.current) * horizDist,
      physics.pos.y + 1.45 + vertDist,
      physics.pos.z + Math.cos(camYawRef.current) * horizDist,
    );

    camCurrentPosRef.current.lerp(targetCamPos, Math.min(1, dt * 9.5));
    camera.position.copy(camCurrentPosRef.current);
    camera.lookAt(physics.pos.x, physics.pos.y + 1.35, physics.pos.z);
  });

  return (
    <group ref={groupRef} position={[posRef.current.x, posRef.current.y, posRef.current.z]}>
      {/* Shadow ring beneath feet */}
      <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.38, 18]} />
        <meshBasicMaterial color={activeUser.badge_color} transparent opacity={0.38} />
      </mesh>

      {/* Legs */}
      <mesh ref={leftLegRef} position={[-0.12, 0.42, 0]} castShadow>
        <boxGeometry args={[0.16, 0.72, 0.18]} />
        <meshStandardMaterial color="#1e293b" roughness={0.65} />
      </mesh>
      <mesh ref={rightLegRef} position={[0.12, 0.42, 0]} castShadow>
        <boxGeometry args={[0.16, 0.72, 0.18]} />
        <meshStandardMaterial color="#1e293b" roughness={0.65} />
      </mesh>

      {/* Torso Jacket */}
      <mesh position={[0, 1.05, 0]} castShadow>
        <boxGeometry args={[0.46, 0.62, 0.26]} />
        <meshStandardMaterial color={activeUser.badge_color} roughness={0.45} metalness={0.15} />
      </mesh>

      {/* Smart Campus ID Lanyard Badge */}
      <mesh position={[0.1, 1.08, 0.14]}>
        <boxGeometry args={[0.12, 0.16, 0.02]} />
        <meshStandardMaterial color="#f8fafc" emissive="#e0f2fe" emissiveIntensity={0.65} />
      </mesh>

      {/* Arms */}
      <mesh ref={leftArmRef} position={[-0.31, 1.04, 0]} castShadow>
        <boxGeometry args={[0.13, 0.54, 0.15]} />
        <meshStandardMaterial color="#334155" roughness={0.55} />
      </mesh>
      <group ref={rightArmRef} position={[0.31, 1.04, 0]}>
        <mesh castShadow>
          <boxGeometry args={[0.13, 0.54, 0.15]} />
          <meshStandardMaterial color="#334155" roughness={0.55} />
        </mesh>
        {/* Authorized BLE Smartphone in hand */}
        <mesh position={[0, -0.22, 0.1]}>
          <boxGeometry args={[0.08, 0.14, 0.03]} />
          <meshStandardMaterial color="#0ea5e9" emissive="#38bdf8" emissiveIntensity={1.4} />
        </mesh>
      </group>

      {/* Head & Face */}
      <mesh position={[0, 1.54, 0]} castShadow>
        <sphereGeometry args={[0.19, 16, 16]} />
        <meshStandardMaterial color="#f1c27d" roughness={0.6} />
      </mesh>
      {/* Stylish visor / glasses */}
      <mesh position={[0, 1.57, 0.16]}>
        <boxGeometry args={[0.24, 0.06, 0.06]} />
        <meshStandardMaterial color="#0f172a" metalness={0.8} roughness={0.2} />
      </mesh>
    </group>
  );
}
