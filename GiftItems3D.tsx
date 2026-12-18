import {useFrame} from '@react-three/fiber';
import React, {useMemo, useRef} from 'react';
import * as THREE from 'three';
import {type GiftId} from './constants';
import {HumanoidCharacter} from './HumanoidCharacter';

// ============================================================================
// PROCEDURAL CANVAS TEXTURES (NO EXTERNAL IMAGES)
// ============================================================================

export function createProceduralTexture(
  generator: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  size = 256,
  repeat = 4,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    generator(ctx, size, size);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeat, repeat);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function usePastelWoodTexture(): THREE.CanvasTexture {
  return useMemo(
    () =>
      createProceduralTexture((ctx, w, h) => {
        ctx.fillStyle = '#bd9478';
        ctx.fillRect(0, 0, w, h);
        const plankH = h / 8;
        const shades = ['#c9a084', '#be9578', '#d0a98d', '#b78d70'];
        for (let r = 0; r < 8; r++) {
          ctx.fillStyle = shades[r % shades.length];
          ctx.fillRect(0, r * plankH, w, plankH - 2.5);
          ctx.fillStyle = '#8b654d';
          ctx.fillRect(0, (r + 1) * plankH - 2.5, w, 2.5);
          const seamX = ((r * 97) % (w - 40)) + 20;
          ctx.fillRect(seamX, r * plankH, 2.5, plankH);
        }
        // Rich warm oak wood grain for clear floor detail
        ctx.strokeStyle = 'rgba(115, 76, 52, 0.34)';
        ctx.lineWidth = 1.2;
        for (let i = 0; i < 48; i++) {
          const y = (i / 48) * h;
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.bezierCurveTo(w * 0.33, y + 2.5, w * 0.66, y - 2.5, w, y);
          ctx.stroke();
        }
      }, 256, 6),
    [],
  );
}

export function useMineStoneTexture(): THREE.CanvasTexture {
  return useMemo(
    () =>
      createProceduralTexture((ctx, w, h) => {
        ctx.fillStyle = '#2d1e38';
        ctx.fillRect(0, 0, w, h);
        const rows = 6;
        const cols = 6;
        const rh = h / rows;
        const rw = w / cols;
        for (let r = 0; r < rows; r++) {
          const offset = (r % 2) * (rw * 0.5);
          for (let c = -1; c <= cols; c++) {
            const tone = (r * 7 + c * 13) % 3;
            ctx.fillStyle =
              tone === 0 ? '#442f54' : tone === 1 ? '#382647' : '#503863';
            ctx.fillRect(c * rw + offset + 3, r * rh + 3, rw - 6, rh - 6);
          }
        }
        // Subtle gold dust speckles
        ctx.fillStyle = 'rgba(251, 191, 36, 0.34)';
        for (let i = 0; i < 85; i++) {
          const x = (i * 73) % w;
          const y = (i * 137) % h;
          ctx.fillRect(x, y, 2.5, 2.5);
        }
      }, 256, 4),
    [],
  );
}

export function useRooftopTileTexture(): THREE.CanvasTexture {
  return useMemo(
    () =>
      createProceduralTexture((ctx, w, h) => {
        ctx.fillStyle = '#241833';
        ctx.fillRect(0, 0, w, h);
        const tile = w / 4;
        for (let r = 0; r < 4; r++) {
          for (let c = 0; c < 4; c++) {
            ctx.fillStyle = (r + c) % 2 === 0 ? '#36244a' : '#2d1e3e';
            ctx.fillRect(c * tile + 3, r * tile + 3, tile - 6, tile - 6);
          }
        }
        ctx.strokeStyle = 'rgba(249, 168, 212, 0.2)';
        ctx.lineWidth = 2;
        ctx.strokeRect(1, 1, w - 2, h - 2);
      }, 256, 5),
    [],
  );
}

export function FirstPersonPickaxe3D({scale = 1}: {scale?: number}) {
  return (
    <group scale={scale}>
      {/* Wooden handle */}
      <mesh position={[0, -0.1, 0]} castShadow>
        <cylinderGeometry args={[0.025, 0.03, 0.56, 10]} />
        <meshStandardMaterial color="#8c5a3c" roughness={0.8} />
      </mesh>
      {/* Rose-gold collar */}
      <mesh position={[0, 0.16, 0]}>
        <cylinderGeometry args={[0.042, 0.042, 0.07, 10]} />
        <meshStandardMaterial color="#f472b6" metalness={0.7} roughness={0.25} />
      </mesh>
      {/* Curved double golden pickaxe head */}
      <mesh position={[0, 0.18, -0.12]} rotation={[Math.PI / 2, 0, 0]}>
        <coneGeometry args={[0.04, 0.24, 6]} />
        <meshStandardMaterial color="#fbbf24" metalness={0.85} roughness={0.18} />
      </mesh>
      <mesh position={[0, 0.18, 0.12]} rotation={[-Math.PI / 2, 0, 0]}>
        <coneGeometry args={[0.036, 0.2, 6]} />
        <meshStandardMaterial color="#f59e0b" metalness={0.85} roughness={0.2} />
      </mesh>
    </group>
  );
}

