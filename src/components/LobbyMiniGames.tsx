import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  Flame,
  Gamepad2,
  Heart,
  Play,
  RotateCcw,
  Trophy,
  Zap,
} from 'lucide-react';
import type { Translations } from '../i18n/translations';
import type { VocabItem } from '../types';
import { playTone } from '../utils/sound';

interface LobbyMiniGamesProps {
  active: boolean;
  vocabItems?: VocabItem[];
  packageId?: string;
  soundEnabled: boolean;
  t: Translations;
}

type MiniGameId = 'flappy' | 'runner' | 'reflex';
type PlayState = 'TITLE_MENU' | 'PLAYING' | 'GAME_OVER';

const HIGH_SCORE_STORAGE_KEY = 'avox_lobby_minigame_scores_v1';

interface StoredHighScores {
  flappy: number;
  runner: number;
  reflex: number;
}

const FALLBACK_REFLEX_PAIRS: Array<{ term: string; translation: string }> = [
  { term: 'el café', translation: 'káva' },
  { term: 'la lumière', translation: 'světlo' },
  { term: 'der Gipfel', translation: 'vrchol' },
  { term: 'the bridge', translation: 'most' },
  { term: 'la llave', translation: 'klíč' },
  { term: 'le voyage', translation: 'cesta' },
  { term: 'morning', translation: 'ráno' },
  { term: 'der Bahnhof', translation: 'nádraží' },
  { term: 'el tiempo', translation: 'počasí' },
  { term: 'library', translation: 'knihovna' },
  { term: 'la forêt', translation: 'les' },
  { term: 'il treno', translation: 'vlak' },
  { term: 'thunder', translation: 'bouřka' },
  { term: 'das Fenster', translation: 'okno' },
  { term: 'la montaña', translation: 'hora' },
  { term: 'mirror', translation: 'zrcadlo' },
  { term: 'l’étoile', translation: 'hvězda' },
  { term: 'harvest', translation: 'sklizeň' },
];

function readHighScores(): StoredHighScores {
  try {
    const raw = localStorage.getItem(HIGH_SCORE_STORAGE_KEY);
    if (!raw) return { flappy: 0, runner: 0, reflex: 0 };
    const parsed = JSON.parse(raw) as Partial<StoredHighScores>;
    return {
      flappy: Number(parsed.flappy) || 0,
      runner: Number(parsed.runner) || 0,
      reflex: Number(parsed.reflex) || 0,
    };
  } catch {
    return { flappy: 0, runner: 0, reflex: 0 };
  }
}

