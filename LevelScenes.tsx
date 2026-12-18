import {Html} from '@react-three/drei';
import {useFrame, useThree} from '@react-three/fiber';
import {
  CapsuleCollider,
  CuboidCollider,
  type RapierRigidBody,
  RigidBody,
} from '@react-three/rapier';
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import * as THREE from 'three';
import {getConfig, type GiftId, QUEST_CONFIG} from './constants';
import {type InputSnapshot} from './input';
import {approach, shapeAxis, shapeStick, type TouchState} from './TouchControls';
import {type BoutiqueUpgrades, type RooftopPhase} from './types';
import {isBodyAlive, toVec3} from './utils';
import {
  BirthdayCake3D,
  type BurstEmitterHandle,
  FirstPersonPickaxe3D,
  GiftItem3D,
  PastelHeart3D,
  RoyalThrone,
  SiyancheeCharacter,
  SleepingSiyanaCharacter,
  SparkleBurstPool,
  StormCloud3D,
  useMineStoneTexture,
  usePastelWoodTexture,
  useRooftopTileTexture,
} from './GiftItems3D';

// Pre-allocated scratch vectors (zero per-frame GC allocations)
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _moveDir = new THREE.Vector3();
const _viewOffset = new THREE.Vector3();
const _toItem = new THREE.Vector3();
const _lookDir = new THREE.Vector3();

const PASTEL_CONFETTI = ['#f472b6', '#fbcfe8', '#d8b4fe', '#fbbf24', '#fff8f0'];
const HEART_PALETTE = ['#fb7185', '#f472b6', '#fda4af', '#fde047'];
const GOLD_PALETTE = ['#fbbf24', '#fde047', '#fef08a', '#f59e0b'];
const STAR_PALETTE = ['#fde047', '#f9a8d4', '#c084fc', '#ffffff'];

/** Portrait-adaptive FOV so narrow mobile phones keep a comfortable wide first-person view. */
function usePortraitFirstPersonFov(baseFov: number) {
  const {camera, size} = useThree();
  const aspect = size.width / Math.max(1, size.height);

  useEffect(() => {
    if (camera instanceof THREE.PerspectiveCamera) {
      const targetFov =
        aspect < 1
          ? Math.min(86, baseFov / Math.pow(Math.max(aspect, 0.5), 0.32))
          : baseFov;
      if (Math.abs(camera.fov - targetFov) > 0.2) {
        camera.fov = targetFov;
        camera.updateProjectionMatrix();
      }
    }
  }, [camera, aspect, baseFov]);
}

/** Shared drag-to-look tracker driven strictly by useInput's pointer snapshot (works on mouse + touch). */
interface DragLookState {
  wasDown: boolean;
  lastX: number;
  lastY: number;
  dragDist: number;
  lastReleaseWasDrag: boolean;
}

function createDragLookState(): DragLookState {
  return {
    wasDown: false,
    lastX: 0,
    lastY: 0,
    dragDist: 0,
    lastReleaseWasDrag: false,
  };
}

function updateDragLook(
  drag: DragLookState,
  pointer: InputSnapshot['pointer'],
  yawRef: React.MutableRefObject<number>,
  pitchRef: React.MutableRefObject<number>,
  minPitch = -0.78,
  maxPitch = 0.72,
  minYaw?: number,
  maxYaw?: number,
) {
  if (pointer.down) {
    if (!drag.wasDown) {
      drag.wasDown = true;
      drag.lastX = pointer.clientX;
      drag.lastY = pointer.clientY;
      drag.dragDist = 0;
      drag.lastReleaseWasDrag = false;
    } else {
      const dx = pointer.clientX - drag.lastX;
      const dy = pointer.clientY - drag.lastY;
      drag.lastX = pointer.clientX;
      drag.lastY = pointer.clientY;
      drag.dragDist += Math.hypot(dx, dy);
      if (drag.dragDist > 4) {
        yawRef.current -= dx * 0.0052;
        if (minYaw !== undefined && maxYaw !== undefined) {
          yawRef.current = THREE.MathUtils.clamp(yawRef.current, minYaw, maxYaw);
        }
        pitchRef.current = THREE.MathUtils.clamp(
          pitchRef.current - dy * 0.0044,
          minPitch,
          maxPitch,
        );
      }
    }
  } else if (drag.wasDown) {
    drag.lastReleaseWasDrag = drag.dragDist > 10;
    drag.wasDown = false;
  }
}

function siyanSpeechVisible(text: string | null): text is string {
  return Boolean(text && text.trim().length > 0);
}

// ============================================================================
// LEVEL 1: THE HIDDEN GIFTS HOUSE (FIRST-PERSON, UNMARKED HIDDEN GIFTS)
// ============================================================================

export interface Level1Props {
  enabled: boolean;
  showWorldLabels: boolean;
  assistOnRef: React.MutableRefObject<boolean>;
  inputRef: React.MutableRefObject<InputSnapshot>;
  touchRef: React.MutableRefObject<TouchState>;
  deliveredGifts: GiftId[];
  carryingGift: GiftId | null;
  houseSecretsFound: string[];
  siyanaSpeech: string | null;
  onPickupGift: (giftId: GiftId) => void;
  onDeliverGift: (giftId: GiftId) => void;
  onFindSecret: (secretId: string, message: string) => void;
  onNearbyPromptChange: (prompt: string | null) => void;
}

const HOUSE_SPAWN: [number, number, number] = [0, 0, 3.6];
const THRONE_POS: [number, number, number] = [0, 0, -1.6];