/** Peaceful sleeping Siyana tucked under her pastel quilt (breathing animation). */
export function SleepingSiyanaCharacter({
  position = [0, 0, 0],
  rotation = [0, 0, 0],
}: {
  position?: [number, number, number];
  rotation?: [number, number, number];
}) {
  const chestRef = useRef<THREE.Mesh>(null);

  useFrame(({clock}) => {
    if (!chestRef.current) return;
    const breath = 1 + Math.sin(clock.elapsedTime * 1.9) * 0.045;
    chestRef.current.scale.set(1, breath, 1);
  });

  return (
    <group position={position} rotation={rotation}>
      {/* Head resting softly on the pillow */}
      <group position={[0, 0.22, -0.68]}>
        <mesh castShadow>
          <sphereGeometry args={[0.21, 14, 14]} />
          <meshStandardMaterial color="#fde2c8" roughness={0.6} />
        </mesh>
        {/* Chestnut hair splayed comfortably across the pillow */}
        <mesh position={[0, -0.02, -0.08]} castShadow>
          <sphereGeometry args={[0.23, 14, 12]} />
          <meshStandardMaterial color="#5c3a2e" roughness={0.78} />
        </mesh>
        <mesh position={[-0.18, -0.04, 0.04]} castShadow>
          <boxGeometry args={[0.1, 0.12, 0.36]} />
          <meshStandardMaterial color="#5c3a2e" roughness={0.78} />
        </mesh>
        <mesh position={[0.18, -0.04, 0.04]} castShadow>
          <boxGeometry args={[0.1, 0.12, 0.36]} />
          <meshStandardMaterial color="#5c3a2e" roughness={0.78} />
        </mesh>
        {/* Peaceful closed eyes & soft rosy cheeks */}
        <mesh position={[-0.075, 0.16, 0.06]}>
          <boxGeometry args={[0.06, 0.014, 0.02]} />
          <meshStandardMaterial color="#3b2220" roughness={0.5} />
        </mesh>
        <mesh position={[0.075, 0.16, 0.06]}>
          <boxGeometry args={[0.06, 0.014, 0.02]} />
          <meshStandardMaterial color="#3b2220" roughness={0.5} />
        </mesh>
        <mesh position={[-0.11, 0.12, 0.09]}>
          <sphereGeometry args={[0.032, 8, 8]} />
          <meshStandardMaterial color="#fda4af" roughness={0.6} />
        </mesh>
        <mesh position={[0.11, 0.12, 0.09]}>
          <sphereGeometry args={[0.032, 8, 8]} />
          <meshStandardMaterial color="#fda4af" roughness={0.6} />
        </mesh>
      </group>

      {/* Cozy pastel sleep shoulder trim */}
      <mesh position={[0, 0.14, -0.34]} castShadow>
        <boxGeometry args={[0.56, 0.18, 0.3]} />
        <meshStandardMaterial color="#f472b6" roughness={0.75} />
      </mesh>

      {/* Softly breathing tucked lavender-pink duvet over her */}
      <mesh ref={chestRef} position={[0, 0.18, 0.34]} castShadow receiveShadow>
        <boxGeometry args={[0.92, 0.32, 1.32]} />
        <meshStandardMaterial color="#b388d9" roughness={0.88} />
      </mesh>
      {/* Folded baby-pink top cuff of the blanket */}
      <mesh position={[0, 0.29, -0.26]} castShadow>
        <boxGeometry args={[0.96, 0.14, 0.22]} />
        <meshStandardMaterial color="#f9a8d4" roughness={0.85} />
      </mesh>
    </group>
  );
}

// ============================================================================
// PROCEDURAL 3D FAVORITE GIFT MODELS (ORIGINAL CLEAN-ROOM DESIGNS)
// ============================================================================

