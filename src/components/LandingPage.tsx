import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Flame,
  Layers,
  Menu,
  Radio,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import type { Translations } from '../i18n/translations';
import type { AppLanguage } from '../types';
import { smoothScrollToId, smoothScrollToY } from '../utils/smoothScroll';
import { playTone } from '../utils/sound';
import {
  computeHorizontalTrackProgress,
  computeScrollYForHorizontalPanel,
  isHighSpeedScrollBurst,
} from '../utils/zigZagScroll';
import { AuthScreen } from './AuthScreen';
import { AvoxLogo } from './AvoxLogo';
import {
  ArcadeTilesOverlay,
  CornerPeelCardNote,
  DragonsDenBurst,
  MagneticButton,
  MiniAudioWaveButton,
  MiniFlashcardCheck,
  MiniLiveArenaPreview,
  MiniSpacingVisualizer,
} from './LandingInteractiveWidgets';
import { LandingMenuOverlay } from './LandingMenuOverlay';
import { LanguageFlagsCluster } from './LanguageFlagsCluster';
import { LiveArenaHub } from './LiveArenaHub';
import { Preloader } from './Preloader';
import { RevealOnScroll } from './RevealOnScroll';
import { SlidingPill } from './SlidingControls';
import { TextScramble } from './TextScramble';
import { Tilt3D } from './Tilt3D';

interface LandingPageProps {
  theme: 'light' | 'dark';
  language: AppLanguage;
  onToggleTheme: () => void;
  onChangeLanguage: (lang: AppLanguage) => void;
  onSignIn: (email: string, password: string) => Promise<void>;
  onSignUp: (email: string, password: string, displayName: string) => Promise<void>;
  onRequestPasswordReset: (email: string) => Promise<void>;
  pendingJoinCode: string | null;
  initialLivePin?: string;
  soundEnabled?: boolean;
  isRemoteSupabase: boolean;
  t: Translations;
}

const KONAMI_SEQUENCE = [
  'arrowup',
  'arrowup',
  'arrowdown',
  'arrowdown',
  'arrowleft',
  'arrowright',
  'arrowleft',
  'arrowright',
  'b',
  'a',
];

const HERO_VOCAB_DECK = [
  {
    word: 'el café',
    ttsLang: 'es-ES',
    translationCs: 'káva',
    translationEn: 'coffee',
  },
  {
    word: 'la lumière',
    ttsLang: 'fr-FR',
    translationCs: 'světlo',
    translationEn: 'light',
  },
  {
    word: 'der Gipfel',
    ttsLang: 'de-DE',
    translationCs: 'vrchol',
    translationEn: 'summit',
  },
];

const SPRING_EASE = [0.16, 1, 0.3, 1] as const;
const TOTAL_PRACTICE_PANELS = 4;

