import {MusicTrack} from './helper';

// ============================================================================
// EDITABLE BIRTHDAY QUEST CONTENT BLOCK
// Customize names, personal message, gifts, prices, one-liners, and secrets here!
// ============================================================================

export type GiftId =
  | 'pink_fizz'
  | 'citrus_soda'
  | 'gyro'
  | 'yogurt_salad'
  | 'caesar_salad'
  | 'makeup_kit'
  | 'midnight_vinyl'
  | 'aero_styler';

export interface GiftDefinition {
  id: GiftId;
  name: string;
  shortName: string;
  emoji: string;
  color: string;
  roomLabel: string;
  spotLabel: string;
  housePosition: [number, number, number];
  findMessage: string;
  throneReaction: string;
  shopPrice: number;
  shopReaction: string;
}

export interface SecretSpotDefinition {
  id: string;
  label: string;
  position: [number, number, number];
  message: string;
}

export interface BoutiqueUpgradeDefinition {
  id: 'pickaxe' | 'autominer' | 'multiplier';
  name: string;
  description: string;
  baseCost: number;
  costScale: number;
  maxLevel: number;
  reaction: string;
}

export const QUEST_CONFIG = {
  // --- Names & Titles ---
  recipientName: 'Siyana',
  nickname: 'Siyanchee',
  titleHeading: 'Happy Birthday, Siyanchee 👑',
  subtitle: 'A cozy pastel adventure made just for you across three magical chapters.',

  // --- Editable Heartfelt Finale Letter ---
  PERSONAL_MESSAGE:
    'Happy Birthday, Siyanchee! Every single room, sparkle, favorite treat, and shooting star in this little world is here because you make every ordinary day feel warm, funny, and golden. Thank you for being your radiant, thoughtful, unforgettable self. Wishing you endless laughter, cozy nights, and every dream come true this year!',
  PERSONAL_SIGN_OFF: 'With all my heart, always 👑💖',

  // --- Chapter Names ---
  chapters: [
    {
      level: 1,
      name: 'The Hidden Gifts House',
      shortName: 'Cozy House',
      hint: 'Search every room for all 8 hidden gifts and bring them to Siyanchee on her throne!',
    },
    {
      level: 2,
      name: 'The Golden Mine',
      shortName: 'Golden Mine',
      hint: 'Tap the glittering gold vein to mine gold and buy every gift up to the Rose-Gold Aero Styler!',
    },
    {
      level: 3,
      name: 'Under the Stars: Birthday Rooftop',
      shortName: 'Starry Rooftop',
      hint: 'Catch falling treats & hearts to fill the Love Meter, dodge gentle storm clouds, and catch shooting stars!',
    },
  ] as const,

  // --- Her 8 Favorite Gifts (Used Across All 3 Chapters) ---
  gifts: [
    {
      id: 'pink_fizz',
      name: 'Pink Fizz Can',
      shortName: 'Pink Fizz',
      emoji: '🩷',
      color: '#f472b6',
      roomLabel: 'Kitchen',
      spotLabel: 'Chilled Fridge',
      housePosition: [-8.32, 1.18, -6.38],
      findMessage: 'You found her chilled Pink Fizz Can inside the fridge! 🩷',
      throneReaction: 'Ice-cold pink fizz?! Instant birthday energy boost! 🩷✨',
      shopPrice: 15,
      shopReaction: 'Ooh, starting strong with the pink fizz! Cheers! 🩷',
    },
    {
      id: 'citrus_soda',
      name: 'Citrus Sparkle Soda',
      shortName: 'Citrus Soda',
      emoji: '🍊',
      color: '#fb923c',
      roomLabel: 'Kitchen',
      spotLabel: 'Pantry Counter',
      housePosition: [-4.72, 1.1, -7.28],
      findMessage: 'You found her Citrus Sparkle Soda tucked behind the counter jars! 🍊',
      throneReaction: 'Bubbly citrus sparkle! You always remember my favorite sip 🍊💛',
      shopPrice: 35,
      shopReaction: 'Fizzy orange goodness! Save me the cold glass! 🍊✨',
    },
    {
      id: 'gyro',
      name: 'Warm Gyro Wrap',
      shortName: 'Gyro Wrap',
      emoji: '🥙',
      color: '#eab308',
      roomLabel: 'Living Room',
      spotLabel: 'Sunlit Plant Pot',
      housePosition: [0.35, 0.04, 7.22],
      findMessage: 'You found a Warm Gyro Wrap hidden behind the cozy plant! 🥙',
      throneReaction: 'Gyro?! Okay, you officially know me 🥙👑',
      shopPrice: 65,
      shopReaction: 'Fresh warm gyro straight to the royal boutique! Yes please! 🥙',
    },
    {
      id: 'yogurt_salad',
      name: 'Creamy Yogurt Salad',
      shortName: 'Yogurt Salad',
      emoji: '🥣',
      color: '#fef3c7',
      roomLabel: 'Kitchen',
      spotLabel: 'Breakfast Table',
      housePosition: [-7.95, 0.9, -1.48],
      findMessage: 'You found her Creamy Yogurt Salad on the breakfast table! 🥣',
      throneReaction: 'Creamy yogurt salad! Comfort food perfection 🥣💫',
      shopPrice: 100,
      shopReaction: 'Look how creamy and fresh that yogurt salad is! 🥣💛',
    },
    {
      id: 'caesar_salad',
      name: 'Crisp Caesar Salad',
      shortName: 'Caesar Salad',
      emoji: '🥗',
      color: '#86efac',
      roomLabel: 'Bathroom',
      spotLabel: 'Spa Shelf',
      housePosition: [-9.25, 1.18, 3.65],
      findMessage: 'You found a Crisp Caesar Salad tucked on the spa shelf! 🥗',
      throneReaction: 'Extra crunchy croutons on the Caesar salad! You spoil me 🥗✨',
      shopPrice: 145,
      shopReaction: 'Golden croutons and crisp greens — chef’s kiss! 🥗👑',
    },
    {
      id: 'makeup_kit',
      name: 'Velvet Glow Makeup Kit',
      shortName: 'Makeup Kit',
      emoji: '💄',
      color: '#f9a8d4',
      roomLabel: 'Bathroom',
      spotLabel: 'Rose-Gold Vanity',
      housePosition: [-4.65, 1.1, 6.85],
      findMessage: 'You found her Velvet Glow Makeup Kit on the vanity! 💄',
      throneReaction: 'Soft shimmer, rose blush, and gloss! Birthday glam unlocked 💄🌸',
      shopPrice: 210,
      shopReaction: 'A brand-new Velvet Glow palette! Ready to sparkle! 💄💖',
    },
    {
      id: 'midnight_vinyl',
      name: 'Dreamy Midnight Vinyl',
      shortName: 'Midnight Vinyl',
      emoji: '💿',
      color: '#c084fc',
      roomLabel: 'Bedroom',
      spotLabel: 'Fluffy Bed Pillows',
      housePosition: [7.4, 1.0, -6.48],
      findMessage: 'You found her Dreamy Midnight Vinyl tucked behind the bed pillows! 💿',
      throneReaction: 'Put that dreamy midnight vinyl on right now! Pure magic 💿💜',
      shopPrice: 310,
      shopReaction: 'My dreamy midnight vinyl record! Tonight’s soundtrack is set 💿🌙',
    },
    {
      id: 'aero_styler',
      name: 'Rose-Gold Aero Styler',
      shortName: 'Aero Styler',
      emoji: '✨',
      color: '#fb7185',
      roomLabel: 'Closet',
      spotLabel: 'Boutique Wardrobe',
      housePosition: [7.85, 1.16, 6.52],
      findMessage: 'You found the Rose-Gold Aero Styler tucked inside the wardrobe! ✨',
      throneReaction: 'THE ROSE-GOLD AERO STYLER?! Best birthday gift ever!! ✨👑💖',
      shopPrice: 480,
      shopReaction: 'YOU ACTUALLY GOT THE ROSE-GOLD AERO STYLER!! Let’s celebrate! 👑✨🎉',
    },
  ] as GiftDefinition[],

  // --- Level 1: 6 Secret Corners in the Cozy House ---
  houseSecrets: [
    {
      id: 'secret_photo',
      label: 'Tiny Framed Sketch',
      position: [-1.85, 1.75, -7.84],
      message: 'Secret #1: A tiny framed doodle of you two laughing together under pink clouds 🖼️💕',
    },
    {
      id: 'secret_sticky',
      label: 'Pastel Sticky Note',
      position: [-8.1, 1.62, -5.85],
      message: 'Secret #2: A golden sticky note reads — "Siyanchee was here (and stole the last crouton)" 📝✨',
    },
    {
      id: 'secret_book',
      label: 'Bookmark Love Note',
      position: [4.55, 1.38, -7.02],
      message: 'Secret #3: Tucked inside her bedside book — "You make every quiet evening feel like a movie" 📖💜',
    },
    {
      id: 'secret_crack',
      label: 'Heart-Shaped Wall Inlay',
      position: [9.82, 1.55, 0.2],
      message: 'Secret #4: A tiny heart-shaped crack in the pastel wallpaper — even the house adores Siyana 💗',
    },
    {
      id: 'secret_ribbon',
      label: 'Satin Birthday Ribbon',
      position: [5.0, 0.74, 5.2],
      message: 'Secret #5: A lavender satin bow with a tag: "Reserved for the Birthday Queen" 🎀👑',
    },
    {
      id: 'secret_mug',
      label: 'Cozy Tea Mug',
      position: [-9.25, 0.96, 1.4],
      message: 'Secret #6: A warm cream mug painted with tiny crowns — "Sip slow, shine bright, Siyanchee!" ☕💛',
    },
  ] as SecretSpotDefinition[],

  // --- Level 2: Boutique Upgrades ---
  upgrades: [
    {
      id: 'pickaxe',
      name: 'Rose-Gold Pickaxe',
      description: '+3 extra gold per tap on the vein',
      baseCost: 20,
      costScale: 1.7,
      maxLevel: 6,
      reaction: 'Sparklier pickaxe! Look at those golden flakes fly! ⛏️✨',
    },
    {
      id: 'autominer',
      name: 'Cozy Mini-Cart',
      description: 'Auto-mines gold every second for you',
      baseCost: 35,
      costScale: 1.8,
      maxLevel: 5,
      reaction: 'Aww, a little golden helper cart mining just for us! 🛒💛',
    },
    {
      id: 'multiplier',
      name: 'Starlight Polish',
      description: 'Boosts all gold earned by +50%',
      baseCost: 60,
      costScale: 2.0,
      maxLevel: 4,
      reaction: 'Pure 24-karat pastel sparkle! Gold is pouring in! 🌟👑',
    },
  ] as BoutiqueUpgradeDefinition[],

  // --- Level 2: 5 Hidden Mine Wall Gems ("Facts About Siyana") ---
  mineSecrets: [
    {
      id: 'gem_1',
      label: 'Rose Quartz Gem',
      position: [-6.5, 3.8, -2.1],
      message: 'Siyana Fact #1: Her smile can light up an entire room faster than any chandelier 💎💖',
    },
    {
      id: 'gem_2',
      label: 'Lavender Amethyst',
      position: [-1.8, 4.6, -2.2],
      message: 'Siyana Fact #2: Good food + dreamy late-night music = her ultimate cozy evening 💎💜',
    },
    {
      id: 'gem_3',
      label: 'Honey Citrine',
      position: [2.4, 4.2, -2.1],
      message: 'Siyana Fact #3: She notices the tiniest thoughtful details and makes everyone feel cared for 💎💛',
    },
    {
      id: 'gem_4',
      label: 'Blush Opal',
      position: [6.4, 3.5, -2.0],
      message: 'Siyana Fact #4: Effortless style icon — pastel aesthetics and golden glow always suit her 💎🌸',
    },
    {
      id: 'gem_5',
      label: 'Starlight Crystal',
      position: [-4.8, 1.4, -2.0],
      message: 'Siyana Fact #5: Officially the reigning queen of birthday quests and cozy laughs 💎👑',
    },
  ] as SecretSpotDefinition[],

  // --- Level 3: 5 Shooting Star Wish Notes ---
  rooftopSecrets: [
    'Shooting Star #1: Every wish tonight has your name written in stardust, Siyanchee 🌠💖',
    'Shooting Star #2: Here’s to late-night drives, favorite vinyl melodies, and endless laughs 🌠💜',
    'Shooting Star #3: May every salad be crisp, every gyro warm, and every drink ice-cold 🌠🥙',
    'Shooting Star #4: You deserve soft mornings, golden sunsets, and a sky full of magic 🌠✨',
    'Shooting Star #5: The brightest star on this rooftop is standing right next to the cake 🌠👑',
  ],

  // --- Post-Finale Bonus Secret ---
  finalSecretTitle: 'One Last Birthday Secret 💌',
  finalSecretMessage:
    'Psst, Siyanchee — you found the secret after the finale! No matter how many birthdays pass, you will always be my favorite person to celebrate, laugh with, and build little worlds for. Happy Birthday, Queen! 👑💖✨',
};