export function GiftItem3D({
  id,
  scale = 1,
  spin = false,
}: {
  id: GiftId;
  scale?: number;
  spin?: boolean;
}) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({clock}) => {
    if (spin && ref.current) {
      ref.current.rotation.y = clock.elapsedTime * 1.4;
    }
  });

  return (
    <group ref={ref} scale={scale}>
      {id === 'pink_fizz' && (
        <group>
          {/* Sleek plain pastel pink aluminum can with cream shimmer stripe */}
          <mesh position={[0, 0.28, 0]} castShadow>
            <cylinderGeometry args={[0.14, 0.14, 0.52, 16]} />
            <meshStandardMaterial
              color="#f472b6"
              metalness={0.35}
              roughness={0.28}
            />
          </mesh>
          <mesh position={[0, 0.28, 0]}>
            <cylinderGeometry args={[0.145, 0.145, 0.12, 16]} />
            <meshStandardMaterial
              color="#fce7f3"
              emissive="#f9a8d4"
              emissiveIntensity={0.35}
              roughness={0.3}
            />
          </mesh>
          <mesh position={[0, 0.55, 0]}>
            <cylinderGeometry args={[0.12, 0.14, 0.04, 16]} />
            <meshStandardMaterial color="#e5e7eb" metalness={0.7} roughness={0.2} />
          </mesh>
          <mesh position={[0.03, 0.58, 0]} rotation={[0, 0, 0.2]}>
            <boxGeometry args={[0.06, 0.015, 0.04]} />
            <meshStandardMaterial color="#f9a8d4" metalness={0.6} roughness={0.2} />
          </mesh>
        </group>
      )}

      {id === 'citrus_soda' && (
        <group>
          {/* Bubbly orange citrus sparkle bottle */}
          <mesh position={[0, 0.22, 0]} castShadow>
            <cylinderGeometry args={[0.15, 0.14, 0.42, 16]} />
            <meshStandardMaterial
              color="#fb923c"
              roughness={0.22}
              metalness={0.15}
            />
          </mesh>
          <mesh position={[0, 0.47, 0]} castShadow>
            <cylinderGeometry args={[0.06, 0.14, 0.14, 14]} />
            <meshStandardMaterial color="#fdba74" roughness={0.2} />
          </mesh>
          <mesh position={[0, 0.24, 0]}>
            <cylinderGeometry args={[0.156, 0.156, 0.12, 16]} />
            <meshStandardMaterial color="#fef08a" roughness={0.4} />
          </mesh>
          <mesh position={[0, 0.57, 0]}>
            <cylinderGeometry args={[0.068, 0.068, 0.06, 12]} />
            <meshStandardMaterial color="#22c55e" roughness={0.35} />
          </mesh>
        </group>
      )}

      {id === 'gyro' && (
        <group rotation={[0.15, 0, -0.1]}>
          {/* Golden folded pita cone with savory filling, greens, tomato, cream */}
          <mesh position={[0, 0.24, 0]} rotation={[Math.PI, 0, 0]} castShadow>
            <coneGeometry args={[0.22, 0.48, 12]} />
            <meshStandardMaterial color="#e6be8a" roughness={0.8} />
          </mesh>
          <mesh position={[0, 0.45, 0]} castShadow>
            <sphereGeometry args={[0.18, 10, 10]} />
            <meshStandardMaterial color="#86efac" roughness={0.7} />
          </mesh>
          <mesh position={[-0.08, 0.52, 0.05]}>
            <boxGeometry args={[0.1, 0.1, 0.08]} />
            <meshStandardMaterial color="#b45309" roughness={0.7} />
          </mesh>
          <mesh position={[0.08, 0.5, -0.04]}>
            <sphereGeometry args={[0.07, 8, 8]} />
            <meshStandardMaterial color="#ef4444" roughness={0.4} />
          </mesh>
          <mesh position={[0.02, 0.54, 0.06]}>
            <sphereGeometry args={[0.075, 8, 8]} />
            <meshStandardMaterial color="#fffbeb" roughness={0.3} />
          </mesh>
        </group>
      )}

      {id === 'yogurt_salad' && (
        <group>
          {/* Cream ceramic bowl with snowy white yogurt & fresh herbs */}
          <mesh position={[0, 0.14, 0]} castShadow>
            <cylinderGeometry args={[0.28, 0.18, 0.24, 16]} />
            <meshStandardMaterial color="#f9a8d4" roughness={0.45} />
          </mesh>
          <mesh position={[0, 0.26, 0]}>
            <sphereGeometry args={[0.24, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5]} />
            <meshStandardMaterial color="#fffdf7" roughness={0.3} />
          </mesh>
          <mesh position={[-0.08, 0.36, 0.04]}>
            <sphereGeometry args={[0.045, 8, 8]} />
            <meshStandardMaterial color="#4ade80" roughness={0.6} />
          </mesh>
          <mesh position={[0.09, 0.35, -0.03]}>
            <sphereGeometry args={[0.04, 8, 8]} />
            <meshStandardMaterial color="#22c55e" roughness={0.6} />
          </mesh>
          <mesh position={[0.01, 0.38, -0.05]}>
            <sphereGeometry args={[0.04, 8, 8]} />
            <meshStandardMaterial color="#d97706" roughness={0.6} />
          </mesh>
        </group>
      )}

      {id === 'caesar_salad' && (
        <group>
          {/* Pastel lavender bowl with leafy greens & golden croutons */}
          <mesh position={[0, 0.14, 0]} castShadow>
            <cylinderGeometry args={[0.29, 0.19, 0.24, 16]} />
            <meshStandardMaterial color="#e9d5ff" roughness={0.45} />
          </mesh>
          <mesh position={[0, 0.28, 0]} castShadow>
            <dodecahedronGeometry args={[0.22, 1]} />
            <meshStandardMaterial color="#4ade80" roughness={0.75} flatShading />
          </mesh>
          <mesh position={[-0.09, 0.38, 0.06]} rotation={[0.3, 0.5, 0.2]}>
            <boxGeometry args={[0.08, 0.08, 0.08]} />
            <meshStandardMaterial color="#f59e0b" roughness={0.7} />
          </mesh>
          <mesh position={[0.09, 0.37, -0.04]} rotation={[0.1, 0.8, 0.4]}>
            <boxGeometry args={[0.08, 0.08, 0.08]} />
            <meshStandardMaterial color="#fbbf24" roughness={0.7} />
          </mesh>
          <mesh position={[0.0, 0.41, -0.02]}>
            <boxGeometry args={[0.11, 0.03, 0.06]} />
            <meshStandardMaterial color="#fef9c3" roughness={0.5} />
          </mesh>
        </group>
      )}

      {id === 'makeup_kit' && (
        <group>
          {/* Open rose-gold velvet palette compact + cute pastel lipstick */}
          <mesh position={[0, 0.06, 0]} castShadow>
            <boxGeometry args={[0.42, 0.08, 0.32]} />
            <meshStandardMaterial
              color="#fbcfe8"
              metalness={0.35}
              roughness={0.3}
            />
          </mesh>
          {/* Open mirror lid */}
          <mesh position={[0, 0.22, -0.15]} rotation={[-0.35, 0, 0]} castShadow>
            <boxGeometry args={[0.42, 0.28, 0.04]} />
            <meshStandardMaterial color="#f9a8d4" metalness={0.45} roughness={0.25} />
          </mesh>
          {/* Pastel blush & shimmer pans */}
          <mesh position={[-0.11, 0.11, 0.02]}>
            <cylinderGeometry args={[0.065, 0.065, 0.02, 12]} />
            <meshStandardMaterial color="#fb7185" roughness={0.4} />
          </mesh>
          <mesh position={[0.02, 0.11, 0.02]}>
            <cylinderGeometry args={[0.065, 0.065, 0.02, 12]} />
            <meshStandardMaterial color="#d8b4fe" roughness={0.35} />
          </mesh>
          <mesh position={[0.14, 0.11, 0.02]}>
            <cylinderGeometry args={[0.055, 0.055, 0.02, 12]} />
            <meshStandardMaterial color="#fcd34d" metalness={0.5} roughness={0.25} />
          </mesh>
          {/* Mini lipstick tube */}
          <mesh position={[0.27, 0.12, 0.08]} castShadow>
            <cylinderGeometry args={[0.045, 0.045, 0.2, 10]} />
            <meshStandardMaterial color="#fbbf24" metalness={0.6} roughness={0.2} />
          </mesh>
          <mesh position={[0.27, 0.26, 0.08]}>
            <cylinderGeometry args={[0.032, 0.038, 0.1, 10]} />
            <meshStandardMaterial color="#ec4899" roughness={0.25} />
          </mesh>
        </group>
      )}

      {id === 'midnight_vinyl' && (
        <group>
          {/* Original stylized lavender-cream vinyl sleeve + peeking glossy black record */}
          <mesh position={[-0.08, 0.28, 0]} castShadow>
            <boxGeometry args={[0.44, 0.44, 0.05]} />
            <meshStandardMaterial color="#ddd6fe" roughness={0.55} />
          </mesh>
          {/* Crescent moon motif on sleeve */}
          <mesh position={[-0.08, 0.3, 0.03]}>
            <torusGeometry args={[0.09, 0.022, 8, 18, Math.PI * 1.4]} />
            <meshStandardMaterial
              color="#fbbf24"
              emissive="#fbbf24"
              emissiveIntensity={0.4}
            />
          </mesh>
          {/* Glossy vinyl record peeking out to the right */}
          <mesh
            position={[0.16, 0.28, -0.01]}
            rotation={[Math.PI / 2, 0, 0]}
            castShadow>
            <cylinderGeometry args={[0.21, 0.21, 0.025, 24]} />
            <meshStandardMaterial
              color="#18181b"
              metalness={0.65}
              roughness={0.18}
            />
          </mesh>
          <mesh
            position={[0.16, 0.28, -0.01]}
            rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.075, 0.075, 0.03, 16]} />
            <meshStandardMaterial color="#f472b6" roughness={0.35} />
          </mesh>
        </group>
      )}

      {id === 'aero_styler' && (
        <group rotation={[0, 0, -0.22]}>
          {/* Sculpted rose-gold & fuchsia air-wrap styling wand */}
          <mesh position={[0, 0.22, 0]} castShadow>
            <cylinderGeometry args={[0.075, 0.068, 0.44, 16]} />
            <meshStandardMaterial
              color="#f9a8d4"
              metalness={0.72}
              roughness={0.22}
            />
          </mesh>
          {/* Metallic gold accent ring */}
          <mesh position={[0, 0.43, 0]}>
            <cylinderGeometry args={[0.082, 0.082, 0.055, 16]} />
            <meshStandardMaterial
              color="#fbbf24"
              metalness={0.85}
              roughness={0.18}
              emissive="#f59e0b"
              emissiveIntensity={0.3}
            />
          </mesh>
          {/* Curved styling barrel nozzle */}
          <mesh position={[0, 0.62, 0]} castShadow>
            <cylinderGeometry args={[0.095, 0.075, 0.34, 16]} />
            <meshStandardMaterial
              color="#ec4899"
              metalness={0.6}
              roughness={0.25}
            />
          </mesh>
          {/* Sparkle crown tip */}
          <mesh position={[0, 0.81, 0]}>
            <octahedronGeometry args={[0.075, 0]} />
            <meshStandardMaterial
              color="#fde047"
              emissive="#fbbf24"
              emissiveIntensity={0.8}
            />
          </mesh>
        </group>
      )}
    </group>
  );
}