export function Level1HouseScene({
  enabled,
  showWorldLabels,
  assistOnRef,
  inputRef,
  touchRef,
  deliveredGifts,
  carryingGift,
  houseSecretsFound,
  siyanaSpeech,
  onPickupGift,
  onDeliverGift,
  onFindSecret,
  onNearbyPromptChange,
}: Level1Props) {
  const woodTex = usePastelWoodTexture();
  usePortraitFirstPersonFov(getConfig('fov'));
  const burstRef = useRef<BurstEmitterHandle>(null);
  const bodyRef = useRef<RapierRigidBody>(null);
  const carriedViewRef = useRef<THREE.Group>(null);

  const playerPosRef = useRef(new THREE.Vector3(...HOUSE_SPAWN));
  const yawRef = useRef(0); // Faces -Z directly toward Siyanchee on her throne
  const pitchRef = useRef(-0.04);
  const bobPhaseRef = useRef(0);
  const smoothVelRef = useRef({x: 0, z: 0});
  const dragRef = useRef<DragLookState>(createDragLookState());

  const [celebrating, setCelebrating] = useState(false);
  const lastConfirmRef = useRef(false);
  const lastPromptRef = useRef<string | null>(null);
  const celebrateTimerRef = useRef(0);
  const confettiLaunchedRef = useRef(false);

  const deliveredSet = useMemo(() => new Set(deliveredGifts), [deliveredGifts]);
  const secretsSet = useMemo(
    () => new Set(houseSecretsFound),
    [houseSecretsFound],
  );

  const triggerDeliver = useCallback(
    (giftId: GiftId) => {
      setCelebrating(true);
      celebrateTimerRef.current = 2.4;
      burstRef.current?.spawn([0, 2.0, -1.3], 32, HEART_PALETTE, 5.2, 5.5, 0.14);
      onDeliverGift(giftId);
    },
    [onDeliverGift],
  );

  const triggerPickup = useCallback(
    (giftId: GiftId, pos: [number, number, number]) => {
      burstRef.current?.spawn(
        [pos[0], Math.max(0.6, pos[1] + 0.25), pos[2]],
        24,
        GOLD_PALETTE,
        4.4,
        6.0,
        0.11,
      );
      onPickupGift(giftId);
    },
    [onPickupGift],
  );

  const triggerSecret = useCallback(
    (secretId: string, pos: [number, number, number], message: string) => {
      burstRef.current?.spawn(
        [pos[0], pos[1] + 0.15, pos[2]],
        18,
        STAR_PALETTE,
        4.0,
        4.5,
        0.1,
      );
      onFindSecret(secretId, message);
    },
    [onFindSecret],
  );

  // Trigger throne room confetti burst when all 8 gifts are delivered
  useEffect(() => {
    if (
      deliveredGifts.length >= QUEST_CONFIG.gifts.length &&
      !confettiLaunchedRef.current
    ) {
      confettiLaunchedRef.current = true;
      setCelebrating(true);
      celebrateTimerRef.current = 6.0;
      burstRef.current?.spawn([0, 2.9, -1.0], 70, PASTEL_CONFETTI, 7.8, 5.0, 0.16);
      burstRef.current?.spawn([-2.2, 2.6, 0.4], 45, HEART_PALETTE, 6.8, 4.8, 0.15);
      burstRef.current?.spawn([2.2, 2.6, 0.4], 45, GOLD_PALETTE, 6.8, 4.8, 0.15);
    }
  }, [deliveredGifts.length]);

  const {camera} = useThree();

  useEffect(() => {
    camera.rotation.order = 'YXZ';
    camera.position.set(HOUSE_SPAWN[0], 1.62, HOUSE_SPAWN[2]);
    camera.rotation.set(pitchRef.current, yawRef.current, 0);
  }, [camera]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.08);
    const body = bodyRef.current;

    if (celebrateTimerRef.current > 0) {
      celebrateTimerRef.current -= dt;
      if (celebrateTimerRef.current <= 0 && celebrating) {
        setCelebrating(false);
      }
    }

    if (!body || !isBodyAlive(body)) return;

    const input = inputRef.current;
    const touch = touchRef.current;

    // First-person look: drag on canvas + optional Q/J & C/L turn keys
    if (enabled) {
      updateDragLook(dragRef.current, input.pointer, yawRef, pitchRef);
      const turnInput =
        (input.actions.turnLeft ? 1 : 0) - (input.actions.turnRight ? 1 : 0);
      if (turnInput !== 0) {
        yawRef.current += turnInput * 2.1 * dt;
      }
    }

    // First-person WASD / Arrow / FloatingStick movement relative to camera yaw (-Z forward)
    let moveForward = 0;
    let moveRight = 0;
    if (enabled) {
      if (input.actions.up) moveForward += 1;
      if (input.actions.down) moveForward -= 1;
      if (input.actions.right) moveRight += 1;
      if (input.actions.left) moveRight -= 1;

      if (touch.stickActive) {
        const shaped = shapeStick(
          touch.stickX,
          touch.stickY,
          getConfig('touchDeadZone'),
          getConfig('touchSteerExpo'),
        );
        moveRight += shaped.x;
        moveForward -= shaped.y; // stick up is negative Y
      }
    }

    _forward.set(-Math.sin(yawRef.current), 0, -Math.cos(yawRef.current));
    _right.set(Math.cos(yawRef.current), 0, -Math.sin(yawRef.current));
    _moveDir
      .set(0, 0, 0)
      .addScaledVector(_forward, moveForward)
      .addScaledVector(_right, moveRight);

    const lenSq = _moveDir.lengthSq();
    if (lenSq > 1) _moveDir.normalize();
    const isMoving = lenSq > 0.002;

    const speed = getConfig('playerSpeed');
    const rate = isMoving ? getConfig('steerRate') : getConfig('steerReturnRate');
    smoothVelRef.current.x = approach(
      smoothVelRef.current.x,
      isMoving ? _moveDir.x * speed : 0,
      rate,
      dt,
    );
    smoothVelRef.current.z = approach(
      smoothVelRef.current.z,
      isMoving ? _moveDir.z * speed : 0,
      rate,
      dt,
    );

    const curVel = body.linvel();
    body.setLinvel(
      toVec3({
        x: enabled ? smoothVelRef.current.x : 0,
        y: curVel.y,
        z: enabled ? smoothVelRef.current.z : 0,
      }),
      true,
    );

    const t = body.translation();
    playerPosRef.current.set(t.x, t.y, t.z);

    // Subtle first-person walking head bob
    const horizSpd = Math.hypot(smoothVelRef.current.x, smoothVelRef.current.z);
    if (horizSpd > 0.4) {
      bobPhaseRef.current += dt * horizSpd * 1.9;
    }
    const bobOffset = horizSpd > 0.4 ? Math.sin(bobPhaseRef.current) * 0.038 : 0;

    camera.rotation.order = 'YXZ';
    camera.position.set(t.x, t.y + 1.62 + bobOffset, t.z);
    camera.rotation.set(pitchRef.current, yawRef.current, 0);

    // Keep carried gift viewmodel anchored neatly in the lower-right of first-person view
    if (carriedViewRef.current) {
      _viewOffset
        .set(0.38, -0.3 + bobOffset * 0.6, -0.72)
        .applyQuaternion(camera.quaternion);
      carriedViewRef.current.position.copy(camera.position).add(_viewOffset);
      carriedViewRef.current.quaternion.copy(camera.quaternion);
    }

    if (!enabled) return;

    // Look vector for gaze-aware pickup (NO far-away gift spoiler prompts!)
    _lookDir.set(0, 0, -1).applyQuaternion(camera.quaternion);

    const extraReach = assistOnRef.current || touch.usingTouch ? 0.5 : 0;
    const throneDist = Math.hypot(
      t.x - THRONE_POS[0],
      t.z - (THRONE_POS[2] + 1.0),
    );

    let nextPrompt: string | null = null;
    let gazedGift: (typeof QUEST_CONFIG.gifts)[number] | null = null;
    let bestGiftScore = -Infinity;
    let gazedSecret: (typeof QUEST_CONFIG.houseSecrets)[number] | null = null;

    if (carryingGift) {
      if (throneDist < 2.5 + extraReach) {
        triggerDeliver(carryingGift);
        return;
      }
      nextPrompt = 'Bring the gift to Siyanchee on her throne 👑';
    } else {
      // Only detect a gift via Space/E/FIND if you are standing right next to it AND looking at it
      const pickupReach = 2.05 + extraReach;
      for (const g of QUEST_CONFIG.gifts) {
        if (deliveredSet.has(g.id)) continue;
        _toItem.set(
          g.housePosition[0] - camera.position.x,
          g.housePosition[1] + 0.2 - camera.position.y,
          g.housePosition[2] - camera.position.z,
        );
        const dist = _toItem.length();
        if (dist > pickupReach) continue;
        _toItem.normalize();
        const dot = _toItem.dot(_lookDir);
        if (dot > 0.62 && dot - dist * 0.15 > bestGiftScore) {
          bestGiftScore = dot - dist * 0.15;
          gazedGift = g;
        }
      }

      if (!gazedGift) {
        for (const s of QUEST_CONFIG.houseSecrets) {
          if (secretsSet.has(s.id)) continue;
          _toItem.set(
            s.position[0] - camera.position.x,
            s.position[1] - camera.position.y,
            s.position[2] - camera.position.z,
          );
          const dist = _toItem.length();
          if (dist > pickupReach + 0.25) continue;
          _toItem.normalize();
          if (_toItem.dot(_lookDir) > 0.68) {
            gazedSecret = s;
            break;
          }
        }
      }
    }

    if (nextPrompt !== lastPromptRef.current) {
      lastPromptRef.current = nextPrompt;
      onNearbyPromptChange(nextPrompt);
    }

    const confirmPressed = input.actions.confirm;
    const touchInteract = (touch.taps.interact ?? 0) > 0;
    if (touchInteract) touch.taps.interact = 0;

    if ((confirmPressed && !lastConfirmRef.current) || touchInteract) {
      if (carryingGift && throneDist < 3.8 + extraReach) {
        triggerDeliver(carryingGift);
      } else if (!carryingGift && gazedGift) {
        triggerPickup(gazedGift.id, gazedGift.housePosition);
      } else if (gazedSecret) {
        triggerSecret(
          gazedSecret.id,
          gazedSecret.position,
          gazedSecret.message,
        );
      }
    }
    lastConfirmRef.current = confirmPressed;
  });

  const carryingDef = useMemo(
    () => QUEST_CONFIG.gifts.find((g) => g.id === carryingGift) ?? null,
    [carryingGift],
  );

  const canClickWorldObject = () => !dragRef.current.lastReleaseWasDrag;

  return (
    <group>
      {/* Cozy Warm Oak Floor + Thick Rapier Collider */}
      <RigidBody type="fixed" friction={0.8}>
        <mesh position={[0, -0.5, 0]} receiveShadow>
          <boxGeometry args={[20.4, 1, 16.4]} />
          <meshStandardMaterial map={woodTex} roughness={0.85} />
        </mesh>
      </RigidBody>

      {/* Cozy Ceiling Beams & Soft Plaster Ceiling for First-Person Immersion */}
      <mesh position={[0, 3.45, 0]} receiveShadow>
        <boxGeometry args={[20.8, 0.25, 16.8]} />
        <meshStandardMaterial color="#bfa4b4" roughness={0.92} />
      </mesh>
      {[-6, -2, 2, 6].map((z, i) => (
        <mesh key={i} position={[0, 3.24, z]} castShadow>
          <boxGeometry args={[20.2, 0.18, 0.24]} />
          <meshStandardMaterial color="#8f6a5c" roughness={0.82} />
        </mesh>
      ))}
      {/* Subtle warm pendant fixtures in each room */}
      {[
        [0, 3.05, 0.2],
        [-6.6, 3.05, -4.0],
        [6.6, 3.05, -4.0],
        [-6.6, 3.05, 4.4],
        [6.6, 3.05, 4.4],
      ].map((pos, idx) => (
        <group key={idx} position={pos as [number, number, number]}>
          <mesh position={[0, 0.18, 0]}>
            <cylinderGeometry args={[0.025, 0.025, 0.35, 8]} />
            <meshStandardMaterial color="#b5883b" metalness={0.6} roughness={0.3} />
          </mesh>
          <mesh>
            <coneGeometry args={[0.32, 0.24, 14]} />
            <meshStandardMaterial color="#d6a0b4" roughness={0.65} />
          </mesh>
          <mesh position={[0, -0.09, 0]}>
            <sphereGeometry args={[0.1, 10, 10]} />
            <meshStandardMaterial
              color="#ffe9b5"
              emissive="#f5c97a"
              emissiveIntensity={1.1}
            />
          </mesh>
        </group>
      ))}

      {/* Outer Full-Height Pastel Walls + Rich Wainscoting Baseboards */}
      <RigidBody type="fixed">
        {/* North Wall */}
        <mesh position={[0, 1.7, -8.1]} receiveShadow castShadow>
          <boxGeometry args={[20.4, 3.4, 0.4]} />
          <meshStandardMaterial color="#cfa6ba" roughness={0.88} />
        </mesh>
        {/* South Wall (full wall for first-person!) */}
        <mesh position={[0, 1.7, 8.1]} receiveShadow castShadow>
          <boxGeometry args={[20.4, 3.4, 0.4]} />
          <meshStandardMaterial color="#cfa6ba" roughness={0.88} />
        </mesh>
        {/* West Wall */}
        <mesh position={[-10.1, 1.7, 0]} receiveShadow castShadow>
          <boxGeometry args={[0.4, 3.4, 16.4]} />
          <meshStandardMaterial color="#bfa3cc" roughness={0.88} />
        </mesh>
        {/* East Wall */}
        <mesh position={[10.1, 1.7, 0]} receiveShadow castShadow>
          <boxGeometry args={[0.4, 3.4, 16.4]} />
          <meshStandardMaterial color="#bfa3cc" roughness={0.88} />
        </mesh>
      </RigidBody>

      {/* Wainscoting / Baseboard Trim along perimeter for crisp architectural detail */}
      <mesh position={[0, 0.42, -7.86]} receiveShadow>
        <boxGeometry args={[19.8, 0.84, 0.08]} />
        <meshStandardMaterial color="#9c758c" roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.42, 7.86]} receiveShadow>
        <boxGeometry args={[19.8, 0.84, 0.08]} />
        <meshStandardMaterial color="#9c758c" roughness={0.8} />
      </mesh>
      <mesh position={[-9.86, 0.42, 0]} receiveShadow>
        <boxGeometry args={[0.08, 0.84, 15.8]} />
        <meshStandardMaterial color="#8f729e" roughness={0.8} />
      </mesh>
      <mesh position={[9.86, 0.42, 0]} receiveShadow>
        <boxGeometry args={[0.08, 0.84, 15.8]} />
        <meshStandardMaterial color="#8f729e" roughness={0.8} />
      </mesh>

      {/* Cozy Bay Window on South Living Room Wall with Pastel Curtains */}
      <group position={[0, 1.85, 7.86]}>
        <mesh>
          <boxGeometry args={[3.4, 1.5, 0.08]} />
          <meshStandardMaterial color="#899fc4" roughness={0.35} />
        </mesh>
        <mesh position={[0, 0, 0.03]}>
          <boxGeometry args={[3.55, 0.1, 0.1]} />
          <meshStandardMaterial color="#8f6a5c" roughness={0.75} />
        </mesh>
        <mesh position={[0, 0, 0.03]}>
          <boxGeometry args={[0.1, 1.6, 0.1]} />
          <meshStandardMaterial color="#8f6a5c" roughness={0.75} />
        </mesh>
        <mesh position={[-1.85, 0, 0.06]}>
          <boxGeometry args={[0.45, 1.9, 0.14]} />
          <meshStandardMaterial color="#c96b94" roughness={0.85} />
        </mesh>
        <mesh position={[1.85, 0, 0.06]}>
          <boxGeometry args={[0.45, 1.9, 0.14]} />
          <meshStandardMaterial color="#c96b94" roughness={0.85} />
        </mesh>
      </group>

      {/* Interior Full-Height Partition Walls with Wide Walk-Through Doorways */}
      <RigidBody type="fixed">
        {/* Kitchen / Living Divider */}
        <mesh position={[-3.3, 1.7, -5.6]} castShadow receiveShadow>
          <boxGeometry args={[0.28, 3.4, 4.6]} />
          <meshStandardMaterial color="#d4be9e" roughness={0.86} />
        </mesh>
        {/* Bedroom / Living Divider */}
        <mesh position={[3.3, 1.7, -5.6]} castShadow receiveShadow>
          <boxGeometry args={[0.28, 3.4, 4.6]} />
          <meshStandardMaterial color="#b49ec9" roughness={0.86} />
        </mesh>
        {/* Bathroom / Living Divider */}
        <mesh position={[-3.3, 1.7, 5.6]} castShadow receiveShadow>
          <boxGeometry args={[0.28, 3.4, 4.6]} />
          <meshStandardMaterial color="#cca2b6" roughness={0.86} />
        </mesh>
        {/* Closet / Living Divider */}
        <mesh position={[3.3, 1.7, 5.6]} castShadow receiveShadow>
          <boxGeometry args={[0.28, 3.4, 4.6]} />
          <meshStandardMaterial color="#d1b597" roughness={0.86} />
        </mesh>
        {/* Kitchen / Bathroom Divider (left corridor wall with wide opening) */}
        <mesh position={[-7.6, 1.7, 1.1]} castShadow receiveShadow>
          <boxGeometry args={[4.6, 3.4, 0.28]} />
          <meshStandardMaterial color="#c7a9b8" roughness={0.86} />
        </mesh>
        {/* Bedroom / Closet Divider (right corridor wall with wide opening) */}
        <mesh position={[7.6, 1.7, 1.1]} castShadow receiveShadow>
          <boxGeometry args={[4.6, 3.4, 0.28]} />
          <meshStandardMaterial color="#bba6c9" roughness={0.86} />
        </mesh>
      </RigidBody>

      {/* Doorway Trim Pillars & Subtle Wooden Lintels */}
      {[
        [-3.3, 2.95, -1.6],
        [3.3, 2.95, -1.6],
        [-3.3, 2.95, 1.6],
        [3.3, 2.95, 1.6],
      ].map((pos, idx) => (
        <mesh key={idx} position={pos as [number, number, number]}>
          <boxGeometry args={[0.36, 0.9, 3.5]} />
          <meshStandardMaterial color="#a68195" roughness={0.82} />
        </mesh>
      ))}

      {/* Cozy Textured Room Rugs (deeper rich pastel hues so shadows read clearly) */}
      <mesh position={[0, 0.015, 0.2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[3.1, 32]} />
        <meshStandardMaterial color="#c9809c" roughness={0.95} />
      </mesh>
      <mesh position={[0, 0.02, 0.2]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[2.82, 3.04, 32]} />
        <meshStandardMaterial color="#d49b2a" roughness={0.55} />
      </mesh>
      <mesh position={[-6.6, 0.015, -4.2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[5.2, 5.4]} />
        <meshStandardMaterial color="#ccb38b" roughness={0.95} />
      </mesh>
      <mesh position={[6.6, 0.015, -4.2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[5.2, 5.4]} />
        <meshStandardMaterial color="#9e80bf" roughness={0.95} />
      </mesh>
      <mesh position={[-6.6, 0.015, 4.6]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[5.2, 5.0]} />
        <meshStandardMaterial color="#bf85a1" roughness={0.95} />
      </mesh>
      <mesh position={[6.6, 0.015, 4.6]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[5.2, 5.0]} />
        <meshStandardMaterial color="#c4a26a" roughness={0.95} />
      </mesh>

      {/* === DETAILED ROOM FURNITURE (WHERE GIFTS ARE PHYSICALLY HIDDEN!) === */}

      {/* KITCHEN: Open-Shelved Pastel Fridge, Pantry Counter with Jars, Breakfast Nook */}
      <group>
        <RigidBody type="fixed" colliders={false}>
          {/* Fridge back & sides (open front cubby facing +X into the kitchen so Pink Fizz is hidden inside!) */}
          <CuboidCollider args={[0.7, 1.25, 0.72]} position={[-8.85, 1.25, -6.4]} />
          <mesh position={[-9.25, 1.25, -6.4]} castShadow receiveShadow>
            <boxGeometry args={[0.22, 2.5, 1.35]} />
            <meshStandardMaterial color="#d9c9ba" roughness={0.45} />
          </mesh>
          <mesh position={[-8.65, 1.25, -7.02]} castShadow receiveShadow>
            <boxGeometry args={[1.2, 2.5, 0.14]} />
            <meshStandardMaterial color="#d9c9ba" roughness={0.45} />
          </mesh>
          <mesh position={[-8.65, 1.25, -5.78]} castShadow receiveShadow>
            <boxGeometry args={[1.2, 2.5, 0.14]} />
            <meshStandardMaterial color="#d9c9ba" roughness={0.45} />
          </mesh>
          <mesh position={[-8.65, 2.45, -6.4]} castShadow>
            <boxGeometry args={[1.25, 0.14, 1.38]} />
            <meshStandardMaterial color="#d9c9ba" roughness={0.45} />
          </mesh>
          {/* Interior chilled fridge shelves */}
          <mesh position={[-8.62, 1.14, -6.4]} receiveShadow>
            <boxGeometry args={[1.05, 0.07, 1.15]} />
            <meshStandardMaterial color="#b4c8d9" roughness={0.35} />
          </mesh>
          <mesh position={[-8.62, 1.76, -6.4]} receiveShadow>
            <boxGeometry args={[1.05, 0.07, 1.15]} />
            <meshStandardMaterial color="#b4c8d9" roughness={0.35} />
          </mesh>
          {/* Fridge milk carton & jar decoy props */}
          <mesh position={[-8.78, 1.98, -6.65]} castShadow>
            <boxGeometry args={[0.24, 0.36, 0.24]} />
            <meshStandardMaterial color="#e8ded3" roughness={0.5} />
          </mesh>
          {/* Ajar pastel fridge door angled outward */}
          <mesh position={[-7.82, 1.25, -5.32]} rotation={[0, -0.78, 0]} castShadow>
            <boxGeometry args={[0.12, 2.45, 1.18]} />
            <meshStandardMaterial color="#d49eb6" roughness={0.42} />
          </mesh>

          {/* Pantry Counter + Upper Cabinets + Decoy Jars/Breadbox */}
          <CuboidCollider args={[1.95, 0.55, 0.62]} position={[-5.5, 0.55, -7.2]} />
          <mesh position={[-5.5, 0.52, -7.2]} castShadow receiveShadow>
            <boxGeometry args={[3.9, 1.04, 1.2]} />
            <meshStandardMaterial color="#c995ac" roughness={0.62} />
          </mesh>
          <mesh position={[-5.5, 1.07, -7.2]} castShadow receiveShadow>
            <boxGeometry args={[4.0, 0.08, 1.28]} />
            <meshStandardMaterial color="#d9c5b2" roughness={0.45} />
          </mesh>
          {/* Pastel breadbox & canister partially hiding Citrus Soda behind them */}
          <mesh position={[-5.18, 1.32, -6.82]} castShadow>
            <boxGeometry args={[0.58, 0.42, 0.42]} />
            <meshStandardMaterial color="#b58db8" roughness={0.55} />
          </mesh>
          <mesh position={[-6.3, 1.28, -7.05]} castShadow>
            <cylinderGeometry args={[0.16, 0.16, 0.36, 12]} />
            <meshStandardMaterial color="#d9b468" roughness={0.45} />
          </mesh>

          {/* Breakfast Table + Chair + Tea Canister */}
          <CuboidCollider args={[0.92, 0.46, 0.92]} position={[-7.6, 0.46, -1.2]} />
          <mesh position={[-7.6, 0.42, -1.2]} castShadow receiveShadow>
            <cylinderGeometry args={[0.25, 0.42, 0.84, 14]} />
            <meshStandardMaterial color="#8f6a5c" roughness={0.75} />
          </mesh>
          <mesh position={[-7.6, 0.87, -1.2]} castShadow receiveShadow>
            <cylinderGeometry args={[0.92, 0.92, 0.08, 20]} />
            <meshStandardMaterial color="#d9c5b2" roughness={0.55} />
          </mesh>
          <mesh position={[-7.42, 1.06, -0.95]} castShadow>
            <cylinderGeometry args={[0.18, 0.18, 0.32, 12]} />
            <meshStandardMaterial color="#c97a98" roughness={0.5} />
          </mesh>
        </RigidBody>
      </group>

      {/* BEDROOM: Canopy Bed with Fluffy Pillows + Detailed Bookshelf */}
      <group>
        <RigidBody type="fixed" colliders={false}>
          <CuboidCollider args={[1.65, 0.55, 1.35]} position={[7.4, 0.55, -5.6]} />
          {/* Bed Frame */}
          <mesh position={[7.4, 0.42, -5.6]} castShadow receiveShadow>
            <boxGeometry args={[3.2, 0.84, 2.6]} />
            <meshStandardMaterial color="#9c6f8a" roughness={0.78} />
          </mesh>
          {/* Canopy Corner Posts */}
          {[
            [5.86, 1.55, -6.82],
            [8.94, 1.55, -6.82],
            [5.86, 1.55, -4.38],
            [8.94, 1.55, -4.38],
          ].map((p, i) => (
            <mesh key={i} position={p as [number, number, number]} castShadow>
              <cylinderGeometry args={[0.06, 0.06, 2.3, 8]} />
              <meshStandardMaterial color="#b88d3d" metalness={0.55} roughness={0.35} />
            </mesh>
          ))}
          {/* Quilted Lavender Blanket */}
          <mesh position={[7.4, 0.9, -5.22]} castShadow receiveShadow>
            <boxGeometry args={[3.04, 0.2, 2.02]} />
            <meshStandardMaterial color="#9d7bc4" roughness={0.85} />
          </mesh>
          {/* Fluffy Cream Pillows (Midnight Vinyl tucked behind/between them!) */}
          <mesh position={[6.62, 1.08, -6.18]} rotation={[0.15, 0.1, 0]} castShadow>
            <boxGeometry args={[1.05, 0.34, 0.62]} />
            <meshStandardMaterial color="#d9cbbe" roughness={0.88} />
          </mesh>
          <mesh position={[8.18, 1.08, -6.18]} rotation={[0.15, -0.1, 0]} castShadow>
            <boxGeometry args={[1.05, 0.34, 0.62]} />
            <meshStandardMaterial color="#d9cbbe" roughness={0.88} />
          </mesh>

          {/* Detailed Bookshelf with Colorful Pastel Books */}
          <CuboidCollider args={[0.85, 1.1, 0.42]} position={[4.5, 1.1, -7.25]} />
          <mesh position={[4.5, 1.1, -7.25]} castShadow receiveShadow>
            <boxGeometry args={[1.65, 2.2, 0.65]} />
            <meshStandardMaterial color="#9c735c" roughness={0.78} />
          </mesh>
          {[-0.45, -0.2, 0.08, 0.35].map((bx, i) => (
            <mesh key={i} position={[4.5 + bx, 1.48, -6.98]} castShadow>
              <boxGeometry args={[0.16, 0.34, 0.24]} />
              <meshStandardMaterial
                color={['#d4729d', '#9b7bc4', '#d4a64a', '#75a88d'][i]}
                roughness={0.7}
              />
            </mesh>
          ))}
        </RigidBody>
      </group>

      {/* BATHROOM: Cozy Tub, Spa Shelf with Rolled Towels, Rose-Gold Vanity + Mirror */}
      <group>
        <RigidBody type="fixed" colliders={false}>
          {/* Tub */}
          <CuboidCollider args={[1.3, 0.45, 0.72]} position={[-8.1, 0.45, 6.4]} />
          <mesh position={[-8.1, 0.45, 6.4]} castShadow receiveShadow>
            <boxGeometry args={[2.5, 0.9, 1.38]} />
            <meshStandardMaterial color="#cfc7cf" roughness={0.4} />
          </mesh>
          <mesh position={[-8.1, 0.76, 6.4]}>
            <boxGeometry args={[2.1, 0.32, 1.02]} />
            <meshStandardMaterial color="#94b9cf" roughness={0.25} />
          </mesh>

          {/* Spa Shelf on West Bathroom Wall (Caesar Salad hidden next to rolled towels!) */}
          <CuboidCollider args={[0.45, 0.95, 1.0]} position={[-9.35, 0.95, 3.65]} />
          <mesh position={[-9.35, 0.6, 3.65]} castShadow receiveShadow>
            <boxGeometry args={[0.78, 1.16, 1.85]} />
            <meshStandardMaterial color="#9e748b" roughness={0.72} />
          </mesh>
          {/* Folded Pastel Towels on Spa Shelf */}
          <mesh position={[-9.25, 1.28, 4.18]} castShadow>
            <boxGeometry args={[0.48, 0.18, 0.56]} />
            <meshStandardMaterial color="#c48ba8" roughness={0.9} />
          </mesh>
          <mesh position={[-9.25, 1.44, 4.18]} castShadow>
            <boxGeometry args={[0.44, 0.14, 0.5]} />
            <meshStandardMaterial color="#b394cc" roughness={0.9} />
          </mesh>

          {/* Rose-Gold Vanity + Mirror Frame (Makeup Kit tucked on vanity!) */}
          <CuboidCollider args={[1.0, 0.55, 0.52]} position={[-4.8, 0.55, 7.0]} />
          <mesh position={[-4.8, 0.55, 7.0]} castShadow receiveShadow>
            <boxGeometry args={[1.95, 1.1, 0.96]} />
            <meshStandardMaterial color="#b87e99" roughness={0.58} />
          </mesh>
          <mesh position={[-4.8, 1.78, 7.42]} castShadow>
            <boxGeometry args={[1.35, 1.1, 0.08]} />
            <meshStandardMaterial color="#b88d3d" metalness={0.65} roughness={0.3} />
          </mesh>
          <mesh position={[-4.8, 1.78, 7.36]}>
            <boxGeometry args={[1.18, 0.94, 0.05]} />
            <meshStandardMaterial color="#9eb2c4" metalness={0.75} roughness={0.18} />
          </mesh>
          {/* Small decorative lotion jar on vanity */}
          <mesh position={[-5.35, 1.24, 6.85]} castShadow>
            <cylinderGeometry args={[0.1, 0.1, 0.28, 10]} />
            <meshStandardMaterial color="#d4a64a" roughness={0.4} />
          </mesh>
        </RigidBody>
      </group>

      {/* CLOSET: Open-Front Boutique Wardrobe with Hanging Outfits + Ottoman */}
      <group>
        <RigidBody type="fixed" colliders={false}>
          <CuboidCollider args={[1.35, 1.3, 0.6]} position={[7.7, 1.3, 6.75]} />
          {/* Wardrobe Back & Side Walls (open front facing -Z into closet!) */}
          <mesh position={[7.7, 1.35, 7.22]} castShadow receiveShadow>
            <boxGeometry args={[2.7, 2.7, 0.18]} />
            <meshStandardMaterial color="#9f85ba" roughness={0.72} />
          </mesh>
          <mesh position={[6.42, 1.35, 6.72]} castShadow receiveShadow>
            <boxGeometry args={[0.16, 2.7, 1.1]} />
            <meshStandardMaterial color="#9f85ba" roughness={0.72} />
          </mesh>
          <mesh position={[8.98, 1.35, 6.72]} castShadow receiveShadow>
            <boxGeometry args={[0.16, 2.7, 1.1]} />
            <meshStandardMaterial color="#9f85ba" roughness={0.72} />
          </mesh>
          <mesh position={[7.7, 2.66, 6.72]} castShadow>
            <boxGeometry args={[2.72, 0.14, 1.14]} />
            <meshStandardMaterial color="#9f85ba" roughness={0.72} />
          </mesh>
          {/* Interior Shelf (Aero Styler tucked on the wardrobe shelf!) */}
          <mesh position={[7.7, 1.12, 6.68]} receiveShadow>
            <boxGeometry args={[2.4, 0.08, 0.94]} />
            <meshStandardMaterial color="#d4be9e" roughness={0.6} />
          </mesh>
          {/* Hanging Pastel Dresses & Hat Boxes */}
          <mesh position={[7.0, 1.98, 6.65]} castShadow>
            <boxGeometry args={[0.42, 0.95, 0.32]} />
            <meshStandardMaterial color="#d4729d" roughness={0.8} />
          </mesh>
          <mesh position={[8.42, 1.95, 6.65]} castShadow>
            <boxGeometry args={[0.42, 0.9, 0.32]} />
            <meshStandardMaterial color="#d4a64a" roughness={0.8} />
          </mesh>
          <mesh position={[7.05, 1.36, 6.62]} castShadow>
            <cylinderGeometry args={[0.26, 0.26, 0.36, 14]} />
            <meshStandardMaterial color="#c9809c" roughness={0.65} />
          </mesh>

          {/* Plush Closet Ottoman */}
          <CuboidCollider args={[0.66, 0.35, 0.66]} position={[5.0, 0.35, 5.2]} />
          <mesh position={[5.0, 0.35, 5.2]} castShadow receiveShadow>
            <cylinderGeometry args={[0.65, 0.65, 0.7, 16]} />
            <meshStandardMaterial color="#c96b94" roughness={0.72} />
          </mesh>
        </RigidBody>
      </group>

      {/* LIVING ROOM: Cozy Leafy Plant Pot by South Window (Gyro Wrap hidden behind!) + Side Table */}
      <group position={[0, 0, 6.65]}>
        <mesh position={[0, 0.42, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.52, 0.36, 0.84, 14]} />
          <meshStandardMaterial color="#c28e34" roughness={0.55} />
        </mesh>
        <mesh position={[0, 1.1, 0]} castShadow>
          <dodecahedronGeometry args={[0.72, 1]} />
          <meshStandardMaterial color="#5c9c72" roughness={0.82} flatShading />
        </mesh>
        <mesh position={[-0.35, 0.95, 0.28]} castShadow>
          <dodecahedronGeometry args={[0.42, 1]} />
          <meshStandardMaterial color="#4e8c64" roughness={0.82} flatShading />
        </mesh>
      </group>
      {/* West Hallway Side Table for Cozy Mug Secret */}
      <mesh position={[-9.25, 0.45, 1.4]} castShadow receiveShadow>
        <boxGeometry args={[0.7, 0.9, 0.85]} />
        <meshStandardMaterial color="#9c735c" roughness={0.76} />
      </mesh>

      {/* === ROYAL THRONE + SIYANCHEE === */}
      <RigidBody type="fixed" position={THRONE_POS} colliders={false}>
        <CuboidCollider args={[1.2, 1.2, 1.0]} position={[0, 1.2, 0]} />
        <group
          onClick={(e) => {
            e.stopPropagation();
            if (!enabled || !carryingGift || !canClickWorldObject()) return;
            const d = Math.hypot(
              playerPosRef.current.x - THRONE_POS[0],
              playerPosRef.current.z - (THRONE_POS[2] + 1.0),
            );
            if (d < 5.5) {
              triggerDeliver(carryingGift);
            }
          }}>
          <RoyalThrone />
          <SiyancheeCharacter
            position={[0, 0.42, 0.16]}
            rotation={[0, Math.PI, 0]}
            celebrating={celebrating}
            sitting
          />
          {/* Delivered gifts proudly displayed around Siyanchee's royal dais! */}
          {deliveredGifts.map((gid, idx) => {
            const angle =
              (idx / QUEST_CONFIG.gifts.length) * Math.PI * 1.4 - Math.PI * 0.7;
            const rx = Math.sin(angle) * 2.35;
            const rz = Math.cos(angle) * 2.1 + 0.25;
            return (
              <group key={gid} position={[rx, 0.05, rz]}>
                <GiftItem3D id={gid} scale={0.78} spin />
              </group>
            );
          })}
        </group>
      </RigidBody>

      {/* Compact horizontal translucent speech pill above Siyanchee (hidden when menus open) */}
      {showWorldLabels && siyanSpeechVisible(siyanaSpeech) && (
        <Html
          position={[0, 3.05, -1.4]}
          center
          zIndexRange={[10, 0]}
          style={{pointerEvents: 'none'}}>
          <div className="rounded-full bg-[#1f0f29]/55 backdrop-blur-[2px] border border-pink-300/45 px-3 py-0.5 text-[11px] font-bold text-[#fff8f0] shadow whitespace-nowrap">
            <span className="text-amber-300 font-extrabold mr-1.5">
              👑 {QUEST_CONFIG.nickname}:
            </span>
            {siyanaSpeech}
          </div>
        </Html>
      )}

      {/* === 8 TRULY UNMARKED HIDDEN GIFTS (NO BEACONS, NO FLOOR RINGS!) === */}
      {QUEST_CONFIG.gifts.map((gift) => {
        const isDone = deliveredSet.has(gift.id) || carryingGift === gift.id;
        if (isDone) return null;
        return (
          <group
            key={gift.id}
            position={gift.housePosition}
            onClick={(e) => {
              e.stopPropagation();
              if (!enabled || carryingGift || !canClickWorldObject()) return;
              const d = Math.hypot(
                playerPosRef.current.x - gift.housePosition[0],
                playerPosRef.current.z - gift.housePosition[2],
              );
              if (d < 4.2) {
                triggerPickup(gift.id, gift.housePosition);
              }
            }}>
            <GiftItem3D id={gift.id} scale={0.9} spin={false} />
          </group>
        );
      })}

      {/* === 6 SUBTLE PHYSICAL SECRET PROPS TUCKED IN HOUSE CORNERS === */}
      {QUEST_CONFIG.houseSecrets.map((secret, idx) => {
        const found = secretsSet.has(secret.id);
        return (
          <HouseSecretProp
            key={secret.id}
            index={idx}
            position={secret.position}
            found={found}
            onClick={() => {
              if (!enabled || found || !canClickWorldObject()) return;
              const d = Math.hypot(
                playerPosRef.current.x - secret.position[0],
                playerPosRef.current.z - secret.position[2],
              );
              if (d < 4.5) {
                triggerSecret(secret.id, secret.position, secret.message);
              }
            }}
          />
        );
      })}

      {/* === FIRST-PERSON PLAYER COLLIDER (NO VISIBLE THIRD-PERSON BODY) === */}
      <RigidBody
        ref={bodyRef}
        colliders={false}
        mass={1}
        type="dynamic"
        position={HOUSE_SPAWN}
        lockRotations>
        <CapsuleCollider
          args={[0.45, 0.36]}
          position={[0, 0.82, 0]}
          friction={0}
        />
      </RigidBody>

      {/* === FIRST-PERSON HELD GIFT VIEWMODEL === */}
      {carryingDef && (
        <group ref={carriedViewRef}>
          <GiftItem3D id={carryingDef.id} scale={0.55} spin />
        </group>
      )}

      <SparkleBurstPool ref={burstRef} paused={!enabled} />
    </group>
  );
}

/** Realistic physical secret corner keepsakes (framed sketch, sticky note, book, heart inlay, satin bow, mug). */
function HouseSecretProp({
  index,
  position,
  found,
  onClick,
}: {
  index: number;
  position: [number, number, number];
  found: boolean;
  onClick: () => void;
}) {
  return (
    <group
      position={position}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}>
      {index === 0 && (
        /* Tiny Framed Sketch on North Wall */
        <group>
          <mesh>
            <boxGeometry args={[0.56, 0.44, 0.05]} />
            <meshStandardMaterial color="#b88d3d" metalness={0.55} roughness={0.35} />
          </mesh>
          <mesh position={[0, 0, 0.03]}>
            <boxGeometry args={[0.46, 0.34, 0.02]} />
            <meshStandardMaterial color={found ? '#d4b8e8' : '#e8d5de'} roughness={0.7} />
          </mesh>
        </group>
      )}
      {index === 1 && (
        /* Golden Sticky Note on Fridge Side */
        <mesh rotation={[0, Math.PI / 2, 0.08]}>
          <boxGeometry args={[0.24, 0.24, 0.02]} />
          <meshStandardMaterial color={found ? '#b394cc' : '#e8c456'} roughness={0.75} />
        </mesh>
      )}
      {index === 2 && (
        /* Open Love-Note Book with Pink Bookmark */
        <group rotation={[0, 0.25, 0]}>
          <mesh>
            <boxGeometry args={[0.32, 0.07, 0.24]} />
            <meshStandardMaterial color={found ? '#8e6ab0' : '#a869c9'} roughness={0.7} />
          </mesh>
          <mesh position={[0.04, 0.04, 0.1]}>
            <boxGeometry args={[0.05, 0.02, 0.16]} />
            <meshStandardMaterial color="#d46297" roughness={0.6} />
          </mesh>
        </group>
      )}
      {index === 3 && (
        /* Subtle Heart-Shaped Wallpaper Inlay on East Wall */
        <group rotation={[0, -Math.PI / 2, 0]} scale={0.45}>
          <PastelHeart3D color={found ? '#9d7bc4' : '#c95d8c'} scale={1} />
        </group>
      )}
      {index === 4 && (
        /* Lavender Satin Bow on Closet Ottoman */
        <group>
          <mesh position={[-0.1, 0.05, 0]} rotation={[0, 0, 0.35]}>
            <boxGeometry args={[0.18, 0.08, 0.1]} />
            <meshStandardMaterial color={found ? '#d4a64a' : '#b582d9'} roughness={0.5} />
          </mesh>
          <mesh position={[0.1, 0.05, 0]} rotation={[0, 0, -0.35]}>
            <boxGeometry args={[0.18, 0.08, 0.1]} />
            <meshStandardMaterial color={found ? '#d4a64a' : '#b582d9'} roughness={0.5} />
          </mesh>
        </group>
      )}
      {index === 5 && (
        /* Cozy Cream Crown Mug on Side Table */
        <group>
          <mesh position={[0, 0.1, 0]}>
            <cylinderGeometry args={[0.09, 0.08, 0.18, 12]} />
            <meshStandardMaterial color={found ? '#d4b8e8' : '#e8dfd1'} roughness={0.45} />
          </mesh>
          <mesh position={[0.1, 0.1, 0]}>
            <torusGeometry args={[0.055, 0.015, 6, 12]} />
            <meshStandardMaterial color="#d4a64a" roughness={0.4} />
          </mesh>
        </group>
      )}
    </group>
  );
}