function shouldShowPreloaderOnMount(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  if (params.get('autostart') === '1' || params.get('join') || params.get('live')) {
    return false;
  }
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    return false;
  }
  return true;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  theme,
  language,
  onToggleTheme,
  onChangeLanguage,
  onSignIn,
  onSignUp,
  onRequestPasswordReset,
  pendingJoinCode,
  initialLivePin = '',
  soundEnabled = true,
  isRemoteSupabase,
  t,
}) => {
  const isCs = language === 'cs';

  const [showPreloader, setShowPreloader] = useState<boolean>(shouldShowPreloaderOnMount);
  const [heroRevealed, setHeroRevealed] = useState<boolean>(() => !shouldShowPreloaderOnMount());

  const [menuOpen, setMenuOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(
    Boolean(pendingJoinCode) && !initialLivePin
  );
  const [liveGuestModalOpen, setLiveGuestModalOpen] = useState<boolean>(
    Boolean(initialLivePin)
  );

  // Interactive audio feedback toggle
  const [uiSoundEnabled, setUiSoundEnabled] = useState<boolean>(false);

  // Part 1 Hero card switcher + CTA hover scramble state
  const [heroDeckIdx, setHeroDeckIdx] = useState(0);
  const [heroCardFlipped, setHeroCardFlipped] = useState(false);
  const [heroCtaHovered, setHeroCtaHovered] = useState(false);

  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false
  );

  const [isDesktopViewport, setIsDesktopViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );

  // Use pinned fullscreen horizontal slide on desktop (>= 768px) when reduced motion is off;
  // fall back cleanly to native horizontal swipe strip on small touch viewports & reduced motion.
  const isPinnedMode = isDesktopViewport && !prefersReducedMotion;

  // Easter Eggs state: 5x Logo click, "avox"/Konami physics tiles, speed-scroll badge
  const [dragonsDenOpen, setDragonsDenOpen] = useState(false);
  const [arcadeActive, setArcadeActive] = useState(false);
  const [speedBadgeVisible, setSpeedBadgeVisible] = useState(false);
  const logoClickTimestampsRef = useRef<number[]>([]);
  const speedBadgeTimerRef = useRef<number | null>(null);

  const topLangGroupId = useId();

  // Part 2 Pinned Horizontal Runway refs & state
  const runwayRef = useRef<HTMLElement>(null);
  const pinnedViewportRef = useRef<HTMLDivElement>(null);
  const pinnedTrackRef = useRef<HTMLDivElement>(null);
  const mobileTrackRef = useRef<HTMLDivElement>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);

  const maxTranslatePxRef = useRef<number>(0);
  const currentTxRef = useRef<number>(0);
  const lastTxRef = useRef<number>(0);
  const lastTxTimeRef = useRef<number>(0);
  const lastMobileLeftRef = useRef<number>(0);
  const lastMobileTimeRef = useRef<number>(0);

  const [runwayHeightPx, setRunwayHeightPx] = useState<number>(2100);
  const [activePanelIdx, setActivePanelIdx] = useState<number>(0);
  const [trackEdges, setTrackEdges] = useState({
    canPrev: false,
    canNext: true,
    progressPct: 0,
  });

  const triggerSpeedBadge = useCallback(() => {
    setSpeedBadgeVisible(true);
    if (speedBadgeTimerRef.current !== null) {
      window.clearTimeout(speedBadgeTimerRef.current);
    }
    speedBadgeTimerRef.current = window.setTimeout(() => {
      speedBadgeTimerRef.current = null;
      setSpeedBadgeVisible(false);
    }, 2400);
  }, []);

  useEffect(() => {
    return () => {
      if (speedBadgeTimerRef.current !== null) {
        window.clearTimeout(speedBadgeTimerRef.current);
      }
    };
  }, []);

  // Viewport & reduced motion listeners
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const motionMq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const syncViewport = () => {
      setIsDesktopViewport(window.innerWidth >= 768);
      if (motionMq) {
        setPrefersReducedMotion(motionMq.matches);
        if (motionMq.matches) {
          setShowPreloader(false);
          setHeroRevealed(true);
        }
      }
    };
    syncViewport();
    window.addEventListener('resize', syncViewport, { passive: true });
    motionMq?.addEventListener?.('change', syncViewport);
    return () => {
      window.removeEventListener('resize', syncViewport);
      motionMq?.removeEventListener?.('change', syncViewport);
    };
  }, []);

  // Part 2 Desktop Pinned Scroll Choreography (zero early movement, clean 0% / 100% release)
  useEffect(() => {
    if (!isPinnedMode) return;
    const runwayEl = runwayRef.current;
    const trackEl = pinnedTrackRef.current;
    if (!runwayEl || !trackEl) return;

    let rafId = 0;

    const measureAndSync = () => {
      const vh = window.innerHeight;
      const vw = window.innerWidth;
      const trackViewport = pinnedViewportRef.current || trackEl.parentElement;
      const viewportWidth = trackViewport?.clientWidth || vw;
      const maxTx = Math.max(0, trackEl.scrollWidth - viewportWidth);
      maxTranslatePxRef.current = maxTx;

      // Height ensures smooth, forgiving travel across the 4 full-width slides
      const scrollTravel = Math.max(Math.round(vh * 1.15), Math.round(maxTx * 0.55));
      const targetHeight = vh + scrollTravel;
      setRunwayHeightPx((prev) => (Math.abs(prev - targetHeight) > 2 ? targetHeight : prev));
    };

    const updateFrame = () => {
      rafId = 0;
      const rect = runwayEl.getBoundingClientRect();
      const vh = window.innerHeight;
      const maxTx = maxTranslatePxRef.current;

      const metrics = computeHorizontalTrackProgress({
        sectionTopDoc: window.scrollY + rect.top,
        sectionHeight: runwayEl.offsetHeight,
        viewportHeight: vh,
        scrollY: window.scrollY,
        maxTranslatePx: maxTx,
        direction: 'ltr',
      });

      currentTxRef.current = Math.abs(metrics.translateX);
      trackEl.style.transform = `translate3d(${metrics.translateX}px, 0, 0)`;
      if (progressBarRef.current) {
        progressBarRef.current.style.transform = `scaleX(${Math.max(0.12, metrics.progress)})`;
      }

      // Detect rapid horizontal progress burst -> brief speed badge
      const now = performance.now();
      const deltaPx = Math.abs(metrics.translateX - lastTxRef.current);
      const deltaMs = now - lastTxTimeRef.current;
      if (
        deltaPx >= 65 &&
        isHighSpeedScrollBurst({ deltaPx, deltaMs, minSpeedPxPerMs: 1.5 })
      ) {
        triggerSpeedBadge();
      }
      lastTxRef.current = metrics.translateX;
      lastTxTimeRef.current = now;

      const nextIdx = Math.min(
        TOTAL_PRACTICE_PANELS - 1,
        Math.max(0, Math.round(metrics.progress * (TOTAL_PRACTICE_PANELS - 1)))
      );
      const nextPct = Math.round(metrics.progress * 100);
      const nextCanPrev = metrics.progress > 0.02;
      const nextCanNext = metrics.progress < 0.98;

      setActivePanelIdx((prev) => (prev === nextIdx ? prev : nextIdx));
      setTrackEdges((prev) =>
        prev.canPrev === nextCanPrev &&
        prev.canNext === nextCanNext &&
        prev.progressPct === nextPct
          ? prev
          : { canPrev: nextCanPrev, canNext: nextCanNext, progressPct: nextPct }
      );
    };

    const scheduleFrame = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(updateFrame);
      }
    };

    measureAndSync();
    updateFrame();

    const handleResize = () => {
      measureAndSync();
      scheduleFrame();
    };

    window.addEventListener('scroll', scheduleFrame, { passive: true });
    window.addEventListener('resize', handleResize, { passive: true });

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(handleResize);
      ro.observe(trackEl);
      ro.observe(runwayEl);
      if (pinnedViewportRef.current) {
        ro.observe(pinnedViewportRef.current);
      }
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', scheduleFrame);
      window.removeEventListener('resize', handleResize);
      ro?.disconnect();
      if (trackEl) trackEl.style.transform = '';
    };
  }, [isPinnedMode, triggerSpeedBadge, runwayHeightPx]);

  // Mobile / Reduced-motion horizontal fallback sync & speed badge
  useEffect(() => {
    if (isPinnedMode) return;
    const el = mobileTrackRef.current;
    if (!el) return;

    const syncMobileTrack = () => {
      const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
      const left = el.scrollLeft;
      const progress = maxScroll > 2 ? Math.max(0, Math.min(1, left / maxScroll)) : 0;

      if (progressBarRef.current) {
        progressBarRef.current.style.transform = `scaleX(${Math.max(0.12, progress)})`;
      }

      const now = performance.now();
      const deltaPx = Math.abs(left - lastMobileLeftRef.current);
      const deltaMs = now - lastMobileTimeRef.current;
      if (
        deltaPx >= 75 &&
        isHighSpeedScrollBurst({ deltaPx, deltaMs, minSpeedPxPerMs: 1.5 })
      ) {
        triggerSpeedBadge();
      }
      lastMobileLeftRef.current = left;
      lastMobileTimeRef.current = now;

      const nextIdx = Math.min(
        TOTAL_PRACTICE_PANELS - 1,
        Math.max(0, Math.round(progress * (TOTAL_PRACTICE_PANELS - 1)))
      );
      setActivePanelIdx(nextIdx);
      setTrackEdges({
        canPrev: left > 4,
        canNext: maxScroll > 4 && left < maxScroll - 4,
        progressPct: Math.round(progress * 100),
      });
    };

    syncMobileTrack();
    el.addEventListener('scroll', syncMobileTrack, { passive: true });
    window.addEventListener('resize', syncMobileTrack, { passive: true });
    return () => {
      el.removeEventListener('scroll', syncMobileTrack);
      window.removeEventListener('resize', syncMobileTrack);
    };
  }, [isPinnedMode, triggerSpeedBadge]);

  // Compute distinct unclipped panel stop positions (0..maxTx) for the pinned track
  const getPinnedPanelStops = useCallback((): number[] => {
    const trackEl = pinnedTrackRef.current;
    if (!trackEl) return [0];
    const viewportWidth = pinnedViewportRef.current?.clientWidth || trackEl.parentElement?.clientWidth || window.innerWidth;
    const maxTx = Math.max(0, trackEl.scrollWidth - viewportWidth);
    maxTranslatePxRef.current = maxTx;
    const paddingLeft = parseFloat(window.getComputedStyle(trackEl).paddingLeft) || 0;
    return Array.from(trackEl.children).map((child) => {
      const el = child as HTMLElement;
      return Math.min(maxTx, Math.max(0, Math.round(el.offsetLeft - paddingLeft)));
    });
  }, []);

  // Jump cleanly to any horizontal panel index (0..3) without clipping cards
  const jumpToPanel = useCallback(
    (panelIndex: number) => {
      const clampedIdx = Math.max(0, Math.min(TOTAL_PRACTICE_PANELS - 1, panelIndex));

      if (isPinnedMode) {
        const runwayEl = runwayRef.current;
        if (!runwayEl) return;
        const stops = getPinnedPanelStops();
        const maxTx = maxTranslatePxRef.current;
        const rect = runwayEl.getBoundingClientRect();
        const sectionTopDoc = Math.round(window.scrollY + rect.top);
        const runwayScrollable = Math.max(0, runwayEl.offsetHeight - window.innerHeight);

        if (maxTx > 0 && stops[clampedIdx] !== undefined) {
          const targetProgress = Math.max(0, Math.min(1, stops[clampedIdx] / maxTx));
          smoothScrollToY(Math.round(sectionTopDoc + targetProgress * runwayScrollable), {
            durationMs: 520,
          });
          return;
        }

        const targetY = computeScrollYForHorizontalPanel({
          sectionTopDoc,
          sectionHeight: runwayEl.offsetHeight,
          viewportHeight: window.innerHeight,
          panelIndex: clampedIdx,
          totalPanels: TOTAL_PRACTICE_PANELS,
          direction: 'ltr',
        });
        smoothScrollToY(targetY, { durationMs: 520 });
      } else {
        const el = mobileTrackRef.current;
        if (!el) return;
        const panel = el.children[clampedIdx] as HTMLElement | undefined;
        if (panel) {
          const paddingLeft = parseFloat(window.getComputedStyle(el).paddingLeft) || 16;
          el.scrollTo({
            left: Math.max(0, panel.offsetLeft - paddingLeft),
            behavior: prefersReducedMotion ? 'auto' : 'smooth',
          });
        }
      }
    },
    [getPinnedPanelStops, isPinnedMode, prefersReducedMotion]
  );

  // Step backward/forward to the previous or next distinct unclipped stop
  const stepPinnedOrMobile = useCallback(
    (delta: -1 | 1) => {
      if (!isPinnedMode) {
        jumpToPanel(activePanelIdx + delta);
        return;
      }
      const runwayEl = runwayRef.current;
      if (!runwayEl) return;
      const stops = getPinnedPanelStops();
      const maxTx = maxTranslatePxRef.current;
      const currentTx = currentTxRef.current;
      const uniqueStops = stops.filter((val, idx) => idx === 0 || val - stops[idx - 1] > 8);

      let targetTx = currentTx;
      if (delta > 0) {
        const nextStop = uniqueStops.find((s) => s > currentTx + 12);
        targetTx = nextStop ?? maxTx;
      } else {
        const prevStops = uniqueStops.filter((s) => s < currentTx - 12);
        targetTx = prevStops.length > 0 ? prevStops[prevStops.length - 1] : 0;
      }

      const rect = runwayEl.getBoundingClientRect();
      const sectionTopDoc = Math.round(window.scrollY + rect.top);
      const runwayScrollable = Math.max(0, runwayEl.offsetHeight - window.innerHeight);
      const targetProgress = maxTx > 0 ? Math.max(0, Math.min(1, targetTx / maxTx)) : 0;
      smoothScrollToY(Math.round(sectionTopDoc + targetProgress * runwayScrollable), {
        durationMs: 520,
      });
    },
    [activePanelIdx, getPinnedPanelStops, isPinnedMode, jumpToPanel]
  );

  // Keyboard Left/Right support while pinned track is in view
  useEffect(() => {
    if (!isPinnedMode || authModalOpen || liveGuestModalOpen || menuOpen) return;
    const onArrowNav = (e: KeyboardEvent) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      const runwayEl = runwayRef.current;
      if (!runwayEl) return;
      const rect = runwayEl.getBoundingClientRect();
      const vh = window.innerHeight;
      if (rect.top <= 40 && rect.bottom >= vh - 40) {
        e.preventDefault();
        stepPinnedOrMobile(e.key === 'ArrowRight' ? 1 : -1);
      }
    };
    window.addEventListener('keydown', onArrowNav);
    return () => window.removeEventListener('keydown', onArrowNav);
  }, [authModalOpen, isPinnedMode, liveGuestModalOpen, menuOpen, stepPinnedOrMobile]);

  // Escape key handling for modals
  useEffect(() => {
    if (!authModalOpen && !liveGuestModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (liveGuestModalOpen) setLiveGuestModalOpen(false);
        else if (authModalOpen) setAuthModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [authModalOpen, liveGuestModalOpen]);

  // Easter Egg: Konami Code OR typing "avox" anywhere outside text inputs
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const recentKeys: string[] = [];

    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      const key = e.key.toLowerCase();
      recentKeys.push(key);
      if (recentKeys.length > 12) recentKeys.shift();

      const last4 = recentKeys.slice(-4).join('');
      const last10 = recentKeys.slice(-10);
      const konamiMatched =
        last10.length === KONAMI_SEQUENCE.length &&
        last10.every((k, idx) => k === KONAMI_SEQUENCE[idx]);

      if (last4 === 'avox' || konamiMatched) {
        recentKeys.length = 0;
        playTone('complete', uiSoundEnabled || soundEnabled);
        setArcadeActive(true);
      }
    };

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [soundEnabled, uiSoundEnabled]);

  const scrollToLandingSection = useCallback((hrefOrId: string) => {
    const cleanId = hrefOrId.startsWith('#') ? hrefOrId.slice(1) : hrefOrId;
    if (cleanId === 'practice-arena') {
      smoothScrollToId(cleanId, { ignoreStickyHeader: true, extraGapPx: 0 });
      return;
    }
    smoothScrollToId(cleanId, { extraGapPx: 16 });
  }, []);

  // Easter Egg: 5 rapid clicks on AVOX logo mark
  const handleLogoClick = (e: React.MouseEvent) => {
    e.preventDefault();
    const now = performance.now();
    const recent = logoClickTimestampsRef.current.filter((ts) => now - ts < 2400);
    recent.push(now);
    logoClickTimestampsRef.current = recent;

    if (recent.length >= 5) {
      logoClickTimestampsRef.current = [];
      playTone('complete', uiSoundEnabled || soundEnabled);
      setDragonsDenOpen(true);
      return;
    }

    playTone('pop', uiSoundEnabled);
    window.scrollTo({
      top: 0,
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
    });
  };

  const currentHeroCard = HERO_VOCAB_DECK[heroDeckIdx];

  const practiceStepLabels = useMemo(
    () => [
      { id: 'spacing', label: isCs ? 'Rozestupy' : 'Spacing' },
      { id: 'modes', label: isCs ? 'Režimy & testy' : 'Modes & Recall' },
      { id: 'live', label: isCs ? 'Live Aréna' : 'Live Arena' },
      { id: 'mistakes', label: isCs ? 'Chyby & zvuk' : 'Mistakes & Audio' },
    ],
    [isCs]
  );

  const keyFeatures = useMemo(
    () => [
      {
        num: '01',
        title: isCs ? 'Chytrý rozestup' : 'Smart Cooldowns',
        desc: isCs
          ? 'Slovíčka se vrací po 2–7 krocích, nikdy bezmyšlenkovitě dvakrát za sebou.'
          : 'Terms resurface after 2–7 steps, never repetitively back-to-back.',
      },
      {
        num: '02',
        title: isCs ? 'Uložené checkpointy' : 'Saved Checkpoints',
        desc: isCs
          ? 'Rozdělaná lekce si pamatuje 50% milník, takže pokračuješ přesně tam, kde jsi přestal.'
          : 'Unfinished sessions resume cleanly from your 50% progress checkpoint.',
      },
      {
        num: '03',
        title: isCs ? 'Rodilá výslovnost' : 'Native BCP-47 Audio',
        desc: isCs
          ? 'Každé slovíčko mluví správným hlasem daného jazyka bez rušivého čtení překladu.'
          : 'Target terms play in the exact native voice without spoiling translations.',
      },
      {
        num: '04',
        title: isCs ? 'Live Aréna & offline PWA' : 'Live Arena & PWA',
        desc: isCs
          ? 'Spusť třídní soutěž přes PIN nebo QR kód a procvičuj plynule na mobilu i bez reklam.'
          : 'Host instant PIN/QR classroom battles or practice ad-free across any screen.',
      },
    ],
    [isCs]
  );

  const handlePreloaderRevealStart = useCallback(() => {
    setHeroRevealed(true);
  }, []);

  const handlePreloaderFinish = useCallback(() => {
    setShowPreloader(false);
    setHeroRevealed(true);
  }, []);

  // Shared 4 panels inside Part 2 (used in desktop pinned track and mobile swipe fallback)
  const renderPracticePanels = (panelWidthClass: string) => (
    <>
      {/* PANEL 01: Smart Spacing */}
      <article
        className={`avox-dark-glass box-border flex ${panelWidthClass} min-w-0 max-w-full flex-none snap-start flex-col justify-between gap-2.5 overflow-hidden rounded-[1.5rem] p-4 py-3 text-[#f5f7f5] md:gap-3 md:p-5 md:py-4`}
      >
        <div className="min-w-0 space-y-0.5">
          <h3 className="editorial-display text-lg font-bold text-[#f5f7f5] sm:text-xl lg:text-2xl">
            {isCs ? 'Žádné tupé opakování po sobě' : 'Zero mindless back-to-back repeats'}
          </h3>
          <p className="text-xs leading-snug text-[#f5f7f5]/75 sm:text-sm">
            {isCs
              ? 'Každé slovo dostane bezpečný odstup podle obtížnosti, aby mozek vybavoval aktivně.'
              : 'Every word waits behind a safe cooldown gap so recall actually sticks.'}
          </p>
        </div>

        <div className="min-w-0 max-w-full">
          <MiniSpacingVisualizer language={language} uiSoundEnabled={uiSoundEnabled} />
        </div>
      </article>

      {/* PANEL 02: Modes, Checkpoints & Active Typing */}
      <article
        className={`avox-dark-glass box-border flex ${panelWidthClass} min-w-0 max-w-full flex-none snap-start flex-col justify-between gap-2.5 overflow-hidden rounded-[1.5rem] p-4 py-3 text-[#f5f7f5] md:gap-3 md:p-5 md:py-4`}
      >
        <div className="min-w-0 space-y-0.5">
          <h3 className="editorial-display text-lg font-bold text-[#f5f7f5] sm:text-xl lg:text-2xl">
            {isCs ? '1 bod za hru, 2 body za psaní' : '1 pt for games, 2 pts for typing'}
          </h3>
          <p className="text-xs leading-snug text-[#f5f7f5]/75 sm:text-sm">
            {isCs
              ? 'Střídej pexeso, spojování dvojic a aktivní psaní. Na 50 % se uloží bezpečný checkpoint.'
              : 'Mix rapid games with typed recall. Every session locks in a 50% progress checkpoint.'}
          </p>
        </div>

        <div className="min-w-0 max-w-full">
          <MiniFlashcardCheck language={language} uiSoundEnabled={uiSoundEnabled} />
        </div>
      </article>

      {/* PANEL 03: Live Classroom Arena */}
      <article
        className={`avox-dark-glass box-border flex ${panelWidthClass} min-w-0 max-w-full flex-none snap-start flex-col justify-between overflow-hidden rounded-[1.5rem] p-0 text-[#f5f7f5]`}
      >
        <MiniLiveArenaPreview
          language={language}
          uiSoundEnabled={uiSoundEnabled}
          onLaunchLiveModal={() => setLiveGuestModalOpen(true)}
        />
      </article>

      {/* PANEL 04: Mistake Queue, Audio & Hidden Corner Peel */}
      <article
        className={`avox-dark-glass box-border relative flex ${panelWidthClass} min-w-0 max-w-full flex-none snap-start flex-col justify-between gap-2.5 overflow-hidden rounded-[1.5rem] p-4 py-3 pb-9 text-[#f5f7f5] md:gap-3 md:p-5 md:py-4 md:pb-10`}
      >
        <div className="min-w-0 space-y-1.5">
          <h3 className="editorial-display text-lg font-bold text-[#f5f7f5] sm:text-xl lg:text-2xl">
            {isCs
              ? 'Chyby se samy vrátí, až na ně přijde chvíle'
              : 'Missed words queue themselves cleanly'}
          </h3>
          <p className="text-xs leading-relaxed text-[#f5f7f5]/75 sm:text-sm">
            {isCs
              ? 'Zaváhání se automaticky uloží do balíku chyb a přehraje s rodilou výslovností. Když chceš klid, zvuk jedním klikem ztišíš.'
              : 'Any miss goes straight to your review queue with native audio—mute or unmute tactile feedback in one tap.'}
          </p>
        </div>

        <div className="min-w-0 space-y-2.5">
          <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-3">
            <div className="min-w-0 rounded-xl border border-white/12 bg-white/[0.06] p-3">
              <p className="font-mono-meta text-[11px] uppercase tracking-[0.08em] text-[#7ce8a8]">
                {isCs ? 'Mix lekcí' : 'Deck Mix'}
              </p>
              <p className="mt-1 text-sm font-bold text-[#f5f7f5]">
                {isCs ? 'Spoj více sad před testem' : 'Merge units before exams'}
              </p>
            </div>
            <div className="min-w-0 rounded-xl border border-white/12 bg-white/[0.06] p-3">
              <p className="font-mono-meta text-[11px] uppercase tracking-[0.08em] text-[#7ce8a8]">
                {isCs ? 'Rodilý hlas' : 'BCP-47 Audio'}
              </p>
              <p className="mt-1 text-sm font-bold text-[#f5f7f5]">
                {isCs ? 'Čte vždy cizí výraz' : 'Speaks target term only'}
              </p>
            </div>
          </div>

          <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-white/12 bg-white/[0.06] px-4 py-2.5">
            <div className="flex min-w-0 items-center gap-2 text-xs font-semibold text-[#f5f7f5]">
              <Layers className="h-4 w-4 shrink-0 text-[#7ce8a8]" aria-hidden="true" />
              <span>{isCs ? 'Připraveno pro třídu i samostudium' : 'Ready for class or solo study'}</span>
            </div>
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-full bg-[#b8e946] px-4 text-xs font-semibold text-[#0d2b22] transition-colors hover:bg-[#c4f052] whitespace-nowrap"
            >
              <span>{isCs ? 'Vyzkoušet' : 'Try now'}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Hidden Corner-Peel Note */}
        <CornerPeelCardNote language={language} uiSoundEnabled={uiSoundEnabled} />
      </article>
    </>
  );

  const [closingVisible, setClosingVisible] = useState(false);
  const closingCtaRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = closingCtaRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setClosingVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setClosingVisible(true);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0.15 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="editorial-stage min-h-[100dvh] bg-[#ffffff] p-3 text-[#f5f7f5] selection:bg-[#b8e946] selection:text-[#0d2b22] md:p-5">
      <Preloader
        visible={showPreloader}
        targetSelector='[data-testid="landing-logo-mark"]'
        onRevealStart={handlePreloaderRevealStart}
        onFinish={handlePreloaderFinish}
      />

      <DragonsDenBurst
        visible={dragonsDenOpen}
        language={language}
        onDismiss={() => setDragonsDenOpen(false)}
      />

      <ArcadeTilesOverlay
        active={arcadeActive}
        language={language}
        onClose={() => setArcadeActive(false)}
      />

      <LandingMenuOverlay
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        onOpenAuth={() => setAuthModalOpen(true)}
        onOpenLiveGuest={() => setLiveGuestModalOpen(true)}
        onNavigateSection={scrollToLandingSection}
        language={language}
        onChangeLanguage={onChangeLanguage}
      />

      {/* Rounded Framed Canvas inside the Crisp White Outer Frame */}
      <div className="overflow-x-clip rounded-[24px] bg-[#0d2b22] shadow-[0_24px_60px_-28px_rgba(13,43,34,0.22)] md:rounded-[28px]">
        {/* Sticky Minimal Top Navigation Bar */}
        <header
          data-sticky-header="true"
          className="sticky top-0 z-40 border-b border-white/12 bg-[#0d2b22]/85 text-[#f5f7f5] backdrop-blur-md"
        >
        <div className="mx-auto flex max-w-[1400px] items-center justify-between gap-4 px-4 py-3 sm:px-8 sm:py-3.5">
          {/* Zone 1: Geometric AV+O Monogram (Preloader morph target & 5x click Easter egg) */}
          <a
            href="#hero-title"
            onClick={handleLogoClick}
            data-testid="landing-logo-link"
            className="flex min-h-[44px] shrink-0 items-center gap-2.5 text-[#f5f7f5] whitespace-nowrap"
          >
            <span
              data-testid="landing-logo-mark"
              className={`inline-flex h-9 w-9 shrink-0 items-center justify-center transition-opacity duration-200 ${
                showPreloader && !heroRevealed ? 'opacity-0' : 'opacity-100'
              }`}
            >
              <AvoxLogo variant="light" className="h-9 w-9" />
            </span>
            <span className="text-xs font-bold uppercase tracking-[0.22em] sm:text-sm">
              AVOX
            </span>
          </a>

          {/* Zone 2: 3 Clean Editorial Links Matching the 3 Parts */}
          <nav
            aria-label={isCs ? 'Hlavní navigace' : 'Primary navigation'}
            className="hidden items-center gap-8 text-[13px] font-medium text-[#f5f7f5]/75 lg:flex"
          >
            <a
              href="#hero-title"
              onClick={(e) => {
                e.preventDefault();
                scrollToLandingSection('#hero-title');
              }}
              className="nav-underline-link py-1 whitespace-nowrap shrink-0 transition-colors hover:text-[#f5f7f5]"
            >
              <TextScramble
                text={isCs ? 'Úvod' : 'Intro'}
                trigger={false}
                scrambleOnHover
                hoverDurationMs={240}
              />
            </a>
            <a
              href="#practice-arena"
              onClick={(e) => {
                e.preventDefault();
                scrollToLandingSection('#practice-arena');
              }}
              className="nav-underline-link py-1 whitespace-nowrap shrink-0 transition-colors hover:text-[#f5f7f5]"
            >
              <TextScramble
                text={isCs ? 'Praxe & Aréna' : 'Practice & Arena'}
                trigger={false}
                scrambleOnHover
                hoverDurationMs={240}
              />
            </a>
            <a
              href="#languages"
              onClick={(e) => {
                e.preventDefault();
                scrollToLandingSection('#languages');
              }}
              className="nav-underline-link py-1 whitespace-nowrap shrink-0 transition-colors hover:text-[#f5f7f5]"
            >
              <TextScramble
                text={isCs ? 'Jazyky & Funkce' : 'Languages & Features'}
                trigger={false}
                scrambleOnHover
                hoverDurationMs={240}
              />
            </a>
          </nav>

          {/* Zone 3: Language Toggle (CZ / EN), Login Trigger, Menu */}
          <div className="flex shrink-0 items-center gap-2">
            <LayoutGroup id={topLangGroupId}>
              <div className="hidden items-center rounded-full border border-white/15 bg-white/[0.08] p-0.5 min-[420px]:flex">
                <button
                  type="button"
                  onClick={() => onChangeLanguage('cs')}
                  aria-pressed={language === 'cs'}
                  className={`relative inline-flex min-h-[36px] min-w-[38px] items-center justify-center overflow-hidden rounded-full px-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    language === 'cs'
                      ? 'text-[#0d2b22]'
                      : 'text-[#f5f7f5]/75 hover:text-[#f5f7f5]'
                  }`}
                >
                  {language === 'cs' && (
                    <SlidingPill
                      layoutId={`${topLangGroupId}-pill`}
                      className="rounded-full bg-[#b8e946]"
                    />
                  )}
                  <span className="relative z-10">CZ</span>
                </button>
                <button
                  type="button"
                  onClick={() => onChangeLanguage('en')}
                  aria-pressed={language === 'en'}
                  className={`relative inline-flex min-h-[36px] min-w-[38px] items-center justify-center overflow-hidden rounded-full px-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    language === 'en'
                      ? 'text-[#0d2b22]'
                      : 'text-[#f5f7f5]/75 hover:text-[#f5f7f5]'
                  }`}
                >
                  {language === 'en' && (
                    <SlidingPill
                      layoutId={`${topLangGroupId}-pill`}
                      className="rounded-full bg-[#b8e946]"
                    />
                  )}
                  <span className="relative z-10">EN</span>
                </button>
              </div>
            </LayoutGroup>

            <button
              type="button"
              onClick={() => {
                playTone('pop', uiSoundEnabled);
                setAuthModalOpen(true);
              }}
              data-testid="landing-login-btn"
              className="btn-pill-lime group inline-flex h-10 items-center gap-2 px-4 text-xs font-semibold hover:bg-[#c4f052] whitespace-nowrap sm:px-5 sm:text-[13px]"
            >
              <span className="btn-text-roll">
                <span className="btn-text-roll-inner">
                  {isCs ? 'Přihlásit se' : 'Sign In'}
                </span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              data-testid="landing-menu-btn"
              aria-label={isCs ? 'Otevřít menu' : 'Open menu'}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-white/[0.08] text-[#f5f7f5] transition-colors hover:border-[#b8e946] hover:bg-[#b8e946] hover:text-[#0d2b22] active:scale-[0.98]"
            >
              <Menu className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main 3-Part Architecture */}
      <main>
        <div className="avox-upper-emerald">
          {/* ================================================================= */}
          {/* PART 1 — INTRO (TITLE, WHAT AVOX IS & INTERACTIVE LIVE CARD)      */}
          {/* ================================================================= */}
          <section
            id="hero-title"
            className="mx-auto max-w-[1400px] scroll-mt-24 px-4 pt-6 pb-10 sm:px-8 sm:pt-9 sm:pb-16"
          >
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, y: 16 }}
              animate={heroRevealed ? { opacity: 1, y: 0 } : { opacity: 0, y: 16 }}
              transition={
                prefersReducedMotion
                  ? { duration: 0.01 }
                  : { duration: 0.65, ease: SPRING_EASE }
              }
              className="avox-landing-hero-glass rounded-[1.5rem] p-6 text-[#f5f7f5] sm:rounded-[1.75rem] sm:p-10 lg:p-12"
            >
              <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12">
                <div className="space-y-5 lg:col-span-7">
                  <h1
                    data-testid="hero-headline"
                    className="editorial-display text-[clamp(2.25rem,5.3vw,4.5rem)] font-bold text-[#f5f7f5]"
                  >
                    <TextScramble
                      text={isCs ? 'OVLÁDNI JAZYK.' : 'MASTER WORDS.'}
                      trigger={heroRevealed}
                      durationMs={780}
                    />
                    <br />
                    <span className="text-[#7ce8a8]">
                      <TextScramble
                        text={isCs ? 'HRAVĚ A PŘESNĚ.' : 'FAST & PLAYFUL.'}
                        trigger={heroRevealed}
                        durationMs={800}
                        delayMs={120}
                      />
                    </span>
                  </h1>

                  <p className="max-w-xl text-base leading-relaxed text-[#f5f7f5]/82 sm:text-lg">
                    {isCs
                      ? 'Avox je chytré procvičování slovní zásoby bez zbytečného opakování. Slovíčka dostávají bezpečné rozestupy, lekce si pamatují 50% checkpointy a celá třída může soutěžit živě v Live Aréně.'
                      : 'Avox delivers smart vocabulary mastery without mindless repetition. Words follow safe cooldown spacing, sessions save 50% checkpoints, and classrooms compete live via PIN.'}
                  </p>

                  <div className="flex flex-col gap-3 pt-1 min-[460px]:flex-row min-[460px]:flex-wrap min-[460px]:items-center">
                    <MagneticButton
                      type="button"
                      onClick={() => setAuthModalOpen(true)}
                      onPointerEnter={(e) => {
                        if (e.pointerType !== 'touch') setHeroCtaHovered(true);
                      }}
                      onPointerLeave={() => setHeroCtaHovered(false)}
                      uiSoundEnabled={uiSoundEnabled}
                      data-testid="landing-start-cta"
                      className="btn-pill-lime group inline-flex min-h-[48px] items-center justify-center gap-2.5 px-7 text-sm font-semibold shadow-[0_14px_32px_-12px_rgba(184,233,70,0.45)] hover:bg-[#c4f052] whitespace-nowrap"
                    >
                      <span className="btn-text-roll">
                        <span className="btn-text-roll-inner">
                          <TextScramble
                            text={isCs ? 'Začít procvičovat' : 'Start practicing'}
                            trigger={false}
                            hovered={heroCtaHovered}
                            hoverDurationMs={250}
                          />
                          <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5" />
                        </span>
                      </span>
                    </MagneticButton>

                    <MagneticButton
                      type="button"
                      onClick={() => setLiveGuestModalOpen(true)}
                      uiSoundEnabled={uiSoundEnabled}
                      data-testid="landing-live-pin-btn"
                      className="group inline-flex min-h-[48px] items-center justify-center gap-2.5 rounded-full border border-white/20 bg-white/[0.08] px-6 text-sm font-semibold text-[#f5f7f5] transition-colors hover:border-white/35 hover:bg-white/[0.15] whitespace-nowrap"
                    >
                      <Radio className="h-4 w-4 text-[#7ce8a8]" aria-hidden="true" />
                      <span className="btn-text-roll">
                        <span className="btn-text-roll-inner">
                          {isCs ? 'Live Aréna' : 'Live Arena'}
                        </span>
                      </span>
                    </MagneticButton>
                  </div>
                </div>

                {/* Right Column: Interactive Live Card Preview */}
                <div className="lg:col-span-5">
                  <Tilt3D
                    maxTilt={6}
                    liftY={-4}
                    baseRotateDeg={0.6}
                    className="mx-auto w-full max-w-[420px]"
                  >
                    <div className="avox-dark-glass rounded-[1.5rem] p-5 text-[#f5f7f5] sm:rounded-[1.65rem] sm:p-6">
                      <div className="mb-3.5 flex items-center justify-end text-[11px] font-medium text-[#f5f7f5]/70">
                        <span className="font-mono-meta tabular-nums">
                          0{heroDeckIdx + 1} / 0{HERO_VOCAB_DECK.length}
                        </span>
                      </div>

                      <button
                        type="button"
                        data-testid="hero-flip-card-btn"
                        onClick={() => {
                          playTone('flip', uiSoundEnabled);
                          setHeroCardFlipped((f) => !f);
                        }}
                        className="perspective-900 block h-44 w-full text-left sm:h-48"
                      >
                        <motion.div
                          animate={{ rotateY: heroCardFlipped ? 180 : 0 }}
                          transition={
                            prefersReducedMotion
                              ? { duration: 0.01 }
                              : { type: 'spring', stiffness: 250, damping: 24 }
                          }
                          className="preserve-3d relative h-full w-full"
                        >
                          <div className="flip-face-front absolute inset-0 flex flex-col justify-between rounded-2xl border border-white/35 bg-[#f2f7f4] p-5 text-[#0f2e24]">
                            <div className="flex items-center justify-between text-xs text-[#466358]">
                              <span className="font-mono-meta font-medium">
                                {currentHeroCard.ttsLang}
                              </span>
                              <span className="font-mono-meta text-[11px] uppercase tracking-[0.08em] text-[#1d5645]">
                                {isCs ? 'Otočit' : 'Flip'}
                              </span>
                            </div>
                            <div>
                              <p className="editorial-display text-3xl font-bold text-[#0d2b22]">
                                {currentHeroCard.word}
                              </p>
                              <p className="mt-2 text-xs font-medium text-[#466358]">
                                {isCs
                                  ? 'Klepnutím zobrazíš překlad'
                                  : 'Tap to reveal translation'}
                              </p>
                            </div>
                          </div>

                          <div className="flip-face-back absolute inset-0 flex flex-col justify-between rounded-2xl border border-white/35 bg-[#e6f0ec] p-5 text-[#0f2e24]">
                            <span className="font-mono-meta text-[11px] uppercase tracking-[0.1em] text-[#1d5645]">
                              {isCs ? 'Překlad' : 'Translation'}
                            </span>
                            <div>
                              <p className="editorial-display text-3xl font-bold text-[#0d2b22]">
                                {isCs
                                  ? currentHeroCard.translationCs
                                  : currentHeroCard.translationEn}
                              </p>
                              <p className="mt-2 text-xs text-[#466358]">
                                {currentHeroCard.word}
                              </p>
                            </div>
                          </div>
                        </motion.div>
                      </button>

                      <div className="mt-4 flex items-center justify-between gap-3 pt-1">
                        <MiniAudioWaveButton
                          word={currentHeroCard.word}
                          ttsLang={currentHeroCard.ttsLang}
                          language={language}
                          uiSoundEnabled={uiSoundEnabled}
                          variant="dark"
                        />
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              playTone('pop', uiSoundEnabled);
                              setHeroCardFlipped(false);
                              setHeroDeckIdx(
                                (prev) =>
                                  (prev - 1 + HERO_VOCAB_DECK.length) %
                                  HERO_VOCAB_DECK.length
                              );
                            }}
                            aria-label={isCs ? 'Předchozí slovíčko' : 'Previous word'}
                            className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/18 bg-white/[0.08] text-[#f5f7f5] transition-colors hover:border-[#b8e946] hover:bg-[#b8e946] hover:text-[#0d2b22] active:scale-[0.98]"
                          >
                            <ArrowLeft className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              playTone('pop', uiSoundEnabled);
                              setHeroCardFlipped(false);
                              setHeroDeckIdx(
                                (prev) => (prev + 1) % HERO_VOCAB_DECK.length
                              );
                            }}
                            aria-label={isCs ? 'Další slovíčko' : 'Next word'}
                            className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/18 bg-white/[0.08] text-[#f5f7f5] transition-colors hover:border-[#b8e946] hover:bg-[#b8e946] hover:text-[#0d2b22] active:scale-[0.98]"
                          >
                            <ArrowRight className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </Tilt3D>
                </div>
              </div>
            </motion.div>
          </section>

          {/* ================================================================= */}
          {/* PART 2 — PRACTICE & LIVE ARENA (FULLSCREEN PINNED SLIDE)          */}
          {/* ================================================================= */}
          <section
            id="practice-arena"
            ref={runwayRef}
            aria-label={isCs ? 'Procvičování a Live Aréna' : 'Practice and Live Arena'}
            style={isPinnedMode ? { height: `${runwayHeightPx}px` } : undefined}
            className="relative w-full bg-transparent"
          >
            <div
              data-testid="practice-sticky-stage"
              className={
                isPinnedMode
                  ? 'sticky top-0 flex h-[100dvh] max-h-[100dvh] w-full flex-col justify-between overflow-hidden pt-[72px] pb-2 md:pt-[76px] md:pb-3'
                  : 'flex w-full flex-col justify-between py-5'
              }
            >
              {/* Part 2 Header Controls */}
              <div className="mx-auto flex w-full max-w-[1400px] flex-none flex-col justify-between gap-2 px-4 pt-0.5 pb-1 md:px-8 lg:flex-row lg:items-end">
                <div>
                  <h2 className="editorial-display text-lg font-bold text-[#f5f7f5] sm:text-xl lg:text-2xl">
                    {isCs
                      ? 'Rytmus učení i živé souboje v jednom toku'
                      : 'Guided practice & live classroom battles'}
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <AnimatePresence>
                    {speedBadgeVisible && (
                      <motion.div
                        key="speed-scroll-badge"
                        data-testid="speed-scroll-badge"
                        initial={
                          prefersReducedMotion
                            ? { opacity: 0 }
                            : { opacity: 0, y: 6, scale: 0.94 }
                        }
                        animate={
                          prefersReducedMotion
                            ? { opacity: 1 }
                            : { opacity: 1, y: 0, scale: 1 }
                        }
                        exit={
                          prefersReducedMotion
                            ? { opacity: 0 }
                            : { opacity: 0, y: 4, scale: 0.94 }
                        }
                        transition={{ duration: 0.2, ease: SPRING_EASE }}
                        className="pointer-events-none inline-flex items-center gap-1.5 rounded-full border border-[#b8e946]/60 bg-[#0d2b22]/90 px-3.5 py-1.5 text-xs font-semibold text-[#b8e946]"
                      >
                        <Flame className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{isCs ? 'Rychlý posun!' : 'Speed scroll!'}</span>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  <button
                    type="button"
                    data-testid="landing-sound-toggle"
                    onClick={() => {
                      const next = !uiSoundEnabled;
                      setUiSoundEnabled(next);
                      if (next) playTone('pop', true);
                    }}
                    aria-pressed={uiSoundEnabled}
                    className={`inline-flex min-h-[40px] shrink-0 items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      uiSoundEnabled
                        ? 'border-[#b8e946] bg-[#b8e946] text-[#0d2b22]'
                        : 'border-white/15 bg-white/[0.08] text-[#f5f7f5] hover:border-white/35'
                    }`}
                  >
                    {uiSoundEnabled ? (
                      <Volume2 className="h-3.5 w-3.5 text-[#0d2b22]" aria-hidden="true" />
                    ) : (
                      <VolumeX className="h-3.5 w-3.5 text-[#7ce8a8]" aria-hidden="true" />
                    )}
                    <span>
                      {uiSoundEnabled
                        ? isCs
                          ? 'Zvuk: Zap'
                          : 'Sound: On'
                        : isCs
                        ? 'Zvuk: Vyp'
                        : 'Sound: Off'}
                    </span>
                  </button>

                  <div className="hidden items-center gap-2.5 sm:flex" aria-hidden="true">
                    <div className="h-[2px] w-24 overflow-hidden bg-white/15">
                      <div
                        ref={progressBarRef}
                        className="h-full w-full origin-left bg-[#b8e946] will-change-transform"
                        style={{ transform: 'scaleX(0.12)' }}
                      />
                    </div>
                    <span className="font-mono-meta text-[11px] uppercase tracking-[0.08em] text-[#f5f7f5]/75 tabular-nums">
                      0{activePanelIdx + 1} / 0{TOTAL_PRACTICE_PANELS}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      data-testid="pinned-track-prev"
                      onClick={() => {
                        playTone('pop', uiSoundEnabled);
                        stepPinnedOrMobile(-1);
                      }}
                      disabled={!trackEdges.canPrev}
                      aria-label={isCs ? 'Předchozí karta' : 'Previous panel'}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/16 bg-white/[0.08] text-[#f5f7f5] transition-colors hover:border-[#b8e946] hover:bg-[#b8e946] hover:text-[#0d2b22] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:border-white/16 disabled:hover:bg-white/[0.08] disabled:hover:text-[#f5f7f5]"
                    >
                      <ArrowLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      data-testid="pinned-track-next"
                      onClick={() => {
                        playTone('pop', uiSoundEnabled);
                        stepPinnedOrMobile(1);
                      }}
                      disabled={!trackEdges.canNext}
                      aria-label={isCs ? 'Další karta' : 'Next panel'}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/16 bg-white/[0.08] text-[#f5f7f5] transition-colors hover:border-[#b8e946] hover:bg-[#b8e946] hover:text-[#0d2b22] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:border-white/16 disabled:hover:bg-white/[0.08] disabled:hover:text-[#f5f7f5]"
                    >
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Horizontal Slide Track: Desktop GPU Pinned Track OR Mobile Non-Trapping Swipe Strip */}
              {isPinnedMode ? (
                <div
                  ref={pinnedViewportRef}
                  data-testid="pinned-track-viewport"
                  className="mx-auto flex min-h-0 w-full max-w-[1400px] flex-1 items-center overflow-hidden py-1 [container-type:inline-size]"
                >
                  <div
                    ref={pinnedTrackRef}
                    data-testid="pinned-horizontal-track"
                    className="flex max-h-full w-max flex-nowrap items-stretch gap-4 px-4 md:gap-8 md:px-8 will-change-transform"
                  >
                    {renderPracticePanels(
                      'w-[calc(100cqw-32px)] md:w-[calc(100cqw-64px)]'
                    )}
                  </div>
                </div>
              ) : (
                <div
                  ref={mobileTrackRef}
                  data-testid="mobile-horizontal-track"
                  style={{ WebkitOverflowScrolling: 'touch' }}
                  className="no-scrollbar mt-3 flex flex-row flex-nowrap items-stretch gap-4 overflow-x-auto scroll-smooth px-4 scroll-px-4 pb-2 snap-x snap-mandatory"
                >
                  {renderPracticePanels('w-full')}
                </div>
              )}

              {/* Quick Panel Stepper Footer */}
              <div className="mx-auto flex w-full max-w-[1400px] flex-none items-center justify-between gap-4 px-4 pt-1.5 pb-1 md:px-8">
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
                  {practiceStepLabels.map((step, idx) => {
                    const isActive = activePanelIdx === idx;
                    return (
                      <button
                        key={step.id}
                        type="button"
                        onClick={() => {
                          playTone('pop', uiSoundEnabled);
                          jumpToPanel(idx);
                        }}
                        className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                          isActive
                            ? 'border-[#b8e946] bg-[#b8e946] text-[#0d2b22]'
                            : 'border-white/15 bg-white/[0.08] text-[#f5f7f5]/75 hover:border-white/35 hover:text-[#f5f7f5]'
                        }`}
                      >
                        <span
                          className={`font-mono-meta text-[10px] ${
                            isActive ? 'text-[#0d2b22]/75' : 'text-[#7ce8a8]'
                          }`}
                        >
                          0{idx + 1}
                        </span>
                        <span>{step.label}</span>
                      </button>
                    );
                  })}
                </div>

                <span className="font-mono-meta hidden text-[11px] uppercase tracking-[0.08em] text-[#f5f7f5]/75 tabular-nums md:inline">
                  {trackEdges.progressPct}%
                </span>
              </div>
            </div>
          </section>
      </div>

          {/* ================================================================= */}
          {/* PART 3 — LANGUAGES & KEY FEATURES                                 */}
          {/* ================================================================= */}
          <section
            id="languages"
            aria-label={isCs ? 'Jazyky a funkce' : 'Languages and features'}
            className="avox-lower-botanical w-full scroll-mt-24"
          >
            <div className="pb-safe-lg mx-auto max-w-[1400px] px-4 pt-20 pb-12 sm:px-8 sm:pt-28 sm:pb-16">
              {/* 3A. 3D Floating National Flags Showcase */}
              <RevealOnScroll index={0}>
                <div className="avox-light-surface rounded-[1.5rem] p-5 sm:rounded-[1.75rem] sm:p-10">
                  <LanguageFlagsCluster
                    language={language}
                    uiSoundEnabled={uiSoundEnabled}
                    onOpenAuth={() => setAuthModalOpen(true)}
                    onOpenLiveGuest={() => setLiveGuestModalOpen(true)}
                  />
                </div>
              </RevealOnScroll>

              {/* 3B. Concise Key Features Grid */}
              <RevealOnScroll index={1}>
                <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {keyFeatures.map((feat) => (
                    <div
                      key={feat.num}
                      className="avox-light-surface flex flex-col justify-between rounded-[1.25rem] p-5 transition-colors hover:border-[#10352a]/28"
                    >
                      <div className="space-y-2.5">
                        <span className="font-mono-meta text-xs font-semibold text-[#1d5645]">
                          {feat.num}
                        </span>
                        <h3 className="editorial-display text-lg font-bold text-[#0f2e24]">
                          {feat.title}
                        </h3>
                        <p className="text-sm leading-relaxed text-[#466358]">
                          {feat.desc}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </RevealOnScroll>
            </div>
          </section>
        </main>
      </div>

      {/* Closing Full-Width Rounded Emerald CTA Section */}
      <section
        ref={closingCtaRef}
        data-testid="landing-closing-cta"
        aria-label={isCs ? 'Připraveni procvičovat' : 'Ready to practice'}
        className="editorial-hero-gradient mt-3 rounded-[24px] px-6 py-14 text-center text-[#f5f7f5] sm:px-10 sm:py-20 md:mt-5 md:rounded-[28px]"
      >
        <div className="mx-auto flex max-w-[900px] flex-col items-center">
          <h2 className="editorial-display text-[clamp(2rem,4.6vw,3.75rem)] font-bold tracking-tight text-[#f5f7f5]">
            <TextScramble
              text={isCs ? 'PŘIPRAVENI PROCVIČOVAT?' : 'READY TO PRACTICE?'}
              trigger={closingVisible}
              durationMs={760}
            />
          </h2>

          <div className="mt-8 flex flex-col items-center justify-center gap-3 min-[460px]:flex-row min-[460px]:flex-wrap">
            <MagneticButton
              type="button"
              onClick={() => {
                playTone('pop', uiSoundEnabled);
                setAuthModalOpen(true);
              }}
              uiSoundEnabled={uiSoundEnabled}
              data-testid="landing-closing-signin-btn"
              className="btn-pill-lime group inline-flex min-h-[48px] items-center justify-center gap-2.5 px-7 text-sm font-semibold shadow-[0_14px_32px_-12px_rgba(184,233,70,0.45)] hover:bg-[#c4f052] whitespace-nowrap"
            >
              <span className="btn-text-roll">
                <span className="btn-text-roll-inner">
                  <span>{isCs ? 'Přihlásit se' : 'Sign In'}</span>
                  <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5" />
                </span>
              </span>
            </MagneticButton>

            <MagneticButton
              type="button"
              onClick={() => {
                playTone('pop', uiSoundEnabled);
                setLiveGuestModalOpen(true);
              }}
              uiSoundEnabled={uiSoundEnabled}
              data-testid="landing-closing-live-btn"
              className="group inline-flex min-h-[48px] items-center justify-center gap-2.5 rounded-full border border-white/20 bg-white/[0.08] px-6 text-sm font-semibold text-[#f5f7f5] transition-colors hover:border-white/35 hover:bg-white/[0.15] whitespace-nowrap"
            >
              <Radio className="h-4 w-4 text-[#7ce8a8]" aria-hidden="true" />
              <span className="btn-text-roll">
                <span className="btn-text-roll-inner">
                  {isCs ? 'Live Aréna' : 'Live Arena'}
                </span>
              </span>
            </MagneticButton>
          </div>
        </div>

        {/* Quiet Single-Line Copyright Footer */}
        <footer className="font-mono-meta mx-auto mt-14 flex max-w-[1400px] flex-wrap items-center justify-between gap-2 border-t border-white/12 pt-5 text-[11px] uppercase tracking-[0.06em] text-[#f5f7f5]/65">
          <span>
            © 2026 Avox. {isCs ? 'Všechna práva vyhrazena.' : 'All rights reserved.'}
          </span>
          <span>
            {isCs
              ? 'Školní třídy · Samouci · Live Aréna'
              : 'Classrooms · Self-Learners · Live Arena'}
          </span>
        </footer>
      </section>

      {/* Auth Modal */}
      <AnimatePresence>
        {authModalOpen && (
          <motion.div
            key="auth-modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: SPRING_EASE }}
            role="dialog"
            aria-modal="true"
            aria-label={t.auth.signIn}
            onClick={(e) => {
              if (e.target === e.currentTarget) setAuthModalOpen(false);
            }}
            className="perspective-1200 fixed inset-0 z-[180] flex items-center justify-center overflow-y-auto bg-[#0d2b22]/65 p-4 backdrop-blur-sm"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 8 }}
              transition={{ duration: 0.28, ease: SPRING_EASE }}
              className="w-full max-w-[440px]"
            >
              <AuthScreen
                theme={theme}
                language={language}
                onToggleTheme={onToggleTheme}
                onChangeLanguage={onChangeLanguage}
                onSignIn={onSignIn}
                onSignUp={onSignUp}
                onRequestPasswordReset={onRequestPasswordReset}
                pendingJoinCode={pendingJoinCode}
                isRemoteSupabase={isRemoteSupabase}
                t={t}
                modalMode
                onCloseModal={() => setAuthModalOpen(false)}
              />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Guest Live Arena Modal (Join via PIN or ?live=PIN without registration) */}
      <AnimatePresence>
        {liveGuestModalOpen && (
          <motion.div
            key="live-guest-modal"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: SPRING_EASE }}
            role="dialog"
            aria-modal="true"
            aria-label={t.liveArena.title}
            className="fixed inset-0 z-[190] overflow-y-auto bg-[#ffffff] p-4 sm:p-8"
          >
            <LiveArenaHub
              initialPin={initialLivePin}
              soundEnabled={soundEnabled}
              t={t}
              onExitGuest={() => setLiveGuestModalOpen(false)}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