// ============================================================================
// THEMATIC PALETTE & UI STYLING
// ============================================================================

export const THEME = {
  fontFamily: "'Quicksand', 'Nunito', system-ui, sans-serif",
  displayFont: "'Fredoka', 'Quicksand', system-ui, sans-serif",
  babyPink: '#f9c6d3',
  rosePink: '#f472b6',
  cream: '#fff8f0',
  lavender: '#d8b4fe',
  deepLavender: '#9333ea',
  gold: '#fbbf24',
  deepPlum: '#2b1433',
  cardBg: '#34193f',
  cardBorder: '#f9a8d4',
  borderRadius: '18px',
};

// ============================================================================
// MANDATORY PLAYGROUND CONFIG SCHEMA
// ============================================================================

export const CONFIG = {
  // --- Game ---
  title: {
    value: "Siyanchee's Birthday Quest",
    type: 'string',
    label: 'Game Title',
    group: 'GAME',
  },
  baseCanvasWidth: {
    value: 1280,
    type: 'number',
    label: 'Base Canvas Width',
    group: 'GAME',
  },
  baseCanvasHeight: {
    value: 720,
    type: 'number',
    label: 'Base Canvas Height',
    group: 'GAME',
  },

  // --- Gameplay Rules & Tuning ---
  playerSpeed: {
    value: 6.5,
    type: 'number',
    label: 'House Walk Speed',
    group: 'Rules',
    min: 4,
    max: 11,
    step: 0.5,
  },
  mineBaseGold: {
    value: 5,
    type: 'number',
    label: 'Base Gold Per Tap',
    group: 'Rules',
    min: 2,
    max: 15,
    step: 1,
  },
  mineComboDecaySec: {
    value: 2.2,
    type: 'number',
    label: 'Mine Combo Window (s)',
    group: 'Rules',
    min: 1,
    max: 5,
    step: 0.2,
  },
  rooftopMoveSpeed: {
    value: 8.5,
    type: 'number',
    label: 'Rooftop Catch Speed',
    group: 'Rules',
    min: 5,
    max: 14,
    step: 0.5,
  },
  rooftopLoveGoal: {
    value: 100,
    type: 'number',
    label: 'Love Meter Target',
    group: 'Rules',
    min: 60,
    max: 160,
    step: 10,
  },
  rooftopFallSpeed: {
    value: 2.9,
    type: 'number',
    label: 'Falling Treats Speed',
    group: 'Rules',
    min: 1.5,
    max: 5.5,
    step: 0.2,
  },
  forgivingClouds: {
    value: true,
    type: 'boolean',
    label: 'Gentle Storm Clouds',
    group: 'Rules',
  },

  // --- Camera ---
  fov: {
    value: 68,
    type: 'number',
    label: 'Field of View',
    group: 'Camera',
    min: 50,
    max: 90,
    step: 2,
  },
  cameraX: {
    value: 0,
    type: 'number',
    label: 'Camera X',
    group: 'Camera',
  },
  cameraY: {
    value: 1.65,
    type: 'number',
    label: 'Camera Y',
    group: 'Camera',
  },
  cameraZ: {
    value: 3.8,
    type: 'number',
    label: 'Camera Z',
    group: 'Camera',
  },

  // --- Visuals / Theme (Balanced Cozy Lighting for Crisp Surface Detail) ---
  backgroundColor: {
    value: '#b894ab',
    type: 'color',
    label: 'Background Color',
    group: 'THEME',
  },
  primaryColor: {
    value: '#f472b6',
    type: 'color',
    label: 'Primary Color',
    group: 'THEME',
  },
  fontFamily: {
    value: "'Quicksand', system-ui, sans-serif",
    type: 'string',
    label: 'Font Family',
    group: 'THEME',
  },
  ambientColor: {
    value: '#cfb7c8',
    type: 'color',
    label: 'Ambient Light Color',
    group: 'Visuals',
  },
  ambientIntensity: {
    value: 1.5,
    type: 'number',
    label: 'Ambient Intensity',
    group: 'Visuals',
    min: 1.0,
    max: 4.0,
    step: 0.1,
  },
  sunColor: {
    value: '#ffe3c4',
    type: 'color',
    label: 'Sun Color',
    group: 'Visuals',
  },
  sunIntensity: {
    value: 3.0,
    type: 'number',
    label: 'Sun Intensity',
    group: 'Visuals',
    min: 2.0,
    max: 7.0,
    step: 0.2,
  },
  hemiSkyColor: {
    value: '#d9b4cb',
    type: 'color',
    label: 'Hemisphere Sky Color',
    group: 'Visuals',
  },
  hemiGroundColor: {
    value: '#5b3f56',
    type: 'color',
    label: 'Hemisphere Ground Color',
    group: 'Visuals',
  },
  hemiIntensity: {
    value: 0.85,
    type: 'number',
    label: 'Hemisphere Intensity',
    group: 'Visuals',
    min: 0.4,
    max: 2.5,
    step: 0.1,
  },

  // --- Controls / Touch Analog Shaping (constants.ts only) ---
  touchDeadZone: {
    value: 0.14,
    type: 'number',
    label: 'Touch Stick Dead Zone',
    group: 'CONTROLS',
    min: 0.05,
    max: 0.3,
    step: 0.01,
  },
  touchSteerExpo: {
    value: 1.5,
    type: 'number',
    label: 'Touch Stick Curve',
    group: 'CONTROLS',
    min: 1.0,
    max: 2.2,
    step: 0.1,
  },
  steerRate: {
    value: 12,
    type: 'number',
    label: 'Move Smoothing Rate',
    group: 'CONTROLS',
    min: 6,
    max: 20,
    step: 1,
  },
  steerReturnRate: {
    value: 18,
    type: 'number',
    label: 'Move Stop Rate',
    group: 'CONTROLS',
    min: 10,
    max: 26,
    step: 1,
  },
  stickRadiusPx: {
    value: 58,
    type: 'number',
    label: 'Stick Radius (px)',
    group: 'CONTROLS',
    min: 48,
    max: 68,
    step: 2,
  },

  // --- Physics ---
  gravity: {
    value: -9.81,
    type: 'number',
    label: 'Gravity',
    group: 'Physics',
    min: -30,
    max: 0,
    step: 0.5,
  },

  // --- System ---
  targetFPS: {
    value: 60,
    type: 'number',
    label: 'Target FPS',
    group: 'SYSTEM',
  },
  stepMs: {
    value: 1000 / 60,
    type: 'number',
    label: 'Step MS',
    group: 'SYSTEM',
  },
  maxSubSteps: {
    value: 5,
    type: 'number',
    label: 'Max Sub Steps',
    group: 'SYSTEM',
  },

  // --- Audio ---
  backgroundMusicUrl: {
    value: '',
    type: 'string',
    label: 'Background Music URL',
    group: 'AUDIO',
  },
  defaultMusicVolume: {
    value: 0.18,
    type: 'number',
    label: 'Default Music Volume',
    group: 'AUDIO',
    min: 0,
    max: 0.5,
    step: 0.02,
  },
  defaultSfxVolume: {
    value: 0.6,
    type: 'number',
    label: 'Default SFX Volume',
    group: 'AUDIO',
    min: 0,
    max: 1,
    step: 0.1,
  },
};