// ============================================================================
// LEVEL 2: WALKABLE GOLDEN MINE + SIYANA'S SLEEPING BEDROOM WING
// ============================================================================

export interface Level2Props {
  enabled: boolean;
  showWorldLabels: boolean;
  assistOnRef: React.MutableRefObject<boolean>;
  inputRef: React.MutableRefObject<InputSnapshot>;
  touchRef: React.MutableRefObject<TouchState>;
  mineCombo: number;
  giftsToPlace: GiftId[];
  hiddenUnderBedGifts: GiftId[];
  upgrades: BoutiqueUpgrades;
  mineSecretsFound: string[];
  onMineHit: () => void;
  onAutoMineTick: (amount: number) => void;
  onFindMineSecret: (secretId: string, message: string) => void;
  onOpenBoutique: () => void;
  onPlaceGiftsUnderBed: () => void;
  onNearbyPromptChange: (prompt: string | null) => void;
}

const MINE_SPAWN: [number, number, number] = [-2.2, 0, 2.2];
const VEIN_POS: [number, number, number] = [-4.6, 0, -2.0];
const BOUTIQUE_POS: [number, number, number] = [-0.4, 0, -4.5];
const BED_POS: [number, number, number] = [7.1, 0, -2.3];

const MINE_GEM_POSITIONS: [number, number, number][] = [
  [-7.95, 2.0, -3.4],
  [-3.2, 2.35, -5.55],
  [1.6, 2.2, -5.55],
  [-7.95, 1.75, 1.6],
  [-4.6, 1.8, 4.55],
];

