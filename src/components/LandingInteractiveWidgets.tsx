import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Check,
  FlipHorizontal2,
  Flame,
  Radio,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trophy,
  Volume2,
  X,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion, type HTMLMotionProps } from 'motion/react';
import type { AppLanguage } from '../types';
import type { LandingStageId } from '../utils/zigZagScroll';
import { playTone, speakWord } from '../utils/sound';

/* -------------------------------------------------------------------------- */
/* 1. Magnetic Button                                                         */
/* -------------------------------------------------------------------------- */

interface MagneticButtonProps
  extends Omit<HTMLMotionProps<'button'>, 'children'> {
  children: React.ReactNode;
  strength?: number;
  uiSoundEnabled?: boolean;
  cursorLabel?: string;
}

export const MagneticButton: React.FC<MagneticButtonProps> = ({
  children,
  className = '',
  strength = 0.24,
  uiSoundEnabled = false,
  cursorLabel,
  onClick,
  ...rest
}) => {
  const prefersReduced = useReducedMotion();
  const btnRef = useRef<HTMLButtonElement>(null);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [finePointer, setFinePointer] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(hover: hover) and (pointer: fine)');
    const sync = () => setFinePointer(mq.matches);
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);

  const canMagnet = finePointer && !prefersReduced && !rest.disabled;

  const handleMouseMove = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (!canMagnet || !btnRef.current) return;
    const rect = btnRef.current.getBoundingClientRect();
    const dx = e.clientX - (rect.left + rect.width / 2);
    const dy = e.clientY - (rect.top + rect.height / 2);
    const clampedX = Math.max(-10, Math.min(10, dx * strength));
    const clampedY = Math.max(-8, Math.min(8, dy * strength));
    setOffset({ x: clampedX, y: clampedY });
  };

  const handleMouseLeave = () => {
    if (offset.x !== 0 || offset.y !== 0) {
      setOffset({ x: 0, y: 0 });
    }
  };

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    playTone('pop', uiSoundEnabled);
    onClick?.(e);
  };

  return (
    <motion.button
      ref={btnRef}
      data-cursor-label={cursorLabel}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      onClick={handleClick}
      animate={canMagnet ? { x: offset.x, y: offset.y } : undefined}
      whileTap={prefersReduced ? undefined : { scale: 0.96 }}
      transition={{ type: 'spring', stiffness: 380, damping: 24, mass: 0.45 }}
      className={className}
      {...rest}
    >
      {children}
    </motion.button>
  );
};

/* -------------------------------------------------------------------------- */
/* 2. Mini Audio Pronunciation Wave Button                                    */
/* -------------------------------------------------------------------------- */

interface MiniAudioWaveButtonProps {
  word: string;
  ttsLang: string;
  language: AppLanguage;
  uiSoundEnabled?: boolean;
  variant?: 'light' | 'dark';
}

export const MiniAudioWaveButton: React.FC<MiniAudioWaveButtonProps> = ({
  word,
  ttsLang,
  language,
  uiSoundEnabled = false,
  variant = 'light',
}) => {
  const prefersReduced = useReducedMotion();
  const [playing, setPlaying] = useState(false);
  const timerRef = useRef<number | null>(null);
  const isCs = language === 'cs';

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const triggerAudio = () => {
    playTone('pop', uiSoundEnabled);
    speakWord(word, ttsLang);
    setPlaying(true);
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      setPlaying(false);
    }, 1150);
  };

  const bars = [0.55, 0.95, 0.72, 1, 0.62];

  return (
    <button
      type="button"
      onClick={triggerAudio}
      data-cursor-label={isCs ? 'Přehrát' : 'Listen'}
      aria-label={isCs ? `Přehrát výslovnost ${word}` : `Play pronunciation ${word}`}
      className={`inline-flex min-h-[44px] items-center gap-2 rounded-full px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
        variant === 'dark'
          ? 'border border-white/25 bg-white/15 text-[#ffffff] hover:bg-[#ffffff] hover:text-[#0e3b2c]'
          : 'border border-[#e2e6e3] bg-[#ffffff] text-[#0e3b2c] hover:border-[#15803d] hover:bg-[#dcfce7]/40'
      }`}
    >
      <Volume2 className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{ttsLang}</span>
      <span className="flex h-3.5 items-end gap-0.5" aria-hidden="true">
        {bars.map((peak, idx) => (
          <motion.span
            key={idx}
            animate={
              playing && !prefersReduced
                ? {
                    scaleY: [0.35, peak, 0.4, peak * 0.85, 0.35],
                  }
                : { scaleY: 0.42 }
            }
            transition={
              playing && !prefersReduced
                ? {
                    duration: 0.52,
                    repeat: 2,
                    delay: idx * 0.06,
                    ease: 'easeInOut',
                  }
                : { duration: 0.16 }
            }
            className={`block h-full w-0.5 origin-bottom rounded-full ${
              variant === 'dark' ? 'bg-[#bef264]' : 'bg-[#15803d]'
            }`}
          />
        ))}
      </span>
    </button>
  );
};