function saveHighScore(game: MiniGameId, score: number): StoredHighScores {
  const current = readHighScores();
  const next = {
    ...current,
    [game]: Math.max(current[game], score),
  };
  try {
    localStorage.setItem(HIGH_SCORE_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage error
  }
  return next;
}

function drawAvoxCanvasMark(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  angleRad = 0
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angleRad);
  const s = size / 24;
  ctx.scale(s, s);
  ctx.translate(-18, -18);

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Left diagonal stroke of A
  ctx.strokeStyle = '#f5f7f5';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(4.5, 29);
  ctx.lineTo(15.5, 7);
  ctx.lineTo(22.5, 21.5);
  ctx.stroke();

  // Right V stroke
  ctx.beginPath();
  ctx.moveTo(19, 14);
  ctx.lineTo(24.5, 27);
  ctx.lineTo(32, 7);
  ctx.stroke();

  // Central O ring in lime
  ctx.strokeStyle = '#b8e946';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(17.5, 19.5, 5.4, 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();
}

/* ============================================================================
 * 1. FLAPPY AVOX (Canvas 60fps)
 * ==========================================================================*/
interface GatePipe {
  x: number;
  gapY: number;
  gapH: number;
  passed: boolean;
}

const FlappyAvoxGame: React.FC<{
  active: boolean;
  bestScore: number;
  soundEnabled: boolean;
  t: Translations;
  onBestScore: (score: number) => void;
}> = ({ active, bestScore, soundEnabled, t, onBestScore }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [score, setScore] = useState(0);

  const stateRef = useRef<PlayState>('TITLE_MENU');
  const scoreRef = useRef(0);
  const birdYRef = useRef(125);
  const birdVyRef = useRef(0);
  const pipesRef = useRef<GatePipe[]>([]);
  const groundOffsetRef = useRef(0);
  const spawnTimerRef = useRef(0);

  const W = 560;
  const H = 260;
  const GROUND_H = 26;
  const BIRD_X = 112;
  const BIRD_R = 13;

  const resetWorld = useCallback(() => {
    birdYRef.current = 122;
    birdVyRef.current = 0;
    pipesRef.current = [];
    groundOffsetRef.current = 0;
    spawnTimerRef.current = 0.25;
    scoreRef.current = 0;
    setScore(0);
  }, []);

  const flap = useCallback(() => {
    if (!active) return;
    if (stateRef.current === 'TITLE_MENU') {
      resetWorld();
      stateRef.current = 'PLAYING';
      setGameState('PLAYING');
      birdVyRef.current = -275;
      playTone('pop', soundEnabled);
      return;
    }
    if (stateRef.current === 'PLAYING') {
      birdVyRef.current = -275;
      playTone('pop', soundEnabled);
    }
  }, [active, resetWorld, soundEnabled]);

  const restartGame = useCallback(() => {
    resetWorld();
    stateRef.current = 'PLAYING';
    setGameState('PLAYING');
    birdVyRef.current = -275;
    playTone('pop', soundEnabled);
  }, [resetWorld, soundEnabled]);

  useEffect(() => {
    if (!active || gameState !== 'PLAYING') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        flap();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [active, gameState, flap]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !active) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = W * dpr;
    canvas.height = H * dpr;

    let rafId = 0;
    let lastTs = performance.now();

    const drawFrame = (now: number) => {
      const dt = Math.min(0.035, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      if (stateRef.current === 'PLAYING') {
        const speed = 152 + Math.min(70, scoreRef.current * 2.5);
        birdVyRef.current += 760 * dt;
        birdYRef.current += birdVyRef.current * dt;
        groundOffsetRef.current = (groundOffsetRef.current + speed * dt) % 36;

        spawnTimerRef.current -= dt;
        if (spawnTimerRef.current <= 0) {
          const gapH = Math.max(82, 108 - scoreRef.current * 0.9);
          const minGapY = 56;
          const maxGapY = H - GROUND_H - gapH - 36;
          const gapY = minGapY + Math.random() * Math.max(10, maxGapY - minGapY);
          pipesRef.current.push({
            x: W + 36,
            gapY,
            gapH,
            passed: false,
          });
          spawnTimerRef.current = 1.55;
        }

        let crashed = false;
        const pipes = pipesRef.current;
        for (let i = pipes.length - 1; i >= 0; i--) {
          const p = pipes[i];
          p.x -= speed * dt;

          if (!p.passed && p.x + 24 < BIRD_X) {
            p.passed = true;
            scoreRef.current += 1;
            setScore(scoreRef.current);
            playTone('correct', soundEnabled);
          }

          const pipeW = 42;
          if (BIRD_X + BIRD_R - 2 > p.x && BIRD_X - BIRD_R + 2 < p.x + pipeW) {
            if (birdYRef.current - BIRD_R + 2 < p.gapY || birdYRef.current + BIRD_R - 2 > p.gapY + p.gapH) {
              crashed = true;
            }
          }

          if (p.x < -60) {
            pipes.splice(i, 1);
          }
        }

        if (birdYRef.current - BIRD_R < 0) {
          birdYRef.current = BIRD_R;
          birdVyRef.current = 0;
        }
        if (birdYRef.current + BIRD_R >= H - GROUND_H) {
          birdYRef.current = H - GROUND_H - BIRD_R;
          crashed = true;
        }

        if (crashed) {
          stateRef.current = 'GAME_OVER';
          setGameState('GAME_OVER');
          onBestScore(scoreRef.current);
          playTone('wrong', soundEnabled);
        }
      } else if (stateRef.current === 'TITLE_MENU') {
        birdYRef.current = 122 + Math.sin(now * 0.004) * 6;
        groundOffsetRef.current = (groundOffsetRef.current + 60 * dt) % 36;
      }

      // Render frame
      ctx.save();
      ctx.scale(dpr, dpr);

      // Forest emerald sky backdrop
      const grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, '#0d2b22');
      grad.addColorStop(1, '#164436');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);

      // Subtle grid lines
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
      ctx.lineWidth = 1;
      for (let gx = 0; gx < W; gx += 40) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, H - GROUND_H);
        ctx.stroke();
      }

      // Geometric gates
      for (const p of pipesRef.current) {
        const pipeW = 42;
        ctx.fillStyle = '#1d5645';
        ctx.strokeStyle = 'rgba(255,255,255,0.16)';
        ctx.lineWidth = 1;

        // Top pipe
        ctx.fillRect(p.x, 0, pipeW, p.gapY);
        ctx.strokeRect(p.x, 0, pipeW, p.gapY);
        // Bottom pipe
        const bottomH = H - GROUND_H - (p.gapY + p.gapH);
        ctx.fillRect(p.x, p.gapY + p.gapH, pipeW, bottomH);
        ctx.strokeRect(p.x, p.gapY + p.gapH, pipeW, bottomH);

        // Crisp lime gate rim caps
        ctx.fillStyle = '#b8e946';
        ctx.fillRect(p.x - 2, p.gapY - 7, pipeW + 4, 7);
        ctx.fillRect(p.x - 2, p.gapY + p.gapH, pipeW + 4, 7);
      }

      // Scrolling track ground
      ctx.fillStyle = '#0a221b';
      ctx.fillRect(0, H - GROUND_H, W, GROUND_H);
      ctx.fillStyle = '#7ce8a8';
      ctx.fillRect(0, H - GROUND_H, W, 2);

      ctx.fillStyle = 'rgba(124, 232, 168, 0.22)';
      for (let rx = -groundOffsetRef.current; rx < W; rx += 36) {
        ctx.fillRect(rx, H - GROUND_H + 10, 16, 3);
      }

      // AVOX Monogram Player
      const tilt = Math.max(-0.42, Math.min(0.55, birdVyRef.current / 520));
      ctx.fillStyle = 'rgba(13, 43, 34, 0.9)';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(BIRD_X, birdYRef.current, BIRD_R + 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      drawAvoxCanvasMark(ctx, BIRD_X, birdYRef.current, 19, tilt);

      ctx.restore();
      rafId = window.requestAnimationFrame(drawFrame);
    };

    rafId = window.requestAnimationFrame(drawFrame);
    return () => window.cancelAnimationFrame(rafId);
  }, [active, onBestScore, soundEnabled]);

  const mg = t.liveArena.miniGames;

  return (
    <div className="space-y-3" data-testid="minigame-flappy">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
        <span className="text-[#466358]">{mg.flappyHint}</span>
        <div className="flex items-center gap-3 tabular-nums">
          <span className="text-[#0f2e24]">
            {mg.scoreLabel}: <strong>{score}</strong>
          </span>
          <span className="text-[#1d5645]">
            {mg.bestLabel}: <strong>{Math.max(bestScore, score)}</strong>
          </span>
        </div>
      </div>

      <div className="relative overflow-hidden rounded-2xl border border-[#10352a]/15 bg-[#0d2b22] select-none">
        <canvas
          ref={canvasRef}
          onPointerDown={(e) => {
            e.preventDefault();
            flap();
          }}
          style={{ touchAction: 'manipulation' }}
          className="block aspect-[560/260] w-full cursor-pointer"
        />

        {gameState === 'TITLE_MENU' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0d2b22]/55 p-4 text-center backdrop-blur-[2px]">
            <p className="text-base font-bold text-[#f5f7f5]">{mg.flappyTitle}</p>
            <button
              type="button"
              data-testid="flappy-start-btn"
              onClick={flap}
              className="btn-pill-lime mt-3 inline-flex min-h-[42px] items-center gap-2 px-5 py-2 text-xs font-bold"
            >
              <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              <span>{mg.flappyStartBtn}</span>
            </button>
          </div>
        )}

        {gameState === 'GAME_OVER' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0d2b22]/80 p-4 text-center backdrop-blur-xs">
            <p className="text-lg font-extrabold text-[#f5f7f5] tabular-nums">
              {mg.scoreLabel}: {score}
            </p>
            <p className="mt-0.5 text-xs font-medium text-[#7ce8a8] tabular-nums">
              {mg.bestLabel}: {Math.max(bestScore, score)}
            </p>
            <button
              type="button"
              data-testid="flappy-restart-btn"
              onClick={restartGame}
              className="btn-pill-lime mt-3 inline-flex min-h-[42px] items-center gap-2 px-5 py-2 text-xs font-bold"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{mg.playAgainBtn}</span>
            </button>
          </div>
        )}
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            if (gameState === 'GAME_OVER') restartGame();
            else flap();
          }}
          style={{ touchAction: 'manipulation' }}
          className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#10352a]/15 bg-[#f2f7f4] px-4 py-2 text-xs font-bold text-[#0f2e24] active:scale-[0.98] sm:w-auto"
        >
          <ArrowUp className="h-4 w-4 text-[#1d5645]" aria-hidden="true" />
          <span>{gameState === 'GAME_OVER' ? mg.playAgainBtn : mg.flappyFlapBtn}</span>
        </button>
      </div>
    </div>
  );
};