// ============================================================================
// SIYANCHEE WITH CROWN + ROYAL THRONE
// ============================================================================

export function SiyancheeCharacter({
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  celebrating = false,
  sitting = false,
}: {
  position?: [number, number, number];
  rotation?: [number, number, number];
  celebrating?: boolean;
  sitting?: boolean;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const crownRef = useRef<THREE.Group>(null);

  useFrame(({clock}) => {
    const t = clock.elapsedTime;
    if (groupRef.current) {
      if (celebrating) {
        groupRef.current.position.y =
          position[1] + Math.abs(Math.sin(t * 9)) * 0.35;
      } else {
        groupRef.current.position.y =
          position[1] + Math.sin(t * 2.4) * (sitting ? 0.03 : 0.04);
      }
    }
    if (crownRef.current) {
      crownRef.current.rotation.y = Math.sin(t * 2) * 0.15;
    }
  });

  return (
    <group ref={groupRef} position={position} rotation={rotation}>
      <group scale={sitting ? [1, 0.92, 1] : [1, 1, 1]}>
        <HumanoidCharacter
          state={celebrating ? 'action' : 'idle'}
          skinColor="#fde2c8"
          clothesColor="#f472b6"
          pantsColor="#c084fc"
        />
      </group>
      {/* Flowing pastel chestnut hair back & bow */}
      <mesh position={[0, 1.72, 0.13]} castShadow>
        <sphereGeometry args={[0.24, 14, 14]} />
        <meshStandardMaterial color="#5c3a2e" roughness={0.75} />
      </mesh>
      <mesh position={[0, 1.45, 0.18]} castShadow>
        <boxGeometry args={[0.38, 0.42, 0.14]} />
        <meshStandardMaterial color="#5c3a2e" roughness={0.75} />
      </mesh>
      {/* Cute blushing cheeks */}
      <mesh position={[-0.13, 1.76, -0.19]}>
        <sphereGeometry args={[0.038, 8, 8]} />
        <meshStandardMaterial color="#fda4af" roughness={0.6} />
      </mesh>
      <mesh position={[0.13, 1.76, -0.19]}>
        <sphereGeometry args={[0.038, 8, 8]} />
        <meshStandardMaterial color="#fda4af" roughness={0.6} />
      </mesh>
      {/* Tiny Sparkling Golden Crown */}
      <group ref={crownRef} position={[0, 2.04, 0]}>
        <mesh castShadow>
          <cylinderGeometry args={[0.16, 0.14, 0.11, 8]} />
          <meshStandardMaterial
            color="#fbbf24"
            metalness={0.85}
            roughness={0.18}
            emissive="#f59e0b"
            emissiveIntensity={0.45}
          />
        </mesh>
        {[0, 1, 2, 3, 4].map((i) => {
          const ang = (i / 5) * Math.PI * 2;
          return (
            <mesh
              key={i}
              position={[Math.sin(ang) * 0.13, 0.09, Math.cos(ang) * 0.13]}>
              <coneGeometry args={[0.045, 0.11, 4]} />
              <meshStandardMaterial
                color="#fde047"
                metalness={0.85}
                roughness={0.15}
                emissive="#fbbf24"
                emissiveIntensity={0.5}
              />
            </mesh>
          );
        })}
        {/* Pink jewel at front of crown (-Z) */}
        <mesh position={[0, 0.02, -0.16]}>
          <octahedronGeometry args={[0.045, 0]} />
          <meshStandardMaterial
            color="#f472b6"
            emissive="#f472b6"
            emissiveIntensity={1.2}
          />
        </mesh>
      </group>
    </group>
  );
}

export function RoyalThrone({
  position = [0, 0, 0],
}: {
  position?: [number, number, number];
}) {
  return (
    <group position={position}>
      {/* Gold stepped royal dais */}
      <mesh position={[0, 0.1, 0]} receiveShadow castShadow>
        <cylinderGeometry args={[1.65, 1.85, 0.2, 24]} />
        <meshStandardMaterial color="#fbcfe8" roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.21, 0]} receiveShadow>
        <torusGeometry args={[1.64, 0.055, 10, 32]} />
        <meshStandardMaterial
          color="#fbbf24"
          metalness={0.8}
          roughness={0.2}
          emissive="#f59e0b"
          emissiveIntensity={0.3}
        />
      </mesh>
      {/* Throne seat base */}
      <mesh position={[0, 0.55, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.55, 0.65, 1.3]} />
        <meshStandardMaterial color="#f472b6" roughness={0.45} />
      </mesh>
      {/* Tufted cream-gold cushion */}
      <mesh position={[0, 0.92, 0.04]} castShadow>
        <boxGeometry args={[1.32, 0.18, 1.1]} />
        <meshStandardMaterial color="#fff1f2" roughness={0.6} />
      </mesh>
      {/* Tall plush pink backrest */}
      <mesh position={[0, 1.85, -0.52]} castShadow receiveShadow>
        <boxGeometry args={[1.55, 2.0, 0.26]} />
        <meshStandardMaterial color="#f472b6" roughness={0.4} />
      </mesh>
      {/* Gold ornamental arch & side trim */}
      <mesh position={[-0.78, 1.85, -0.52]} castShadow>
        <cylinderGeometry args={[0.09, 0.09, 2.1, 10]} />
        <meshStandardMaterial color="#fbbf24" metalness={0.8} roughness={0.2} />
      </mesh>
      <mesh position={[0.78, 1.85, -0.52]} castShadow>
        <cylinderGeometry args={[0.09, 0.09, 2.1, 10]} />
        <meshStandardMaterial color="#fbbf24" metalness={0.8} roughness={0.2} />
      </mesh>
      {/* Golden heart emblem atop throne */}
      <mesh position={[0, 3.02, -0.52]} castShadow>
        <octahedronGeometry args={[0.24, 0]} />
        <meshStandardMaterial
          color="#fde047"
          metalness={0.75}
          roughness={0.18}
          emissive="#fbbf24"
          emissiveIntensity={0.7}
        />
      </mesh>
      {/* Armrests */}
      <mesh position={[-0.72, 1.15, 0.05]} castShadow>
        <boxGeometry args={[0.22, 0.3, 1.25]} />
        <meshStandardMaterial color="#fbbf24" metalness={0.75} roughness={0.25} />
      </mesh>
      <mesh position={[0.72, 1.15, 0.05]} castShadow>
        <boxGeometry args={[0.22, 0.3, 1.25]} />
        <meshStandardMaterial color="#fbbf24" metalness={0.75} roughness={0.25} />
      </mesh>
    </group>
  );
}

