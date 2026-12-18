import {Canvas, useFrame, useThree} from '@react-three/fiber';
import {Bloom, EffectComposer} from '@react-three/postprocessing';
import {Physics} from '@react-three/rapier';
import type {MutableRefObject} from 'react';
import React, {
  Component,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import {
  Level1HouseScene,
  Level2MineScene,
  Level3RooftopScene,
} from './LevelScenes';
import {getConfig, type GiftId, QUEST_CONFIG} from './constants';
import {type InputSnapshot, useInput} from './input';
import {type TouchState} from './TouchControls';
import {type QuestHudData} from './types';
import {gameAudio, GameState, usePageVisibility} from './helper';

declare interface PlaygroundWindow extends Window {
  __PLAYGROUND_RENDER_ON_CAPTURE__?: boolean;
  __PLAYGROUND_WRAP_WEBGL_RENDERER__?: unknown;
}

/** Static camera config at module scope (never pass inline objects to <Canvas>). */
const INITIAL_CAMERA_CONFIG = {
  fov: getConfig('fov'),
  near: 0.1,
  far: 200,
  position: [
    getConfig('cameraX'),
    getConfig('cameraY'),
    getConfig('cameraZ'),
  ] as [number, number, number],
};

const LEVEL_THEMES: Record<
  number,
  {
    bg: string;
    fogNear: number;
    fogFar: number;
    sunColor: string;
    sunMult: number;
    ambientMult: number;
    hemiSky: string;
    hemiGround: string;
    hemiMult: number;
  }
> = {
  1: {
    bg: '#b592a7',
    fogNear: 18,
    fogFar: 46,
    sunColor: '#ffe3c4',
    sunMult: 0.82,
    ambientMult: 0.56,
    hemiSky: '#d9b4cb',
    hemiGround: '#593d54',
    hemiMult: 0.65,
  },
  2: {
    bg: '#231330',
    fogNear: 16,
    fogFar: 44,
    sunColor: '#f7d594',
    sunMult: 0.72,
    ambientMult: 0.48,
    hemiSky: '#c9a0d9',
    hemiGround: '#4a2e4d',
    hemiMult: 0.6,
  },
  3: {
    bg: '#130b24',
    fogNear: 20,
    fogFar: 56,
    sunColor: '#cfb8f0',
    sunMult: 0.65,
    ambientMult: 0.44,
    hemiSky: '#9f75c9',
    hemiGround: '#3d254d',
    hemiMult: 0.58,
  },
};

export interface BoutiqueActionApi {
  buyGift: (giftId: GiftId) => void;
  buyUpgrade: (upgradeId: 'pickaxe' | 'autominer' | 'multiplier') => void;
}

export interface GameProps {
  gameState: GameState;
  setGameState: React.Dispatch<React.SetStateAction<GameState>>;
  exitChat: (payload: Record<string, unknown>) => Promise<void>;
  gameStateRef: MutableRefObject<GameState>;
  externalInputRef?: MutableRefObject<InputSnapshot>;
  touchRef: MutableRefObject<TouchState>;
  assistOnRef: MutableRefObject<boolean>;
  isGameMenuOpen: boolean;
  isHowToPlayOpen: boolean;
  isBoutiqueOpen: boolean;
  onToggleGameMenu: () => void;
  onOpenBoutique: () => void;
  onHudUpdate: (data: QuestHudData) => void;
  boutiqueApiRef: MutableRefObject<BoutiqueActionApi | null>;
}

/** Syncs scene background color & fog to the active birthday chapter. */
function ChapterAtmosphere({level}: {level: number}) {
  const {scene} = useThree();
  const theme = LEVEL_THEMES[level] ?? LEVEL_THEMES[1];

  useEffect(() => {
    const col = new THREE.Color(theme.bg);
    scene.background = col;
    scene.fog = new THREE.Fog(col, theme.fogNear, theme.fogFar);
  }, [scene, theme]);

  return (
    <>
      <ambientLight
        color={getConfig('ambientColor')}
        intensity={getConfig('ambientIntensity') * theme.ambientMult}
      />
      <directionalLight
        position={[11, 15, 9]}
        color={theme.sunColor}
        intensity={getConfig('sunIntensity') * theme.sunMult}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-near={0.5}
        shadow-camera-far={65}
        shadow-camera-left={-18}
        shadow-camera-right={18}
        shadow-camera-top={18}
        shadow-camera-bottom={-18}
        shadow-bias={-0.0005}
        shadow-normalBias={0.02}
      />
      <hemisphereLight
        color={getConfig('hemiSkyColor') || theme.hemiSky}
        groundColor={getConfig('hemiGroundColor') || theme.hemiGround}
        intensity={getConfig('hemiIntensity') * theme.hemiMult}
      />
    </>
  );
}

/** Handles Escape/Cancel shortcut to toggle Game Menu without changing PLAYING status. */
function EscapeHandler({
  inputRef,
  gameStateRef,
  onToggleGameMenu,
  exitChat,
  setGameState,
}: {
  inputRef: MutableRefObject<InputSnapshot>;
  gameStateRef: MutableRefObject<GameState>;
  onToggleGameMenu: () => void;
  exitChat: (payload: Record<string, unknown>) => Promise<void>;
  setGameState: React.Dispatch<React.SetStateAction<GameState>>;
}) {
  const lastCancelRef = useRef(false);

  useFrame(() => {
    const pressed = Boolean(inputRef.current?.actions.cancel);
    if (pressed && !lastCancelRef.current) {
      const status = gameStateRef.current.status;
      if (status === 'START') {
        exitChat({}).catch(() => {});
      } else if (status === 'PLAYING') {
        onToggleGameMenu();
      } else if (
        status === 'VICTORY' ||
        status === 'GAME_OVER' ||
        status === 'LEVEL_COMPLETE'
      ) {
        setGameState((prev) => ({...prev, status: 'START'}));
      }
    }
    lastCancelRef.current = pressed;
  });

  return null;
}

function canCreateWebGLContext(): boolean {
  if (typeof document === 'undefined') return true;
  try {
    const probeCanvas = document.createElement('canvas');
    probeCanvas.width = 1;
    probeCanvas.height = 1;
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    probeCanvas.width = 0;
    probeCanvas.height = 0;
    return true;
  } catch {
    return false;
  }
}

function WebGlUnavailableFallback() {
  return (
    <div
      role="alert"
      className="w-full h-full flex items-center justify-center bg-[#2b1433] text-pink-100 p-6 text-center text-sm">
      3D graphics unavailable on this device or browser tab.
    </div>
  );
}

const WEBGL_CONTEXT_ERROR_RE = /webgl2? context/i;

interface CanvasErrorBoundaryProps {
  readonly children: React.ReactNode;
}
interface CanvasErrorBoundaryState {
  readonly error: Error | null;
}

class CanvasErrorBoundary extends Component {
  declare readonly props: CanvasErrorBoundaryProps;
  state: CanvasErrorBoundaryState = {error: null};

  static getDerivedStateFromError(error: Error): CanvasErrorBoundaryState {
    return {error};
  }

  componentDidCatch(error: Error): void {
    if (WEBGL_CONTEXT_ERROR_RE.test(error?.message ?? '')) {
      console.error(error);
    }
  }

  render(): React.ReactNode {
    const {error} = this.state;
    if (error) {
      if (!WEBGL_CONTEXT_ERROR_RE.test(error.message ?? '')) {
        throw error;
      }
      return <WebGlUnavailableFallback />;
    }
    return this.props.children;
  }
}

function CanvasSleepInvalidator({
  paused,
  visible,
}: {
  readonly paused: boolean;
  readonly visible: boolean;
}): null {
  const invalidate = useThree((state) => state.invalidate);
  const gl = useThree((state) => state.gl);
  const clock = useThree((state) => state.clock);
  const frameloop = useThree((state) => state.frameloop);
  const maxElapsedRef = useRef(0);
  const prevFrameloopRef = useRef(frameloop);

  useFrame((state, delta) => {
    const frameClock = state?.clock;
    if (typeof frameClock?.elapsedTime !== 'number') return;
    if (frameClock.elapsedTime < maxElapsedRef.current) {
      const safeDelta = Number.isFinite(delta)
        ? Math.min(Math.max(delta, 0), 0.1)
        : 0;
      frameClock.elapsedTime = maxElapsedRef.current + safeDelta;
    }
    maxElapsedRef.current = frameClock.elapsedTime;
  }, -100);

  useEffect(() => {
    if (
      typeof clock?.elapsedTime === 'number' &&
      clock.elapsedTime < maxElapsedRef.current
    ) {
      clock.elapsedTime = maxElapsedRef.current;
    }
    const prevFrameloop = prevFrameloopRef.current;
    prevFrameloopRef.current = frameloop;
    if (!visible || frameloop === 'never' || typeof invalidate !== 'function') {
      return;
    }
    if (paused || prevFrameloop !== 'always') {
      invalidate();
    }
    if (!paused) return;
    const canvas = gl?.domElement;
    if (
      typeof canvas?.addEventListener !== 'function' ||
      typeof canvas.removeEventListener !== 'function'
    ) {
      return;
    }
    const handleContextRestored = () => invalidate();
    canvas.addEventListener('webglcontextrestored', handleContextRestored);
    return () => {
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);
    };
  }, [clock, frameloop, gl, invalidate, paused, visible]);
  return null;
}