/* ============================================================================
 * 2. AVOX RUNNER (Chrome Dino Style Canvas 60fps)
 * ==========================================================================*/
interface RunnerObstacle {
  x: number;
  w: number;
  h: number;
  yFromGround: number; // 0 = ground block, >0 = overhead barrier to duck under
}

const AvoxRunnerGame: React.FC<{
  active: boolean;
  bestScore: number;
  soundEnabled: boolean;
  t: Translations;
  onBestScore: (score: number) => void;
}> = ({ active, bestScore, soundEnabled, t, onBestScore }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [score, setScore] = useState(0);

  const stateRef = useRef<PlayState>('TITLE_MENU');
  const distRef = useRef(0);
  const scoreRef = useRef(0);
  const playerYRef = useRef(0); // Height above ground (0 = grounded)
  const playerVyRef = useRef(0);
  const duckingRef = useRef(false);
  const obstaclesRef = useRef<RunnerObstacle[]>([]);
  const spawnDistRef = useRef(180);

  const W = 560;
  const H = 220;
  const GROUND_Y = 186;
  const PLAYER_X = 76;

  const resetRunner = useCallback(() => {
    distRef.current = 0;
    scoreRef.current = 0;
    playerYRef.current = 0;
    playerVyRef.current = 0;
    duckingRef.current = false;
    obstaclesRef.current = [];
    spawnDistRef.current = 190;
    setScore(0);
  }, []);

  const triggerJump = useCallback(() => {
    if (!active) return;
    if (stateRef.current === 'TITLE_MENU') {
      resetRunner();
      stateRef.current = 'PLAYING';
      setGameState('PLAYING');
      playerVyRef.current = 430;
      playTone('pop', soundEnabled);
      return;
    }
    if (stateRef.current === 'PLAYING' && playerYRef.current <= 2) {
      playerVyRef.current = 430;
      duckingRef.current = false;
      playTone('pop', soundEnabled);
    }
  }, [active, resetRunner, soundEnabled]);

  const restartRunner = useCallback(() => {
    resetRunner();
    stateRef.current = 'PLAYING';
    setGameState('PLAYING');
    playTone('pop', soundEnabled);
  }, [resetRunner, soundEnabled]);

  useEffect(() => {
    if (!active || gameState !== 'PLAYING') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        triggerJump();
      } else if (e.code === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        duckingRef.current = true;
        if (playerYRef.current > 0) {
          playerVyRef.current = Math.min(playerVyRef.current, -240);
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        duckingRef.current = false;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [active, gameState, triggerJump]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !active) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = W * dpr;
    canvas.height = H * dpr;

    let rafId = 0;
    let lastTs = performance.now();

    const drawFrame = (now: number) => {
      const dt = Math.min(0.035, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      if (stateRef.current === 'PLAYING') {
        const speed = 250 + Math.min(230, scoreRef.current * 0.45);
        const dx = speed * dt;
        distRef.current += dx;

        const nextScore = Math.floor(distRef.current / 22);
        if (nextScore !== scoreRef.current) {
          scoreRef.current = nextScore;
          setScore(nextScore);
        }

        // Player jump physics
        const gravity = duckingRef.current && playerYRef.current > 0 ? 1950 : 1220;
        playerVyRef.current -= gravity * dt;
        playerYRef.current += playerVyRef.current * dt;
        if (playerYRef.current <= 0) {
          playerYRef.current = 0;
          playerVyRef.current = 0;
        }

        // Spawn obstacles
        spawnDistRef.current -= dx;
        if (spawnDistRef.current <= 0) {
          const isOverhead = scoreRef.current >= 35 && Math.random() < 0.34;
          if (isOverhead) {
            obstaclesRef.current.push({
              x: W + 30,
              w: 38,
              h: 22,
              yFromGround: 28, // Clears when ducking (duck height 20px), hits standing (34px)
            });
          } else {
            const tall = Math.random() < 0.45;
            obstaclesRef.current.push({
              x: W + 30,
              w: tall ? 22 : 30,
              h: tall ? 38 : 26,
              yFromGround: 0,
            });
          }
          const minGap = Math.max(185, 290 - scoreRef.current * 0.3);
          spawnDistRef.current = minGap + Math.random() * 150;
        }

        const pW = duckingRef.current ? 32 : 26;
        const pH = duckingRef.current ? 20 : 34;
        const pLeft = PLAYER_X - pW / 2 + 3;
        const pRight = PLAYER_X + pW / 2 - 3;
        const pBottom = GROUND_Y - playerYRef.current;
        const pTop = pBottom - pH + 3;

        let crashed = false;
        const obs = obstaclesRef.current;
        for (let i = obs.length - 1; i >= 0; i--) {
          const o = obs[i];
          o.x -= dx;

          const oLeft = o.x + 2;
          const oRight = o.x + o.w - 2;
          const oBottom = GROUND_Y - o.yFromGround;
          const oTop = oBottom - o.h;

          if (pRight > oLeft && pLeft < oRight && pBottom > oTop && pTop < oBottom) {
            crashed = true;
          }

          if (o.x + o.w < -40) {
            obs.splice(i, 1);
          }
        }

        if (crashed) {
          stateRef.current = 'GAME_OVER';
          setGameState('GAME_OVER');
          onBestScore(scoreRef.current);
          playTone('wrong', soundEnabled);
        }
      }

      // Render frame
      ctx.save();
      ctx.scale(dpr, dpr);

      const grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, '#0d2b22');
      grad.addColorStop(1, '#164436');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);

      // Subtle track line & dashes
      ctx.fillStyle = '#0a221b';
      ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
      ctx.fillStyle = '#7ce8a8';
      ctx.fillRect(0, GROUND_Y, W, 2);

      const dashOffset = distRef.current % 48;
      ctx.fillStyle = 'rgba(124, 232, 168, 0.25)';
      for (let gx = -dashOffset; gx < W; gx += 48) {
        ctx.fillRect(gx, GROUND_Y + 12, 18, 3);
      }

      // Obstacles
      for (const o of obstaclesRef.current) {
        const oTop = GROUND_Y - o.yFromGround - o.h;
        if (o.yFromGround > 0) {
          // Overhead drone gate
          ctx.fillStyle = '#1d5645';
          ctx.strokeStyle = '#7ce8a8';
          ctx.lineWidth = 1.5;
          ctx.fillRect(o.x, oTop, o.w, o.h);
          ctx.strokeRect(o.x, oTop, o.w, o.h);
          ctx.fillStyle = '#b8e946';
          ctx.fillRect(o.x + 6, oTop + o.h - 5, o.w - 12, 3);
        } else {
          // Ground geometric hurdle
          ctx.fillStyle = '#b8e946';
          ctx.fillRect(o.x, oTop, o.w, o.h);
          ctx.fillStyle = '#0d2b22';
          ctx.fillRect(o.x + 4, oTop + 5, Math.max(4, o.w - 8), Math.max(4, o.h - 10));
        }
      }

      // Player runner sprite (geometric AVOX badge)
      const isDuck = duckingRef.current && stateRef.current === 'PLAYING';
      const pW = isDuck ? 34 : 28;
      const pH = isDuck ? 20 : 34;
      const bob =
        stateRef.current === 'PLAYING' && playerYRef.current <= 1
          ? Math.sin(distRef.current * 0.14) * 2
          : 0;
      const centerX = PLAYER_X;
      const centerY = GROUND_Y - playerYRef.current - pH / 2 + bob;

      ctx.fillStyle = 'rgba(255,255,255,0.1)';
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(centerX - pW / 2, centerY - pH / 2, pW, pH, 8);
      ctx.fill();
      ctx.stroke();

      drawAvoxCanvasMark(ctx, centerX, centerY, isDuck ? 14 : 20, isDuck ? 0.18 : 0);

      ctx.restore();
      rafId = window.requestAnimationFrame(drawFrame);
    };

    rafId = window.requestAnimationFrame(drawFrame);
    return () => window.cancelAnimationFrame(rafId);
  }, [active, onBestScore, soundEnabled]);

  const mg = t.liveArena.miniGames;

  return (
    <div className="space-y-3" data-testid="minigame-runner">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
        <span className="text-[#466358]">{mg.runnerHint}</span>
        <div className="flex items-center gap-3 tabular-nums">
          <span className="text-[#0f2e24]">
            {mg.scoreLabel}: <strong>{score}</strong>
          </span>
          <span className="text-[#1d5645]">
            {mg.bestLabel}: <strong>{Math.max(bestScore, score)}</strong>
          </span>
        </div>
      </div>

      <div className="relative overflow-hidden rounded-2xl border border-[#10352a]/15 bg-[#0d2b22] select-none">
        <canvas
          ref={canvasRef}
          onPointerDown={(e) => {
            e.preventDefault();
            triggerJump();
          }}
          style={{ touchAction: 'manipulation' }}
          className="block aspect-[560/220] w-full cursor-pointer"
        />

        {gameState === 'TITLE_MENU' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0d2b22]/55 p-4 text-center backdrop-blur-[2px]">
            <p className="text-base font-bold text-[#f5f7f5]">{mg.runnerTitle}</p>
            <button
              type="button"
              data-testid="runner-start-btn"
              onClick={triggerJump}
              className="btn-pill-lime mt-3 inline-flex min-h-[42px] items-center gap-2 px-5 py-2 text-xs font-bold"
            >
              <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              <span>{mg.runnerStartBtn}</span>
            </button>
          </div>
        )}

        {gameState === 'GAME_OVER' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0d2b22]/80 p-4 text-center backdrop-blur-xs">
            <p className="text-lg font-extrabold text-[#f5f7f5] tabular-nums">
              {mg.scoreLabel}: {score}
            </p>
            <p className="mt-0.5 text-xs font-medium text-[#7ce8a8] tabular-nums">
              {mg.bestLabel}: {Math.max(bestScore, score)}
            </p>
            <button
              type="button"
              data-testid="runner-restart-btn"
              onClick={restartRunner}
              className="btn-pill-lime mt-3 inline-flex min-h-[42px] items-center gap-2 px-5 py-2 text-xs font-bold"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{mg.playAgainBtn}</span>
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            duckingRef.current = true;
            if (playerYRef.current > 0) {
              playerVyRef.current = Math.min(playerVyRef.current, -240);
            }
          }}
          onPointerUp={() => {
            duckingRef.current = false;
          }}
          onPointerLeave={() => {
            duckingRef.current = false;
          }}
          onPointerCancel={() => {
            duckingRef.current = false;
          }}
          style={{ touchAction: 'manipulation' }}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#10352a]/15 bg-[#f2f7f4] px-4 py-2 text-xs font-bold text-[#0f2e24] active:scale-[0.98]"
        >
          <ArrowDown className="h-4 w-4 text-[#1d5645]" aria-hidden="true" />
          <span>{mg.runnerDuckBtn}</span>
        </button>

        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            if (gameState === 'GAME_OVER') restartRunner();
            else triggerJump();
          }}
          style={{ touchAction: 'manipulation' }}
          className="btn-pill-lime inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-bold"
        >
          <ArrowUp className="h-4 w-4" aria-hidden="true" />
          <span>{gameState === 'GAME_OVER' ? mg.playAgainBtn : mg.runnerJumpBtn}</span>
        </button>
      </div>
    </div>
  );
};