// ============================================================================
// ROOFTOP ITEMS: PASTEL HEART, STORM CLOUD, BIRTHDAY CAKE
// ============================================================================

export function PastelHeart3D({
  color = '#f472b6',
  scale = 1,
}: {
  color?: string;
  scale?: number;
}) {
  return (
    <group scale={scale}>
      <mesh position={[-0.14, 0.14, 0]}>
        <sphereGeometry args={[0.19, 12, 12]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={0.55}
          roughness={0.25}
        />
      </mesh>
      <mesh position={[0.14, 0.14, 0]}>
        <sphereGeometry args={[0.19, 12, 12]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={0.55}
          roughness={0.25}
        />
      </mesh>
      <mesh position={[0, -0.06, 0]} rotation={[0, 0, Math.PI]}>
        <coneGeometry args={[0.31, 0.38, 12]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={0.55}
          roughness={0.25}
        />
      </mesh>
    </group>
  );
}

export function StormCloud3D({scale = 1}: {scale?: number}) {
  return (
    <group scale={scale}>
      <mesh position={[0, 0.12, 0]} castShadow>
        <sphereGeometry args={[0.38, 12, 10]} />
        <meshStandardMaterial color="#312e4a" roughness={0.85} />
      </mesh>
      <mesh position={[-0.32, 0.02, 0]} castShadow>
        <sphereGeometry args={[0.28, 10, 10]} />
        <meshStandardMaterial color="#3b3559" roughness={0.85} />
      </mesh>
      <mesh position={[0.32, 0.02, 0]} castShadow>
        <sphereGeometry args={[0.28, 10, 10]} />
        <meshStandardMaterial color="#27243d" roughness={0.85} />
      </mesh>
      {/* Glowing amber warning spark underneath */}
      <mesh position={[0, -0.26, 0]} rotation={[0, 0, 0.25]}>
        <coneGeometry args={[0.11, 0.34, 4]} />
        <meshStandardMaterial
          color="#fbbf24"
          emissive="#f59e0b"
          emissiveIntensity={1.6}
        />
      </mesh>
    </group>
  );
}

export function BirthdayCake3D({
  position = [0, 0, 0],
  candlesLit = true,
  onClick,
}: {
  position?: [number, number, number];
  candlesLit: boolean;
  onClick?: () => void;
}) {
  const flamesRef = useRef<THREE.Group>(null);
  useFrame(({clock}) => {
    if (!flamesRef.current || !candlesLit) return;
    const t = clock.elapsedTime;
    flamesRef.current.children.forEach((child, i) => {
      const s = 0.88 + Math.sin(t * 14 + i * 1.9) * 0.16;
      child.scale.set(s, 1.1 + Math.cos(t * 17 + i) * 0.2, s);
    });
  });

  const candlePositions: [number, number, number][] = [
    [0, 1.38, 0],
    [-0.22, 1.38, 0.12],
    [0.22, 1.38, 0.12],
    [-0.16, 1.38, -0.18],
    [0.16, 1.38, -0.18],
  ];

  return (
    <group
      position={position}
      onClick={(e) => {
        if (onClick) {
          e.stopPropagation();
          onClick();
        }
      }}>
      {/* Gold cake pedestal table */}
      <mesh position={[0, 0.35, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.85, 0.45, 0.7, 20]} />
        <meshStandardMaterial color="#fff1f2" roughness={0.45} />
      </mesh>
      <mesh position={[0, 0.72, 0]} castShadow>
        <cylinderGeometry args={[0.92, 0.92, 0.08, 24]} />
        <meshStandardMaterial color="#fbbf24" metalness={0.7} roughness={0.22} />
      </mesh>
      {/* Tier 1: Baby pink */}
      <mesh position={[0, 0.94, 0]} castShadow>
        <cylinderGeometry args={[0.72, 0.74, 0.38, 20]} />
        <meshStandardMaterial color="#f9a8d4" roughness={0.45} />
      </mesh>
      {/* Tier 2: Cream & Lavender */}
      <mesh position={[0, 1.24, 0]} castShadow>
        <cylinderGeometry args={[0.5, 0.52, 0.3, 20]} />
        <meshStandardMaterial color="#fffbeb" roughness={0.4} />
      </mesh>
      <mesh position={[0, 1.38, 0]}>
        <torusGeometry args={[0.48, 0.045, 8, 24]} />
        <meshStandardMaterial color="#d8b4fe" roughness={0.35} />
      </mesh>
      {/* Candles */}
      {candlePositions.map((pos, idx) => (
        <mesh key={idx} position={[pos[0], pos[1] + 0.14, pos[2]]}>
          <cylinderGeometry args={[0.032, 0.032, 0.28, 8]} />
          <meshStandardMaterial
            color={idx % 2 === 0 ? '#f472b6' : '#c084fc'}
            roughness={0.35}
          />
        </mesh>
      ))}
      {/* Animated glowing candle flames */}
      {candlesLit && (
        <group ref={flamesRef}>
          {candlePositions.map((pos, idx) => (
            <mesh key={idx} position={[pos[0], pos[1] + 0.34, pos[2]]}>
              <sphereGeometry args={[0.06, 8, 8]} />
              <meshStandardMaterial
                color="#fef08a"
                emissive="#fbbf24"
                emissiveIntensity={2.2}
              />
            </mesh>
          ))}
        </group>
      )}
      {candlesLit && (
        <pointLight
          position={[0, 1.85, 0]}
          color="#ffd166"
          intensity={14}
          distance={9}
          decay={1.4}
          castShadow={false}
        />
      )}
    </group>
  );
}

// ============================================================================
// ZERO-ALLOCATION INSTANCED SPARKLE / HEART / CONFETTI / FIREWORK BURST POOL
// ============================================================================

export interface BurstParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  gravity: number;
  rotSpeed: number;
  color: THREE.Color;
}

export interface BurstEmitterHandle {
  spawn: (
    origin: [number, number, number],
    count: number,
    palette: string[],
    speed?: number,
    gravity?: number,
    size?: number,
  ) => void;
}

const POOL_SIZE = 240;
const _dummy = new THREE.Object3D();

export const SparkleBurstPool = React.forwardRef<
  BurstEmitterHandle,
  {paused?: boolean}
>(function SparkleBurstPool({paused = false}, ref) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const particlesRef = useRef<BurstParticle[]>(
    Array.from({length: POOL_SIZE}, () => ({
      active: false,
      x: 0,
      y: -50,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0,
      maxLife: 1,
      size: 0.1,
      gravity: 6,
      rotSpeed: 4,
      color: new THREE.Color('#f472b6'),
    })),
  );
  const cursorRef = useRef(0);

  React.useImperativeHandle(
    ref,
    () => ({
      spawn(origin, count, palette, speed = 5.5, gravity = 7.5, size = 0.16) {
        const list = particlesRef.current;
        for (let i = 0; i < count; i++) {
          const p = list[cursorRef.current % POOL_SIZE];
          cursorRef.current = (cursorRef.current + 1) % POOL_SIZE;
          const theta = Math.random() * Math.PI * 2;
          const phi = Math.random() * Math.PI * 0.72;
          const spd = speed * (0.45 + Math.random() * 0.75);
          p.active = true;
          p.x = origin[0] + (Math.random() - 0.5) * 0.3;
          p.y = origin[1] + (Math.random() - 0.5) * 0.3;
          p.z = origin[2] + (Math.random() - 0.5) * 0.3;
          p.vx = Math.sin(phi) * Math.cos(theta) * spd;
          p.vy = Math.cos(phi) * spd + 1.5;
          p.vz = Math.sin(phi) * Math.sin(theta) * spd;
          p.life = 0;
          p.maxLife = 0.75 + Math.random() * 0.9;
          p.size = size * (0.7 + Math.random() * 0.7);
          p.gravity = gravity;
          p.rotSpeed = (Math.random() - 0.5) * 9;
          p.color.set(palette[i % palette.length]);
        }
      },
    }),
    [],
  );

  useFrame((_, delta) => {
    const mesh = meshRef.current;
    if (!mesh || paused) return;
    const dt = Math.min(delta, 0.08);
    const list = particlesRef.current;
    let dirty = false;

    for (let i = 0; i < POOL_SIZE; i++) {
      const p = list[i];
      if (!p.active) {
        _dummy.position.set(0, -100, 0);
        _dummy.scale.set(0.001, 0.001, 0.001);
        _dummy.updateMatrix();
        mesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      dirty = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        _dummy.position.set(0, -100, 0);
        _dummy.scale.set(0.001, 0.001, 0.001);
        _dummy.updateMatrix();
        mesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const frac = 1 - p.life / p.maxLife;
      const s = p.size * Math.max(0.01, frac);
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.rotation.set(
        p.life * p.rotSpeed,
        p.life * p.rotSpeed * 0.7,
        p.life * 2,
      );
      _dummy.scale.set(s, s, s);
      _dummy.updateMatrix();
      mesh.setMatrixAt(i, _dummy.matrix);
      mesh.setColorAt(i, p.color);
    }
    if (dirty) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  });

  return (
    <instancedMesh
      ref={meshRef}
      args={[undefined, undefined, POOL_SIZE]}
      frustumCulled={false}>
      <octahedronGeometry args={[1, 0]} />
      <meshStandardMaterial
        color="#ffffff"
        emissive="#ffffff"
        emissiveIntensity={0.65}
        roughness={0.25}
      />
    </instancedMesh>
  );
});