export function Level2MineScene({
  enabled,
  showWorldLabels,
  assistOnRef,
  inputRef,
  touchRef,
  mineCombo,
  giftsToPlace,
  hiddenUnderBedGifts,
  upgrades,
  mineSecretsFound,
  onMineHit,
  onAutoMineTick,
  onFindMineSecret,
  onOpenBoutique,
  onPlaceGiftsUnderBed,
  onNearbyPromptChange,
}: Level2Props) {
  const stoneTex = useMineStoneTexture();
  const woodTex = usePastelWoodTexture();
  usePortraitFirstPersonFov(66);
  const {camera} = useThree();
  const burstRef = useRef<BurstEmitterHandle>(null);
  const bodyRef = useRef<RapierRigidBody>(null);
  const veinRef = useRef<THREE.Group>(null);
  const cartRef = useRef<THREE.Group>(null);
  const auraRingRef = useRef<THREE.Mesh>(null);
  const pickaxeViewRef = useRef<THREE.Group>(null);
  const carriedGiftViewRef = useRef<THREE.Group>(null);

  const playerPosRef = useRef(new THREE.Vector3(...MINE_SPAWN));
  const yawRef = useRef(0.32); // Angled toward the glittering vein & boutique
  const pitchRef = useRef(-0.04);
  const bobPhaseRef = useRef(0);
  const smoothVelRef = useRef({x: 0, z: 0});
  const dragRef = useRef<DragLookState>(createDragLookState());
  const veinBounceRef = useRef(0);
  const swingAnimRef = useRef(0);
  const autoMinerAccumRef = useRef(0);
  const lastConfirmRef = useRef(false);
  const lastPromptRef = useRef<string | null>(null);
  const confettiFiredRef = useRef(false);

  const secretsSet = useMemo(
    () => new Set(mineSecretsFound),
    [mineSecretsFound],
  );
  const hasAeroStylerHidden = hiddenUnderBedGifts.includes('aero_styler');
  const activeCarriedGiftId =
    giftsToPlace.length > 0 ? giftsToPlace[giftsToPlace.length - 1] : null;

  const strikeVein = useCallback(() => {
    if (!enabled) return;
    veinBounceRef.current = 1;
    swingAnimRef.current = 1;
    const sparkleCount = Math.min(32, 10 + mineCombo * 4);
    const sparkleSize = Math.min(0.18, 0.09 + mineCombo * 0.012);
    burstRef.current?.spawn(
      [VEIN_POS[0] + 0.3, 1.35, VEIN_POS[2] + 0.3],
      sparkleCount,
      mineCombo >= 4 ? [...GOLD_PALETTE, '#f472b6'] : GOLD_PALETTE,
      4.6 + mineCombo * 0.35,
      7.2,
      sparkleSize,
    );
    onMineHit();
  }, [enabled, mineCombo, onMineHit]);

  const triggerPlaceUnderBed = useCallback(() => {
    if (!enabled || giftsToPlace.length === 0) return;
    burstRef.current?.spawn(
      [BED_POS[0], 0.55, BED_POS[2] + 0.9],
      28,
      HEART_PALETTE,
      4.2,
      4.5,
      0.11,
    );
    onPlaceGiftsUnderBed();
  }, [enabled, giftsToPlace.length, onPlaceGiftsUnderBed]);

  useEffect(() => {
    camera.rotation.order = 'YXZ';
    camera.position.set(MINE_SPAWN[0], 1.62, MINE_SPAWN[2]);
    camera.rotation.set(pitchRef.current, yawRef.current, 0);
  }, [camera]);

  useEffect(() => {
    if (hasAeroStylerHidden && !confettiFiredRef.current) {
      confettiFiredRef.current = true;
      burstRef.current?.spawn([BED_POS[0], 2.4, BED_POS[2]], 70, PASTEL_CONFETTI, 7.2, 4.8, 0.16);
      burstRef.current?.spawn([BED_POS[0] - 1.5, 2.2, BED_POS[2] + 1.2], 45, GOLD_PALETTE, 6.2, 4.5, 0.14);
    }
  }, [hasAeroStylerHidden]);

  useFrame(({clock}, delta) => {
    const dt = Math.min(delta, 0.08);
    const t = clock.elapsedTime;
    const body = bodyRef.current;

    if (!body || !isBodyAlive(body)) return;

    const input = inputRef.current;
    const touch = touchRef.current;

    // First-person look: drag on canvas + Q/C turning
    if (enabled) {
      updateDragLook(dragRef.current, input.pointer, yawRef, pitchRef);
      const turnInput =
        (input.actions.turnLeft ? 1 : 0) - (input.actions.turnRight ? 1 : 0);
      if (turnInput !== 0) {
        yawRef.current += turnInput * 2.1 * dt;
      }
    }

    // First-person walkable movement (WASD / Arrows / Left FloatingStick)
    let moveForward = 0;
    let moveRight = 0;
    if (enabled) {
      if (input.actions.up) moveForward += 1;
      if (input.actions.down) moveForward -= 1;
      if (input.actions.right) moveRight += 1;
      if (input.actions.left) moveRight -= 1;

      if (touch.stickActive) {
        const shaped = shapeStick(
          touch.stickX,
          touch.stickY,
          getConfig('touchDeadZone'),
          getConfig('touchSteerExpo'),
        );
        moveRight += shaped.x;
        moveForward -= shaped.y;
      }
    }

    _forward.set(-Math.sin(yawRef.current), 0, -Math.cos(yawRef.current));
    _right.set(Math.cos(yawRef.current), 0, -Math.sin(yawRef.current));
    _moveDir
      .set(0, 0, 0)
      .addScaledVector(_forward, moveForward)
      .addScaledVector(_right, moveRight);

    const lenSq = _moveDir.lengthSq();
    if (lenSq > 1) _moveDir.normalize();
    const isMoving = lenSq > 0.002;

    const speed = getConfig('playerSpeed');
    const rate = isMoving ? getConfig('steerRate') : getConfig('steerReturnRate');
    smoothVelRef.current.x = approach(
      smoothVelRef.current.x,
      isMoving ? _moveDir.x * speed : 0,
      rate,
      dt,
    );
    smoothVelRef.current.z = approach(
      smoothVelRef.current.z,
      isMoving ? _moveDir.z * speed : 0,
      rate,
      dt,
    );

    const curVel = body.linvel();
    body.setLinvel(
      toVec3({
        x: enabled ? smoothVelRef.current.x : 0,
        y: curVel.y,
        z: enabled ? smoothVelRef.current.z : 0,
      }),
      true,
    );

    const pos = body.translation();
    playerPosRef.current.set(pos.x, pos.y, pos.z);

    const horizSpd = Math.hypot(smoothVelRef.current.x, smoothVelRef.current.z);
    if (horizSpd > 0.4) {
      bobPhaseRef.current += dt * horizSpd * 1.9;
    }
    const bobOffset = horizSpd > 0.4 ? Math.sin(bobPhaseRef.current) * 0.036 : 0;

    camera.rotation.order = 'YXZ';
    camera.position.set(pos.x, pos.y + 1.62 + bobOffset, pos.z);
    camera.rotation.set(pitchRef.current, yawRef.current, 0);

    // Animate first-person Rose-Gold Pickaxe or Carried Gift viewmodel
    if (swingAnimRef.current > 0) {
      swingAnimRef.current = Math.max(0, swingAnimRef.current - dt * 5.2);
    }
    if (pickaxeViewRef.current) {
      const swing = Math.sin(swingAnimRef.current * Math.PI);
      _viewOffset
        .set(
          0.44 - swing * 0.24,
          -0.34 - swing * 0.12 + bobOffset * 0.5,
          -0.76 - swing * 0.18,
        )
        .applyQuaternion(camera.quaternion);
      pickaxeViewRef.current.position.copy(camera.position).add(_viewOffset);
      pickaxeViewRef.current.quaternion.copy(camera.quaternion);
      pickaxeViewRef.current.rotateX(-0.25 - swing * 0.95);
      pickaxeViewRef.current.rotateZ(0.25 + swing * 0.35);
    }
    if (carriedGiftViewRef.current) {
      _viewOffset
        .set(0.38, -0.3 + bobOffset * 0.6, -0.72)
        .applyQuaternion(camera.quaternion);
      carriedGiftViewRef.current.position.copy(camera.position).add(_viewOffset);
      carriedGiftViewRef.current.quaternion.copy(camera.quaternion);
    }

    if (!enabled) return;

    // Proximity checks for context prompt & Space/E/Touch actions
    const extraReach = assistOnRef.current || touch.usingTouch ? 0.8 : 0;
    const distVein = Math.hypot(pos.x - VEIN_POS[0], pos.z - VEIN_POS[2]);
    const distBoutique = Math.hypot(
      pos.x - BOUTIQUE_POS[0],
      pos.z - (BOUTIQUE_POS[2] + 0.9),
    );
    const distBed = Math.hypot(pos.x - BED_POS[0], pos.z - (BED_POS[2] + 0.7));

    let nextPrompt: string | null = null;
    if (giftsToPlace.length > 0 && distBed < 3.4 + extraReach) {
      nextPrompt = `Hide ${giftsToPlace.length} gift${giftsToPlace.length > 1 ? 's' : ''} under Siyana's bed 🤫`;
    } else if (distVein < 3.8 + extraReach) {
      nextPrompt = `Mine Gold Vein ⛏️${mineCombo > 1 ? ` (${mineCombo}x)` : ''}`;
    } else if (distBoutique < 2.8 + extraReach) {
      nextPrompt = "Open Siyanchee's Boutique 🛍️";
    } else if (giftsToPlace.length > 0 && pos.x < 3.0) {
      nextPrompt = "Walk right to Siyana's bedroom to hide gifts under her bed 🛏️";
    }

    if (nextPrompt !== lastPromptRef.current) {
      lastPromptRef.current = nextPrompt;
      onNearbyPromptChange(nextPrompt);
    }

    const confirmPressed = input.actions.confirm;
    const touchAct = (touch.taps.interact ?? 0) > 0 || (touch.taps.mine ?? 0) > 0;
    if (touch.taps.interact) touch.taps.interact = 0;
    if (touch.taps.mine) touch.taps.mine = 0;

    if ((confirmPressed && !lastConfirmRef.current) || touchAct) {
      if (giftsToPlace.length > 0 && distBed < 3.8 + extraReach) {
        triggerPlaceUnderBed();
      } else if (distBoutique < 2.9 + extraReach && distVein > 3.2) {
        onOpenBoutique();
      } else if (distVein < 4.6 + extraReach) {
        strikeVein();
      } else if (distBoutique < 3.4 + extraReach) {
        onOpenBoutique();
      }
    }
    lastConfirmRef.current = confirmPressed;

    if (veinBounceRef.current > 0) {
      veinBounceRef.current = Math.max(0, veinBounceRef.current - dt * 5.2);
    }
    if (veinRef.current) {
      const b = Math.sin(veinBounceRef.current * Math.PI) * 0.15;
      veinRef.current.scale.set(1 + b, 1 - b * 0.65, 1 + b);
    }
    if (auraRingRef.current) {
      const comboScale =
        0.85 + Math.min(0.8, mineCombo * 0.12) + Math.sin(t * 5) * 0.05;
      auraRingRef.current.scale.set(comboScale, comboScale, 1);
      auraRingRef.current.rotation.z = t * (0.9 + mineCombo * 0.35);
    }

    if (upgrades.autominer > 0) {
      if (cartRef.current) {
        cartRef.current.position.z = 0.2 + Math.sin(t * 1.6) * 1.6;
      }
      autoMinerAccumRef.current += dt;
      if (autoMinerAccumRef.current >= 1.0) {
        autoMinerAccumRef.current -= 1.0;
        const mult = 1 + upgrades.multiplier * 0.5;
        const earned = Math.max(1, Math.round(upgrades.autominer * 4 * mult));
        burstRef.current?.spawn([-2.8, 1.0, -0.5], 8, GOLD_PALETTE, 3.4, 6.0, 0.1);
        onAutoMineTick(earned);
      }
    }
  });

  const canClickWorldObject = () => !dragRef.current.lastReleaseWasDrag;

  return (
    <group>
      {/* === FLOOR COLLIDER & TWO-ZONE FLOORING (MINE STONE + BEDROOM OAK) === */}
      <RigidBody type="fixed" friction={0.8}>
        <CuboidCollider args={[9.5, 0.5, 5.6]} position={[0.8, -0.5, -0.4]} />
        {/* Mine Cavern Stone Floor (Left Wing) */}
        <mesh position={[-2.6, -0.5, -0.4]} receiveShadow>
          <boxGeometry args={[11.6, 1, 11.2]} />
          <meshStandardMaterial map={stoneTex} roughness={0.9} />
        </mesh>
        {/* Siyana's Cozy Bedroom Oak Floor (Right Wing) */}
        <mesh position={[6.6, -0.49, -0.4]} receiveShadow>
          <boxGeometry args={[7.2, 1, 11.2]} />
          <meshStandardMaterial map={woodTex} roughness={0.84} />
        </mesh>
      </RigidBody>

      {/* Ceiling spanning both Cavern & Bedroom */}
      <mesh position={[-2.6, 4.1, -0.4]}>
        <boxGeometry args={[11.8, 0.35, 11.4]} />
        <meshStandardMaterial map={stoneTex} roughness={0.95} />
      </mesh>
      <mesh position={[6.6, 3.6, -0.4]}>
        <boxGeometry args={[7.4, 0.25, 11.4]} />
        <meshStandardMaterial color="#a88fa8" roughness={0.9} />
      </mesh>

      {/* Outer Sealed Walls + Dividing Archway Wall between Mine & Siyana's Bedroom */}
      <RigidBody type="fixed">
        {/* Back North Wall (Mine side) */}
        <mesh position={[-2.6, 2.0, -5.9]} receiveShadow castShadow>
          <boxGeometry args={[11.8, 4.2, 0.4]} />
          <meshStandardMaterial map={stoneTex} roughness={0.92} />
        </mesh>
        {/* Back North Wall (Bedroom side) */}
        <mesh position={[6.6, 1.8, -5.9]} receiveShadow castShadow>
          <boxGeometry args={[7.4, 3.8, 0.4]} />
          <meshStandardMaterial color="#b49ac4" roughness={0.88} />
        </mesh>
        {/* Front South Wall (Mine side) */}
        <mesh position={[-2.6, 2.0, 5.0]} receiveShadow castShadow>
          <boxGeometry args={[11.8, 4.2, 0.4]} />
          <meshStandardMaterial map={stoneTex} roughness={0.92} />
        </mesh>
        {/* Front South Wall (Bedroom side) */}
        <mesh position={[6.6, 1.8, 5.0]} receiveShadow castShadow>
          <boxGeometry args={[7.4, 3.8, 0.4]} />
          <meshStandardMaterial color="#b49ac4" roughness={0.88} />
        </mesh>
        {/* Far Left West Mine Wall */}
        <mesh position={[-8.3, 2.0, -0.4]} receiveShadow castShadow>
          <boxGeometry args={[0.4, 4.2, 11.4]} />
          <meshStandardMaterial map={stoneTex} roughness={0.92} />
        </mesh>
        {/* Far Right East Bedroom Wall */}
        <mesh position={[10.1, 1.8, -0.4]} receiveShadow castShadow>
          <boxGeometry args={[0.4, 3.8, 11.4]} />
          <meshStandardMaterial color="#c49eb8" roughness={0.88} />
        </mesh>

        {/* Dividing Wall between Mine and Bedroom (wide open archway from z = -1.2 to z = 2.0!) */}
        <mesh position={[3.05, 1.85, -3.55]} receiveShadow castShadow>
          <boxGeometry args={[0.36, 3.7, 4.7]} />
          <meshStandardMaterial color="#8f7299" roughness={0.86} />
        </mesh>
        <mesh position={[3.05, 1.85, 3.5]} receiveShadow castShadow>
          <boxGeometry args={[0.36, 3.7, 3.0]} />
          <meshStandardMaterial color="#8f7299" roughness={0.86} />
        </mesh>
      </RigidBody>
      {/* Doorway Lintel Beam above Archway */}
      <mesh position={[3.05, 3.25, 0.4]}>
        <boxGeometry args={[0.44, 0.9, 3.4]} />
        <meshStandardMaterial color="#754930" roughness={0.82} />
      </mesh>
      {showWorldLabels && (
        <Html
          position={[3.05, 2.82, 0.4]}
          center
          zIndexRange={[10, 0]}
          style={{pointerEvents: 'none'}}>
          <div className="rounded-full bg-[#1f0f29]/55 backdrop-blur-[2px] border border-purple-200/40 px-2.5 py-0.5 text-[10px] font-bold text-purple-100 whitespace-nowrap">
            🛏️ Siyana&apos;s Bedroom (Shhh! 💤)
          </div>
        </Html>
      )}

      {/* Mine Support Beams & Soft Amber Lanterns */}
      {[-6.8, -2.6, 1.8].map((x, idx) => (
        <group key={idx} position={[x, 0, -5.35]}>
          <mesh position={[0, 2.0, 0]} castShadow>
            <boxGeometry args={[0.38, 4.0, 0.38]} />
            <meshStandardMaterial color="#754930" roughness={0.85} />
          </mesh>
          <mesh position={[0, 2.95, 0.34]}>
            <sphereGeometry args={[0.15, 10, 10]} />
            <meshStandardMaterial
              color="#f7da86"
              emissive="#e6a832"
              emissiveIntensity={1.2}
            />
          </mesh>
          {idx < 2 && (
            <pointLight
              position={[0, 2.9, 0.6]}
              color="#ffd166"
              intensity={9}
              distance={11}
              decay={1.5}
              castShadow={false}
            />
          )}
        </group>
      ))}

      {/* === INFINITELY REGENERATING GOLDEN ORE VEIN === */}
      <RigidBody type="fixed" colliders={false} position={VEIN_POS}>
        <CuboidCollider args={[1.15, 1.2, 1.15]} position={[0, 1.2, 0]} />
        <group
          onClick={(e) => {
            e.stopPropagation();
            if (!canClickWorldObject()) return;
            const d = Math.hypot(
              playerPosRef.current.x - VEIN_POS[0],
              playerPosRef.current.z - VEIN_POS[2],
            );
            if (d < 5.8) strikeVein();
          }}>
          <mesh ref={auraRingRef} position={[0, 1.35, -0.25]}>
            <ringGeometry args={[1.1, 1.35, 24]} />
            <meshStandardMaterial
              color="#f5c94c"
              emissive="#e09f24"
              emissiveIntensity={0.6 + Math.min(0.9, mineCombo * 0.15)}
              side={THREE.DoubleSide}
            />
          </mesh>
          <group ref={veinRef}>
            <mesh position={[0, 0.95, 0]} castShadow receiveShadow>
              <dodecahedronGeometry args={[1.25, 0]} />
              <meshStandardMaterial color="#583c66" roughness={0.86} flatShading />
            </mesh>
            <mesh position={[0.25, 1.65, 0.42]} rotation={[0.2, 0.3, -0.15]} castShadow>
              <octahedronGeometry args={[0.62, 0]} />
              <meshStandardMaterial
                color="#e6a825"
                metalness={0.85}
                roughness={0.2}
                emissive="#c47c12"
                emissiveIntensity={0.35 + Math.min(0.6, mineCombo * 0.1)}
              />
            </mesh>
            <mesh position={[-0.58, 1.2, 0.55]} rotation={[-0.3, 0.5, 0.4]} castShadow>
              <octahedronGeometry args={[0.46, 0]} />
              <meshStandardMaterial
                color="#f2c43d"
                metalness={0.82}
                roughness={0.22}
                emissive="#c47c12"
                emissiveIntensity={0.35}
              />
            </mesh>
            <mesh position={[0.68, 0.9, 0.58]} rotation={[0.35, -0.2, -0.3]} castShadow>
              <octahedronGeometry args={[0.4, 0]} />
              <meshStandardMaterial
                color="#d98c1c"
                metalness={0.85}
                roughness={0.22}
                emissive="#b56c0d"
                emissiveIntensity={0.35}
              />
            </mesh>
          </group>
          <pointLight
            position={[0.4, 1.6, 1.0]}
            color="#f5b841"
            intensity={8 + mineCombo * 1.4}
            distance={9}
            decay={1.5}
            castShadow={false}
          />
          {showWorldLabels && (
            <Html
              position={[0, 2.5, 0]}
              center
              zIndexRange={[10, 0]}
              style={{pointerEvents: 'none'}}>
              <div className="rounded-full bg-[#1f0f29]/55 backdrop-blur-[2px] border border-amber-300/50 px-2.5 py-0.5 text-[10px] font-bold text-amber-200 whitespace-nowrap">
                ⛏️ Gold Vein {mineCombo > 1 ? `(${mineCombo}x)` : ''}
              </div>
            </Html>
          )}
        </group>
      </RigidBody>

      {/* Cozy Auto-Miner Mini-Cart */}
      {upgrades.autominer > 0 && (
        <group ref={cartRef} position={[-2.2, 0, 0.2]}>
          <mesh position={[0, 0.3, 0]} castShadow>
            <boxGeometry args={[0.72, 0.42, 0.95]} />
            <meshStandardMaterial color="#d46898" roughness={0.5} />
          </mesh>
          <mesh position={[0, 0.56, 0]}>
            <dodecahedronGeometry args={[0.26, 0]} />
            <meshStandardMaterial
              color="#e6a825"
              metalness={0.8}
              roughness={0.22}
              emissive="#c47c12"
              emissiveIntensity={0.35}
            />
          </mesh>
        </group>
      )}

      {/* === SIYANCHEE'S BOUTIQUE GIFT COUNTER (MINE SIDE) === */}
      <RigidBody type="fixed" colliders={false} position={BOUTIQUE_POS}>
        <CuboidCollider args={[1.65, 0.7, 0.65]} position={[0, 0.7, 0.2]} />
        <group
          onClick={(e) => {
            e.stopPropagation();
            if (enabled && canClickWorldObject()) onOpenBoutique();
          }}>
          <mesh position={[0, 0.55, 0.2]} castShadow receiveShadow>
            <boxGeometry args={[3.2, 1.1, 0.95]} />
            <meshStandardMaterial color="#d4b3c0" roughness={0.55} />
          </mesh>
          <mesh position={[0, 1.14, 0.2]} castShadow>
            <boxGeometry args={[3.35, 0.12, 1.06]} />
            <meshStandardMaterial color="#d49b2a" metalness={0.65} roughness={0.28} />
          </mesh>
          <mesh position={[-1.45, 1.85, 0.2]} castShadow>
            <cylinderGeometry args={[0.07, 0.07, 2.6, 8]} />
            <meshStandardMaterial color="#c9932c" metalness={0.7} roughness={0.25} />
          </mesh>
          <mesh position={[1.45, 1.85, 0.2]} castShadow>
            <cylinderGeometry args={[0.07, 0.07, 2.6, 8]} />
            <meshStandardMaterial color="#c9932c" metalness={0.7} roughness={0.25} />
          </mesh>
          <mesh position={[0, 3.12, 0.05]} rotation={[0.22, 0, 0]} castShadow>
            <boxGeometry args={[3.5, 0.2, 1.65]} />
            <meshStandardMaterial color="#cc5c8c" roughness={0.55} />
          </mesh>
          {/* Cute display sample gifts on top of counter */}
          <group position={[-0.95, 1.22, 0.25]}>
            <GiftItem3D id="pink_fizz" scale={0.58} spin />
          </group>
          <group position={[0, 1.22, 0.25]}>
            <GiftItem3D id="makeup_kit" scale={0.62} spin />
          </group>
          <group position={[0.95, 1.22, 0.25]}>
            <GiftItem3D id="aero_styler" scale={0.6} spin />
          </group>
          {showWorldLabels && (
            <Html
              position={[0, 3.45, 0.2]}
              center
              zIndexRange={[10, 0]}
              style={{pointerEvents: 'none'}}>
              <div className="rounded-full bg-[#1f0f29]/55 backdrop-blur-[2px] border border-pink-300/45 px-2.5 py-0.5 text-[10px] font-bold text-pink-100 whitespace-nowrap">
                🛍️ Gift Boutique (Tap to Shop)
              </div>
            </Html>
          )}
        </group>
      </RigidBody>

      {/* === 5 CLICKABLE HIDDEN WALL GEMS === */}
      {QUEST_CONFIG.mineSecrets.map((gem, idx) => {
        const found = secretsSet.has(gem.id);
        const colors = ['#f472b6', '#c084fc', '#fbbf24', '#fda4af', '#a5f3fc'];
        const gemPos = MINE_GEM_POSITIONS[idx] ?? gem.position;
        return (
          <MineWallGem
            key={gem.id}
            position={gemPos}
            color={colors[idx % colors.length]}
            found={found}
            onClick={() => {
              if (!enabled || found || !canClickWorldObject()) return;
              burstRef.current?.spawn(gemPos, 20, STAR_PALETTE, 4.5, 4.5, 0.12);
              onFindMineSecret(gem.id, gem.message);
            }}
          />
        );
      })}

      {/* ================================================================== */}
      {/* RIGHT WING: SIYANA'S COZY NIGHTTIME BEDROOM (SLEEPING + UNDER-BED) */}
      {/* ================================================================== */}
      <group>
        {/* Soft Lavender Bedroom Rug */}
        <mesh position={[6.8, 0.015, -0.5]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[5.4, 6.2]} />
          <meshStandardMaterial color="#8f73ab" roughness={0.95} />
        </mesh>

        {/* Starry Night Bedroom Window on East Wall */}
        <group position={[9.88, 1.9, -1.6]} rotation={[0, -Math.PI / 2, 0]}>
          <mesh>
            <boxGeometry args={[2.2, 1.35, 0.06]} />
            <meshStandardMaterial color="#271d45" roughness={0.35} />
          </mesh>
          {/* Tiny Crescent Moon visible outside her window */}
          <mesh position={[0.45, 0.25, 0.05]}>
            <torusGeometry args={[0.16, 0.045, 6, 16, Math.PI * 1.4]} />
            <meshStandardMaterial color="#fde047" emissive="#fbbf24" emissiveIntensity={1.1} />
          </mesh>
          <mesh position={[-1.2, 0, 0.06]}>
            <boxGeometry args={[0.32, 1.65, 0.1]} />
            <meshStandardMaterial color="#b56c8f" roughness={0.85} />
          </mesh>
          <mesh position={[1.2, 0, 0.06]}>
            <boxGeometry args={[0.32, 1.65, 0.1]} />
            <meshStandardMaterial color="#b56c8f" roughness={0.85} />
          </mesh>
        </group>

        {/* Bedside Nightstand with Warm Nightlight Lamp & Her Resting Crown */}
        <RigidBody type="fixed" colliders={false} position={[4.75, 0, -4.3]}>
          <CuboidCollider args={[0.45, 0.4, 0.45]} position={[0, 0.4, 0]} />
          <mesh position={[0, 0.4, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.85, 0.8, 0.85]} />
            <meshStandardMaterial color="#9c735c" roughness={0.75} />
          </mesh>
          {/* Cozy warm pink nightlight lamp */}
          <mesh position={[-0.18, 0.94, -0.1]}>
            <cylinderGeometry args={[0.06, 0.09, 0.28, 10]} />
            <meshStandardMaterial color="#d49b2a" metalness={0.6} roughness={0.3} />
          </mesh>
          <mesh position={[-0.18, 1.16, -0.1]}>
            <coneGeometry args={[0.2, 0.24, 12]} />
            <meshStandardMaterial
              color="#f9c6d3"
              emissive="#f4a8be"
              emissiveIntensity={0.65}
              roughness={0.55}
            />
          </mesh>
          <pointLight
            position={[-0.18, 1.32, 0.1]}
            color="#ffd1a8"
            intensity={8}
            distance={8}
            decay={1.5}
            castShadow={false}
          />
          {/* Siyana's tiny golden crown resting neatly on the nightstand while she sleeps! */}
          <mesh position={[0.22, 0.86, 0.16]}>
            <cylinderGeometry args={[0.13, 0.11, 0.1, 8]} />
            <meshStandardMaterial
              color="#fbbf24"
              metalness={0.85}
              roughness={0.18}
              emissive="#f59e0b"
              emissiveIntensity={0.4}
            />
          </mesh>
        </RigidBody>

        {/* === RAISED CANOPY BED WITH OPEN UNDER-BED SPACE + SLEEPING SIYANA === */}
        <RigidBody type="fixed" colliders={false} position={BED_POS}>
          <CuboidCollider args={[1.65, 0.65, 1.35]} position={[0, 0.65, 0]} />
          <group
            onClick={(e) => {
              e.stopPropagation();
              if (!canClickWorldObject() || giftsToPlace.length === 0) return;
              const d = Math.hypot(
                playerPosRef.current.x - BED_POS[0],
                playerPosRef.current.z - (BED_POS[2] + 0.7),
              );
              if (d < 4.8) {
                triggerPlaceUnderBed();
              }
            }}>
            {/* 4 Tall Golden Bed Posts leaving a generous CLEAR open gap underneath (y = 0..0.72)! */}
            {[
              [-1.48, 1.35, -1.18],
              [1.48, 1.35, -1.18],
              [-1.48, 1.35, 1.18],
              [1.48, 1.35, 1.18],
            ].map((p, idx) => (
              <mesh key={idx} position={p as [number, number, number]} castShadow>
                <cylinderGeometry args={[0.075, 0.075, 2.7, 10]} />
                <meshStandardMaterial color="#c49535" metalness={0.65} roughness={0.3} />
              </mesh>
            ))}
            {/* Elevated Wooden Bed Frame Deck (bottom at y = 0.68 so underneath is wide open!) */}
            <mesh position={[0, 0.75, 0]} castShadow receiveShadow>
              <boxGeometry args={[3.15, 0.14, 2.55]} />
              <meshStandardMaterial color="#9c6f8a" roughness={0.72} />
            </mesh>
            {/* Soft Plush Mattress */}
            <mesh position={[0, 0.96, 0]} castShadow receiveShadow>
              <boxGeometry args={[2.95, 0.28, 2.35]} />
              <meshStandardMaterial color="#e3d5dc" roughness={0.85} />
            </mesh>
            {/* Fluffy Cream Pillow at Head of Bed */}
            <mesh position={[0, 1.18, -0.78]} castShadow>
              <boxGeometry args={[1.45, 0.24, 0.58]} />
              <meshStandardMaterial color="#ece0d1" roughness={0.88} />
            </mesh>
            {/* Headboard */}
            <mesh position={[0, 1.55, -1.22]} castShadow>
              <boxGeometry args={[3.15, 1.45, 0.14]} />
              <meshStandardMaterial color="#a87094" roughness={0.75} />
            </mesh>

            {/* Peaceful Sleeping Siyana on top of her bed! */}
            <SleepingSiyanaCharacter position={[0, 1.08, 0.02]} />

            {/* Subtle warm under-bed glow when player is holding gifts to hide */}
            {giftsToPlace.length > 0 && (
              <mesh position={[0, 0.03, 0.35]} rotation={[-Math.PI / 2, 0, 0]}>
                <planeGeometry args={[2.6, 1.8]} />
                <meshStandardMaterial
                  color="#fbbf24"
                  emissive="#fbbf24"
                  emissiveIntensity={0.45}
                  transparent
                  opacity={0.28}
                />
              </mesh>
            )}

            {/* === ALL SECRETLY HIDDEN GIFTS TUCKED NEATLY UNDERNEATH HER BED! === */}
            {hiddenUnderBedGifts.map((gid, idx) => {
              const col = idx % 4;
              const row = Math.floor(idx / 4);
              const gx = -0.95 + col * 0.64;
              const gz = 0.65 - row * 0.68;
              return (
                <group key={gid} position={[gx, 0.04, gz]}>
                  <GiftItem3D id={gid} scale={0.72} spin={false} />
                </group>
              );
            })}

            {showWorldLabels && (
              <Html
                position={[0, 2.25, -0.2]}
                center
                zIndexRange={[10, 0]}
                style={{pointerEvents: 'none'}}>
                <div className="rounded-full bg-[#1f0f29]/55 backdrop-blur-[2px] border border-pink-300/40 px-2.5 py-0.5 text-[10px] font-bold text-pink-100 whitespace-nowrap">
                  💤 Siyana (Sleeping) · Under bed: {hiddenUnderBedGifts.length}/8
                </div>
              </Html>
            )}
          </group>
        </RigidBody>
      </group>

      {/* === FIRST-PERSON PLAYER COLLIDER === */}
      <RigidBody
        ref={bodyRef}
        colliders={false}
        mass={1}
        type="dynamic"
        position={MINE_SPAWN}
        lockRotations>
        <CapsuleCollider
          args={[0.45, 0.36]}
          position={[0, 0.82, 0]}
          friction={0}
        />
      </RigidBody>

      {/* First-Person Held Gift (when carrying gifts to sneak under her bed) OR Rose-Gold Pickaxe */}
      {activeCarriedGiftId ? (
        <group ref={carriedGiftViewRef}>
          <GiftItem3D id={activeCarriedGiftId} scale={0.55} spin />
        </group>
      ) : (
        <group ref={pickaxeViewRef}>
          <FirstPersonPickaxe3D scale={0.88} />
        </group>
      )}

      <SparkleBurstPool ref={burstRef} paused={!enabled} />
    </group>
  );
}

