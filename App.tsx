// tslint:disable
/* eslint-disable */
import {Info, Play, RotateCw, Trophy, Volume2, VolumeX} from 'lucide-react';
import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  CHAPTER_MUSIC_URLS,
  getConfig,
  QUEST_CONFIG,
  THEME,
} from './constants';
import {type BoutiqueActionApi, Game} from './Game';
import {createInitialInputSnapshot, type InputSnapshot} from './input';
import {
  createTouchState,
  FloatingStick,
  TapButton,
  useTouchMode,
  useTouchReset,
} from './TouchControls';
import {type QuestHudData} from './types';
import BackgroundMusic from './BackgroundMusic';
import {
  gameAudio,
  GameState,
  MenuOverlay,
  useIsMobile,
} from './helper';
import {
  usePlayground,
  usePlaygroundGameLifecycle,
  usePlaygroundResume,
  useRpc,
} from './usePlayground';

const TOTAL_LEVELS = 3;

const INITIAL_HUD_DATA: QuestHudData = {
  deliveredGifts: [],
  carryingGift: null,
  houseSecretsFound: [],
  nearbyPrompt: null,
  gold: 0,
  mineCombo: 1,
  purchasedGifts: [],
  giftsToPlace: [],
  hiddenUnderBedGifts: [],
  upgrades: {pickaxe: 0, autominer: 0, multiplier: 0},
  mineSecretsFound: [],
  loveProgress: 0,
  loveGoal: getConfig('rooftopLoveGoal'),
  rooftopPhase: 'CATCHING',
  rooftopSecretsFound: 0,
  candlesLit: true,
  toastMessage: null,
  toastTone: 'pink',
  siyanaSpeech: null,
};

/** Decorative pastel floating hearts & confetti for the title & finale backdrop. */
function FloatingPastelCelebration() {
  const pieces = [
    {left: '8%', top: '14%', sym: '💖', delay: '0s'},
    {left: '22%', top: '76%', sym: '✨', delay: '0.7s'},
    {left: '82%', top: '18%', sym: '👑', delay: '0.4s'},
    {left: '88%', top: '72%', sym: '💜', delay: '1.1s'},
    {left: '14%', top: '46%', sym: '🎀', delay: '1.5s'},
    {left: '76%', top: '44%', sym: '🌟', delay: '0.9s'},
  ];
  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden z-0 [@media(max-height:450px)]:hidden">
      {pieces.map((p, i) => (
        <div
          key={i}
          className="absolute text-2xl opacity-75 animate-bounce"
          style={{
            left: p.left,
            top: p.top,
            animationDuration: `${2.8 + (i % 3) * 0.6}s`,
            animationDelay: p.delay,
          }}>
          {p.sym}
        </div>
      ))}
    </div>
  );
}