/* -------------------------------------------------------------------------- */
/* 3. Mini Interactive Flashcard & Typing Check                               */
/* -------------------------------------------------------------------------- */

const DEMO_FLASHCARDS = [
  {
    term: 'el café',
    ttsLang: 'es-ES',
    translationCs: 'káva',
    translationEn: 'coffee',
    acceptedCs: ['kava', 'káva'],
    acceptedEn: ['coffee'],
  },
  {
    term: 'la luz',
    ttsLang: 'es-ES',
    translationCs: 'světlo',
    translationEn: 'light',
    acceptedCs: ['svetlo', 'světlo'],
    acceptedEn: ['light'],
  },
  {
    term: 'der Wald',
    ttsLang: 'de-DE',
    translationCs: 'les',
    translationEn: 'forest',
    acceptedCs: ['les'],
    acceptedEn: ['forest', 'woods'],
  },
];

function normalizeDemoInput(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export const MiniFlashcardCheck: React.FC<{
  language: AppLanguage;
  uiSoundEnabled?: boolean;
}> = ({ language, uiSoundEnabled = false }) => {
  const prefersReduced = useReducedMotion();
  const isCs = language === 'cs';
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [typed, setTyped] = useState('');
  const [status, setStatus] = useState<'idle' | 'correct' | 'retry'>('idle');
  const [solvedCount, setSolvedCount] = useState(0);

  const card = DEMO_FLASHCARDS[cardIndex];
  const expectedMeaning = isCs ? card.translationCs : card.translationEn;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const norm = normalizeDemoInput(typed);
    if (!norm) return;

    const accepted = [
      ...card.acceptedCs,
      ...card.acceptedEn,
    ].map(normalizeDemoInput);

    if (accepted.includes(norm)) {
      setStatus('correct');
      setSolvedCount((c) => c + 1);
      playTone('correct', uiSoundEnabled);
    } else {
      setStatus('retry');
      playTone('wrong', uiSoundEnabled);
    }
  };

  const handleNextCard = () => {
    playTone('flip', uiSoundEnabled);
    setCardIndex((prev) => (prev + 1) % DEMO_FLASHCARDS.length);
    setFlipped(false);
    setTyped('');
    setStatus('idle');
  };

  return (
    <div
      data-testid="landing-mini-flashcard"
      className="relative flex flex-col gap-3.5 rounded-[1.5rem] border border-[#e2e6e3] bg-[#ffffff] p-4 sm:p-5"
    >
      <div className="flex items-center justify-between gap-3">
        <span className="tabular-nums text-xs font-semibold text-[#15803d]">
          {isCs
            ? `Checkpoint ${Math.min(100, solvedCount * 50)} %`
            : `Checkpoint ${Math.min(100, solvedCount * 50)}%`}
        </span>
        <MiniAudioWaveButton
          word={card.term}
          ttsLang={card.ttsLang}
          language={language}
          uiSoundEnabled={uiSoundEnabled}
        />
      </div>

      {/* 3D Flip Card */}
      <button
        type="button"
        onClick={() => {
          playTone('flip', uiSoundEnabled);
          setFlipped((f) => !f);
        }}
        data-cursor-label={isCs ? 'Otoč' : 'Flip'}
        className="perspective-900 group relative h-28 w-full text-left"
      >
        <motion.div
          animate={{ rotateY: flipped ? 180 : 0 }}
          transition={
            prefersReduced
              ? { duration: 0.01 }
              : { type: 'spring', stiffness: 260, damping: 22 }
          }
          className="preserve-3d relative h-full w-full"
        >
          {/* Front */}
          <div className="flip-face-front absolute inset-0 flex items-center justify-between rounded-2xl bg-[#0e3b2c] px-5 text-[#ffffff]">
            <div>
              <p className="text-xs font-medium text-[#bef264]">
                {card.ttsLang}
              </p>
              <p className="mt-1 text-2xl font-bold tracking-tight">{card.term}</p>
            </div>
            <FlipHorizontal2 className="h-5 w-5 text-[#bef264]" aria-hidden="true" />
          </div>

          {/* Back */}
          <div className="flip-face-back absolute inset-0 flex items-center justify-between rounded-2xl bg-[#4c1d95] px-5 text-[#ffffff]">
            <div>
              <p className="text-xs font-medium text-[#ede9fe]">
                {isCs ? 'Překlad' : 'Translation'}
              </p>
              <p className="mt-1 text-2xl font-bold tracking-tight">
                {expectedMeaning}
              </p>
            </div>
            <Check className="h-5 w-5 text-[#bef264]" aria-hidden="true" />
          </div>
        </motion.div>
      </button>

      {/* Instant Typing Check */}
      <form onSubmit={handleSubmit} className="flex flex-col gap-2 min-[420px]:flex-row min-[420px]:items-center">
        <input
          type="text"
          value={typed}
          onChange={(e) => {
            setTyped(e.target.value);
            if (status !== 'idle') setStatus('idle');
          }}
          placeholder={
            isCs
              ? `Napiš překlad (${expectedMeaning})…`
              : `Type translation (${expectedMeaning})…`
          }
          aria-label={isCs ? 'Napiš překlad slovíčka' : 'Type word translation'}
          className="min-h-[44px] min-w-0 flex-1 rounded-full border border-[#e2e6e3] bg-[#f5f6f4] px-4 text-sm text-[#111815] placeholder:text-[#5f6b65]/70 focus:border-[#0e3b2c] focus:bg-[#ffffff]"
        />
        <button
          type="submit"
          data-cursor-label={isCs ? 'Ověřit' : 'Check'}
          className="btn-pill-forest inline-flex min-h-[44px] shrink-0 items-center justify-center px-5 text-xs font-semibold whitespace-nowrap"
        >
          {isCs ? 'Ověřit' : 'Check'}
        </button>
      </form>

      <div className="flex min-h-[36px] flex-wrap items-center justify-between gap-2 text-xs">
        <AnimatePresence mode="wait">
          {status === 'correct' ? (
            <motion.span
              key="ok"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="inline-flex items-center gap-1.5 font-semibold text-[#15803d]"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {isCs
                  ? 'Správně! +2 body'
                  : 'Correct! +2 pts'}
              </span>
            </motion.span>
          ) : status === 'retry' ? (
            <motion.span
              key="retry"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="font-semibold text-[#7c3aed]"
            >
              {isCs
                ? `Nápověda: ${expectedMeaning}`
                : `Hint: ${expectedMeaning}`}
            </motion.span>
          ) : (
            <span className="text-[#5f6b65]">
              {isCs ? 'Klepnutím otočíš kartu' : 'Tap card to flip'}
            </span>
          )}
        </AnimatePresence>

        <button
          type="button"
          onClick={handleNextCard}
          className="inline-flex min-h-[40px] items-center gap-1.5 font-semibold text-[#0e3b2c] hover:text-[#15803d] whitespace-nowrap"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{isCs ? 'Další slovo' : 'Next word'}</span>
        </button>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 4. Live Spacing-Interval Visualizer                                        */
/* -------------------------------------------------------------------------- */

const SAMPLE_POOL = [
  { code: 'A', term: 'el café' },
  { code: 'B', term: 'la llave' },
  { code: 'C', term: 'el tren' },
  { code: 'D', term: 'la luz' },
  { code: 'E', term: 'el río' },
  { code: 'F', term: 'la mesa' },
  { code: 'G', term: 'el libro' },
  { code: 'H', term: 'la puerta' },
];

export const MiniSpacingVisualizer: React.FC<{
  language: AppLanguage;
  uiSoundEnabled?: boolean;
}> = ({ language, uiSoundEnabled = false }) => {
  const isCs = language === 'cs';
  const [gap, setGap] = useState(4);

  const sequence = useMemo(() => {
    const activePoolSize = Math.max(2, Math.min(SAMPLE_POOL.length, gap + 1));
    const items = [];
    for (let i = 0; i < 8; i++) {
      const slot = SAMPLE_POOL[i % activePoolSize];
      items.push({
        step: i + 1,
        ...slot,
        isRepeatA: i % activePoolSize === 0 && i > 0,
      });
    }
    return items;
  }, [gap]);

  return (
    <div
      data-testid="landing-spacing-visualizer"
      className="rounded-[1.5rem] border border-[#e2e6e3] bg-[#ffffff] p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label
          htmlFor="landing-spacing-slider"
          className="inline-flex items-center gap-2 text-xs font-semibold text-[#111815]"
        >
          <SlidersHorizontal className="h-3.5 w-3.5 text-[#15803d]" aria-hidden="true" />
          <span>
            {isCs
              ? `Minimální rozestup: ${gap} kroků`
              : `Cooldown gap: ${gap} steps`}
          </span>
        </label>
        <span className="tabular-nums text-xs font-semibold text-[#15803d]">
          {isCs ? '0× po sobě' : '0× back-to-back'}
        </span>
      </div>

      <input
        id="landing-spacing-slider"
        type="range"
        min={2}
        max={7}
        value={gap}
        onChange={(e) => {
          playTone('pop', uiSoundEnabled);
          setGap(Number(e.target.value));
        }}
        className="mt-3 h-2 w-full cursor-pointer accent-[#0e3b2c]"
      />

      <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {sequence.map((node) => (
          <motion.div
            key={`${gap}-${node.step}`}
            layout
            transition={{ type: 'spring', stiffness: 320, damping: 24 }}
            className={`rounded-xl border px-3 py-2.5 text-center ${
              node.code === 'A'
                ? 'border-[#0e3b2c] bg-[#0e3b2c] text-[#ffffff]'
                : 'border-[#e2e6e3] bg-[#f5f6f4] text-[#111815]'
            }`}
          >
            <p
              className={`tabular-nums text-[11px] font-bold ${
                node.code === 'A' ? 'text-[#bef264]' : 'text-[#5f6b65]'
              }`}
            >
              #{node.step}
            </p>
            <p className="mt-0.5 truncate text-xs font-semibold">{node.term}</p>
          </motion.div>
        ))}
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 5. Mini Live Arena Interactive Widget (Section 3)                          */
/* -------------------------------------------------------------------------- */

const LIVE_DEMO_OPTIONS = [
  { id: 0, labelCs: 'počasí / čas', labelEn: 'weather / time', correct: true, baseVotes: 14 },
  { id: 1, labelCs: 'nádraží', labelEn: 'train station', correct: false, baseVotes: 2 },
  { id: 2, labelCs: 'zahrada', labelEn: 'garden', correct: false, baseVotes: 1 },
  { id: 3, labelCs: 'peněženka', labelEn: 'wallet', correct: false, baseVotes: 1 },
];

export const MiniLiveArenaPreview: React.FC<{
  language: AppLanguage;
  uiSoundEnabled?: boolean;
  onLaunchLiveModal: () => void;
}> = ({ language, uiSoundEnabled = false, onLaunchLiveModal }) => {
  const isCs = language === 'cs';
  const [selected, setSelected] = useState<number | null>(null);

  const totalVotes = useMemo(() => {
    return LIVE_DEMO_OPTIONS.reduce(
      (sum, opt) => sum + opt.baseVotes + (selected === opt.id ? 1 : 0),
      0
    );
  }, [selected]);

  const handleVote = (id: number, correct: boolean) => {
    setSelected(id);
    playTone(correct ? 'correct' : 'wrong', uiSoundEnabled);
  };

  return (
    <div
      data-testid="landing-mini-live-preview"
      className="rounded-[1.75rem] border border-white/15 bg-[#0e3b2c] p-6 text-[#ffffff] shadow-xl shadow-[#0e3b2c]/15 sm:p-7"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 pb-4">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#bef264]">
          <Radio className="h-4 w-4" aria-hidden="true" />
          <span>{isCs ? 'Živá ukázka kola' : 'Live Round Preview'}</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums text-white/80">PIN 482 910</span>
        </div>
        <MiniAudioWaveButton
          word="el tiempo"
          ttsLang="es-ES"
          language={language}
          uiSoundEnabled={uiSoundEnabled}
          variant="dark"
        />
      </div>

      <div className="mt-5">
        <p className="text-xs font-medium text-white/70">
          {isCs ? 'Co znamená španělské slovíčko?' : 'What does this Spanish word mean?'}
        </p>
        <p className="mt-1 text-3xl font-bold tracking-tight text-[#ffffff]">
          el tiempo
        </p>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {LIVE_DEMO_OPTIONS.map((opt) => {
          const votes = opt.baseVotes + (selected === opt.id ? 1 : 0);
          const pct = Math.round((votes / Math.max(1, totalVotes)) * 100);
          const isPicked = selected === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => handleVote(opt.id, opt.correct)}
              data-cursor-label={isCs ? 'Klikni' : 'Select'}
              className={`relative overflow-hidden rounded-2xl border p-3.5 text-left transition-colors ${
                selected !== null && opt.correct
                  ? 'border-[#bef264] bg-[#15803d]/60'
                  : isPicked
                  ? 'border-[#7c3aed] bg-[#4c1d95]/70'
                  : 'border-white/15 bg-white/10 hover:bg-white/15'
              }`}
            >
              <div className="relative z-10 flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-[#ffffff]">
                  {isCs ? opt.labelCs : opt.labelEn}
                </span>
                {selected !== null && (
                  <span className="tabular-nums text-xs font-bold text-[#bef264]">
                    {pct}%
                  </span>
                )}
              </div>
              {selected !== null && (
                <motion.div
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: pct / 100 }}
                  transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                  className={`mt-2 h-1.5 w-full origin-left rounded-full ${
                    opt.correct ? 'bg-[#bef264]' : 'bg-white/35'
                  }`}
                />
              )}
            </button>
          );
        })}
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/15 pt-4">
        <span className="text-xs text-white/75">
          {selected === null
            ? isCs
              ? 'Klepni na odpověď a vyzkoušej živé hlasování.'
              : 'Tap an option to test live round voting.'
            : LIVE_DEMO_OPTIONS[selected].correct
            ? isCs
              ? '+960 b. · Nejrychlejší odpověď!'
              : '+960 pts · Fastest response!'
            : isCs
            ? 'Slovíčko se přidá do přehledu k zopakování.'
            : 'Word queued for end-of-round review.'}
        </span>

        <MagneticButton
          type="button"
          onClick={onLaunchLiveModal}
          uiSoundEnabled={uiSoundEnabled}
          cursorLabel={isCs ? 'Spustit' : 'Join'}
          className="btn-pill-lime inline-flex min-h-[42px] items-center gap-2 px-4 text-xs font-bold whitespace-nowrap"
        >
          <Radio className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{isCs ? 'Otevřít Live Arénu' : 'Open Live Arena'}</span>
        </MagneticButton>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 6. Scroll Progress Dock & Speed Streak Toast                               */
/* -------------------------------------------------------------------------- */

export const ScrollProgressDock: React.FC<{
  activeStage: LandingStageId;
  speedRecordVisible: boolean;
  language: AppLanguage;
  onJumpStage: (stage: LandingStageId) => void;
}> = ({
  activeStage,
  speedRecordVisible,
  language,
  onJumpStage,
}) => {
  const isCs = language === 'cs';
  const stages: Array<{ id: LandingStageId; label: string }> = [
    { id: 'hero', label: isCs ? 'Start' : 'Hero' },
    { id: 'track-a', label: isCs ? 'Metoda' : 'Method' },
    { id: 'live', label: isCs ? 'Aréna' : 'Arena' },
    { id: 'track-b', label: isCs ? 'Příběhy' : 'Stories' },
    { id: 'finale', label: isCs ? 'Začít' : 'Start' },
  ];

  return (
    <div
      data-testid="landing-scroll-dock"
      className="pointer-events-none fixed inset-x-0 bottom-3 z-[90] flex flex-col items-center gap-2 px-3 sm:bottom-5"
    >
      <AnimatePresence>
        {speedRecordVisible && (
          <motion.div
            key="speed-record"
            initial={{ opacity: 0, y: 8, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.94 }}
            transition={{ duration: 0.2 }}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#bef264] bg-[#0e3b2c] px-3.5 py-1.5 text-xs font-bold text-[#bef264] shadow-lg"
          >
            <Flame className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isCs ? 'Rychlostní rekord! 🔥' : 'Speed Record! 🔥'}</span>
          </motion.div>
        )}
      </AnimatePresence>

      <nav
        aria-label={isCs ? 'Průběh stránkou' : 'Page journey progress'}
        className="pointer-events-auto flex max-w-[calc(100vw-1.5rem)] items-center gap-1 overflow-x-auto no-scrollbar rounded-full border border-[#e2e6e3] bg-[#ffffff]/95 p-1 shadow-lg shadow-[#0e3b2c]/10 backdrop-blur-md"
      >
        {stages.map((stage) => {
          const active = activeStage === stage.id;
          return (
            <button
              key={stage.id}
              type="button"
              onClick={() => onJumpStage(stage.id)}
              aria-current={active ? 'step' : undefined}
              className={`min-h-[38px] rounded-full px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 sm:px-3.5 ${
                active
                  ? 'bg-[#0e3b2c] text-[#bef264]'
                  : 'text-[#5f6b65] hover:bg-[#f5f6f4] hover:text-[#111815]'
              }`}
            >
              {stage.label}
            </button>
          );
        })}
      </nav>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 7. Desktop Custom Tactile Cursor Overlay                                   */
/* -------------------------------------------------------------------------- */

export const TactileCursorOverlay: React.FC = () => {
  const prefersReduced = useReducedMotion();
  const dotRef = useRef<HTMLDivElement>(null);
  const [label, setLabel] = useState<string>('');
  const [visible, setVisible] = useState(false);
  const [finePointer, setFinePointer] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(hover: hover) and (pointer: fine)');
    const sync = () => setFinePointer(mq.matches);
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);

  useEffect(() => {
    if (!finePointer || prefersReduced) return;

    const target = { x: -100, y: -100 };
    const current = { x: -100, y: -100 };
    let rafId = 0;

    const onMove = (e: MouseEvent) => {
      target.x = e.clientX;
      target.y = e.clientY;
      setVisible(true);

      const el = (e.target as HTMLElement | null)?.closest<HTMLElement>(
        '[data-cursor-label]'
      );
      const nextLabel = el?.getAttribute('data-cursor-label') ?? '';
      setLabel((prev) => (prev === nextLabel ? prev : nextLabel));
    };

    const onLeave = () => {
      setVisible(false);
      setLabel('');
    };

    const onScroll = () => {
      setLabel('');
      setVisible(false);
    };

    const tick = () => {
      current.x += (target.x - current.x) * 0.24;
      current.y += (target.y - current.y) * 0.24;
      if (dotRef.current) {
        dotRef.current.style.transform = `translate3d(${current.x}px, ${current.y}px, 0)`;
      }
      rafId = window.requestAnimationFrame(tick);
    };

    window.addEventListener('mousemove', onMove, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('mouseleave', onLeave);
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('mouseleave', onLeave);
    };
  }, [finePointer, prefersReduced]);

  if (!finePointer || prefersReduced || !visible) return null;

  return (
    <div
      ref={dotRef}
      aria-hidden="true"
      className="pointer-events-none fixed left-0 top-0 z-[220] -translate-x-1/2 -translate-y-1/2 will-change-transform"
    >
      {label ? (
        <div className="ml-6 mt-5 rounded-full border border-[#0e3b2c]/20 bg-[#0e3b2c] px-3 py-1 text-[11px] font-bold text-[#bef264] shadow-md whitespace-nowrap">
          {label}
        </div>
      ) : (
        <div className="h-3.5 w-3.5 rounded-full border border-[#0e3b2c]/45 bg-[#bef264]/75 shadow-sm" />
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 8. Easter Egg: Physics Vocabulary Tiles Overlay ("avox" / Konami code)     */
/* -------------------------------------------------------------------------- */

interface TileBody {
  id: string;
  word: string;
  meaning: string;
  lang: string;
  bg: string;
  text: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
}

const ARCADE_SEED_WORDS = [
  { word: 'el café', meaning: 'káva', lang: 'es-ES', bg: '#0e3b2c', text: '#bef264' },
  { word: 'la luz', meaning: 'světlo', lang: 'es-ES', bg: '#4c1d95', text: '#ffffff' },
  { word: 'der Wald', meaning: 'les', lang: 'de-DE', bg: '#bef264', text: '#0e3b2c' },
  { word: 'le billet', meaning: 'jízdenka', lang: 'fr-FR', bg: '#15803d', text: '#ffffff' },
  { word: 'il ponte', meaning: 'most', lang: 'it-IT', bg: '#ede9fe', text: '#4c1d95' },
  { word: 'la llave', meaning: 'klíč', lang: 'es-ES', bg: '#0e3b2c', text: '#ffffff' },
  { word: 'el ritmo', meaning: 'rytmus', lang: 'es-ES', bg: '#7c3aed', text: '#ffffff' },
];

export const ArcadeTilesOverlay: React.FC<{
  active: boolean;
  language: AppLanguage;
  onClose: () => void;
}> = ({ active, language, onClose }) => {
  const isCs = language === 'cs';
  const prefersReduced = useReducedMotion();
  const bodiesRef = useRef<TileBody[]>([]);
  const nodeRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    if (!active) return;

    const width = typeof window !== 'undefined' ? window.innerWidth : 1200;
    bodiesRef.current = ARCADE_SEED_WORDS.map((item, idx) => ({
      id: `tile-${idx}`,
      word: item.word,
      meaning: item.meaning,
      lang: item.lang,
      bg: item.bg,
      text: item.text,
      x: Math.max(24, ((idx + 1) / (ARCADE_SEED_WORDS.length + 1)) * (width - 170)),
      y: 40 + (idx % 3) * 38,
      vx: (idx % 2 === 0 ? 1 : -1) * (2.2 + (idx % 3) * 0.8),
      vy: 1 + (idx % 2) * 1.4,
      w: 152,
      h: 58,
    }));

    if (prefersReduced) {
      bodiesRef.current.forEach((b, idx) => {
        b.y = window.innerHeight - 96 - (idx % 2) * 70;
        const el = nodeRefs.current[b.id];
        if (el) el.style.transform = `translate3d(${b.x}px, ${b.y}px, 0)`;
      });
      return;
    }

    let rafId = 0;
    const step = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      for (const b of bodiesRef.current) {
        b.vy += 0.38;
        b.vx *= 0.995;
        b.x += b.vx;
        b.y += b.vy;

        if (b.x <= 8) {
          b.x = 8;
          b.vx = Math.abs(b.vx) * 0.85;
        } else if (b.x + b.w >= vw - 8) {
          b.x = Math.max(8, vw - b.w - 8);
          b.vx = -Math.abs(b.vx) * 0.85;
        }

        if (b.y + b.h >= vh - 12) {
          b.y = Math.max(12, vh - b.h - 12);
          b.vy = -Math.abs(b.vy) * 0.72;
          if (Math.abs(b.vy) < 1.2) b.vy = 0;
        }

        const el = nodeRefs.current[b.id];
        if (el) {
          el.style.transform = `translate3d(${b.x.toFixed(1)}px, ${b.y.toFixed(1)}px, 0)`;
        }
      }
      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [active, prefersReduced]);

  const flickTile = (id: string, word: string, lang: string, clientX?: number) => {
    speakWord(word, lang);
    const body = bodiesRef.current.find((b) => b.id === id);
    if (!body) return;
    const center = body.x + body.w / 2;
    const impulseX = clientX !== undefined ? (center - clientX) * 0.25 : 4;
    body.vy = -13.5;
    body.vx = Math.max(-14, Math.min(14, body.vx + impulseX));
  };

  if (!active) return null;

  return (
    <div
      data-testid="arcade-tiles-overlay"
      className="pointer-events-none fixed inset-0 z-[210] overflow-hidden"
    >
      <div className="pointer-events-auto fixed right-4 top-4 flex max-w-[calc(100vw-2rem)] items-center gap-2 rounded-full border border-[#bef264] bg-[#0e3b2c] px-4 py-2 text-xs font-bold text-[#bef264] shadow-xl">
        <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className="truncate">{isCs ? 'Turbo Arcade — klikni na kartičky' : 'Turbo Arcade — flick tiles'}</span>
        <button
          type="button"
          onClick={onClose}
          aria-label={isCs ? 'Ukončit Arcade režim' : 'Close Arcade mode'}
          className="ml-1 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/15 text-[#ffffff] hover:bg-white/25"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {ARCADE_SEED_WORDS.map((item, idx) => {
        const id = `tile-${idx}`;
        return (
          <button
            key={id}
            ref={(el) => {
              nodeRefs.current[id] = el;
            }}
            type="button"
            onClick={(e) => flickTile(id, item.word, item.lang, e.clientX)}
            onMouseEnter={(e) => {
              const body = bodiesRef.current.find((b) => b.id === id);
              if (body && Math.abs(body.vy) < 3) {
                body.vy = -7.5;
                body.vx += (e.movementX || 2) * 0.4;
              }
            }}
            className={`pointer-events-auto fixed left-0 top-0 flex h-[58px] w-[152px] flex-col justify-center rounded-2xl border border-black/10 px-3.5 text-left shadow-lg will-change-transform ${
              idx === 0
                ? 'bg-[#0e3b2c] text-[#bef264]'
                : idx === 1
                ? 'bg-[#4c1d95] text-[#ffffff]'
                : idx === 2
                ? 'bg-[#bef264] text-[#0e3b2c]'
                : idx === 3
                ? 'bg-[#15803d] text-[#ffffff]'
                : idx === 4
                ? 'bg-[#ede9fe] text-[#4c1d95]'
                : idx === 5
                ? 'bg-[#0e3b2c] text-[#ffffff]'
                : 'bg-[#7c3aed] text-[#ffffff]'
            }`}
          >
            <span className="truncate text-sm font-bold leading-tight">{item.word}</span>
            <span className="truncate text-[11px] opacity-80">{item.meaning}</span>
          </button>
        );
      })}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 9. Easter Egg: Dragon's Den / Pitch Ready Celebration Toast                */
/* -------------------------------------------------------------------------- */

export const DragonsDenBurst: React.FC<{
  visible: boolean;
  language: AppLanguage;
  onDismiss: () => void;
}> = ({ visible, language, onDismiss }) => {
  const isCs = language === 'cs';
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="dragons-den-toast"
          data-testid="dragons-den-toast"
          initial={{ opacity: 0, y: -24, scale: 0.9 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -16, scale: 0.94 }}
          transition={{ type: 'spring', stiffness: 320, damping: 22 }}
          className="fixed left-1/2 top-5 z-[230] flex w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-3 rounded-full border-2 border-[#bef264] bg-[#0e3b2c] px-4 py-2.5 text-[#ffffff] shadow-2xl sm:px-5 sm:py-3"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#bef264] text-[#0e3b2c]">
            <Trophy className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="pr-2">
            <p className="text-xs font-extrabold tracking-wide text-[#bef264]">
              Achievement Unlocked: Pitch Ready!
            </p>
            <p className="text-[11px] text-white/80">
              {isCs
                ? 'Tajný prezentační režim aktivován (5× klik na logo)'
                : 'Dragon’s Den combo triggered (5× logo click)'}
            </p>
          </div>
          <span className="flex items-center gap-1 text-[#bef264]" aria-hidden="true">
            <Award className="h-4 w-4" />
          </span>
          <button
            type="button"
            onClick={onDismiss}
            aria-label={isCs ? 'Zavřít oznámení' : 'Dismiss'}
            className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