function MineWallGem({
  position,
  color,
  found,
  onClick,
}: {
  position: [number, number, number];
  color: string;
  found: boolean;
  onClick: () => void;
}) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame(({clock}) => {
    if (!ref.current) return;
    ref.current.rotation.y = clock.elapsedTime * 1.4;
    const s = found ? 0.58 : 0.95 + Math.sin(clock.elapsedTime * 3.5 + position[0]) * 0.1;
    ref.current.scale.set(s, s, s);
  });

  return (
    <mesh
      ref={ref}
      position={position}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}>
      <octahedronGeometry args={[0.3, 0]} />
      <meshStandardMaterial
        color={color}
        emissive={color}
        emissiveIntensity={found ? 0.2 : 0.85}
        metalness={0.35}
        roughness={0.25}
      />
    </mesh>
  );
}

// ============================================================================
// LEVEL 3: UNDER THE STARS — FIRST-PERSON BIRTHDAY ROOFTOP
// ============================================================================

export interface Level3Props {
  enabled: boolean;
  showWorldLabels: boolean;
  assistOnRef: React.MutableRefObject<boolean>;
  inputRef: React.MutableRefObject<InputSnapshot>;
  touchRef: React.MutableRefObject<TouchState>;
  rooftopPhase: RooftopPhase;
  candlesLit: boolean;
  rooftopSecretsFound: number;
  onCatchGood: (label: string, amount: number, bonusScore: number) => void;
  onHitCloud: (penalty: number) => void;
  onCatchShootingStar: () => void;
  onBlowCandles: () => void;
}

