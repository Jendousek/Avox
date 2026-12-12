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
      whileTap={prefersReduced ? undefined : { scale: 0.98 }}
      transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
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
  compact?: boolean;
}

export const MiniAudioWaveButton: React.FC<MiniAudioWaveButtonProps> = ({
  word,
  ttsLang,
  language,
  uiSoundEnabled = false,
  variant = 'light',
  compact = false,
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
      className={`inline-flex items-center gap-2 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
        compact ? 'min-h-[34px] px-3 py-1' : 'min-h-[44px] px-3.5 py-2'
      } ${
        variant === 'dark'
          ? 'border border-white/15 bg-white/10 text-[#f5f7f5] hover:border-[#b8e946] hover:bg-[#b8e946] hover:text-[#0d2b22]'
          : 'border border-[#10352a]/14 bg-white/80 text-[#0f2e24] hover:border-[#1d5645] hover:bg-[#e6f0ec]'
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
              variant === 'dark' ? 'bg-current' : 'bg-[#1d5645]'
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
      className="relative flex min-w-0 max-w-full flex-col gap-2 rounded-[1.15rem] border border-white/12 bg-[#0d2b22]/55 p-3 text-[#f5f7f5] md:gap-2.5 md:p-4"
    >
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <span className="font-mono-meta text-xs font-medium text-[#7ce8a8]">
          {isCs
            ? `Checkpoint ${Math.min(100, solvedCount * 50)} %`
            : `Checkpoint ${Math.min(100, solvedCount * 50)}%`}
        </span>
        <MiniAudioWaveButton
          word={card.term}
          ttsLang={card.ttsLang}
          language={language}
          uiSoundEnabled={uiSoundEnabled}
          variant="dark"
          compact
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
        className="perspective-900 group relative h-[110px] min-h-[110px] w-full min-w-0 max-w-full text-left md:h-[124px] md:min-h-[124px]"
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
          <div className="flip-face-front absolute inset-0 flex min-w-0 items-center justify-between gap-3 rounded-xl border border-white/14 bg-[#10352a] px-4 text-[#f5f7f5] md:px-5">
            <div className="min-w-0 flex-1">
              <p className="font-mono-meta text-[11px] uppercase tracking-[0.08em] text-[#7ce8a8]">
                {card.ttsLang}
              </p>
              <p className="mt-0.5 truncate text-2xl font-bold tracking-tight md:text-3xl">
                {card.term}
              </p>
            </div>
            <FlipHorizontal2 className="h-5 w-5 shrink-0 text-[#7ce8a8]" aria-hidden="true" />
          </div>

          {/* Back */}
          <div className="flip-face-back absolute inset-0 flex min-w-0 items-center justify-between gap-3 rounded-xl border border-[#7ce8a8]/35 bg-[#1d5645] px-4 text-[#f5f7f5] md:px-5">
            <div className="min-w-0 flex-1">
              <p className="font-mono-meta text-[11px] uppercase tracking-[0.08em] text-[#b8e946]">
                {isCs ? 'Překlad' : 'Translation'}
              </p>
              <p className="mt-0.5 truncate text-2xl font-bold tracking-tight md:text-3xl">
                {expectedMeaning}
              </p>
            </div>
            <Check className="h-5 w-5 shrink-0 text-[#b8e946]" aria-hidden="true" />
          </div>
        </motion.div>
      </button>

      {/* Instant Typing Check */}
      <form
        onSubmit={handleSubmit}
        className="flex min-w-0 max-w-full flex-col gap-2 sm:flex-row sm:items-center"
      >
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
          className="min-h-[38px] w-full min-w-0 flex-1 rounded-full border border-white/15 bg-white/[0.08] px-3.5 py-1.5 text-sm text-[#f5f7f5] placeholder:text-[#f5f7f5]/50 focus:border-[#b8e946]"
        />
        <button
          type="submit"
          data-cursor-label={isCs ? 'Ověřit' : 'Check'}
          className="btn-pill-lime inline-flex min-h-[38px] w-full shrink-0 items-center justify-center px-4 py-1.5 text-xs font-semibold hover:bg-[#c4f052] whitespace-nowrap sm:w-auto"
        >
          {isCs ? 'Ověřit' : 'Check'}
        </button>
      </form>

      <div className="flex min-h-[24px] min-w-0 flex-wrap items-center justify-between gap-2 text-xs">
        <AnimatePresence mode="wait">
          {status === 'correct' ? (
            <motion.span
              key="ok"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="inline-flex items-center gap-1.5 font-semibold text-[#7ce8a8]"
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
              className="font-semibold text-[#b8e946]"
            >
              {isCs
                ? `Nápověda: ${expectedMeaning}`
                : `Hint: ${expectedMeaning}`}
            </motion.span>
          ) : (
            <span className="text-[#f5f7f5]/70">
              {isCs ? 'Klepnutím otočíš kartu' : 'Tap card to flip'}
            </span>
          )}
        </AnimatePresence>

        <button
          type="button"
          onClick={handleNextCard}
          className="inline-flex min-h-[28px] shrink-0 items-center gap-1.5 font-semibold text-[#f5f7f5]/85 transition-colors hover:text-[#b8e946] whitespace-nowrap"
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
      className="min-w-0 max-w-full rounded-[1.25rem] border border-white/12 bg-[#0d2b22]/55 p-3 text-[#f5f7f5] sm:p-4"
    >
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <label
          htmlFor="landing-spacing-slider"
          className="inline-flex min-w-0 items-center gap-2 text-xs font-semibold text-[#f5f7f5]"
        >
          <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-[#7ce8a8]" aria-hidden="true" />
          <span className="truncate">
            {isCs
              ? `Minimální rozestup: ${gap} kroků`
              : `Cooldown gap: ${gap} steps`}
          </span>
        </label>
        <span className="font-mono-meta shrink-0 text-xs font-medium text-[#7ce8a8]">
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
        className="mt-2 h-2 w-full cursor-pointer accent-[#b8e946]"
      />

      <div className="mt-2.5 grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-2.5">
        {sequence.map((node) => (
          <motion.div
            key={`${gap}-${node.step}`}
            layout
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            className={`min-w-0 rounded-xl border px-3 py-1.5 text-center ${
              node.code === 'A'
                ? 'border-[#b8e946] bg-[#b8e946] text-[#0d2b22]'
                : 'border-white/12 bg-white/[0.06] text-[#f5f7f5]'
            }`}
          >
            <p
              className={`font-mono-meta text-[11px] font-medium ${
                node.code === 'A' ? 'text-[#0d2b22]/75' : 'text-[#f5f7f5]/60'
              }`}
            >
              0{node.step}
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
      className="flex h-full min-w-0 max-w-full flex-col justify-between p-4 py-3 text-[#f5f7f5] md:p-5 md:py-4"
    >
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 border-b border-white/12 pb-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs font-semibold text-[#7ce8a8]">
          <Radio className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{isCs ? 'Živá ukázka kola' : 'Live Round Preview'}</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums text-[#f5f7f5]/80">PIN 482 910</span>
        </div>
        <MiniAudioWaveButton
          word="el tiempo"
          ttsLang="es-ES"
          language={language}
          uiSoundEnabled={uiSoundEnabled}
          variant="dark"
          compact
        />
      </div>

      <div className="mt-2 min-w-0">
        <p className="text-xs font-medium text-[#f5f7f5]/75">
          {isCs ? 'Co znamená španělské slovíčko?' : 'What does this Spanish word mean?'}
        </p>
        <p className="mt-0.5 truncate text-2xl font-bold tracking-tight text-[#f5f7f5] md:text-3xl">
          el tiempo
        </p>
      </div>

      <div className="mt-2 grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2">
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
              className={`relative min-w-0 overflow-hidden rounded-xl border p-2 text-left transition-colors sm:p-2.5 ${
                selected !== null && opt.correct
                  ? 'border-[#7ce8a8] bg-[#1d5645]/85'
                  : isPicked
                  ? 'border-white/45 bg-white/16'
                  : 'border-white/12 bg-white/[0.07] hover:bg-white/[0.12]'
              }`}
            >
              <div className="relative z-10 flex min-w-0 items-center justify-between gap-2">
                <span className="truncate text-sm font-semibold text-[#f5f7f5]">
                  {isCs ? opt.labelCs : opt.labelEn}
                </span>
                {selected !== null && (
                  <span className="shrink-0 tabular-nums text-xs font-bold text-[#7ce8a8]">
                    {pct}%
                  </span>
                )}
              </div>
              {selected !== null && (
                <motion.div
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: pct / 100 }}
                  transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                  className={`mt-1.5 h-1.5 w-full origin-left rounded-full ${
                    opt.correct ? 'bg-[#7ce8a8]' : 'bg-white/35'
                  }`}
                />
              )}
            </button>
          );
        })}
      </div>

      <div className="mt-2 flex min-w-0 flex-wrap items-center justify-between gap-2 border-t border-white/12 pt-2">
        <span className="text-xs text-[#f5f7f5]/75">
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
          className="inline-flex min-h-[38px] items-center gap-2 rounded-full bg-[#b8e946] px-4 py-1.5 text-xs font-bold text-[#0d2b22] transition-colors hover:bg-[#c4f052] whitespace-nowrap"
        >
          <Radio className="h-3.5 w-3.5 text-[#0d2b22]" aria-hidden="true" />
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
  { word: 'el café', meaning: 'káva', lang: 'es-ES', bg: '#0e3b2c', text: '#86efac' },
  { word: 'la luz', meaning: 'světlo', lang: 'es-ES', bg: '#15803d', text: '#ffffff' },
  { word: 'der Wald', meaning: 'les', lang: 'de-DE', bg: '#dcfce7', text: '#0e3b2c' },
  { word: 'le billet', meaning: 'jízdenka', lang: 'fr-FR', bg: '#14532d', text: '#ffffff' },
  { word: 'il ponte', meaning: 'most', lang: 'it-IT', bg: '#f5f6f4', text: '#0e3b2c' },
  { word: 'la llave', meaning: 'klíč', lang: 'es-ES', bg: '#0e3b2c', text: '#ffffff' },
  { word: 'el ritmo', meaning: 'rytmus', lang: 'es-ES', bg: '#ffffff', text: '#15803d' },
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
      <div className="pointer-events-auto fixed right-4 top-4 flex max-w-[calc(100vw-2rem)] items-center gap-2 rounded-full border border-[#86efac] bg-[#0e3b2c] px-4 py-2 text-xs font-bold text-[#dcfce7] shadow-xl">
        <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#86efac]" aria-hidden="true" />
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
            className={`pointer-events-auto fixed left-0 top-0 flex h-[58px] w-[152px] flex-col justify-center rounded-2xl border border-[#0e3b2c]/18 px-3.5 text-left shadow-lg will-change-transform ${
              idx === 0
                ? 'bg-[#0e3b2c] text-[#86efac]'
                : idx === 1
                ? 'bg-[#15803d] text-[#ffffff]'
                : idx === 2
                ? 'bg-[#dcfce7] text-[#0e3b2c]'
                : idx === 3
                ? 'bg-[#14532d] text-[#ffffff]'
                : idx === 4
                ? 'bg-[#f5f6f4] text-[#0e3b2c]'
                : idx === 5
                ? 'bg-[#0e3b2c] text-[#ffffff]'
                : 'bg-[#ffffff] text-[#15803d]'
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
          className="fixed left-1/2 top-5 z-[230] flex w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-3 rounded-full border border-[#86efac]/60 bg-[#0e3b2c] px-4 py-2.5 text-[#ffffff] shadow-2xl sm:px-5 sm:py-3"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#dcfce7] text-[#0e3b2c]">
            <Trophy className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="pr-2">
            <p className="text-xs font-extrabold tracking-wide text-[#86efac]">
              Achievement Unlocked: Pitch Ready!
            </p>
            <p className="text-[11px] text-white/80">
              {isCs
                ? 'Tajný prezentační režim aktivován (5× klik na logo)'
                : 'Dragon’s Den combo triggered (5× logo click)'}
            </p>
          </div>
          <span className="flex items-center gap-1 text-[#86efac]" aria-hidden="true">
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

/* -------------------------------------------------------------------------- */
/* 10. Easter Egg: Hidden Corner-Peel Note on Showcase Card                   */
/* -------------------------------------------------------------------------- */

export const CornerPeelCardNote: React.FC<{
  language: AppLanguage;
  uiSoundEnabled?: boolean;
}> = ({ language, uiSoundEnabled = false }) => {
  const isCs = language === 'cs';
  const prefersReduced = useReducedMotion();
  const [peeled, setPeeled] = useState(false);

  const togglePeel = () => {
    playTone('flip', uiSoundEnabled);
    setPeeled((prev) => !prev);
  };

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]">
      <AnimatePresence>
        {peeled && (
          <motion.div
            key="corner-peel-reveal"
            data-testid="corner-peel-reveal"
            initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.96 }}
            animate={prefersReduced ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.96 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="pointer-events-auto absolute bottom-3 right-14 z-20 max-w-[235px] rounded-2xl border border-white/15 bg-[#0d2b22] px-3.5 py-2.5 text-left text-xs text-[#f5f7f5] shadow-xl"
          >
            <p className="font-mono-meta text-[10px] uppercase tracking-[0.1em] text-[#b8e946]">
              {isCs ? 'Tajná poznámka' : 'Hidden note'}
            </p>
            <p className="mt-1 leading-snug text-[#f5f7f5]/90">
              {isCs
                ? 'Zkus napsat „avox“ na klávesnici nebo klikni 5× na logo AVOX.'
                : 'Try typing “avox” anywhere or click the AVOX logo 5×.'}
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Tactile Dog-Ear Peel Trigger */}
      <button
        type="button"
        data-testid="corner-peel-trigger"
        onClick={togglePeel}
        aria-expanded={peeled}
        aria-label={isCs ? 'Odlepit tajný roh karty' : 'Peel card corner note'}
        className="pointer-events-auto group absolute bottom-0 right-0 z-30 flex h-11 w-11 items-end justify-end focus-visible:outline-2 focus-visible:outline-[#b8e946]"
      >
        <span
          className={`relative block h-8 w-8 origin-bottom-right rounded-tl-xl border-l border-t transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            peeled
              ? 'scale-110 border-[#b8e946]/70 bg-[#b8e946]'
              : 'border-white/20 bg-[#1d5645] group-hover:scale-110 group-hover:bg-[#b8e946]'
          }`}
          style={{
            boxShadow: '-3px -3px 10px rgba(4, 18, 13, 0.35)',
          }}
        >
          <span
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-tl from-[#0d2b22]/30 via-transparent to-transparent"
          />
        </span>
      </button>
    </div>
  );
};