export function Game({
  gameState,
  setGameState,
  exitChat,
  gameStateRef,
  externalInputRef,
  touchRef,
  assistOnRef,
  isGameMenuOpen,
  isHowToPlayOpen,
  isBoutiqueOpen,
  onToggleGameMenu,
  onOpenBoutique,
  onHudUpdate,
  boutiqueApiRef,
}: GameProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  // Keep useInput bound every frame on every device!
  const inputRef = useInput(containerRef, {enabled: true, externalInputRef});
  const [webGlAvailable, setWebGlAvailable] = useState(canCreateWebGLContext);
  const isPageVisible = usePageVisibility();

  const pgWindow =
    typeof window !== 'undefined' ? (window as PlaygroundWindow) : undefined;
  const isHeadlessRenderThrottled =
    pgWindow?.__PLAYGROUND_RENDER_ON_CAPTURE__ === true ||
    typeof pgWindow?.__PLAYGROUND_WRAP_WEBGL_RENDERER__ === 'function';

  // --- Chapter Gameplay State ---
  const [deliveredGifts, setDeliveredGifts] = useState<GiftId[]>([]);
  const [carryingGift, setCarryingGift] = useState<GiftId | null>(null);
  const [houseSecretsFound, setHouseSecretsFound] = useState<string[]>([]);
  const [nearbyPrompt, setNearbyPrompt] = useState<string | null>(null);

  const [gold, setGold] = useState<number>(0);
  const [mineCombo, setMineCombo] = useState<number>(1);
  const [purchasedGifts, setPurchasedGifts] = useState<GiftId[]>([]);
  const [giftsToPlace, setGiftsToPlace] = useState<GiftId[]>([]);
  const [hiddenUnderBedGifts, setHiddenUnderBedGifts] = useState<GiftId[]>([]);
  const [upgrades, setUpgrades] = useState({
    pickaxe: 0,
    autominer: 0,
    multiplier: 0,
  });
  const [mineSecretsFound, setMineSecretsFound] = useState<string[]>([]);

  const loveGoal = getConfig('rooftopLoveGoal');
  const [loveProgress, setLoveProgress] = useState<number>(0);
  const [rooftopPhase, setRooftopPhase] = useState<
    'CATCHING' | 'FIREWORKS_CANDLES' | 'DONE'
  >('CATCHING');
  const [rooftopSecretsFound, setRooftopSecretsFound] = useState<number>(0);
  const [candlesLit, setCandlesLit] = useState<boolean>(true);

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [toastTone, setToastTone] = useState<
    'pink' | 'gold' | 'lavender' | 'cloud'
  >('pink');
  const [siyanaSpeech, setSiyanaSpeech] = useState<string | null>(
    'Happy Birthday quest time! Bring me my favorites! 👑',
  );

  // Timers cleaned up cleanly on unmount
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const speechTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const comboTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const completeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback(
    (msg: string, tone: 'pink' | 'gold' | 'lavender' | 'cloud' = 'pink') => {
      setToastMessage(msg);
      setToastTone(tone);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      toastTimerRef.current = setTimeout(() => {
        setToastMessage(null);
      }, 3600);
    },
    [],
  );

  const showSiyanaSpeech = useCallback((line: string) => {
    setSiyanaSpeech(line);
    if (speechTimerRef.current) clearTimeout(speechTimerRef.current);
    speechTimerRef.current = setTimeout(() => {
      setSiyanaSpeech(null);
    }, 4400);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      if (speechTimerRef.current) clearTimeout(speechTimerRef.current);
      if (comboTimerRef.current) clearTimeout(comboTimerRef.current);
      if (completeTimerRef.current) clearTimeout(completeTimerRef.current);
    };
  }, []);

  // Push HUD snapshot to App.tsx whenever discrete state changes
  const hudSnapshot = useMemo<QuestHudData>(
    () => ({
      deliveredGifts,
      carryingGift,
      houseSecretsFound,
      nearbyPrompt,
      gold,
      mineCombo,
      purchasedGifts,
      giftsToPlace,
      hiddenUnderBedGifts,
      upgrades,
      mineSecretsFound,
      loveProgress,
      loveGoal,
      rooftopPhase,
      rooftopSecretsFound,
      candlesLit,
      toastMessage,
      toastTone,
      siyanaSpeech,
    }),
    [
      deliveredGifts,
      carryingGift,
      houseSecretsFound,
      nearbyPrompt,
      gold,
      mineCombo,
      purchasedGifts,
      giftsToPlace,
      hiddenUnderBedGifts,
      upgrades,
      mineSecretsFound,
      loveProgress,
      loveGoal,
      rooftopPhase,
      rooftopSecretsFound,
      candlesLit,
      toastMessage,
      toastTone,
      siyanaSpeech,
    ],
  );

  useEffect(() => {
    onHudUpdate(hudSnapshot);
  }, [hudSnapshot, onHudUpdate]);

  // --- Level 1 Handlers ---
  const handlePickupGift = useCallback(
    (giftId: GiftId) => {
      const def = QUEST_CONFIG.gifts.find((g) => g.id === giftId);
      if (!def) return;
      gameAudio.playCoinPickup();
      setCarryingGift(giftId);
      showToast(def.findMessage, 'gold');
    },
    [showToast],
  );

  const handleDeliverGift = useCallback(
    (giftId: GiftId) => {
      const def = QUEST_CONFIG.gifts.find((g) => g.id === giftId);
      if (!def) return;
      gameAudio.playPowerupChime();
      setCarryingGift(null);
      setDeliveredGifts((prev) => {
        if (prev.includes(giftId)) return prev;
        const next = [...prev, giftId];
        if (next.length >= QUEST_CONFIG.gifts.length) {
          gameAudio.playLevelUpStinger();
          showToast('All 8 gifts delivered! Confetti party in the throne room! 🎉', 'gold');
          if (completeTimerRef.current) clearTimeout(completeTimerRef.current);
          completeTimerRef.current = setTimeout(() => {
            setGameState((gs) =>
              gs.status === 'PLAYING' && gs.level === 1
                ? {...gs, status: 'LEVEL_COMPLETE'}
                : gs,
            );
          }, 2100);
        }
        return next;
      });
      showSiyanaSpeech(def.throneReaction);
      setGameState((prev) => ({...prev, score: prev.score + 100}));
    },
    [setGameState, showSiyanaSpeech, showToast],
  );

  const handleFindHouseSecret = useCallback(
    (secretId: string, message: string) => {
      gameAudio.playConfirmSelect();
      setHouseSecretsFound((prev) =>
        prev.includes(secretId) ? prev : [...prev, secretId],
      );
      showToast(message, 'lavender');
      setGameState((prev) => ({...prev, score: prev.score + 50}));
    },
    [setGameState, showToast],
  );

  // --- Level 2 Handlers ---
  const upgradesRef = useRef(upgrades);
  upgradesRef.current = upgrades;
  const mineComboRef = useRef(mineCombo);
  mineComboRef.current = mineCombo;
  const goldRef = useRef(gold);
  goldRef.current = gold;
  const purchasedGiftsRef = useRef(purchasedGifts);
  purchasedGiftsRef.current = purchasedGifts;
  const giftsToPlaceRef = useRef(giftsToPlace);
  giftsToPlaceRef.current = giftsToPlace;
  const hiddenUnderBedRef = useRef(hiddenUnderBedGifts);
  hiddenUnderBedRef.current = hiddenUnderBedGifts;

  const handlePlaceGiftsUnderBed = useCallback(() => {
    const carried = giftsToPlaceRef.current;
    if (carried.length === 0) return;
    gameAudio.playPowerupChime();
    const alreadyHidden = hiddenUnderBedRef.current;
    const newlyHidden = carried.filter((id) => !alreadyHidden.includes(id));
    const nextHidden = [...alreadyHidden, ...newlyHidden];
    setHiddenUnderBedGifts(nextHidden);
    setGiftsToPlace([]);

    const lastDef = QUEST_CONFIG.gifts.find(
      (g) => g.id === carried[carried.length - 1],
    );
    const hasGrandHidden = nextHidden.includes('aero_styler');
    setGameState((prev) => ({
      ...prev,
      score: prev.score + carried.length * 80,
    }));

    if (hasGrandHidden) {
      gameAudio.playLevelUpStinger();
      showToast(
        'Shhh! Tucked the Rose-Gold Aero Styler under Siyana’s bed! Surprise ready! 👑✨',
        'gold',
      );
      if (completeTimerRef.current) clearTimeout(completeTimerRef.current);
      completeTimerRef.current = setTimeout(() => {
        setGameState((gs) =>
          gs.status === 'PLAYING' && gs.level === 2
            ? {...gs, status: 'LEVEL_COMPLETE'}
            : gs,
        );
      }, 2200);
    } else if (carried.length === 1 && lastDef) {
      showToast(
        `Shhh! Secretly tucked ${lastDef.shortName} ${lastDef.emoji} under Siyana's bed!`,
        'pink',
      );
    } else {
      showToast(
        `Shhh! Secretly tucked ${carried.length} gifts under Siyana's bed! 🎁🤫`,
        'pink',
      );
    }
  }, [setGameState, showToast]);

  const handleMineHit = useCallback(() => {
    gameAudio.playCrispClick();
    const u = upgradesRef.current;
    const nextCombo = Math.min(5, mineComboRef.current + 1);
    setMineCombo(nextCombo);

    if (comboTimerRef.current) clearTimeout(comboTimerRef.current);
    comboTimerRef.current = setTimeout(() => {
      setMineCombo(1);
    }, getConfig('mineComboDecaySec') * 1000);

    const base = getConfig('mineBaseGold') + u.pickaxe * 3;
    const comboMult = 1 + (nextCombo - 1) * 0.25;
    const polishMult = 1 + u.multiplier * 0.5;
    const earned = Math.round(base * comboMult * polishMult);

    setGold((g) => g + earned);
    setGameState((prev) => ({...prev, score: prev.score + Math.max(2, Math.round(earned / 2))}));
  }, [setGameState]);

  const handleAutoMineTick = useCallback(
    (amount: number) => {
      setGold((g) => g + amount);
      setGameState((prev) => ({...prev, score: prev.score + Math.max(1, Math.round(amount / 3))}));
    },
    [setGameState],
  );

  const handleFindMineSecret = useCallback(
    (secretId: string, message: string) => {
      gameAudio.playConfirmSelect();
      setMineSecretsFound((prev) =>
        prev.includes(secretId) ? prev : [...prev, secretId],
      );
      showToast(message, 'lavender');
      setGameState((prev) => ({...prev, score: prev.score + 60}));
    },
    [setGameState, showToast],
  );

  // Expose Boutique actions to App.tsx drawer
  useEffect(() => {
    boutiqueApiRef.current = {
      buyGift(giftId: GiftId) {
        const def = QUEST_CONFIG.gifts.find((g) => g.id === giftId);
        if (!def) return;
        if (purchasedGiftsRef.current.includes(giftId)) return;
        if (goldRef.current < def.shopPrice) {
          gameAudio.playErrorBuzz();
          showToast(`Need ${def.shopPrice - goldRef.current} more gold! Keep tapping! ⛏️`, 'cloud');
          return;
        }
        gameAudio.playConfirmSelect();
        setGold((g) => g - def.shopPrice);
        setPurchasedGifts((prev) => [...prev, giftId]);
        setGiftsToPlace((prev) => (prev.includes(giftId) ? prev : [...prev, giftId]));
        showToast(
          `Bought ${def.shortName} ${def.emoji}! Sneak to Siyana's bedroom & hide it under her bed 🤫`,
          'gold',
        );
        setGameState((prev) => ({...prev, score: prev.score + 80}));
      },
      buyUpgrade(upgradeId) {
        const def = QUEST_CONFIG.upgrades.find((u) => u.id === upgradeId);
        if (!def) return;
        const currentLvl = upgradesRef.current[upgradeId];
        if (currentLvl >= def.maxLevel) return;
        const cost = Math.round(def.baseCost * Math.pow(def.costScale, currentLvl));
        if (goldRef.current < cost) {
          gameAudio.playErrorBuzz();
          showToast(`Need ${cost - goldRef.current} more gold for ${def.name}! ⛏️`, 'cloud');
          return;
        }
        gameAudio.playPowerupChime();
        setGold((g) => g - cost);
        setUpgrades((prev) => ({...prev, [upgradeId]: prev[upgradeId] + 1}));
        showSiyanaSpeech(def.reaction);
        showToast(`${def.name} upgraded to Lv.${currentLvl + 1}! ✨`, 'pink');
        setGameState((prev) => ({...prev, score: prev.score + 40}));
      },
    };
    return () => {
      boutiqueApiRef.current = null;
    };
  }, [boutiqueApiRef, setGameState, showSiyanaSpeech, showToast]);

  // --- Level 3 Handlers ---
  const rooftopPhaseRef = useRef(rooftopPhase);
  rooftopPhaseRef.current = rooftopPhase;

  const handleCatchGood = useCallback(
    (label: string, amount: number, bonusScore: number) => {
      if (rooftopPhaseRef.current !== 'CATCHING') return;
      gameAudio.playCoinPickup();
      setGameState((prev) => ({...prev, score: prev.score + bonusScore}));
      setLoveProgress((prev) => {
        const next = Math.min(loveGoal, prev + amount);
        if (next >= loveGoal && rooftopPhaseRef.current === 'CATCHING') {
          gameAudio.playPowerupChime();
          setRooftopPhase('FIREWORKS_CANDLES');
          showToast('Love Meter FULL! Fireworks for Siyanchee! Tap the cake to blow the candles! 🎂✨', 'gold');
        } else {
          showToast(`Caught ${label}! +${amount}% Love`, 'pink');
        }
        return next;
      });
    },
    [loveGoal, setGameState, showToast],
  );

  const handleHitCloud = useCallback(
    (penalty: number) => {
      if (rooftopPhaseRef.current !== 'CATCHING') return;
      gameAudio.playErrorBuzz();
      setLoveProgress((prev) => Math.max(0, prev - penalty));
      showToast('Oops, fluffy storm cloud! Keep catching hearts! ☁️', 'cloud');
    },
    [showToast],
  );

  const handleCatchShootingStar = useCallback(() => {
    gameAudio.playConfirmSelect();
    setRooftopSecretsFound((prev) => {
      const idx = Math.min(QUEST_CONFIG.rooftopSecrets.length - 1, prev);
      showToast(QUEST_CONFIG.rooftopSecrets[idx], 'lavender');
      return Math.min(QUEST_CONFIG.rooftopSecrets.length, prev + 1);
    });
    setGameState((prev) => ({...prev, score: prev.score + 75}));
  }, [setGameState, showToast]);

  const handleBlowCandles = useCallback(() => {
    setCandlesLit(false);
    setRooftopPhase('DONE');
    gameAudio.playVictoryFanfare();
    showToast('Make a birthday wish, Siyanchee!! 🎂👑💖', 'gold');
    setGameState((prev) => ({...prev, score: prev.score + 300}));
    if (completeTimerRef.current) clearTimeout(completeTimerRef.current);
    completeTimerRef.current = setTimeout(() => {
      // Final level ends directly in VICTORY (never LEVEL_COMPLETE, never level 4)
      setGameState((gs) =>
        gs.status === 'PLAYING' ? {...gs, status: 'VICTORY'} : gs,
      );
    }, 1500);
  }, [setGameState, showToast]);

  const isPaused =
    gameState.status !== 'PLAYING' ||
    isGameMenuOpen ||
    isHowToPlayOpen ||
    isBoutiqueOpen;
  const showWorldLabels = !isPaused;

  const createGlRenderer = useCallback(
    (defaultProps: Record<string, unknown>) => {
      try {
        const context =
          !defaultProps.context &&
          defaultProps.canvas instanceof HTMLCanvasElement
            ? (defaultProps.canvas.getContext('webgl2', {
                alpha: false,
                antialias: false,
                powerPreference: 'high-performance',
                preserveDrawingBuffer: false,
              }) ?? undefined)
            : undefined;
        const renderer = new THREE.WebGLRenderer({
          ...defaultProps,
          ...(context ? {context} : {}),
          alpha: false,
          antialias: false,
          powerPreference: 'high-performance',
          preserveDrawingBuffer: false,
        });
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 0.62;
        return renderer;
      } catch (err) {
        console.error(err);
        setWebGlAvailable(false);
        return new Promise<never>(() => {});
      }
    },
    [],
  );

  return (
    <div ref={containerRef} className="w-full h-full canvas-wrapper">
      {webGlAvailable ? (
        <CanvasErrorBoundary>
          <Canvas
            frameloop={
              !isPageVisible
                ? 'never'
                : isPaused && !isHeadlessRenderThrottled
                  ? 'demand'
                  : 'always'
            }
            shadows
            dpr={[1, 1.25]}
            camera={INITIAL_CAMERA_CONFIG}
            gl={createGlRenderer}>
            <CanvasSleepInvalidator paused={isPaused} visible={isPageVisible} />
            <Suspense fallback={null}>
              <ChapterAtmosphere level={gameState.level} />

              <EscapeHandler
                inputRef={inputRef}
                gameStateRef={gameStateRef}
                onToggleGameMenu={onToggleGameMenu}
                exitChat={exitChat}
                setGameState={setGameState}
              />

              <Physics
                gravity={[0, getConfig('gravity'), 0]}
                paused={isPaused}
                timeStep={1 / 60}
                interpolate={false}>
                {gameState.level === 1 && (
                  <Level1HouseScene
                    enabled={!isPaused}
                    showWorldLabels={showWorldLabels}
                    assistOnRef={assistOnRef}
                    inputRef={inputRef}
                    touchRef={touchRef}
                    deliveredGifts={deliveredGifts}
                    carryingGift={carryingGift}
                    houseSecretsFound={houseSecretsFound}
                    siyanaSpeech={siyanaSpeech}
                    onPickupGift={handlePickupGift}
                    onDeliverGift={handleDeliverGift}
                    onFindSecret={handleFindHouseSecret}
                    onNearbyPromptChange={setNearbyPrompt}
                  />
                )}
                {gameState.level === 2 && (
                  <Level2MineScene
                    enabled={!isPaused}
                    showWorldLabels={showWorldLabels}
                    assistOnRef={assistOnRef}
                    inputRef={inputRef}
                    touchRef={touchRef}
                    mineCombo={mineCombo}
                    giftsToPlace={giftsToPlace}
                    hiddenUnderBedGifts={hiddenUnderBedGifts}
                    upgrades={upgrades}
                    mineSecretsFound={mineSecretsFound}
                    onMineHit={handleMineHit}
                    onAutoMineTick={handleAutoMineTick}
                    onFindMineSecret={handleFindMineSecret}
                    onOpenBoutique={onOpenBoutique}
                    onPlaceGiftsUnderBed={handlePlaceGiftsUnderBed}
                    onNearbyPromptChange={setNearbyPrompt}
                  />
                )}
                {gameState.level >= 3 && (
                  <Level3RooftopScene
                    enabled={!isPaused}
                    showWorldLabels={showWorldLabels}
                    assistOnRef={assistOnRef}
                    inputRef={inputRef}
                    touchRef={touchRef}
                    rooftopPhase={rooftopPhase}
                    candlesLit={candlesLit}
                    rooftopSecretsFound={rooftopSecretsFound}
                    onCatchGood={handleCatchGood}
                    onHitCloud={handleHitCloud}
                    onCatchShootingStar={handleCatchShootingStar}
                    onBlowCandles={handleBlowCandles}
                  />
                )}
              </Physics>

              <EffectComposer multisampling={4}>
                <Bloom
                  luminanceThreshold={1.55}
                  luminanceSmoothing={0.85}
                  intensity={0.18}
                  mipmapBlur
                />
              </EffectComposer>
            </Suspense>
          </Canvas>
        </CanvasErrorBoundary>
      ) : (
        <WebGlUnavailableFallback />
      )}
    </div>
  );
}