/* ============================================================================
 * 3. REFLEX SLOVÍČKO (60fps Falling Translation Catch)
 * ==========================================================================*/
interface ReflexTile {
  id: string;
  lane: 0 | 1 | 2;
  label: string;
  isCorrect: boolean;
  offsetY: number;
}

interface ReflexWave {
  waveId: number;
  promptTerm: string;
  tiles: ReflexTile[];
}

const ReflexVocabGame: React.FC<{
  active: boolean;
  pairs: Array<{ term: string; translation: string }>;
  bestScore: number;
  soundEnabled: boolean;
  t: Translations;
  onBestScore: (score: number) => void;
}> = ({ active, pairs, bestScore, soundEnabled, t, onBestScore }) => {
  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [lives, setLives] = useState(3);
  const [wave, setWave] = useState<ReflexWave | null>(null);
  const [flashStatus, setFlashStatus] = useState<'hit' | 'miss' | null>(null);

  const arenaRef = useRef<HTMLDivElement>(null);
  const tileElRefs = useRef<Array<HTMLButtonElement | null>>([null, null, null]);
  const stateRef = useRef<PlayState>('TITLE_MENU');
  const scoreRef = useRef(0);
  const comboRef = useRef(0);
  const livesRef = useRef(3);
  const waveYRef = useRef<number[]>([0, -14, -28]);
  const waveIdRef = useRef(0);
  const activeWaveRef = useRef<ReflexWave | null>(null);

  const ARENA_H = 250;
  const HAZARD_Y = 202;

  const buildNextWave = useCallback(() => {
    const pool = pairs.length >= 3 ? pairs : FALLBACK_REFLEX_PAIRS;
    const targetIdx = Math.floor(Math.random() * pool.length);
    const target = pool[targetIdx];

    const distractorCandidates = pool.filter(
      (item, idx) =>
        idx !== targetIdx &&
        item.translation.trim().toLowerCase() !== target.translation.trim().toLowerCase()
    );
    const shuffledDistractors = [...distractorCandidates].sort(() => Math.random() - 0.5);
    const chosen = [
      { label: target.translation, isCorrect: true },
      { label: shuffledDistractors[0]?.translation ?? 'klíč', isCorrect: false },
      { label: shuffledDistractors[1]?.translation ?? 'most', isCorrect: false },
    ].sort(() => Math.random() - 0.5);

    const offsets = [0, -16, -8].sort(() => Math.random() - 0.5);
    waveIdRef.current += 1;

    const nextWave: ReflexWave = {
      waveId: waveIdRef.current,
      promptTerm: target.term,
      tiles: chosen.map((c, idx) => ({
        id: `w${waveIdRef.current}-l${idx}`,
        lane: idx as 0 | 1 | 2,
        label: c.label,
        isCorrect: c.isCorrect,
        offsetY: offsets[idx],
      })),
    };

    waveYRef.current = nextWave.tiles.map((tile) => tile.offsetY);
    activeWaveRef.current = nextWave;
    setWave(nextWave);
  }, [pairs]);

  const startGame = useCallback(() => {
    scoreRef.current = 0;
    comboRef.current = 0;
    livesRef.current = 3;
    setScore(0);
    setCombo(0);
    setLives(3);
    setFlashStatus(null);
    stateRef.current = 'PLAYING';
    setGameState('PLAYING');
    buildNextWave();
    playTone('pop', soundEnabled);
  }, [buildNextWave, soundEnabled]);

  const handleTileTap = useCallback(
    (tile: ReflexTile) => {
      if (!active || stateRef.current !== 'PLAYING') return;
      if (!activeWaveRef.current) return;

      if (tile.isCorrect) {
        const nextCombo = comboRef.current + 1;
        const pts = 10 + Math.min(25, (nextCombo - 1) * 5);
        comboRef.current = nextCombo;
        scoreRef.current += pts;
        setCombo(nextCombo);
        setScore(scoreRef.current);
        setFlashStatus('hit');
        playTone('correct', soundEnabled);
        window.setTimeout(() => setFlashStatus(null), 180);
        buildNextWave();
      } else {
        comboRef.current = 0;
        const nextLives = Math.max(0, livesRef.current - 1);
        livesRef.current = nextLives;
        setCombo(0);
        setLives(nextLives);
        setFlashStatus('miss');
        playTone('wrong', soundEnabled);
        window.setTimeout(() => setFlashStatus(null), 220);

        if (nextLives <= 0) {
          stateRef.current = 'GAME_OVER';
          setGameState('GAME_OVER');
          onBestScore(scoreRef.current);
        } else {
          buildNextWave();
        }
      }
    },
    [active, buildNextWave, onBestScore, soundEnabled]
  );

  // Desktop 1 / 2 / 3 quick catch
  useEffect(() => {
    if (!active || gameState !== 'PLAYING') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '1' || e.key === '2' || e.key === '3') {
        const laneIdx = Number(e.key) - 1;
        const tile = activeWaveRef.current?.tiles[laneIdx];
        if (tile) {
          e.preventDefault();
          handleTileTap(tile);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, gameState, handleTileTap]);

  // 60fps RAF falling update via DOM transforms
  useEffect(() => {
    if (!active || gameState !== 'PLAYING') return;
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.035, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      if (stateRef.current === 'PLAYING' && activeWaveRef.current) {
        const fallSpeed = 52 + Math.min(72, scoreRef.current * 0.35);
        let anyHitBottom = false;

        for (let i = 0; i < 3; i++) {
          waveYRef.current[i] += fallSpeed * dt;
          const el = tileElRefs.current[i];
          if (el) {
            el.style.transform = `translate3d(0, ${waveYRef.current[i]}px, 0)`;
          }
          if (waveYRef.current[i] >= HAZARD_Y) {
            anyHitBottom = true;
          }
        }

        if (anyHitBottom) {
          comboRef.current = 0;
          const nextLives = Math.max(0, livesRef.current - 1);
          livesRef.current = nextLives;
          setCombo(0);
          setLives(nextLives);
          setFlashStatus('miss');
          playTone('wrong', soundEnabled);
          window.setTimeout(() => setFlashStatus(null), 220);

          if (nextLives <= 0) {
            stateRef.current = 'GAME_OVER';
            setGameState('GAME_OVER');
            onBestScore(scoreRef.current);
          } else {
            buildNextWave();
          }
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [active, gameState, buildNextWave, onBestScore, soundEnabled]);

  const mg = t.liveArena.miniGames;

  return (
    <div className="space-y-3" data-testid="minigame-reflex">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
        <span className="text-[#466358]">{mg.reflexHint}</span>
        <div className="flex items-center gap-3 tabular-nums">
          <span className="inline-flex items-center gap-1 text-[#0f2e24]">
            <Heart className="h-3.5 w-3.5 text-[#1d5645]" aria-hidden="true" />
            <span>
              {mg.livesLabel}: {lives}/3
            </span>
          </span>
          {combo >= 2 && (
            <span className="inline-flex items-center gap-1 text-[#1d5645]">
              <Flame className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{combo}×</span>
            </span>
          )}
          <span className="text-[#0f2e24]">
            {mg.scoreLabel}: <strong>{score}</strong>
          </span>
          <span className="text-[#1d5645]">
            {mg.bestLabel}: <strong>{Math.max(bestScore, score)}</strong>
          </span>
        </div>
      </div>

      <div
        ref={arenaRef}
        style={{ height: `${ARENA_H}px`, touchAction: 'manipulation' }}
        className={`relative overflow-hidden rounded-2xl border bg-[#0d2b22] select-none transition-colors ${
          flashStatus === 'hit'
            ? 'border-[#b8e946]'
            : flashStatus === 'miss'
              ? 'border-red-400'
              : 'border-[#10352a]/15'
        }`}
      >
        {/* Top Target Prompt Banner */}
        <div className="relative z-10 flex items-center justify-between gap-2 border-b border-white/12 bg-[#10352a]/95 px-4 py-2.5">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#7ce8a8]">
            {mg.reflexPromptPrefix}
          </span>
          <span
            data-testid="reflex-target-word"
            className="truncate text-base font-extrabold text-[#f5f7f5] sm:text-lg"
          >
            {wave?.promptTerm ?? 'el café'}
          </span>
        </div>

        {/* 3 Falling Lanes */}
        {gameState === 'PLAYING' && wave && (
          <div className="relative grid h-[200px] grid-cols-3 gap-2 px-2.5 pt-2">
            {wave.tiles.map((tile, idx) => (
              <div key={tile.id} className="relative h-full">
                <button
                  ref={(el) => {
                    tileElRefs.current[idx] = el;
                  }}
                  type="button"
                  data-testid={`reflex-tile-${idx}`}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    handleTileTap(tile);
                  }}
                  style={{
                    transform: `translate3d(0, ${tile.offsetY}px, 0)`,
                    touchAction: 'manipulation',
                  }}
                  className="flex min-h-[46px] w-full items-center justify-center rounded-xl border border-white/20 bg-[#164436] px-2 py-2 text-center text-xs font-bold text-[#f5f7f5] shadow-md transition-colors hover:border-[#b8e946] hover:bg-[#1d5645] active:scale-[0.97] sm:text-sm"
                >
                  <span className="line-clamp-2 break-words">{tile.label}</span>
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Bottom Hazard Threshold Line */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-2 border-t border-dashed border-[#b8e946]/45"
        />

        {gameState === 'TITLE_MENU' && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#0d2b22]/80 p-4 text-center backdrop-blur-[2px]">
            <p className="text-base font-bold text-[#f5f7f5]">{mg.reflexTitle}</p>
            <button
              type="button"
              data-testid="reflex-start-btn"
              onClick={startGame}
              className="btn-pill-lime mt-3 inline-flex min-h-[42px] items-center gap-2 px-5 py-2 text-xs font-bold"
            >
              <Zap className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{mg.reflexStartBtn}</span>
            </button>
          </div>
        )}

        {gameState === 'GAME_OVER' && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#0d2b22]/88 p-4 text-center backdrop-blur-xs">
            <p className="text-lg font-extrabold text-[#f5f7f5] tabular-nums">
              {mg.scoreLabel}: {score}
            </p>
            <p className="mt-0.5 text-xs font-medium text-[#7ce8a8] tabular-nums">
              {mg.bestLabel}: {Math.max(bestScore, score)}
            </p>
            <button
              type="button"
              data-testid="reflex-restart-btn"
              onClick={startGame}
              className="btn-pill-lime mt-3 inline-flex min-h-[42px] items-center gap-2 px-5 py-2 text-xs font-bold"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{mg.playAgainBtn}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

/* ============================================================================
 * LOBBY MINI-GAMES WIDGET WRAPPER
 * ==========================================================================*/
export const LobbyMiniGames: React.FC<LobbyMiniGamesProps> = ({
  active,
  vocabItems = [],
  packageId,
  soundEnabled,
  t,
}) => {
  const [expanded, setExpanded] = useState(true);
  const [selectedGame, setSelectedGame] = useState<MiniGameId>('flappy');
  const [highScores, setHighScores] = useState<StoredHighScores>(() => readHighScores());

  const handleBestScore = useCallback((game: MiniGameId, score: number) => {
    setHighScores(saveHighScore(game, score));
  }, []);

  const reflexPairs = useMemo(() => {
    const filtered = packageId
      ? vocabItems.filter((item) => item.packageId === packageId)
      : vocabItems;
    const source = filtered.length >= 3 ? filtered : vocabItems;
    const mapped = source
      .map((item) => ({
        term: item.term.trim(),
        translation: item.translation.trim(),
      }))
      .filter((p) => p.term && p.translation);
    return mapped.length >= 3 ? mapped : FALLBACK_REFLEX_PAIRS;
  }, [vocabItems, packageId]);

  const mg = t.liveArena.miniGames;
  const isGamesActive = active && expanded;

  return (
    <div
      data-testid="live-lobby-minigames"
      className="editorial-card mt-5 overflow-hidden p-4 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e6f0ec] text-[#0d2b22]">
            <Gamepad2 className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h4 className="text-base font-bold text-[#0f2e24]">{mg.widgetTitle}</h4>
            <p className="text-xs text-[#466358]">{mg.widgetSubtitle}</p>
          </div>
        </div>

        <button
          type="button"
          data-testid="lobby-minigames-toggle"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          className="btn-pill-outline inline-flex min-h-[40px] items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold whitespace-nowrap"
        >
          <span>{expanded ? mg.hideBtn : mg.showBtn}</span>
          {expanded ? (
            <ChevronUp className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </div>

      {expanded && (
        <div className="mt-4 space-y-4 border-t border-[#10352a]/12 pt-4">
          {/* Segmented Selector for the 3 Mini-Games */}
          <div
            role="tablist"
            aria-label={mg.widgetTitle}
            className="grid grid-cols-1 gap-2 rounded-2xl bg-[#f2f7f4] p-1.5 sm:grid-cols-3"
          >
            {(
              [
                { id: 'flappy', label: mg.flappyTitle, best: highScores.flappy },
                { id: 'runner', label: mg.runnerTitle, best: highScores.runner },
                { id: 'reflex', label: mg.reflexTitle, best: highScores.reflex },
              ] as const
            ).map((tab) => {
              const isSelected = selectedGame === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  data-testid={`minigame-tab-${tab.id}`}
                  onClick={() => setSelectedGame(tab.id)}
                  className={`flex min-h-[42px] items-center justify-between gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors whitespace-nowrap ${
                    isSelected
                      ? 'bg-[#0d2b22] text-[#f5f7f5] shadow-xs'
                      : 'text-[#466358] hover:bg-white/70 hover:text-[#0f2e24]'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`inline-flex items-center gap-1 font-mono-meta text-[11px] tabular-nums ${
                      isSelected ? 'text-[#b8e946]' : 'text-[#1d5645]'
                    }`}
                  >
                    <Trophy className="h-3 w-3" aria-hidden="true" />
                    {tab.best}
                  </span>
                </button>
              );
            })}
          </div>

          {selectedGame === 'flappy' && (
            <FlappyAvoxGame
              active={isGamesActive}
              bestScore={highScores.flappy}
              soundEnabled={soundEnabled}
              t={t}
              onBestScore={(score) => handleBestScore('flappy', score)}
            />
          )}

          {selectedGame === 'runner' && (
            <AvoxRunnerGame
              active={isGamesActive}
              bestScore={highScores.runner}
              soundEnabled={soundEnabled}
              t={t}
              onBestScore={(score) => handleBestScore('runner', score)}
            />
          )}

          {selectedGame === 'reflex' && (
            <ReflexVocabGame
              active={isGamesActive}
              pairs={reflexPairs}
              bestScore={highScores.reflex}
              soundEnabled={soundEnabled}
              t={t}
              onBestScore={(score) => handleBestScore('reflex', score)}
            />
          )}
        </div>
      )}
    </div>
  );
};
