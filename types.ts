// tslint:disable
/* eslint-disable */
import type {GiftId} from './constants';

/** 3D Vector. */
export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** 3D Position as a tuple. */
export type Position3D = [number, number, number];

/** Represents an object in the 3D scene. */
export interface Entity3D {
  id: string | number;
  type?: string;
  position: Vec3 | Position3D;
  rotation?: Vec3 | Position3D;
  scale?: Vec3 | Position3D;
  velocity?: Vec3;
  active?: boolean;
  [key: string]: any;
}

/** Represents a particle in a particle system. */
export interface Particle {
  id: string | number;
  position: Vec3 | Position3D;
  velocity?: Vec3 | Position3D;
  life: number;
  maxLife: number;
  color?: string;
  size?: number;
  [key: string]: any;
}

/** Chapter 2 boutique upgrade levels. */
export interface BoutiqueUpgrades {
  pickaxe: number;
  autominer: number;
  multiplier: number;
}

/** Rooftop phase progression. */
export type RooftopPhase = 'CATCHING' | 'FIREWORKS_CANDLES' | 'DONE';

/** Shared UI state synced from Game.tsx to App.tsx HUD & boutique drawer. */
export interface QuestHudData {
  // Level 1
  deliveredGifts: GiftId[];
  carryingGift: GiftId | null;
  houseSecretsFound: string[];
  nearbyPrompt: string | null;

  // Level 2
  gold: number;
  mineCombo: number;
  purchasedGifts: GiftId[];
  giftsToPlace: GiftId[];
  hiddenUnderBedGifts: GiftId[];
  upgrades: BoutiqueUpgrades;
  mineSecretsFound: string[];

  // Level 3
  loveProgress: number;
  loveGoal: number;
  rooftopPhase: RooftopPhase;
  rooftopSecretsFound: number;
  candlesLit: boolean;

  // Shared toast / Siyanchee speech
  toastMessage: string | null;
  toastTone: 'pink' | 'gold' | 'lavender' | 'cloud';
  siyanaSpeech: string | null;
}