export default function App() {
  // --- PLAYGROUND SDK INTEGRATION ---
  const {sdk, isReady} = usePlayground();
  const [exitChat] = useRpc<Record<string, unknown>, void>('ExitChat');
  const isMobile = useIsMobile();
  const sharedInputRef = useRef<InputSnapshot>(createInitialInputSnapshot());
  const touchRef = useRef(createTouchState());
  const showTouchControls = useTouchMode(touchRef);
  const boutiqueApiRef = useRef<BoutiqueActionApi | null>(null);

  // Do not remove: Playground save/resume
  const {initialLevel, initialScore, persistenceEnabled, autoStartPending} =
    usePlaygroundResume({
      isReady,
      onAutoStart: () => {
        if (gameStateRef.current.status === 'START') {
          initGame();
        }
      },
    });

  const startLevel = Math.min(initialLevel, TOTAL_LEVELS);
  const startScore = initialScore;

  const levelStartScoreRef = useRef(startScore);
  const prevLevelRef = useRef(startLevel);
  const runWonRef = useRef(false);

  const [gameState, setGameState] = useState<GameState>({
    status: 'START',
    score: startScore,
    level: startLevel,
  });

  const gameStateRef = useRef(gameState);
  gameStateRef.current = gameState;

  const [gameKey, setGameKey] = useState(0);
  const [isGameMenuOpen, setIsGameMenuOpen] = useState(false);
  const [isHowToPlayOpen, setIsHowToPlayOpen] = useState(false);
  const [isBoutiqueOpen, setIsBoutiqueOpen] = useState(false);
  const [sfxMuted, setSfxMuted] = useState(false);
  const [musicMuted, setMusicMuted] = useState(false);
  const [assistOn, setAssistOn] = useState(false);
  const assistOnRef = useRef(assistOn);
  assistOnRef.current = assistOn;

  const [hudData, setHudData] = useState<QuestHudData>(INITIAL_HUD_DATA);
  const [finalSecretRevealed, setFinalSecretRevealed] = useState(false);

  // Keep touch state cleanly reset on status/menu/pad transitions (placed AFTER useState!)
  useTouchReset(touchRef, gameState.status, showTouchControls, isGameMenuOpen);

  useEffect(() => {
    gameAudio.setVolume(getConfig('defaultSfxVolume'));
  }, []);

  useEffect(() => {
    if (gameState.level !== prevLevelRef.current) {
      prevLevelRef.current = gameState.level;
      levelStartScoreRef.current = gameStateRef.current.score;
    }
  }, [gameState.level]);

  useEffect(() => {
    if (gameState.status === 'VICTORY') {
      runWonRef.current = true;
    }
  }, [gameState.status]);

  useEffect(() => {
    const canHandleBackKey =
      ['PLAYING', 'PAUSED'].includes(gameState.status) || isGameMenuOpen;
    (window as unknown as Record<string, unknown>).canHandleBackKey =
      canHandleBackKey;
    if (window.parent && window.parent !== window) {
      window.parent.postMessage(
        {
          type: 'PLAYGROUND_CAN_HANDLE_BACK_KEY',
          value: canHandleBackKey,
        },
        '*',
      );
    }
  }, [gameState.status, isGameMenuOpen]);

  // --- Game Init / Run Control ---
  const startRun = useCallback(
    (level: number, score: number) => {
      const clampedLevel = Math.max(1, Math.min(TOTAL_LEVELS, level));
      levelStartScoreRef.current = score;
      prevLevelRef.current = clampedLevel;
      runWonRef.current = false;
      setIsGameMenuOpen(false);
      setIsHowToPlayOpen(false);
      setIsBoutiqueOpen(false);
      setFinalSecretRevealed(false);
      setHudData({
        ...INITIAL_HUD_DATA,
        loveGoal: getConfig('rooftopLoveGoal'),
      });
      Object.assign(sharedInputRef.current, createInitialInputSnapshot());
      setGameState((prev) => ({
        ...prev,
        status: 'PLAYING',
        level: clampedLevel,
        score,
      }));
      setGameKey((prev) => prev + 1);
      gameAudio.resume();

      if (sdk) {
        sdk.startGame();
      }
    },
    [sdk],
  );

  // START and TRY AGAIN
  const initGame = useCallback(() => {
    if (persistenceEnabled && !runWonRef.current) {
      startRun(gameStateRef.current.level, levelStartScoreRef.current);
    } else {
      startRun(1, 0);
    }
  }, [startRun, persistenceEnabled]);

  // PLAY AGAIN after VICTORY
  const resetGame = useCallback(() => {
    startRun(1, 0);
  }, [startRun]);

  const handleNextChapter = useCallback(() => {
    const nextLvl = Math.min(TOTAL_LEVELS, gameStateRef.current.level + 1);
    startRun(nextLvl, gameStateRef.current.score);
  }, [startRun]);

  const handleToggleGameMenu = useCallback(() => {
    setIsBoutiqueOpen(false);
    setIsHowToPlayOpen(false);
    setIsGameMenuOpen((prev) => !prev);
  }, []);

  const handleQuitToMenu = useCallback(() => {
    setIsGameMenuOpen(false);
    setIsHowToPlayOpen(false);
    setIsBoutiqueOpen(false);
    setGameState((prev) => ({...prev, status: 'START'}));
  }, []);

  // --- PLAYGROUND SDK SCORE & LIFECYCLE REPORTING ---
  usePlaygroundGameLifecycle(gameState, sdk);

  // Auto-start when ?autoplay is in URL
  const hasAutoplayed = useRef(false);
  useEffect(() => {
    if (
      !hasAutoplayed.current &&
      new URLSearchParams(window.location.search).has('autoplay')
    ) {
      hasAutoplayed.current = true;
      initGame();
    }
  }, [initGame]);

  const customMusicUrl = getConfig('backgroundMusicUrl');
  const activeMusicUrl =
    customMusicUrl && customMusicUrl.trim().length > 0
      ? customMusicUrl
      : (CHAPTER_MUSIC_URLS[gameState.level] ?? CHAPTER_MUSIC_URLS[1]);

  const isMusicPlaying = ['PLAYING', 'LEVEL_COMPLETE', 'VICTORY'].includes(
    gameState.status,
  );

  const activeChapter =
    QUEST_CONFIG.chapters.find((c) => c.level === gameState.level) ??
    QUEST_CONFIG.chapters[0];

  const secretsLabel =
    gameState.level === 1
      ? `${hudData.houseSecretsFound.length}/${QUEST_CONFIG.houseSecrets.length}`
      : gameState.level === 2
        ? `${hudData.mineSecretsFound.length}/${QUEST_CONFIG.mineSecrets.length}`
        : `${hudData.rooftopSecretsFound}/${QUEST_CONFIG.rooftopSecrets.length}`;

  const lovePct = Math.min(
    100,
    Math.round((hudData.loveProgress / Math.max(1, hudData.loveGoal)) * 100),
  );

  return (
    <div
      className="fixed inset-0 overflow-hidden touch-none flex flex-col bg-[#2b1433] text-[#fff8f0] select-none"
      style={{fontFamily: THEME.fontFamily}}>
      {/* Load cozy rounded Google Fonts gracefully */}
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Fredoka:wght@600;700&family=Quicksand:wght@600;700&display=swap');
      `}</style>

      {/* Looping chapter-specific Web Audio background music */}
      <BackgroundMusic
        url={activeMusicUrl}
        isPlaying={isMusicPlaying}
        isMuted={musicMuted}
        volume={getConfig('defaultMusicVolume')}
      />

      {/* COMPACT TOP HUD BAR (<= 56px landscape, max 2 rows portrait, 0px overflow at 360px) */}
      {gameState.status === 'PLAYING' && (
        <header className="w-full max-w-full overflow-x-hidden flex flex-wrap items-center justify-between gap-x-1.5 gap-y-1 px-2 sm:px-3 py-1.5 bg-[#34193f]/95 border-b border-pink-300/35 z-20 shrink-0">
          {/* Left/Center Readout Pills */}
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            {/* Chapter & 3-Level Progress Pill */}
            <div className="flex items-center gap-1.5 rounded-full bg-pink-500/25 border border-pink-300/50 px-2 py-0.5 text-[10px] sm:text-xs font-bold whitespace-nowrap">
              <span className="text-amber-300">👑</span>
              <span>
                Ch {gameState.level}/{TOTAL_LEVELS}
              </span>
              <span className="max-[400px]:hidden text-pink-200">
                · {activeChapter.shortName}
              </span>
              <span className="inline-flex items-center gap-0.5 ml-0.5">
                {[1, 2, 3].map((lvl) => (
                  <span
                    key={lvl}
                    className={`w-1.5 h-1.5 rounded-full ${
                      lvl <= gameState.level ? 'bg-amber-300' : 'bg-pink-200/30'
                    }`}
                  />
                ))}
              </span>
            </div>

            {/* Chapter Primary Objective Pill */}
            {gameState.level === 1 && (
              <div className="rounded-full bg-amber-400/20 border border-amber-300/50 px-2 py-0.5 text-[10px] sm:text-xs font-bold text-amber-200 whitespace-nowrap">
                🎁 {hudData.deliveredGifts.length}/{QUEST_CONFIG.gifts.length}
                {hudData.carryingGift ? ' (Carrying!)' : ''}
              </div>
            )}
            {gameState.level === 2 && (
              <>
                <div className="rounded-full bg-amber-400/25 border border-amber-300/60 px-2 py-0.5 text-[10px] sm:text-xs font-bold text-amber-200 whitespace-nowrap">
                  🪙 {hudData.gold}g
                  {hudData.mineCombo > 1 ? ` · ${hudData.mineCombo}x` : ''}
                </div>
                <div className="rounded-full bg-pink-400/20 border border-pink-300/50 px-2 py-0.5 text-[10px] sm:text-xs font-bold text-pink-100 whitespace-nowrap">
                  🛏️ {hudData.hiddenUnderBedGifts.length}/8
                  {hudData.giftsToPlace.length > 0
                    ? ` (+${hudData.giftsToPlace.length})`
                    : ''}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    gameAudio.playCrispClick();
                    setIsBoutiqueOpen(true);
                  }}
                  className="rounded-full bg-pink-500 hover:bg-pink-400 text-white border border-pink-200 px-2.5 py-0.5 text-[10px] sm:text-xs font-extrabold whitespace-nowrap shadow-sm">
                  🛍️ Shop
                </button>
              </>
            )}
            {gameState.level === 3 && (
              <div className="flex items-center gap-1.5 rounded-full bg-pink-500/25 border border-pink-300/50 px-2 py-0.5 text-[10px] sm:text-xs font-bold text-pink-100 whitespace-nowrap">
                <span>💖 {lovePct}%</span>
                <div className="w-12 sm:w-16 h-2 rounded-full bg-[#24112c] overflow-hidden border border-pink-300/40">
                  <div
                    className="h-full bg-gradient-to-r from-pink-400 to-amber-300 transition-all duration-200"
                    style={{width: `${lovePct}%`}}
                  />
                </div>
              </div>
            )}

            {/* Secrets Found Counter */}
            <div className="rounded-full bg-purple-400/25 border border-purple-300/50 px-2 py-0.5 text-[10px] sm:text-xs font-bold text-purple-100 whitespace-nowrap">
              💌 <span className="max-[400px]:hidden">Secrets: </span>
              {secretsLabel}
            </div>

            {/* Score */}
            <div className="rounded-full bg-white/10 border border-white/20 px-2 py-0.5 text-[10px] sm:text-xs font-bold text-[#fff8f0] whitespace-nowrap">
              ⭐ {gameState.score}
            </div>
          </div>

          {/* Exclusive Top-Right Game Menu Button */}
          <button
            type="button"
            onClick={() => {
              gameAudio.playCrispClick();
              handleToggleGameMenu();
            }}
            className="shrink-0 rounded-full bg-[#fff8f0] hover:bg-pink-100 text-[#3b1d36] font-extrabold text-xs px-3 py-1 border border-pink-300 shadow-sm">
            Menu
          </button>
        </header>
      )}

      {/* 3D CANVAS AREA */}
      <div className="flex-1 w-full min-h-0 relative overflow-hidden">
        <Game
          key={gameKey}
          gameState={gameState}
          setGameState={setGameState}
          exitChat={exitChat}
          gameStateRef={gameStateRef}
          externalInputRef={sharedInputRef}
          touchRef={touchRef}
          assistOnRef={assistOnRef}
          isGameMenuOpen={isGameMenuOpen}
          isHowToPlayOpen={isHowToPlayOpen}
          isBoutiqueOpen={isBoutiqueOpen}
          onToggleGameMenu={handleToggleGameMenu}
          onOpenBoutique={() => {
            gameAudio.playCrispClick();
            setIsBoutiqueOpen(true);
          }}
          onHudUpdate={setHudData}
          boutiqueApiRef={boutiqueApiRef}
        />

        {/* Subtle First-Person Center Reticle Dot during walkable exploration */}
        {gameState.status === 'PLAYING' &&
          !isGameMenuOpen &&
          !isHowToPlayOpen &&
          !isBoutiqueOpen &&
          (gameState.level === 1 || gameState.level === 2) && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center z-10">
              <div className="w-1.5 h-1.5 rounded-full bg-white/75 border border-[#34193f]/65 shadow" />
            </div>
          )}

        {/* Slim Horizontal Semi-Transparent Status Strip (never blocks the 3D view) */}
        {gameState.status === 'PLAYING' &&
          !isGameMenuOpen &&
          !isHowToPlayOpen &&
          !isBoutiqueOpen && (
            <div className="pointer-events-none absolute top-1.5 inset-x-2 flex flex-col items-center gap-1 z-20">
              {(hudData.toastMessage ||
                ((gameState.level === 1 || gameState.level === 2) &&
                  hudData.nearbyPrompt)) && (
                <div
                  className={`max-w-[94%] rounded-full px-3 py-0.5 text-[11px] sm:text-xs font-bold backdrop-blur-sm border shadow-sm truncate ${
                    hudData.toastMessage
                      ? hudData.toastTone === 'gold'
                        ? 'bg-[#1f0f29]/58 text-amber-200 border-amber-300/45'
                        : hudData.toastTone === 'lavender'
                          ? 'bg-[#1f0f29]/58 text-purple-200 border-purple-300/45'
                          : hudData.toastTone === 'cloud'
                            ? 'bg-slate-950/55 text-amber-200 border-slate-400/40'
                            : 'bg-[#1f0f29]/58 text-pink-100 border-pink-300/45'
                      : 'bg-[#1f0f29]/52 text-amber-100 border-amber-300/40'
                  }`}>
                  {hudData.toastMessage ??
                    `${hudData.nearbyPrompt}${!showTouchControls ? ' · Space / E' : ''}`}
                </div>
              )}
              {gameState.level === 3 &&
                hudData.rooftopPhase === 'FIREWORKS_CANDLES' &&
                hudData.candlesLit && (
                  <button
                    type="button"
                    onClick={() => {
                      touchRef.current.taps.interact =
                        (touchRef.current.taps.interact ?? 0) + 1;
                    }}
                    className="pointer-events-auto rounded-full bg-[#1f0f29]/70 hover:bg-pink-500/80 backdrop-blur-sm text-amber-200 font-extrabold text-xs px-4 py-1.5 border border-amber-300/75 shadow-lg whitespace-nowrap">
                    🎂 Blow Out the Candles
                  </button>
                )}
            </div>
          )}

        {/* MOBILE TWO-THUMB TOUCH CONTROLS (DOM SIBLING OUTSIDE <Game />) */}
        {showTouchControls &&
          gameState.status === 'PLAYING' &&
          !isGameMenuOpen &&
          !isHowToPlayOpen &&
          !isBoutiqueOpen && (
            <div className="absolute inset-0 z-30 pointer-events-none">
              {/* Left-thumb Analog FloatingStick for Levels 1 & 2 (XY) and Level 3 (X) */}
              {(gameState.level === 1 ||
                gameState.level === 2 ||
                (gameState.level === 3 &&
                  hudData.rooftopPhase === 'CATCHING')) && (
                <FloatingStick
                  touch={touchRef}
                  radius={getConfig('stickRadiusPx')}
                  axis={gameState.level === 3 ? 'x' : 'xy'}
                  className="left-8 w-[calc(50%-40px)] max-w-[220px] h-[44%] max-h-[190px] min-h-[120px]"
                  style={{
                    bottom: 'calc(28px + env(safe-area-inset-bottom, 0px))',
                  }}
                />
              )}

              {/* Right-thumb Single Compact TapButton (<= 3 buttons, inset right-8) */}
              <div
                className="absolute right-8 flex flex-wrap justify-end items-end gap-3 max-w-[calc(50%-40px)]"
                style={{
                  bottom: 'calc(28px + env(safe-area-inset-bottom, 0px))',
                }}>
                {gameState.level === 1 && (
                  <TapButton
                    touch={touchRef}
                    name="interact"
                    className="w-16 h-16 rounded-full border-2 border-amber-200 bg-pink-500/80 text-white text-xs font-extrabold shadow-lg flex items-center justify-center shrink-0">
                    {hudData.carryingGift ? 'GIVE' : 'FIND'}
                  </TapButton>
                )}
                {gameState.level === 2 && (
                  <TapButton
                    touch={touchRef}
                    name="interact"
                    className="w-16 h-16 rounded-full border-2 border-amber-200 bg-amber-500/85 text-[#2b1433] text-xs font-extrabold shadow-lg flex items-center justify-center shrink-0">
                    {hudData.nearbyPrompt?.includes('Hide')
                      ? 'HIDE'
                      : hudData.nearbyPrompt?.includes('Boutique')
                        ? 'SHOP'
                        : 'MINE'}
                  </TapButton>
                )}
                {gameState.level === 3 &&
                  hudData.rooftopPhase === 'FIREWORKS_CANDLES' &&
                  hudData.candlesLit && (
                    <TapButton
                      touch={touchRef}
                      name="interact"
                      className="w-16 h-16 rounded-full border-2 border-amber-200 bg-pink-500/85 text-white text-xs font-extrabold shadow-lg flex items-center justify-center shrink-0">
                      BLOW
                    </TapButton>
                  )}
              </div>
            </div>
          )}
      </div>

      {/* ================================================================== */}
      {/* LEVEL 2: SIYANCHEE'S BOUTIQUE MODAL                                */}
      {/* ================================================================== */}
      {isBoutiqueOpen && gameState.status === 'PLAYING' && (
        <MenuOverlay
          tone="neutral"
          zIndex={35}
          backdropClassName="bg-[#1b0c24]/80">
          <div className="w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col bg-[#34193f] border-2 border-pink-300 rounded-2xl p-4 [@media(max-height:450px)]:p-3 gap-2.5 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2
                  className="text-xl sm:text-2xl font-black text-amber-300 leading-tight"
                  style={{fontFamily: THEME.displayFont}}>
                  🛍️ Siyanchee&apos;s Boutique
                </h2>
                <p className="text-xs text-pink-200 font-bold">
                  Gold: <span className="text-amber-300">{hudData.gold}g</span> ·
                  Buy gifts &amp; sneak them under Siyana&apos;s bed!
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setIsBoutiqueOpen(false);
                }}
                className="min-h-[44px] px-3 rounded-xl bg-pink-200 text-[#34193f] font-extrabold text-xs">
                Close
              </button>
            </div>

            {hudData.giftsToPlace.length > 0 && (
              <div className="rounded-xl bg-amber-400/20 text-amber-100 px-3 py-1.5 text-xs font-bold border border-amber-300/50">
                🤫 Carrying {hudData.giftsToPlace.length} gift
                {hudData.giftsToPlace.length > 1 ? 's' : ''} — close shop &amp;
                sneak into Siyana&apos;s bedroom to hide under her bed!
              </div>
            )}

            {/* Upgrades Section */}
            <div>
              <div className="text-[11px] uppercase tracking-wider font-extrabold text-purple-200 mb-1.5">
                ⛏️ Mining Upgrades
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                {QUEST_CONFIG.upgrades.map((u) => {
                  const lvl = hudData.upgrades[u.id];
                  const maxed = lvl >= u.maxLevel;
                  const cost = Math.round(
                    u.baseCost * Math.pow(u.costScale, lvl),
                  );
                  const canAfford = !maxed && hudData.gold >= cost;
                  return (
                    <button
                      key={u.id}
                      type="button"
                      disabled={maxed}
                      onClick={() => boutiqueApiRef.current?.buyUpgrade(u.id)}
                      className={`rounded-xl p-2 text-left border transition-colors ${
                        maxed
                          ? 'bg-purple-950/60 border-purple-500/40 text-purple-300'
                          : canAfford
                            ? 'bg-amber-400/20 hover:bg-amber-400/35 border-amber-300 text-[#fff8f0]'
                            : 'bg-[#261130] border-pink-300/25 text-pink-200/70'
                      }`}>
                      <div className="text-xs font-extrabold">
                        {u.name} (Lv.{lvl})
                      </div>
                      <div className="text-[10px] opacity-90">{u.description}</div>
                      <div className="text-[11px] font-black text-amber-300 mt-1">
                        {maxed ? 'MAXED ✨' : `${cost}g`}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Her 8 Favorite Gifts */}
            <div>
              <div className="text-[11px] uppercase tracking-wider font-extrabold text-pink-200 mb-1.5">
                🎁 Her Favorite Gifts
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {QUEST_CONFIG.gifts.map((gift) => {
                  const owned = hudData.purchasedGifts.includes(gift.id);
                  const hidden = hudData.hiddenUnderBedGifts.includes(gift.id);
                  const canAfford = !owned && hudData.gold >= gift.shopPrice;
                  const isGrand = gift.id === 'aero_styler';
                  return (
                    <button
                      key={gift.id}
                      type="button"
                      disabled={owned}
                      onClick={() => boutiqueApiRef.current?.buyGift(gift.id)}
                      className={`rounded-xl p-2 text-left border transition-colors ${
                        hidden
                          ? 'bg-emerald-900/50 border-emerald-400/60 text-emerald-100'
                          : owned
                            ? 'bg-purple-900/55 border-amber-300/60 text-amber-100'
                            : canAfford
                              ? isGrand
                                ? 'bg-gradient-to-r from-pink-500 to-amber-400 border-white text-[#2b1433]'
                                : 'bg-pink-500/30 hover:bg-pink-500/45 border-pink-300 text-[#fff8f0]'
                              : 'bg-[#261130] border-pink-300/25 text-pink-200/70'
                      }`}>
                      <div className="text-xs font-extrabold truncate">
                        {gift.emoji} {gift.name}
                      </div>
                      <div
                        className={`text-[11px] font-black mt-0.5 ${
                          hidden
                            ? 'text-emerald-300'
                            : owned
                              ? 'text-amber-200'
                              : canAfford && isGrand
                                ? 'text-[#2b1433]'
                                : 'text-amber-300'
                        }`}>
                        {hidden
                          ? 'Hidden under bed! 🛏️'
                          : owned
                            ? 'Carry to her bed 🤫'
                            : `${gift.shopPrice}g${isGrand ? ' · Grand Gift!' : ''}`}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </MenuOverlay>
      )}

      {/* ================================================================== */}
      {/* TITLE SCREEN OVERLAY                                               */}
      {/* ================================================================== */}
      {gameState.status === 'START' && !autoStartPending && (
        <MenuOverlay
          tone="neutral"
          zIndex={40}
          backdropClassName="bg-[#24112c]/85">
          <FloatingPastelCelebration />
          <div className="relative z-10 w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col items-center bg-[#34193f] border-2 border-pink-300 rounded-2xl p-5 [@media(max-height:450px)]:p-3 gap-3 [@media(max-height:450px)]:gap-1.5 shadow-2xl">
            <div className="text-xs font-extrabold uppercase tracking-widest text-amber-300 [@media(max-height:450px)]:hidden">
              ✨ Birthday Edition ✨
            </div>
            <h1
              className="text-3xl sm:text-4xl [@media(max-height:450px)]:text-2xl leading-tight font-black text-center bg-gradient-to-r from-pink-200 via-amber-200 to-purple-200 bg-clip-text text-transparent"
              style={{fontFamily: THEME.displayFont}}>
              {QUEST_CONFIG.titleHeading}
            </h1>
            <p className="text-xs sm:text-sm text-pink-100 text-center line-clamp-2">
              {QUEST_CONFIG.subtitle}
            </p>

            {/* Simple 3-Level Progress Bar (hidden on ultra-short landscape phones) */}
            <div className="w-full rounded-xl bg-[#261130] border border-pink-300/35 p-2.5 [@media(max-height:450px)]:hidden">
              <div className="flex items-center justify-between text-[11px] font-bold text-pink-200 mb-1.5">
                {QUEST_CONFIG.chapters.map((ch) => (
                  <span
                    key={ch.level}
                    className={
                      ch.level === gameState.level
                        ? 'text-amber-300 font-extrabold'
                        : 'opacity-75'
                    }>
                    {ch.level}. {ch.shortName}
                  </span>
                ))}
              </div>
              <div className="w-full h-2 rounded-full bg-purple-950 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-pink-400 via-purple-400 to-amber-300 transition-all"
                  style={{width: `${(gameState.level / TOTAL_LEVELS) * 100}%`}}
                />
              </div>
            </div>

            {/* Primary CTA ALWAYS placed above secondary buttons */}
            <div className="w-full grid grid-cols-1 [@media(max-height:450px)]:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={initGame}
                autoFocus
                data-testid="start-button"
                className="w-full min-h-[48px] px-4 py-2.5 [@media(max-height:450px)]:py-2 rounded-full bg-gradient-to-r from-pink-400 to-amber-300 hover:from-pink-300 hover:to-amber-200 text-[#2b1433] font-black text-base sm:text-lg [@media(max-height:450px)]:text-sm shadow-lg flex items-center justify-center gap-2 transition-transform active:scale-95">
                <Play size={20} />
                Press Start
              </button>
              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setIsHowToPlayOpen(true);
                }}
                className="w-full min-h-[48px] px-4 py-2 rounded-full bg-[#4a2359] hover:bg-[#5c2c6e] text-pink-100 border border-pink-300/60 font-bold text-sm flex items-center justify-center gap-2">
                <Info size={18} />
                How to Play
              </button>
            </div>
          </div>
        </MenuOverlay>
      )}

      {/* ================================================================== */}
      {/* GAME MENU / PAUSE OVERLAY (PRESERVES PLAYING STATE BEHIND IT!)     */}
      {/* ================================================================== */}
      {isGameMenuOpen && gameState.status === 'PLAYING' && (
        <MenuOverlay
          tone="neutral"
          zIndex={40}
          backdropClassName="bg-black/80">
          <div className="w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col items-center bg-[#34193f] border-2 border-pink-300 rounded-2xl p-5 [@media(max-height:450px)]:p-3 gap-3 [@media(max-height:450px)]:gap-1.5 shadow-2xl">
            <h2
              className="text-3xl sm:text-4xl [@media(max-height:450px)]:text-2xl leading-tight font-black text-amber-300 text-center"
              style={{fontFamily: THEME.displayFont}}>
              Game Menu
            </h2>

            {/* ONLY Resume is full-width */}
            <button
              type="button"
              autoFocus
              onClick={() => {
                gameAudio.playCrispClick();
                setIsGameMenuOpen(false);
              }}
              className="w-full min-h-[48px] px-4 py-2.5 [@media(max-height:450px)]:py-2 rounded-full bg-gradient-to-r from-pink-400 to-amber-300 hover:from-pink-300 hover:to-amber-200 text-[#2b1433] font-black text-base sm:text-lg [@media(max-height:450px)]:text-sm flex items-center justify-center gap-2">
              <Play size={20} />
              Resume
            </button>

            {/* ALL secondary buttons in a 2-col grid (<= 4 button rows total) */}
            <div className="w-full grid grid-cols-2 gap-2 [@media(max-height:450px)]:gap-1.5">
              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setIsGameMenuOpen(false);
                  startRun(
                    gameStateRef.current.level,
                    levelStartScoreRef.current,
                  );
                }}
                className="min-h-[48px] px-3 py-2 rounded-xl bg-[#4a2359] hover:bg-[#5c2c6e] text-pink-100 border border-pink-300/50 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5">
                <RotateCw size={15} />
                Try Level Again
              </button>

              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setIsHowToPlayOpen(true);
                }}
                className="min-h-[48px] px-3 py-2 rounded-xl bg-[#4a2359] hover:bg-[#5c2c6e] text-pink-100 border border-pink-300/50 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5">
                <Info size={15} />
                How to Play
              </button>

              <button
                type="button"
                onClick={() => {
                  const muted = gameAudio.toggleMute();
                  setSfxMuted(muted);
                }}
                className="min-h-[48px] px-3 py-2 rounded-xl bg-[#4a2359] hover:bg-[#5c2c6e] text-pink-100 border border-pink-300/50 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5">
                {sfxMuted ? <VolumeX size={15} /> : <Volume2 size={15} />}
                SFX: {sfxMuted ? 'Off' : 'On'}
              </button>

              <button
                type="button"
                onClick={() => setMusicMuted((m) => !m)}
                className="min-h-[48px] px-3 py-2 rounded-xl bg-[#4a2359] hover:bg-[#5c2c6e] text-pink-100 border border-pink-300/50 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5">
                {musicMuted ? <VolumeX size={15} /> : <Volume2 size={15} />}
                Music: {musicMuted ? 'Off' : 'On'}
              </button>

              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setAssistOn((a) => !a);
                }}
                className="min-h-[48px] px-3 py-2 rounded-xl bg-[#4a2359] hover:bg-[#5c2c6e] text-amber-200 border border-amber-300/50 font-bold text-xs sm:text-sm flex items-center justify-center">
                Assist: {assistOn ? 'On' : 'Off'}
              </button>

              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  handleQuitToMenu();
                }}
                className="min-h-[48px] px-3 py-2 rounded-xl bg-[#5c1e3b] hover:bg-[#73264a] text-pink-100 border border-pink-400/60 font-bold text-xs sm:text-sm flex items-center justify-center">
                Quit to Menu
              </button>
            </div>
          </div>
        </MenuOverlay>
      )}

      {/* ================================================================== */}
      {/* HOW TO PLAY OVERLAY (HIGHER Z-INDEX 50 + DARK BACKDROP)            */}
      {/* ================================================================== */}
      {isHowToPlayOpen && (
        <MenuOverlay
          tone="neutral"
          zIndex={50}
          backdropClassName="bg-black/90">
          <div className="w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col items-center bg-[#34193f] border-2 border-amber-300 rounded-2xl p-5 [@media(max-height:450px)]:p-3 gap-3 [@media(max-height:450px)]:gap-1.5 shadow-2xl">
            <h2
              className="text-2xl sm:text-3xl font-black text-amber-300 text-center"
              style={{fontFamily: THEME.displayFont}}>
              How to Play 👑
            </h2>
            <div className="w-full space-y-2 text-xs text-pink-100">
              <div className="rounded-xl bg-[#261130] border border-pink-300/30 p-2.5">
                <div className="font-extrabold text-amber-300">
                  Chapter 1 · The Hidden Gifts House (First-Person)
                </div>
                <p className="mt-0.5">
                  {isMobile
                    ? 'Move with the left joystick and drag the screen to look around all 5 rooms. Her 8 favorite gifts are hidden inside and behind furniture with no markers — tap any gift (or press FIND up close) to pick it up!'
                    : 'Walk with WASD / Arrows and drag the mouse (or Q/C) to look around all 5 rooms. Her 8 favorite gifts are hidden inside and behind furniture with no markers — click any gift (or press Space / E up close) to pick it up!'}{' '}
                  Bring each gift to Siyanchee on her throne and spot all 6 hidden
                  secret keepsakes!
                </p>
              </div>
              <div className="rounded-xl bg-[#261130] border border-pink-300/30 p-2.5">
                <div className="font-extrabold text-amber-300">
                  Chapter 2 · The Golden Mine &amp; Secret Bedroom
                </div>
                <p className="mt-0.5">
                  Walk freely around the mine and into Siyana&apos;s cozy bedroom
                  while she sleeps! Mine gold at the vein, buy upgrades &amp;
                  gifts at the Boutique, then sneak through the archway and place
                  each gift secretly underneath her bed (hide the Rose-Gold Aero
                  Styler to finish)!
                </p>
              </div>
              <div className="rounded-xl bg-[#261130] border border-pink-300/30 p-2.5">
                <div className="font-extrabold text-amber-300">
                  Chapter 3 · Starry Birthday Rooftop (First-Person)
                </div>
                <p className="mt-0.5">
                  Slide left and right to catch falling hearts &amp; treats to
                  fill the Love Meter while dodging gentle storm clouds. Drag to
                  look up and tap shooting stars for secret wishes, then blow out
                  the candles!
                </p>
              </div>
            </div>
            <button
              type="button"
              autoFocus
              onClick={() => {
                gameAudio.playCrispClick();
                setIsHowToPlayOpen(false);
              }}
              className="w-full min-h-[48px] px-4 py-2.5 rounded-full bg-gradient-to-r from-pink-400 to-amber-300 text-[#2b1433] font-black text-base">
              Close
            </button>
          </div>
        </MenuOverlay>
      )}

      {/* ================================================================== */}
      {/* CHAPTER COMPLETE CELEBRATION OVERLAY (LEVELS 1 & 2)                */}
      {/* ================================================================== */}
      {gameState.status === 'LEVEL_COMPLETE' && (
        <MenuOverlay
          tone="victory"
          zIndex={40}
          backdropClassName="bg-[#24112c]/85">
          <FloatingPastelCelebration />
          <div className="relative z-10 w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col items-center bg-[#34193f] border-2 border-amber-300 rounded-2xl p-5 [@media(max-height:450px)]:p-3 gap-3 [@media(max-height:450px)]:gap-1.5 shadow-2xl">
            <h2
              className="text-3xl sm:text-4xl [@media(max-height:450px)]:text-2xl leading-tight font-black text-amber-300 text-center"
              style={{fontFamily: THEME.displayFont}}>
              Chapter {gameState.level} Complete! 🎉
            </h2>
            <p className="text-xs sm:text-sm text-pink-100 text-center">
              {gameState.level === 1
                ? 'Siyanchee loved every single hidden gift in her throne room! Ready to mine glittering gold while she sleeps?'
                : 'You secretly tucked the Rose-Gold Aero Styler right under Siyana’s bed! Up to the starry birthday rooftop we go!'}
            </p>
            <div className="rounded-xl bg-[#261130] border border-pink-300/35 px-4 py-2 text-xs font-bold text-amber-200">
              Score: {gameState.score} · Secrets in Chapter: {secretsLabel}
            </div>
            <button
              type="button"
              autoFocus
              onClick={handleNextChapter}
              className="w-full min-h-[48px] px-4 py-2.5 rounded-full bg-gradient-to-r from-pink-400 to-amber-300 hover:from-pink-300 hover:to-amber-200 text-[#2b1433] font-black text-base sm:text-lg flex items-center justify-center gap-2">
              <Play size={20} />
              Continue to Chapter {gameState.level + 1}
            </button>
          </div>
        </MenuOverlay>
      )}

      {/* ================================================================== */}
      {/* GRAND FINALE VICTORY SCREEN + PERSONAL MESSAGE + FINAL SECRET      */}
      {/* ================================================================== */}
      {gameState.status === 'VICTORY' && (
        <MenuOverlay
          tone="victory"
          zIndex={40}
          backdropClassName="bg-[#1b0c29]/88">
          <FloatingPastelCelebration />
          <div className="relative z-10 w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col items-center bg-[#34193f] border-2 border-amber-300 rounded-2xl p-5 [@media(max-height:450px)]:p-3 gap-3 [@media(max-height:450px)]:gap-1.5 shadow-2xl">
            <div className="flex items-center gap-1.5 text-amber-300 font-black text-xs uppercase tracking-widest [@media(max-height:450px)]:hidden">
              <Trophy size={16} /> Happy Birthday Siyanchee <Trophy size={16} />
            </div>
            <h2
              className="text-2xl sm:text-3xl [@media(max-height:450px)]:text-xl leading-tight font-black text-center bg-gradient-to-r from-pink-200 via-amber-200 to-purple-200 bg-clip-text text-transparent"
              style={{fontFamily: THEME.displayFont}}>
              Happy Birthday, {QUEST_CONFIG.nickname}! 👑🎂
            </h2>

            {/* Heartfelt Editable Personal Message */}
            <div className="w-full rounded-xl bg-[#fff8f0] text-[#4a1d3f] p-3 border-2 border-pink-300 text-xs sm:text-sm leading-relaxed font-semibold shadow-inner">
              <p>{QUEST_CONFIG.PERSONAL_MESSAGE}</p>
              <p className="mt-2 text-right font-extrabold text-pink-600">
                {QUEST_CONFIG.PERSONAL_SIGN_OFF}
              </p>
            </div>

            {/* Post-Finale Secret Interaction */}
            {!finalSecretRevealed ? (
              <button
                type="button"
                onClick={() => {
                  gameAudio.playPowerupChime();
                  setFinalSecretRevealed(true);
                }}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#4a2359] hover:bg-[#5c2c6e] border border-amber-300/70 text-amber-200 font-extrabold text-xs">
                ✨ Tap here for one last birthday secret... 💌
              </button>
            ) : (
              <div className="w-full rounded-xl bg-[#4a2359] border border-amber-300 p-2.5 text-xs text-pink-100">
                <div className="font-extrabold text-amber-300 mb-0.5">
                  {QUEST_CONFIG.finalSecretTitle}
                </div>
                <p>{QUEST_CONFIG.finalSecretMessage}</p>
              </div>
            )}

            <div className="text-xs font-bold text-pink-200">
              Total Score: <span className="text-amber-300">{gameState.score}</span>
            </div>

            <button
              type="button"
              autoFocus
              onClick={resetGame}
              className="w-full min-h-[48px] px-4 py-2.5 rounded-full bg-gradient-to-r from-pink-400 to-amber-300 hover:from-pink-300 hover:to-amber-200 text-[#2b1433] font-black text-base sm:text-lg flex items-center justify-center gap-2">
              <RotateCw size={18} />
              Replay Birthday Quest
            </button>
          </div>
        </MenuOverlay>
      )}
    </div>
  );
}