interface FallingDrop {
  id: number;
  kind: 'gift' | 'heart' | 'cloud';
  giftId?: GiftId;
  x: number;
  y: number;
  speed: number;
}

const ROOFTOP_HALF_W = 5.8;
const DROP_PLANE_Z = -0.35;

export function Level3RooftopScene({
  enabled,
  showWorldLabels,
  assistOnRef,
  inputRef,
  touchRef,
  rooftopPhase,
  candlesLit,
  rooftopSecretsFound,
  onCatchGood,
  onHitCloud,
  onCatchShootingStar,
  onBlowCandles,
}: Level3Props) {
  const tileTex = useRooftopTileTexture();
  usePortraitFirstPersonFov(72);
  const {camera} = useThree();
  const burstRef = useRef<BurstEmitterHandle>(null);

  const playerXRef = useRef(-1.35);
  const playerVelXRef = useRef(0);
  const yawRef = useRef(0);
  const pitchRef = useRef(0.2); // Slight romantic gaze upward toward starry sky & falling treats
  const dragRef = useRef<DragLookState>(createDragLookState());

  const [drops, setDrops] = useState<FallingDrop[]>([]);
  const dropsDataRef = useRef<FallingDrop[]>([]);
  const dropMeshRefs = useRef<Map<number, THREE.Group>>(new Map());
  const nextDropIdRef = useRef(1);
  const spawnTimerRef = useRef(0.7);
  const fireworkTimerRef = useRef(0.3);
  const lastConfirmRef = useRef(false);

  const [starActive, setStarActive] = useState(false);
  const starPosRef = useRef({x: -9, y: 6.4, vx: 3.3});
  const starGroupRef = useRef<THREE.Group>(null);
  const starCooldownRef = useRef(3.0);

  useEffect(() => {
    camera.rotation.order = 'YXZ';
    camera.position.set(playerXRef.current, 1.65, 3.15);
    camera.rotation.set(pitchRef.current, yawRef.current, 0);
  }, [camera]);

  useEffect(() => {
    if (rooftopPhase !== 'CATCHING') {
      dropsDataRef.current = [];
      setDrops([]);
      burstRef.current?.spawn([0, 5.8, -5.0], 70, PASTEL_CONFETTI, 8.2, 3.8, 0.2);
    }
  }, [rooftopPhase]);

  const handleBlowAction = useCallback(() => {
    if (!enabled || rooftopPhase !== 'FIREWORKS_CANDLES' || !candlesLit) return;
    burstRef.current?.spawn([0, 1.8, -2.4], 55, STAR_PALETTE, 5.2, 2.2, 0.15);
    onBlowCandles();
  }, [enabled, rooftopPhase, candlesLit, onBlowCandles]);

  const stars = useMemo(
    () =>
      Array.from({length: 70}, (_, i) => ({
        x: ((i * 53.7) % 34) - 17,
        y: 3.4 + ((i * 29.3) % 10),
        z: -10.5 - ((i * 7) % 4),
        s: 0.05 + (i % 3) * 0.03,
      })),
    [],
  );

  const skyline = useMemo(
    () =>
      Array.from({length: 14}, (_, i) => ({
        x: -14 + i * 2.15,
        h: 3.2 + ((i * 19) % 6),
        w: 1.55,
        color: i % 2 === 0 ? '#231438' : '#2d1a47',
      })),
    [],
  );

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.08);

    if (enabled) {
      updateDragLook(
        dragRef.current,
        inputRef.current.pointer,
        yawRef,
        pitchRef,
        -0.25,
        0.65,
        -0.75,
        0.75,
      );
    }

    if (!enabled) {
      camera.rotation.order = 'YXZ';
      camera.position.set(playerXRef.current, 1.65, 3.15);
      camera.rotation.set(pitchRef.current, yawRef.current, 0);
      return;
    }

    const input = inputRef.current;
    const touch = touchRef.current;

    const confirmPressed = input.actions.confirm;
    const touchBlow = (touch.taps.interact ?? 0) > 0;
    if (touchBlow) touch.taps.interact = 0;
    if (
      rooftopPhase === 'FIREWORKS_CANDLES' &&
      candlesLit &&
      ((confirmPressed && !lastConfirmRef.current) || touchBlow)
    ) {
      handleBlowAction();
    }
    lastConfirmRef.current = confirmPressed;

    let moveX = 0;
    if (rooftopPhase === 'CATCHING') {
      if (input.actions.left) moveX -= 1;
      if (input.actions.right) moveX += 1;
      if (touch.stickActive) {
        moveX += shapeAxis(
          touch.stickX,
          getConfig('touchDeadZone'),
          getConfig('touchSteerExpo'),
        );
      }
      moveX = THREE.MathUtils.clamp(moveX, -1, 1);
    } else {
      const targetX = -1.15;
      const dx = targetX - playerXRef.current;
      if (Math.abs(dx) > 0.06) {
        moveX = THREE.MathUtils.clamp(dx * 1.4, -0.75, 0.75);
      }
      yawRef.current = approach(yawRef.current, -0.18, 3.2, dt);
      pitchRef.current = approach(pitchRef.current, 0.12, 3.2, dt);
    }

    const isMoving = Math.abs(moveX) > 0.05;
    const speed = getConfig('rooftopMoveSpeed');
    const rate = isMoving ? getConfig('steerRate') : getConfig('steerReturnRate');
    playerVelXRef.current = approach(
      playerVelXRef.current,
      moveX * speed,
      rate,
      dt,
    );
    playerXRef.current = THREE.MathUtils.clamp(
      playerXRef.current + playerVelXRef.current * dt,
      -ROOFTOP_HALF_W,
      ROOFTOP_HALF_W,
    );

    camera.rotation.order = 'YXZ';
    camera.position.set(playerXRef.current, 1.65, 3.15);
    camera.rotation.set(pitchRef.current, yawRef.current, 0);

    // Shooting star arc
    if (rooftopSecretsFound < QUEST_CONFIG.rooftopSecrets.length) {
      if (!starActive) {
        starCooldownRef.current -= dt;
        if (starCooldownRef.current <= 0) {
          starPosRef.current = {
            x: -10.0,
            y: 5.5 + Math.random() * 1.8,
            vx: 3.0 + Math.random() * 0.8,
          };
          setStarActive(true);
        }
      } else {
        starPosRef.current.x += starPosRef.current.vx * dt;
        starPosRef.current.y -= 0.22 * dt;
        if (starGroupRef.current) {
          starGroupRef.current.position.set(
            starPosRef.current.x,
            starPosRef.current.y,
            -5.5,
          );
        }
        if (starPosRef.current.x > 11) {
          setStarActive(false);
          starCooldownRef.current = 3.8 + Math.random() * 2.4;
        }
      }
    }

    // Fireworks loop during finale
    if (rooftopPhase === 'FIREWORKS_CANDLES') {
      fireworkTimerRef.current -= dt;
      if (fireworkTimerRef.current <= 0) {
        fireworkTimerRef.current = 0.72 + Math.random() * 0.45;
        const fx = (Math.random() - 0.5) * 10;
        const fy = 4.4 + Math.random() * 2.6;
        burstRef.current?.spawn(
          [fx, fy, -5.2],
          34,
          Math.random() > 0.5 ? PASTEL_CONFETTI : STAR_PALETTE,
          6.5,
          2.6,
          0.16,
        );
      }
      return;
    }

    // Spawn falling favorite items, hearts, and occasional gentle storm clouds
    spawnTimerRef.current -= dt;
    if (spawnTimerRef.current <= 0) {
      spawnTimerRef.current = 0.98 + Math.random() * 0.45;
      const roll = Math.random();
      const forgiving = getConfig('forgivingClouds') || assistOnRef.current;
      const cloudChance = forgiving ? 0.19 : 0.27;
      const baseFall = getConfig('rooftopFallSpeed');

      let nextDrop: FallingDrop;
      if (roll < cloudChance) {
        nextDrop = {
          id: nextDropIdRef.current++,
          kind: 'cloud',
          x: (Math.random() - 0.5) * (ROOFTOP_HALF_W * 1.75),
          y: 8.2,
          speed: baseFall * (forgiving ? 0.76 : 0.92),
        };
      } else if (roll < 0.62) {
        const g =
          QUEST_CONFIG.gifts[
            Math.floor(Math.random() * QUEST_CONFIG.gifts.length)
          ];
        nextDrop = {
          id: nextDropIdRef.current++,
          kind: 'gift',
          giftId: g.id,
          x: (Math.random() - 0.5) * (ROOFTOP_HALF_W * 1.75),
          y: 8.2,
          speed: baseFall * (0.84 + Math.random() * 0.22),
        };
      } else {
        nextDrop = {
          id: nextDropIdRef.current++,
          kind: 'heart',
          x: (Math.random() - 0.5) * (ROOFTOP_HALF_W * 1.75),
          y: 8.2,
          speed: baseFall * (0.82 + Math.random() * 0.22),
        };
      }
      dropsDataRef.current = [...dropsDataRef.current, nextDrop];
      setDrops(dropsDataRef.current);
    }

    // Forgiving first-person catch detection directly in front of player
    const catchRadius = assistOnRef.current || touch.usingTouch ? 1.65 : 1.38;
    let listChanged = false;
    const survivors: FallingDrop[] = [];

    for (const drop of dropsDataRef.current) {
      drop.y -= drop.speed * dt;
      const meshGroup = dropMeshRefs.current.get(drop.id);
      if (meshGroup) {
        meshGroup.position.set(drop.x, drop.y, DROP_PLANE_Z);
      }

      const dx = Math.abs(drop.x - playerXRef.current);
      if (drop.y <= 2.1 && drop.y >= 0.3 && dx <= catchRadius) {
        listChanged = true;
        if (drop.kind === 'cloud') {
          burstRef.current?.spawn(
            [drop.x, 1.5, DROP_PLANE_Z],
            14,
            ['#6b7280', '#fbbf24'],
            4.0,
            5.0,
            0.13,
          );
          onHitCloud(getConfig('forgivingClouds') || assistOnRef.current ? 5 : 9);
        } else if (drop.kind === 'heart') {
          burstRef.current?.spawn(
            [drop.x, 1.7, DROP_PLANE_Z],
            18,
            HEART_PALETTE,
            4.5,
            4.0,
            0.14,
          );
          onCatchGood('Pastel Heart 💖', 9, 45);
        } else {
          const def = QUEST_CONFIG.gifts.find((g) => g.id === drop.giftId);
          burstRef.current?.spawn(
            [drop.x, 1.7, DROP_PLANE_Z],
            22,
            PASTEL_CONFETTI,
            5.0,
            4.5,
            0.15,
          );
          onCatchGood(
            `${def?.shortName ?? 'Favorite Treat'} ${def?.emoji ?? '✨'}`,
            12,
            65,
          );
        }
        continue;
      }

      if (drop.y < -0.5) {
        listChanged = true;
        continue;
      }
      survivors.push(drop);
    }

    if (listChanged) {
      dropsDataRef.current = survivors;
      setDrops(survivors);
    }
  });

  const canClickWorldObject = () => !dragRef.current.lastReleaseWasDrag;

  return (
    <group>
      {/* Starry Twilight Rooftop Floor */}
      <RigidBody type="fixed">
        <mesh position={[0, -0.5, 0]} receiveShadow>
          <boxGeometry args={[16.5, 1, 9.2]} />
          <meshStandardMaterial map={tileTex} roughness={0.86} />
        </mesh>
      </RigidBody>

      {/* Cozy Balustrade Back Railing */}
      <mesh position={[0, 0.65, -4.0]} castShadow receiveShadow>
        <boxGeometry args={[16.2, 0.14, 0.22]} />
        <meshStandardMaterial color="#cfa8bd" roughness={0.55} />
      </mesh>
      {[-7.5, -5.0, -2.5, 0, 2.5, 5.0, 7.5].map((x, i) => (
        <mesh key={i} position={[x, 0.32, -4.0]} castShadow>
          <boxGeometry args={[0.18, 0.65, 0.18]} />
          <meshStandardMaterial color="#d4c3b8" roughness={0.6} />
        </mesh>
      ))}

      {/* Fairy Light String Posts & Warm Bulbs */}
      {[-6.8, 0, 6.8].map((x, i) => (
        <mesh key={i} position={[x, 2.1, -3.9]} castShadow>
          <cylinderGeometry args={[0.07, 0.08, 4.2, 8]} />
          <meshStandardMaterial color="#664059" roughness={0.78} />
        </mesh>
      ))}
      {Array.from({length: 15}, (_, i) => {
        const fx = -6.6 + (i / 14) * 13.2;
        const sag = Math.sin((i / 14) * Math.PI * 2) * -0.25;
        const fy = 4.0 + sag;
        const col = i % 3 === 0 ? '#fde047' : i % 3 === 1 ? '#f9a8d4' : '#d8b4fe';
        return (
          <mesh key={i} position={[fx, fy, -3.85]}>
            <sphereGeometry args={[0.1, 8, 8]} />
            <meshStandardMaterial
              color={col}
              emissive={col}
              emissiveIntensity={1.45}
            />
          </mesh>
        );
      })}
      <pointLight
        position={[-3.5, 3.8, -3.0]}
        color="#f9a8d4"
        intensity={10}
        distance={13}
        decay={1.5}
        castShadow={false}
      />
      <pointLight
        position={[3.5, 3.8, -3.0]}
        color="#fde047"
        intensity={10}
        distance={13}
        decay={1.5}
        castShadow={false}
      />

      {/* Glowing Crescent Moon & Starry Night Backdrop */}
      <mesh position={[6.5, 7.4, -11.5]}>
        <torusGeometry args={[0.88, 0.24, 10, 28, Math.PI * 1.45]} />
        <meshStandardMaterial
          color="#fef08a"
          emissive="#f5c94c"
          emissiveIntensity={1.15}
        />
      </mesh>
      {stars.map((s, idx) => (
        <mesh key={idx} position={[s.x, s.y, s.z]}>
          <octahedronGeometry args={[s.s, 0]} />
          <meshStandardMaterial
            color="#fffbeb"
            emissive="#fef08a"
            emissiveIntensity={1.1}
          />
        </mesh>
      ))}

      {/* Romantic Pastel City Skyline */}
      {skyline.map((b, i) => (
        <group key={i} position={[b.x, -2.5 + b.h / 2, -9.2]}>
          <mesh>
            <boxGeometry args={[b.w, b.h, 1.4]} />
            <meshStandardMaterial color={b.color} roughness={0.92} />
          </mesh>
          <mesh position={[0, b.h * 0.22, 0.72]}>
            <boxGeometry args={[0.56, 0.22, 0.05]} />
            <meshStandardMaterial
              color="#f2cf7e"
              emissive="#e6a825"
              emissiveIntensity={0.85}
            />
          </mesh>
        </group>
      ))}

      {/* Birthday Cake & Siyanchee standing happily together on the rooftop! */}
      <BirthdayCake3D
        position={[0, 0, -2.2]}
        candlesLit={candlesLit}
        onClick={() => {
          if (canClickWorldObject()) handleBlowAction();
        }}
      />
      <SiyancheeCharacter
        position={[1.4, 0, -2.1]}
        rotation={[0, Math.PI, 0]}
        celebrating={rooftopPhase !== 'CATCHING'}
      />

      {/* Compact horizontal translucent Fireworks Sky Banner during Finale */}
      {showWorldLabels && rooftopPhase === 'FIREWORKS_CANDLES' && (
        <Html
          position={[0, 4.9, -3.5]}
          center
          zIndexRange={[10, 0]}
          style={{pointerEvents: 'none'}}>
          <div className="rounded-full bg-[#1f0f29]/55 backdrop-blur-[2px] border border-amber-300/60 px-4 py-1 text-center shadow-lg whitespace-nowrap">
            <span className="text-xs sm:text-sm font-black tracking-wide text-amber-300">
              ✨ HAPPY BIRTHDAY SIYANCHEE ✨
            </span>
          </div>
        </Html>
      )}

      {/* Clickable Shooting Star (Secret Wishes!) */}
      {starActive && (
        <group
          ref={starGroupRef}
          position={[starPosRef.current.x, starPosRef.current.y, -5.5]}
          onClick={(e) => {
            e.stopPropagation();
            if (!enabled || !canClickWorldObject()) return;
            burstRef.current?.spawn(
              [starPosRef.current.x, starPosRef.current.y, -4.5],
              26,
              STAR_PALETTE,
              5.8,
              1.8,
              0.16,
            );
            setStarActive(false);
            starCooldownRef.current = 4.0;
            onCatchShootingStar();
          }}>
          <mesh>
            <octahedronGeometry args={[0.38, 0]} />
            <meshStandardMaterial
              color="#fef08a"
              emissive="#fde047"
              emissiveIntensity={1.8}
            />
          </mesh>
          <mesh position={[-0.75, 0.08, 0]} rotation={[0, 0, Math.PI / 2]}>
            <coneGeometry args={[0.16, 1.35, 8]} />
            <meshStandardMaterial
              color="#f9a8d4"
              emissive="#f472b6"
              emissiveIntensity={1.1}
              transparent
              opacity={0.75}
            />
          </mesh>
        </group>
      )}

      {/* Falling Favorite Treats, Hearts & Gentle Storm Clouds */}
      {drops.map((drop) => (
        <group key={drop.id}>
          {drop.kind !== 'cloud' && (
            <mesh
              position={[drop.x, 0.03, DROP_PLANE_Z]}
              rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[0.36, 0.54, 16]} />
              <meshStandardMaterial
                color={drop.kind === 'heart' ? '#f472b6' : '#fbbf24'}
                emissive={drop.kind === 'heart' ? '#f472b6' : '#fbbf24'}
                emissiveIntensity={0.55}
                transparent
                opacity={0.5}
              />
            </mesh>
          )}
          <group
            ref={(el) => {
              if (el) dropMeshRefs.current.set(drop.id, el);
              else dropMeshRefs.current.delete(drop.id);
            }}
            position={[drop.x, drop.y, DROP_PLANE_Z]}>
            {drop.kind === 'cloud' && <StormCloud3D scale={1.1} />}
            {drop.kind === 'heart' && (
              <PastelHeart3D color="#f472b6" scale={1.1} />
            )}
            {drop.kind === 'gift' && drop.giftId && (
              <GiftItem3D id={drop.giftId} scale={1.15} spin />
            )}
          </group>
        </group>
      ))}

      <SparkleBurstPool ref={burstRef} paused={!enabled} />
    </group>
  );
}