// Merge customized config values if present (injected by Playground)
const {playgroundConfig} = globalThis as {
  playgroundConfig?: Record<string, unknown>;
};
if (playgroundConfig) {
  for (const [key, value] of Object.entries(playgroundConfig)) {
    if (key in CONFIG) {
      Object.assign(CONFIG[key as keyof typeof CONFIG], {value});
    }
  }
}

/** Type helper for reading values in game code. */
export type ConfigKey = keyof typeof CONFIG;

/** Gets a configuration value by key. */
export function getConfig<K extends ConfigKey>(
  key: K,
): (typeof CONFIG)[K]['value'] {
  return CONFIG[key].value;
}

/** Optional presets for the game. */
export const PRESETS = {};

/** Chapter-specific looping music tracks from the curated music library. */
export const CHAPTER_MUSIC_URLS: Record<number, string> = {
  1: 'https://storage.googleapis.com/assets-gen-playground/musiclibrary/candy_pop.mp3',
  2: 'https://storage.googleapis.com/assets-gen-playground/musiclibrary/pixel_quest.mp3',
  3: 'https://storage.googleapis.com/assets-gen-playground/musiclibrary/stellar_drift.mp3',
};

/** Background music tracks available for the game to use. */
export const AVAILABLE_MUSIC_TRACKS: readonly MusicTrack[] = [
  {
    name: 'candy_pop',
    url: 'https://storage.googleapis.com/assets-gen-playground/musiclibrary/candy_pop.mp3',
    description:
      'Bubbly, cute toy-piano music-box pop for Level 1 Cozy House.',
  },
  {
    name: 'pixel_quest',
    url: 'https://storage.googleapis.com/assets-gen-playground/musiclibrary/pixel_quest.mp3',
    description:
      'Cheerful, bouncy 8-bit chiptune for Level 2 Golden Mine.',
  },
  {
    name: 'stellar_drift',
    url: 'https://storage.googleapis.com/assets-gen-playground/musiclibrary/stellar_drift.mp3',
    description:
      'Dreamy romantic ambient synths and arpeggios for Level 3 Starry Rooftop.',
  },
  {
    name: 'frost_festival',
    url: 'https://storage.googleapis.com/assets-gen-playground/musiclibrary/frost_festival.mp3',
    description: 'Festive bells and celesta.',
  },
  {
    name: 'coral_depths',
    url: 'https://storage.googleapis.com/assets-gen-playground/musiclibrary/coral_depths.mp3',
    description: 'Dreamy, floating electric piano and marimba.',
  },
];
