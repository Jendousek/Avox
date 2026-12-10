import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import Lenis from 'lenis';
import {
  ArrowLeft,
  ArrowRight,
  Layers,
  Menu,
  Radio,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import type { Translations } from '../i18n/translations';
import type { AppLanguage } from '../types';
import { cancelSmoothScroll, smoothScrollToId, smoothScrollToY } from '../utils/smoothScroll';
import { playTone } from '../utils/sound';
import {
  computeHorizontalTrackProgress,
  computeScrollYForHorizontalPanel,
  isHighSpeedScrollBurst,
  resolveActiveLandingStage,
  type LandingStageId,
} from '../utils/zigZagScroll';
import { AuthScreen } from './AuthScreen';
import { AvoxLogo } from './AvoxLogo';
import { IntroCurtain } from './IntroCurtain';
import {
  ArcadeTilesOverlay,
  DragonsDenBurst,
  MagneticButton,
  MiniAudioWaveButton,
  MiniFlashcardCheck,
  MiniLiveArenaPreview,
  MiniSpacingVisualizer,
  ScrollProgressDock,
  TactileCursorOverlay,
} from './LandingInteractiveWidgets';
import { LandingMenuOverlay } from './LandingMenuOverlay';
import { LiveArenaHub } from './LiveArenaHub';
import { SLIDE_SPRING, SlidingPill } from './SlidingControls';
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
    modeCs: 'Režim 2 body · Psaní',
    modeEn: '2 Pts Mode · Active Typing',
  },
  {
    word: 'la lumière',
    ttsLang: 'fr-FR',
    translationCs: 'světlo',
    translationEn: 'light',
    modeCs: 'Režim 1 bod · Výběr a výslovnost',
    modeEn: '1 Pt Mode · Choice & Audio',
  },
  {
    word: 'der Gipfel',
    ttsLang: 'de-DE',
    translationCs: 'vrchol',
    translationEn: 'summit',
    modeCs: 'Série +20 b. · Checkpoint 100 %',
    modeEn: 'Streak +20 pts · Checkpoint 100%',
  },
];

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

  const [showCurtain, setShowCurtain] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1' || params.get('join') || params.get('live')) {
      return false;
    }
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
    return true;
  });

  const [menuOpen, setMenuOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(
    Boolean(pendingJoinCode) && !initialLivePin
  );
  const [liveGuestModalOpen, setLiveGuestModalOpen] = useState<boolean>(
    Boolean(initialLivePin)
  );

  // Subtle tactile UI pop sound (muted by default; user toggleable in header)
  const [uiSoundEnabled, setUiSoundEnabled] = useState(false);

  // Hero card switcher + interactive mode preview inside Track A Panel 3
  const [heroDeckIdx, setHeroDeckIdx] = useState(0);
  const [heroCardFlipped, setHeroCardFlipped] = useState(false);
  const [activeExerciseTab, setActiveExerciseTab] = useState<
    'typing' | 'pairs' | 'audio' | 'visual'
  >('typing');

  // Responsive & Reduced Motion detection for horizontal scroll runways
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );
  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false
  );
  const useStickyHorizontal = isDesktop && !prefersReducedMotion;

  // Scroll choreography state (dock + active stage + Easter Egg #4 speed streak)
  const [activeStage, setActiveStage] = useState<LandingStageId>('hero');
  const [speedRecordVisible, setSpeedRecordVisible] = useState(false);

  // Easter Eggs state: #1 5x Logo click, #2 "avox"/Konami physics tiles, #3 Corner peel
  const [dragonsDenOpen, setDragonsDenOpen] = useState(false);
  const [arcadeActive, setArcadeActive] = useState(false);
  const [peelRevealed, setPeelRevealed] = useState(false);
  const logoClickTimestampsRef = useRef<number[]>([]);

  // Scroll runway DOM refs (zero React state during 60fps scroll transforms)
  const heroSectionRef = useRef<HTMLElement>(null);
  const trackARunwayRef = useRef<HTMLElement>(null);
  const trackAViewportRef = useRef<HTMLDivElement>(null);
  const trackAInnerRef = useRef<HTMLDivElement>(null);
  const trackAProgressRef = useRef<HTMLDivElement>(null);

  const liveSectionRef = useRef<HTMLElement>(null);

  const trackBRunwayRef = useRef<HTMLElement>(null);
  const trackBViewportRef = useRef<HTMLDivElement>(null);
  const trackBInnerRef = useRef<HTMLDivElement>(null);
  const trackBProgressRef = useRef<HTMLDivElement>(null);

  const finaleSectionRef = useRef<HTMLElement>(null);
  const lenisRef = useRef<Lenis | null>(null);
  const speedCooldownRef = useRef<number>(0);
  const speedHideTimerRef = useRef<number | null>(null);

  const topLangGroupId = useId();
  const footerLangGroupId = useId();
  const modePillGroupId = useId();

  // Viewport + Reduced-motion listeners
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const desktopMq = window.matchMedia('(min-width: 768px)');
    const motionMq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => {
      setIsDesktop(desktopMq.matches);
      setPrefersReducedMotion(motionMq.matches);
    };
    sync();
    desktopMq.addEventListener?.('change', sync);
    motionMq.addEventListener?.('change', sync);
    return () => {
      desktopMq.removeEventListener?.('change', sync);
      motionMq.removeEventListener?.('change', sync);
    };
  }, []);

  // Lenis smooth wheel integration (disabled under prefers-reduced-motion)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (prefersReducedMotion) {
      lenisRef.current = null;
      return;
    }

    const lenis = new Lenis({
      duration: 0.95,
      smoothWheel: true,
    });
    lenisRef.current = lenis;

    let rafId = 0;
    const raf = (time: number) => {
      lenis.raf(time);
      rafId = window.requestAnimationFrame(raf);
    };
    rafId = window.requestAnimationFrame(raf);

    return () => {
      window.cancelAnimationFrame(rafId);
      lenisRef.current = null;
      lenis.destroy();
      cancelSmoothScroll();
    };
  }, [prefersReducedMotion]);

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

  // Easter Egg #2: Konami Code OR typing "avox" anywhere outside text inputs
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

  // 60fps Zig-Zag Vertical-to-Horizontal Scroll Choreography Engine
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const metrics = {
      heroTop: 0,
      heroHeight: 800,
      trackATop: 800,
      trackAHeight: 2400,
      trackAMaxTx: 1400,
      liveTop: 3200,
      liveHeight: 800,
      trackBTop: 4000,
      trackBHeight: 2400,
      trackBMaxTx: 1400,
      finaleTop: 6400,
      finaleHeight: 800,
      vh: 800,
      maxDocScroll: 5000,
    };

    const getDocTop = (el: HTMLElement | null): number => {
      if (!el) return 0;
      return el.getBoundingClientRect().top + window.scrollY;
    };

    const measure = () => {
      metrics.vh = window.innerHeight || 800;
      metrics.maxDocScroll = Math.max(
        1,
        document.documentElement.scrollHeight - metrics.vh
      );

      metrics.heroTop = getDocTop(heroSectionRef.current);
      metrics.heroHeight = heroSectionRef.current?.offsetHeight ?? metrics.vh;

      metrics.trackATop = getDocTop(trackARunwayRef.current);
      metrics.trackAHeight = trackARunwayRef.current?.offsetHeight ?? metrics.vh;
      if (trackAInnerRef.current && trackAViewportRef.current) {
        metrics.trackAMaxTx = Math.max(
          0,
          trackAInnerRef.current.scrollWidth - trackAViewportRef.current.clientWidth
        );
      }

      metrics.liveTop = getDocTop(liveSectionRef.current);
      metrics.liveHeight = liveSectionRef.current?.offsetHeight ?? metrics.vh;

      metrics.trackBTop = getDocTop(trackBRunwayRef.current);
      metrics.trackBHeight = trackBRunwayRef.current?.offsetHeight ?? metrics.vh;
      if (trackBInnerRef.current && trackBViewportRef.current) {
        metrics.trackBMaxTx = Math.max(
          0,
          trackBInnerRef.current.scrollWidth - trackBViewportRef.current.clientWidth
        );
      }

      metrics.finaleTop = getDocTop(finaleSectionRef.current);
      metrics.finaleHeight = finaleSectionRef.current?.offsetHeight ?? metrics.vh;
    };

    let prevY = window.scrollY;
    let prevT = performance.now();
    let rafPending = false;

    const applyFrame = () => {
      rafPending = false;
      const scrollY = window.scrollY;
      const now = performance.now();

      if (useStickyHorizontal) {
        const resA = computeHorizontalTrackProgress({
          sectionTopDoc: metrics.trackATop,
          sectionHeight: metrics.trackAHeight,
          viewportHeight: metrics.vh,
          scrollY,
          maxTranslatePx: metrics.trackAMaxTx,
          direction: 'ltr',
        });

        if (trackAInnerRef.current) {
          trackAInnerRef.current.style.transform = `translate3d(${resA.translateX.toFixed(2)}px, 0, 0)`;
        }
        if (trackAProgressRef.current) {
          trackAProgressRef.current.style.transform = `scaleX(${Math.max(0.06, resA.progress)})`;
        }

        const resB = computeHorizontalTrackProgress({
          sectionTopDoc: metrics.trackBTop,
          sectionHeight: metrics.trackBHeight,
          viewportHeight: metrics.vh,
          scrollY,
          maxTranslatePx: metrics.trackBMaxTx,
          direction: 'rtl',
        });

        if (trackBInnerRef.current) {
          trackBInnerRef.current.style.transform = `translate3d(${resB.translateX.toFixed(2)}px, 0, 0)`;
        }
        if (trackBProgressRef.current) {
          trackBProgressRef.current.style.transform = `scaleX(${Math.max(0.06, resB.progress)})`;
        }

        // Easter Egg #4: Detect rapid scroll burst inside active horizontal tracks
        const inHorizontal =
          (resA.progress > 0.04 && resA.progress < 0.96) ||
          (resB.progress > 0.04 && resB.progress < 0.96);
        if (
          inHorizontal &&
          now > speedCooldownRef.current &&
          isHighSpeedScrollBurst({
            deltaPx: scrollY - prevY,
            deltaMs: now - prevT,
            minSpeedPxPerMs: 3.4,
          })
        ) {
          speedCooldownRef.current = now + 4500;
          setSpeedRecordVisible(true);
          if (speedHideTimerRef.current !== null) {
            window.clearTimeout(speedHideTimerRef.current);
          }
          speedHideTimerRef.current = window.setTimeout(() => {
            setSpeedRecordVisible(false);
          }, 1900);
        }
      } else {
        if (trackAInnerRef.current) trackAInnerRef.current.style.transform = '';
        if (trackBInnerRef.current) trackBInnerRef.current.style.transform = '';
      }

      prevY = scrollY;
      prevT = now;

      const nextStage = resolveActiveLandingStage({
        scrollY,
        viewportHeight: metrics.vh,
        anchors: [
          { id: 'hero', topDoc: metrics.heroTop, height: metrics.heroHeight },
          { id: 'track-a', topDoc: metrics.trackATop, height: metrics.trackAHeight },
          { id: 'live', topDoc: metrics.liveTop, height: metrics.liveHeight },
          { id: 'track-b', topDoc: metrics.trackBTop, height: metrics.trackBHeight },
          { id: 'finale', topDoc: metrics.finaleTop, height: metrics.finaleHeight },
        ],
      });

      setActiveStage((prev) => (prev === nextStage ? prev : nextStage));
    };

    const scheduleFrame = () => {
      if (rafPending) return;
      rafPending = true;
      window.requestAnimationFrame(applyFrame);
    };

    const handleResize = () => {
      measure();
      scheduleFrame();
    };

    measure();
    applyFrame();
    const lateMeasureTimer = window.setTimeout(handleResize, 250);

    window.addEventListener('scroll', scheduleFrame, { passive: true });
    window.addEventListener('resize', handleResize, { passive: true });

    return () => {
      window.clearTimeout(lateMeasureTimer);
      if (speedHideTimerRef.current !== null) {
        window.clearTimeout(speedHideTimerRef.current);
      }
      window.removeEventListener('scroll', scheduleFrame);
      window.removeEventListener('resize', handleResize);
    };
  }, [useStickyHorizontal, language]);

  const scrollToLandingSection = useCallback((hrefOrId: string) => {
    const cleanId = hrefOrId.startsWith('#') ? hrefOrId.slice(1) : hrefOrId;
    const target = document.getElementById(cleanId);
    if (!target) return;

    if (lenisRef.current) {
      lenisRef.current.scrollTo(target, { offset: 0, duration: 0.95 });
      return;
    }

    smoothScrollToId(cleanId, { extraGapPx: 0, ignoreStickyHeader: true });
  }, []);

  const jumpToStage = useCallback(
    (stage: LandingStageId) => {
      playTone('pop', uiSoundEnabled);
      const idMap: Record<LandingStageId, string> = {
        hero: 'hero-title',
        'track-a': 'programs',
        live: 'facilities',
        'track-b': 'testimonials',
        finale: 'contact',
      };
      scrollToLandingSection(idMap[stage]);
    },
    [scrollToLandingSection, uiSoundEnabled]
  );

  // Keep keyboard Tab navigation smoothly aligned with pinned horizontal panels
  const focusHorizontalPanel = useCallback(
    (
      runwayEl: HTMLElement | null,
      panelIndex: number,
      totalPanels: number,
      direction: 'ltr' | 'rtl'
    ) => {
      if (!useStickyHorizontal || !runwayEl) return;
      const topDoc = runwayEl.getBoundingClientRect().top + window.scrollY;
      const targetY = computeScrollYForHorizontalPanel({
        sectionTopDoc: topDoc,
        sectionHeight: runwayEl.offsetHeight,
        viewportHeight: window.innerHeight,
        panelIndex,
        totalPanels,
        direction,
      });
      if (Math.abs(window.scrollY - targetY) > 48) {
        if (lenisRef.current) {
          lenisRef.current.scrollTo(targetY, { duration: 0.55 });
        } else {
          smoothScrollToY(targetY, { durationMs: 480 });
        }
      }
    },
    [useStickyHorizontal]
  );

  // Easter Egg #1: 5 rapid clicks on AVOX logo mark
  const handleLogoClick = (e: React.MouseEvent) => {
    e.preventDefault();
    const now = performance.now();
    const recent = logoClickTimestampsRef.current.filter((t) => now - t < 2400);
    recent.push(now);
    logoClickTimestampsRef.current = recent;

    if (recent.length >= 5) {
      logoClickTimestampsRef.current = [];
      playTone('complete', uiSoundEnabled || soundEnabled);
      setDragonsDenOpen(true);
      return;
    }

    playTone('pop', uiSoundEnabled);
    scrollToLandingSection('#hero-title');
  };

  const currentHeroCard = HERO_VOCAB_DECK[heroDeckIdx];

  const trackBPanels = useMemo(() => {
    const logical = [
      {
        num: '01',
        tag: isCs ? 'PRO STUDENTY PŘED TESTEM' : 'FOR STUDENTS BEFORE EXAMS',
        title: isCs
          ? 'Spoj lekce do mixu a získej jistotu bez stresu'
          : 'Merge units into one review mix and hit peak readiness',
        body: isCs
          ? 'Neomezené opakování splněných balíků, režim 2 bodů za psaní překladu a chytrý balík chyb zaručí, že tě před testem nic nepřekvapí.'
          : 'Replay completed decks without limits, switch to 2-point active typing, and clear your mistake queue before exam day.',
        quote: isCs
          ? '„Přepínání mezi pexesem za 1 bod a psaním za 2 body mě konečně přimělo dotáhnout sérii na 30 odpovědí.“'
          : '“Switching between 1-pt games and 2-pt typing finally pushed me to hit a 30-answer streak.”',
        author: isCs ? 'Honza · Gymnázium, Španělština' : 'Honza · High School, Spanish',
        statValue: '480+',
        statLabel: isCs ? 'bonusových bodů za sérii 40' : 'bonus points at 40 streak',
        theme: 'forest' as const,
      },
      {
        num: '02',
        tag: isCs ? 'PRO UČITELE A TVŮRCE LEKCÍ' : 'FOR TEACHERS & CREATORS',
        title: isCs
          ? 'Založ třídu, zadej slovíčka a spusť Live Arénu jedním klikem'
          : 'Create a class, publish decks, and launch Live Arena in one click',
        body: isCs
          ? 'Vytvářej vlastní sady s výslovností i obrázky, sleduj online účast studentů na žebříčku a proměň hodinu v živou soutěž přes PIN nebo QR kód.'
          : 'Build custom decks with native audio or visual cues, track class leaderboards, and launch live classroom quizzes via PIN or QR.',
        quote: isCs
          ? '„Tlačítko poslechu vždy přečte přesně cizí slovo a díky živé aréně se zapojí celá třída najednou.“'
          : '“Audio always pronounces the target term cleanly, and Live Arena engages the whole class immediately.”',
        author: isCs ? 'Klára · Lektorka jazyků' : 'Clara · Language Instructor',
        statValue: '1 klik',
        statLabel: isCs ? 'ke spuštění živé hry ze Studia' : 'to launch live round from Studio',
        theme: 'violet' as const,
      },
      {
        num: '03',
        tag: isCs ? 'POSTAVENO PRO RYCHLOST' : 'BUILT FOR SPEED',
        title: isCs
          ? 'Nulový balast, přesná výslovnost a plynulá klávesnice'
          : 'Zero clutter, native speech synthesis, and keyboard-first flow',
        body: isCs
          ? 'Od prvního kliknutí cvičíš bez rušivých reklam. Každé cizí slovíčko mluví správným rodilým hlasem a chyby se samy vrátí v pravý čas.'
          : 'Practice from second one with crisp typography, native BCP-47 speech voices, and automatic spaced error recovery.',
        quote: isCs
          ? '„Když nemůžu mít zvuk nahlas, jedním klikem ho ztiším a pokračuji plynule psaním.“'
          : '“Whenever I need silent practice, I mute audio in one click and keep typing at full speed.”',
        author: isCs ? 'Mamka · Samouk, Francouzština' : 'Elena · Self-Learner, French',
        statValue: '60 fps',
        statLabel: isCs ? 'plynulá odezva bez zasekávání' : 'fluid motion across devices',
        theme: 'light' as const,
      },
    ];

    // On desktop sticky reverse-horizontal Track B, order DOM [03, 02, 01] so progress 0 lands on 01
    // and scrolling down glides 02 and 03 in from the left.
    return useStickyHorizontal ? [...logical].reverse() : logical;
  }, [isCs, useStickyHorizontal]);

  const exerciseModes = [
    {
      id: 'typing' as const,
      title: isCs ? 'Psaní překladu' : 'Active Typing',
      pts: isCs ? '+2 body' : '+2 pts',
      word: 'la estación',
      lang: 'es-ES',
      desc: isCs
        ? 'Plné aktivní vybavení slovíčka z paměti s chytrou tolerancí diakritiky.'
        : 'Full active keyboard recall with optional diacritic tolerance.',
    },
    {
      id: 'pairs' as const,
      title: isCs ? 'Pexeso & Párování' : 'Memory & Pairs',
      pts: isCs ? '+1 bod' : '+1 pt',
      word: 'le voyage',
      lang: 'fr-FR',
      desc: isCs
        ? 'Rychlé propojení dvojic a 3D otáčení karet pro vizuální paměť.'
        : 'Fast pair matching and 3D card flips for visual retention.',
    },
    {
      id: 'audio' as const,
      title: isCs ? 'Výslovnost (TTS)' : 'Native Audio',
      pts: isCs ? '+2 body' : '+2 pts',
      word: 'der Bahnhof',
      lang: 'de-DE',
      desc: isCs
        ? 'Dynamické mapování rodilého přízvuku — vždy čte cizí výraz, nikdy překlad.'
        : 'Native BCP-47 voice accent — strictly speaks the foreign term.',
    },
    {
      id: 'visual' as const,
      title: isCs ? 'Obrázky & Doplňování' : 'Visual & Letter Fill',
      pts: isCs ? '+1 bod' : '+1 pt',
      word: 'il treno',
      lang: 'it-IT',
      desc: isCs
        ? 'Vizuální asociace u vlastních sad a doplňování chybějících písmen.'
        : 'Custom visual cues and guided letter completion puzzles.',
    },
  ];

  const activeExercise =
    exerciseModes.find((m) => m.id === activeExerciseTab) ?? exerciseModes[0];

  const handleCurtainFinish = useCallback(() => {
    setShowCurtain(false);
  }, []);

  return (
    <div
      className={`editorial-stage pb-safe-lg min-h-[100dvh] overflow-x-clip p-2 sm:p-3 selection:bg-[#bef264] selection:text-[#0e3b2c] ${
        arcadeActive ? 'ring-4 ring-inset ring-[#bef264]/70' : ''
      }`}
    >
      <IntroCurtain
        visible={showCurtain}
        onFinish={handleCurtainFinish}
      />

      <TactileCursorOverlay />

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

      <ScrollProgressDock
        activeStage={activeStage}
        speedRecordVisible={speedRecordVisible}
        language={language}
        onJumpStage={jumpToStage}
      />

      <main className="mx-auto max-w-[1440px] space-y-6 pb-24 sm:space-y-8 sm:pb-28">
        {/* ===================================================================== */}
        {/* SECTION 1: VERTICAL HERO                                              */}
        {/* ===================================================================== */}
        <section
          ref={heroSectionRef}
          id="hero-title"
          className="editorial-hero-gradient relative flex min-h-[calc(100dvh-1.25rem)] flex-col justify-between overflow-hidden rounded-[1.5rem] px-5 pt-4 pb-20 text-[#ffffff] sm:min-h-[calc(100svh-1.5rem)] sm:rounded-[2rem] sm:px-10 sm:pt-6 sm:pb-24"
        >
          {/* Clean 3-Zone Top Navigation Bar */}
          <header className="relative z-20 flex items-center justify-between gap-4 sm:gap-8">
            {/* Zone 1: Brand Wordmark (5x click Easter Egg) */}
            <a
              href="#hero-title"
              onClick={handleLogoClick}
              data-testid="landing-logo-link"
              className="flex min-h-[44px] shrink-0 items-center gap-2 text-[#ffffff] whitespace-nowrap"
            >
              <AvoxLogo
                variant="light"
                mood="happy"
                className="h-8 w-8 shrink-0"
              />
              <span className="text-sm font-bold uppercase tracking-[0.2em]">
                AVOX
              </span>
            </a>

            {/* Zone 2: Concise Single-Line Navigation Links */}
            <nav
              aria-label={isCs ? 'Hlavní navigace' : 'Primary navigation'}
              className="hidden items-center gap-7 text-sm font-medium text-white/80 lg:flex"
            >
              <a
                href="#programs"
                onClick={(e) => {
                  e.preventDefault();
                  scrollToLandingSection('#programs');
                }}
                className="whitespace-nowrap shrink-0 transition-colors hover:text-[#ffffff]"
              >
                {isCs ? 'Metoda' : 'Method'}
              </a>
              <a
                href="#facilities"
                onClick={(e) => {
                  e.preventDefault();
                  scrollToLandingSection('#facilities');
                }}
                className="whitespace-nowrap shrink-0 transition-colors hover:text-[#ffffff]"
              >
                {isCs ? 'Live Aréna' : 'Live Arena'}
              </a>
              <a
                href="#testimonials"
                onClick={(e) => {
                  e.preventDefault();
                  scrollToLandingSection('#testimonials');
                }}
                className="whitespace-nowrap shrink-0 transition-colors hover:text-[#ffffff]"
              >
                {isCs ? 'Pro koho' : 'Stories'}
              </a>
              <a
                href="#contact"
                onClick={(e) => {
                  e.preventDefault();
                  scrollToLandingSection('#contact');
                }}
                className="whitespace-nowrap shrink-0 transition-colors hover:text-[#ffffff]"
              >
                {isCs ? 'Začít' : 'Start'}
              </a>
            </nav>

            {/* Zone 3: Language, UI Sound & Sign-In CTA */}
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const next = !uiSoundEnabled;
                  setUiSoundEnabled(next);
                  if (next) playTone('pop', true);
                }}
                aria-pressed={uiSoundEnabled}
                aria-label={
                  isCs
                    ? uiSoundEnabled
                      ? 'Vypnout zvuky tlačítek'
                      : 'Zapnout zvuky tlačítek'
                    : uiSoundEnabled
                    ? 'Mute UI sounds'
                    : 'Enable UI sounds'
                }
                title={isCs ? 'Zvuky rozhraní' : 'UI tactile sounds'}
                className={`hidden h-10 w-10 items-center justify-center rounded-full border border-white/20 backdrop-blur-md transition-colors sm:inline-flex ${
                  uiSoundEnabled
                    ? 'bg-[#bef264] text-[#0e3b2c]'
                    : 'bg-white/10 text-white/80 hover:bg-white/20 hover:text-white'
                }`}
              >
                {uiSoundEnabled ? (
                  <Volume2 className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <VolumeX className="h-4 w-4" aria-hidden="true" />
                )}
              </button>

              <LayoutGroup id={topLangGroupId}>
                <div className="hidden items-center rounded-full border border-white/20 bg-white/10 p-0.5 backdrop-blur-md sm:flex">
                  <button
                    type="button"
                    onClick={() => onChangeLanguage('cs')}
                    aria-pressed={language === 'cs'}
                    className={`relative inline-flex min-h-[38px] min-w-[40px] items-center justify-center overflow-hidden rounded-full px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                      language === 'cs'
                        ? 'text-[#0e3b2c]'
                        : 'text-white/75 hover:text-[#ffffff]'
                    }`}
                  >
                    {language === 'cs' && (
                      <SlidingPill
                        layoutId={`${topLangGroupId}-pill`}
                        className="rounded-full bg-[#ffffff]"
                      />
                    )}
                    <span className="relative z-10">CZ</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeLanguage('en')}
                    aria-pressed={language === 'en'}
                    className={`relative inline-flex min-h-[38px] min-w-[40px] items-center justify-center overflow-hidden rounded-full px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                      language === 'en'
                        ? 'text-[#0e3b2c]'
                        : 'text-white/75 hover:text-[#ffffff]'
                    }`}
                  >
                    {language === 'en' && (
                      <SlidingPill
                        layoutId={`${topLangGroupId}-pill`}
                        className="rounded-full bg-[#ffffff]"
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
                className="inline-flex h-11 items-center rounded-full border border-white/20 bg-white/15 px-4 text-xs font-semibold text-[#ffffff] backdrop-blur-md transition-colors hover:bg-[#ffffff] hover:text-[#0e3b2c] active:scale-[0.98] whitespace-nowrap sm:px-5 sm:text-sm"
              >
                {isCs ? 'Přihlásit se' : 'Sign In'}
              </button>

              <button
                type="button"
                onClick={() => setMenuOpen(true)}
                aria-label={isCs ? 'Otevřít menu' : 'Open menu'}
                className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/20 bg-white/15 text-[#ffffff] backdrop-blur-md transition-colors hover:bg-[#ffffff] hover:text-[#0e3b2c] active:scale-[0.98] lg:hidden"
              >
                <Menu className="h-4 w-4" />
              </button>
            </div>
          </header>

          {/* Hero Main Grid: Headline & Magnetic CTAs left | Clean 3D Interactive Card right */}
          <div className="relative z-10 my-auto grid grid-cols-1 items-center gap-5 py-4 lg:grid-cols-12 lg:gap-10 lg:py-6">
            <div className="space-y-3.5 sm:space-y-5 lg:col-span-7">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#bef264]">
                {isCs
                  ? 'CHYTRÉ PROCVIČOVÁNÍ SLOVNÍ ZÁSOBY'
                  : 'SMART VOCABULARY TRAINING'}
              </p>
              <h1 className="text-[clamp(2rem,7.2vw,5.1rem)] font-bold uppercase leading-[1.08] tracking-[-0.03em] text-[#ffffff]">
                {isCs ? 'OVLÁDNI JAZYK.' : 'MASTER WORDS.'}
                <br />
                <span className="text-[#bef264]">
                  {isCs ? 'HRAVĚ A PŘESNĚ.' : 'FAST & PLAYFUL.'}
                </span>
              </h1>
              <p className="max-w-xl text-sm leading-relaxed text-white/80 sm:text-lg">
                {isCs
                  ? 'Chytré rozestupy slovíček, checkpointy místo náhody, rodilá výslovnost a živá třídní aréna v jednom čistém rytmu.'
                  : 'Smart word spacing, milestone checkpoints, native pronunciation, and live classroom battles in one focused rhythm.'}
              </p>

              <div className="flex flex-col gap-2.5 pt-0.5 min-[440px]:flex-row min-[440px]:flex-wrap min-[440px]:items-center">
                <MagneticButton
                  type="button"
                  onClick={() => setAuthModalOpen(true)}
                  uiSoundEnabled={uiSoundEnabled}
                  cursorLabel={isCs ? 'Vyzkoušej' : 'Launch'}
                  data-testid="landing-start-cta"
                  className="btn-pill-lime inline-flex min-h-[46px] items-center justify-center gap-2.5 px-6 text-sm font-bold whitespace-nowrap sm:min-h-[48px] sm:px-7"
                >
                  <span>{isCs ? 'Vyzkoušet Avox' : 'Try Avox'}</span>
                  <ArrowRight className="h-4 w-4" />
                </MagneticButton>

                <MagneticButton
                  type="button"
                  onClick={() => setLiveGuestModalOpen(true)}
                  uiSoundEnabled={uiSoundEnabled}
                  cursorLabel={isCs ? 'Připojit PIN' : 'Join PIN'}
                  data-testid="landing-live-pin-btn"
                  className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-full border border-white/25 bg-white/10 px-6 text-sm font-semibold text-[#ffffff] backdrop-blur-md transition-colors hover:bg-[#ffffff] hover:text-[#0e3b2c] whitespace-nowrap sm:min-h-[48px]"
                >
                  <Radio className="h-4 w-4 text-[#bef264]" aria-hidden="true" />
                  <span>{isCs ? 'Spustit Live Arénu' : 'Launch Live Arena'}</span>
                </MagneticButton>
              </div>
            </div>

            {/* Minimalist 3D Interactive Flashcard (Only essential card controls) */}
            <div className="lg:col-span-5">
              <Tilt3D
                maxTilt={6}
                liftY={-4}
                baseRotateDeg={1}
                className="mx-auto w-full max-w-[380px]"
              >
                <div className="rounded-[1.5rem] border border-white/20 bg-white/10 p-3.5 backdrop-blur-md shadow-2xl shadow-black/25 sm:rounded-[1.75rem] sm:p-5">
                  <button
                    type="button"
                    onClick={() => {
                      playTone('flip', uiSoundEnabled);
                      setHeroCardFlipped((f) => !f);
                    }}
                    data-cursor-label={isCs ? 'Otoč' : 'Flip'}
                    className="perspective-900 block h-36 w-full text-left sm:h-48"
                  >
                    <motion.div
                      animate={{ rotateY: heroCardFlipped ? 180 : 0 }}
                      transition={
                        prefersReducedMotion
                          ? { duration: 0.01 }
                          : { type: 'spring', stiffness: 250, damping: 22 }
                      }
                      className="preserve-3d relative h-full w-full"
                    >
                      <div className="flip-face-front absolute inset-0 flex flex-col justify-between rounded-2xl bg-[#ffffff] p-5 text-[#111815] shadow-lg">
                        <div className="flex items-center justify-between text-xs font-semibold text-[#5f6b65]">
                          <span>{currentHeroCard.ttsLang}</span>
                          <span className="tabular-nums">
                            {heroDeckIdx + 1}/{HERO_VOCAB_DECK.length}
                          </span>
                        </div>
                        <div>
                          <p className="text-3xl font-bold tracking-tight text-[#0e3b2c]">
                            {currentHeroCard.word}
                          </p>
                          <p className="mt-1.5 text-xs font-medium text-[#5f6b65]">
                            {isCs
                              ? 'Klepnutím zobrazíš překlad'
                              : 'Tap to reveal translation'}
                          </p>
                        </div>
                      </div>

                      <div className="flip-face-back absolute inset-0 flex flex-col justify-between rounded-2xl bg-[#4c1d95] p-5 text-[#ffffff] shadow-lg">
                        <span className="text-xs font-semibold text-[#ede9fe]">
                          {isCs ? 'Překlad' : 'Translation'}
                        </span>
                        <div>
                          <p className="text-3xl font-bold tracking-tight text-[#bef264]">
                            {isCs
                              ? currentHeroCard.translationCs
                              : currentHeroCard.translationEn}
                          </p>
                          <p className="mt-1.5 text-xs text-white/80">
                            {currentHeroCard.word}
                          </p>
                        </div>
                      </div>
                    </motion.div>
                  </button>

                  <div className="mt-4 flex items-center justify-between gap-3">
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
                        className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/25 bg-white/10 text-white hover:bg-white/20"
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
                        className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/25 bg-white/10 text-white hover:bg-white/20"
                      >
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </Tilt3D>
            </div>
          </div>

          {/* Quiet Hero Bottom Strip without corner text spam */}
          <div className="relative z-10 flex flex-wrap items-center gap-x-5 gap-y-1.5 border-t border-white/15 pt-4 text-xs text-white/80 sm:pt-5">
            <span>
              <strong className="tabular-nums text-[#bef264]">8+</strong>{' '}
              {isCs ? 'herních režimů' : 'interactive modes'}
            </span>
            <span aria-hidden="true" className="hidden sm:inline">
              ·
            </span>
            <span>
              <strong className="tabular-nums text-[#bef264]">25 / 50 / 100 %</strong>{' '}
              {isCs ? 'checkpointy lekcí' : 'lesson checkpoints'}
            </span>
            <span aria-hidden="true" className="hidden sm:inline">
              ·
            </span>
            <span>
              <strong className="text-[#bef264]">Live Aréna</strong>{' '}
              {isCs ? 'pro celou třídu' : 'for classrooms'}
            </span>
          </div>
        </section>

        {/* ===================================================================== */}
        {/* SECTION 2: HORIZONTAL TRACK A (DESKTOP) / CLEAN VERTICAL FLOW (MOBILE)*/}
        {/* ===================================================================== */}
        <section
          ref={trackARunwayRef}
          id="programs"
          data-testid="landing-track-a-runway"
          aria-label={isCs ? 'Metodika učení Avox' : 'Avox Learning Method'}
          className={useStickyHorizontal ? 'relative h-[305vh]' : 'relative'}
        >
          <div
            ref={trackAViewportRef}
            className={
              useStickyHorizontal
                ? 'sticky top-0 flex h-[100dvh] w-full flex-col justify-between overflow-hidden rounded-[2rem] border border-[#e2e6e3] bg-[#f5f6f4] py-8'
                : 'rounded-[1.5rem] border border-[#e2e6e3] bg-[#f5f6f4] px-4 py-8 sm:rounded-[2rem]'
            }
          >
            {/* Clean Section Heading + Thin Progress Line (Desktop only) */}
            <div className="flex items-end justify-between gap-6 px-1 sm:px-10">
              <h2 className="max-w-xl text-2xl font-bold tracking-tight text-[#111815] sm:text-4xl">
                {isCs
                  ? 'Metoda, která drží paměť v tempu'
                  : 'A rhythm built for real memory'}
              </h2>

              {useStickyHorizontal && (
                <div className="hidden w-40 shrink-0 pb-2 sm:block" aria-hidden="true">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#e2e6e3]">
                    <div
                      ref={trackAProgressRef}
                      className="h-full w-full origin-left rounded-full bg-[#0e3b2c] will-change-transform"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Track A: Horizontal on Desktop, Clean Single-Column Vertical on Mobile */}
            <div
              ref={trackAInnerRef}
              data-testid="landing-track-a-inner"
              className={
                useStickyHorizontal
                  ? 'my-auto flex items-stretch gap-6 px-5 will-change-transform sm:px-10'
                  : 'mt-6 flex flex-col gap-5'
              }
            >
              {/* PANEL 1: Chytré rozestupy slovíček */}
              <article
                onFocusCapture={() =>
                  focusHorizontalPanel(trackARunwayRef.current, 0, 3, 'ltr')
                }
                className={`flex flex-col justify-between rounded-[1.5rem] border border-[#e2e6e3] bg-[#ffffff] p-5 sm:rounded-[1.75rem] sm:p-8 ${
                  useStickyHorizontal
                    ? 'w-[78vw] max-w-[780px] shrink-0'
                    : 'w-full'
                }`}
              >
                <div className="space-y-2">
                  <h3 className="text-xl font-bold text-[#111815] sm:text-3xl">
                    {isCs ? 'Chytré rozestupy slovíček' : 'Smart word spacing'}
                  </h3>
                  <p className="max-w-xl text-sm leading-relaxed text-[#5f6b65]">
                    {isCs
                      ? 'Žádné opakování stejného slova dvakrát za sebou. Každá položka čeká na bezpečný odstup, zatímco chyby se vrací v pravý moment.'
                      : 'No back-to-back word repeats. Cooldown windows space words naturally while missed items resurface right on schedule.'}
                  </p>
                </div>

                <div className="mt-5">
                  <MiniSpacingVisualizer
                    language={language}
                    uiSoundEnabled={uiSoundEnabled}
                  />
                </div>
              </article>

              {/* PANEL 2: Checkpointy místo náhody + Live Flashcard + Quiet Corner Peel */}
              <article
                onFocusCapture={() =>
                  focusHorizontalPanel(trackARunwayRef.current, 1, 3, 'ltr')
                }
                className={`relative flex flex-col justify-between overflow-hidden rounded-[1.5rem] border border-[#e2e6e3] bg-[#ffffff] p-5 sm:rounded-[1.75rem] sm:p-8 ${
                  useStickyHorizontal
                    ? 'w-[80vw] max-w-[820px] shrink-0'
                    : 'w-full'
                }`}
              >
                {/* Easter Egg #3: Subtle folded corner peel (zero visual clutter until clicked) */}
                <button
                  type="button"
                  data-testid="easter-egg-peel"
                  onClick={() => {
                    playTone('flip', uiSoundEnabled);
                    setPeelRevealed((p) => !p);
                  }}
                  aria-label={isCs ? 'Odloupnout roh poznámky' : 'Peel corner note'}
                  className={`group absolute right-0 top-0 z-10 text-left transition-all ${
                    peelRevealed
                      ? 'rounded-bl-2xl border-b border-l border-[#7c3aed] bg-[#4c1d95] px-4 py-2.5 text-xs font-semibold text-[#bef264] shadow-md'
                      : 'h-9 w-9 rounded-bl-xl bg-[#bef264] hover:h-10 hover:w-10'
                  }`}
                >
                  {peelRevealed ? (
                    <span>Built by Jan Ryba • Designed with Louis Anthony Hubert</span>
                  ) : null}
                </button>

                <div className="space-y-2 pr-8">
                  <h3 className="text-xl font-bold text-[#111815] sm:text-3xl">
                    {isCs ? 'Checkpointy místo náhody' : 'Checkpoints, not luck'}
                  </h3>
                  <p className="max-w-lg text-sm leading-relaxed text-[#5f6b65]">
                    {isCs
                      ? 'Jedna správná odpověď lekci neuzavře. Při návratu k nedokončené lekci plynule navážeš od 50% checkpointu.'
                      : 'One lucky guess never skips a unit. Unfinished lessons resume cleanly from the 50% milestone.'}
                  </p>
                </div>

                <div className="mt-5">
                  <MiniFlashcardCheck
                    language={language}
                    uiSoundEnabled={uiSoundEnabled}
                  />
                </div>
              </article>

              {/* PANEL 3: Herní režimy: Psaní, Pexeso, Výslovnost, Obrázky */}
              <article
                onFocusCapture={() =>
                  focusHorizontalPanel(trackARunwayRef.current, 2, 3, 'ltr')
                }
                className={`flex flex-col justify-between rounded-[1.5rem] border border-[#0e3b2c] bg-[#0e3b2c] p-5 text-[#ffffff] sm:rounded-[1.75rem] sm:p-8 ${
                  useStickyHorizontal
                    ? 'w-[78vw] max-w-[780px] shrink-0'
                    : 'w-full'
                }`}
              >
                <div className="space-y-2">
                  <h3 className="text-xl font-bold text-[#ffffff] sm:text-3xl">
                    {isCs
                      ? 'Psaní, Pexeso, Výslovnost i Obrázky'
                      : 'Typing, Pairs, Audio & Visuals'}
                  </h3>
                  <p className="max-w-xl text-sm leading-relaxed text-white/80">
                    {isCs
                      ? 'Přepínej mezi hravými režimy za 1 bod a aktivním psaním za dvojnásobek bodů bez přerušení série.'
                      : 'Switch between playful 1-pt games and 2-pt active typing anytime without losing your streak.'}
                  </p>
                </div>

                {/* Interactive Mode Selector */}
                <div className="mt-5 space-y-4">
                  <LayoutGroup id={modePillGroupId}>
                    <div className="flex flex-wrap gap-1.5 rounded-2xl border border-white/15 bg-white/5 p-1.5">
                      {exerciseModes.map((mode) => {
                        const isActive = mode.id === activeExercise.id;
                        return (
                          <button
                            key={mode.id}
                            type="button"
                            onClick={() => {
                              playTone('pop', uiSoundEnabled);
                              setActiveExerciseTab(mode.id);
                            }}
                            aria-pressed={isActive}
                            className={`relative min-h-[42px] rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                              isActive
                                ? 'text-[#0e3b2c]'
                                : 'text-white/80 hover:text-[#ffffff]'
                            }`}
                          >
                            {isActive && (
                              <SlidingPill
                                layoutId={`${modePillGroupId}-mode`}
                                className="rounded-xl bg-[#bef264]"
                              />
                            )}
                            <span className="relative z-10">{mode.title}</span>
                          </button>
                        );
                      })}
                    </div>
                  </LayoutGroup>

                  <div className="flex flex-col justify-between gap-4 rounded-2xl border border-white/15 bg-white/10 p-4 sm:flex-row sm:items-center sm:p-5">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-xs font-bold text-[#bef264]">
                        <span>{activeExercise.pts}</span>
                        <span aria-hidden="true">·</span>
                        <span className="text-white/85">{activeExercise.word}</span>
                      </div>
                      <p className="text-sm leading-relaxed text-white/85">
                        {activeExercise.desc}
                      </p>
                    </div>
                    <MiniAudioWaveButton
                      word={activeExercise.word}
                      ttsLang={activeExercise.lang}
                      language={language}
                      uiSoundEnabled={uiSoundEnabled}
                      variant="dark"
                    />
                  </div>
                </div>
              </article>
            </div>

            {useStickyHorizontal && <div className="h-2" aria-hidden="true" />}
          </div>
        </section>

        {/* ===================================================================== */}
        {/* SECTION 3: VERTICAL INTERLUDE (LIVE ARÉNA + TŘÍDY & BALÍČKY)          */}
        {/* ===================================================================== */}
        <section
          ref={liveSectionRef}
          id="facilities"
          className="rounded-[1.5rem] border border-[#e2e6e3] bg-[#ffffff] px-5 py-10 sm:rounded-[2rem] sm:px-10 sm:py-20"
        >
          <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-10">
            {/* Left: Interactive Live Arena Kahoot-Style Preview */}
            <div className="space-y-5 lg:col-span-6">
              <div className="space-y-2.5">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#15803d]">
                  {isCs ? 'Live Aréna' : 'Live Arena'}
                </p>
                <h2 className="text-3xl font-bold leading-tight tracking-tight text-[#111815] sm:text-5xl">
                  {isCs
                    ? 'Live Aréna pro celou třídu'
                    : 'Live Arena for the whole room'}
                </h2>
                <p className="max-w-xl text-base leading-relaxed text-[#5f6b65]">
                  {isCs
                    ? 'Promítni otázky na tabuli, studenti se připojí za 3 sekundy přes 6místný PIN nebo QR kód bez registrace a soupeří o body za rychlost i sérii.'
                    : 'Project questions onto the big screen while students join in seconds via 6-digit PIN or QR code — no registration needed.'}
                </p>
              </div>

              <MiniLiveArenaPreview
                language={language}
                uiSoundEnabled={uiSoundEnabled}
                onLaunchLiveModal={() => setLiveGuestModalOpen(true)}
              />
            </div>

            {/* Right: Classroom & Decks Clean Cards (zero corner numbers/badges) */}
            <div className="space-y-5 lg:col-span-6">
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <Tilt3D maxTilt={5} liftY={-4} className="h-full" innerClassName="h-full">
                  <div className="flex h-full min-h-[220px] flex-col justify-between rounded-[1.5rem] border border-[#e2e6e3] bg-[#f5f6f4] p-6 text-[#111815] sm:min-h-[250px] sm:rounded-[1.75rem]">
                    <Layers className="h-6 w-6 text-[#0e3b2c]" aria-hidden="true" />
                    <div className="pt-8">
                      <h3 className="text-xl font-bold text-[#0e3b2c]">
                        {isCs ? 'Vlastní sady i mixy' : 'Custom sets & multi-mixes'}
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-[#5f6b65]">
                        {isCs
                          ? 'Spoj více balíčků před písemkou, vyhledávej ve slovníčku a přehrávej rodilou výslovnost.'
                          : 'Combine multiple units before tests, search terms quickly, and listen to native audio.'}
                      </p>
                    </div>
                  </div>
                </Tilt3D>

                <Tilt3D maxTilt={5} liftY={-4} className="h-full" innerClassName="h-full">
                  <div className="flex h-full min-h-[220px] flex-col justify-between rounded-[1.5rem] bg-[#4c1d95] p-6 text-[#ffffff] shadow-lg shadow-[#4c1d95]/15 sm:min-h-[250px] sm:rounded-[1.75rem]">
                    <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[#bef264]">
                      {isCs ? 'Třídní pódium' : 'Classroom Podium'}
                    </span>
                    <div className="pt-8">
                      <h3 className="text-xl font-bold">
                        {isCs ? 'Žebříček & online stav' : 'Rankings & presence'}
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-white/80">
                        {isCs
                          ? 'Sleduj aktivní spolužáky ve třídě, AvoxPoints a osobní rekordy v sériích.'
                          : 'See classmates practicing live, track AvoxPoints, and defend your top podium spot.'}
                      </p>
                    </div>
                  </div>
                </Tilt3D>
              </div>

              {/* Quantitative Strip Adjacent to Claims */}
              <div className="grid grid-cols-2 gap-4 rounded-[1.5rem] border border-[#e2e6e3] bg-[#f5f6f4] p-6 sm:grid-cols-4 sm:rounded-[1.75rem]">
                {[
                  {
                    value: '8',
                    label: isCs ? 'Režimů cvičení' : 'Exercise modes',
                  },
                  {
                    value: '2×',
                    label: isCs ? 'Body za psaní' : 'Typing points',
                  },
                  {
                    value: '∞',
                    label: isCs ? 'Opakování balíků' : 'Deck replays',
                  },
                  {
                    value: '1000 b.',
                    label: isCs ? 'Max v kole Arény' : 'Max Live pts',
                  },
                ].map((stat) => (
                  <div key={stat.label}>
                    <p className="tabular-nums text-2xl font-bold text-[#0e3b2c] sm:text-3xl">
                      {stat.value}
                    </p>
                    <p className="mt-1 text-xs font-medium text-[#5f6b65]">
                      {stat.label}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ===================================================================== */}
        {/* SECTION 4: HORIZONTAL TRACK B (OPPOSITE ON DESKTOP / VERTICAL MOBILE) */}
        {/* ===================================================================== */}
        <section
          ref={trackBRunwayRef}
          id="testimonials"
          data-testid="landing-track-b-runway"
          aria-label={isCs ? 'Pro studenty i učitele' : 'Built for learners and teachers'}
          className={useStickyHorizontal ? 'relative h-[305vh]' : 'relative'}
        >
          <div
            ref={trackBViewportRef}
            className={
              useStickyHorizontal
                ? 'sticky top-0 flex h-[100dvh] w-full flex-col justify-between overflow-hidden rounded-[2rem] bg-[#0e3b2c] py-8 text-[#ffffff]'
                : 'rounded-[1.5rem] bg-[#0e3b2c] px-4 py-8 text-[#ffffff] sm:rounded-[2rem]'
            }
          >
            {/* Clean Section Heading + Thin Progress Line (Desktop only) */}
            <div className="flex items-end justify-between gap-6 px-1 sm:px-10">
              <h2 className="max-w-xl text-2xl font-bold tracking-tight text-[#ffffff] sm:text-4xl">
                {isCs
                  ? 'Pro studenty, učitele i rychlé opakování'
                  : 'Crafted for students, teachers & speed'}
              </h2>

              {useStickyHorizontal && (
                <div className="hidden w-40 shrink-0 pb-2 sm:block" aria-hidden="true">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                    <div
                      ref={trackBProgressRef}
                      className="h-full w-full origin-right rounded-full bg-[#bef264] will-change-transform"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Track B: Reverse Horizontal on Desktop, Clean Vertical Stack on Mobile */}
            <div
              ref={trackBInnerRef}
              data-testid="landing-track-b-inner"
              className={
                useStickyHorizontal
                  ? 'my-auto flex items-stretch gap-6 px-5 will-change-transform sm:px-10'
                  : 'mt-6 flex flex-col gap-5'
              }
            >
              {trackBPanels.map((panel, idx) => {
                const isForest = panel.theme === 'forest';
                const isViolet = panel.theme === 'violet';
                const cardClasses = isForest
                  ? 'border-white/20 bg-white/10 text-[#ffffff] backdrop-blur-md'
                  : isViolet
                  ? 'border-[#7c3aed] bg-[#4c1d95] text-[#ffffff]'
                  : 'border-[#e2e6e3] bg-[#ffffff] text-[#111815]';

                return (
                  <article
                    key={panel.num}
                    onFocusCapture={() =>
                      focusHorizontalPanel(
                        trackBRunwayRef.current,
                        idx,
                        trackBPanels.length,
                        'rtl'
                      )
                    }
                    className={`flex flex-col justify-between rounded-[1.5rem] border p-5 sm:rounded-[1.75rem] sm:p-8 ${cardClasses} ${
                      useStickyHorizontal
                        ? 'w-[78vw] max-w-[780px] shrink-0'
                        : 'w-full'
                    }`}
                  >
                    <div className="space-y-3">
                      <span
                        className={`text-xs font-semibold uppercase tracking-[0.14em] ${
                          isForest || isViolet ? 'text-[#bef264]' : 'text-[#15803d]'
                        }`}
                      >
                        {panel.tag}
                      </span>
                      <h3 className="text-xl font-bold leading-snug sm:text-3xl">
                        {panel.title}
                      </h3>
                      <p
                        className={`max-w-2xl text-sm leading-relaxed sm:text-base ${
                          isForest || isViolet ? 'text-white/85' : 'text-[#5f6b65]'
                        }`}
                      >
                        {panel.body}
                      </p>
                    </div>

                    <div
                      className={`mt-6 border-t pt-5 ${
                        isForest || isViolet ? 'border-white/15' : 'border-[#e2e6e3]'
                      }`}
                    >
                      <p className="text-sm font-medium italic leading-relaxed">
                        {panel.quote}
                      </p>
                      <p
                        className={`mt-2.5 text-xs ${
                          isForest || isViolet ? 'text-[#bef264]' : 'font-bold text-[#0e3b2c]'
                        }`}
                      >
                        {panel.author}
                      </p>
                    </div>
                  </article>
                );
              })}
            </div>

            {useStickyHorizontal && <div className="h-2" aria-hidden="true" />}
          </div>
        </section>

        {/* ===================================================================== */}
        {/* SECTION 5: VERTICAL FINALE & QUIET FOOTER                             */}
        {/* ===================================================================== */}
        <footer
          ref={finaleSectionRef}
          id="contact"
          className="rounded-[1.5rem] border border-[#e2e6e3] bg-[#ffffff] px-5 py-10 text-[#111815] sm:rounded-[2rem] sm:px-10 sm:py-16"
        >
          <div className="flex flex-col gap-8 rounded-[1.5rem] bg-[#0e3b2c] p-6 text-[#ffffff] sm:rounded-[1.75rem] sm:p-10 lg:flex-row lg:items-end lg:justify-between">
            <div className="space-y-3">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#bef264]">
                {isCs ? 'Začni hned' : 'Ready to Begin'}
              </p>
              <h2 className="text-3xl font-bold leading-tight sm:text-5xl">
                {isCs ? 'Připraveni procvičovat?' : 'Ready to practice?'}
              </h2>
              <p className="max-w-lg text-sm text-white/80">
                {isCs
                  ? 'Přihlas se do své třídy nebo si během chvíle spusť živou hru pro studenty.'
                  : 'Sign in to your classroom or launch a live game room in seconds.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <MagneticButton
                type="button"
                onClick={() => setAuthModalOpen(true)}
                uiSoundEnabled={uiSoundEnabled}
                cursorLabel={isCs ? 'Otevřít' : 'Open'}
                className="btn-pill-lime inline-flex h-12 items-center gap-2.5 px-7 text-sm font-bold whitespace-nowrap"
              >
                <span>{isCs ? 'Otevřít aplikaci' : 'Open App'}</span>
                <ArrowRight className="h-4 w-4" />
              </MagneticButton>

              <MagneticButton
                type="button"
                onClick={() => setLiveGuestModalOpen(true)}
                uiSoundEnabled={uiSoundEnabled}
                cursorLabel="PIN"
                className="inline-flex h-12 items-center gap-2 rounded-full border border-white/25 bg-white/10 px-5 text-sm font-semibold text-[#ffffff] transition-colors hover:bg-[#ffffff] hover:text-[#0e3b2c] whitespace-nowrap"
              >
                <Radio className="h-4 w-4 text-[#bef264]" aria-hidden="true" />
                <span>{isCs ? 'Live Aréna (PIN)' : 'Live Arena (PIN)'}</span>
              </MagneticButton>
            </div>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-8 text-sm sm:grid-cols-3">
            <div className="space-y-3">
              <div className="flex items-center gap-2.5">
                <AvoxLogo variant="dark" className="h-7 w-7" />
                <span className="text-xs font-bold uppercase tracking-[0.2em] text-[#0e3b2c]">
                  AVOX
                </span>
              </div>
              <p className="max-w-xs text-[#5f6b65]">
                {isCs
                  ? 'Moderní trénink slovní zásoby pro školní třídy, učitele i samostatné studenty.'
                  : 'Editorial vocabulary training for classrooms, teachers, and independent learners.'}
              </p>
            </div>

            <div className="space-y-2 text-[#5f6b65]">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#111815]">
                {isCs ? 'Navigace' : 'Navigation'}
              </p>
              <ul className="space-y-1.5">
                <li>
                  <a
                    href="#programs"
                    onClick={(e) => {
                      e.preventDefault();
                      scrollToLandingSection('#programs');
                    }}
                    className="transition-colors hover:text-[#0e3b2c]"
                  >
                    {isCs ? 'Chytré rozestupy & režimy' : 'Smart Spacing & Modes'}
                  </a>
                </li>
                <li>
                  <a
                    href="#facilities"
                    onClick={(e) => {
                      e.preventDefault();
                      scrollToLandingSection('#facilities');
                    }}
                    className="transition-colors hover:text-[#0e3b2c]"
                  >
                    {isCs ? 'Live Aréna & Třídy' : 'Live Arena & Classes'}
                  </a>
                </li>
                <li>
                  <a
                    href="#testimonials"
                    onClick={(e) => {
                      e.preventDefault();
                      scrollToLandingSection('#testimonials');
                    }}
                    className="transition-colors hover:text-[#0e3b2c]"
                  >
                    {isCs ? 'Pro studenty i učitele' : 'Students & Teachers'}
                  </a>
                </li>
              </ul>
            </div>

            <div className="space-y-2 text-[#5f6b65]">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#111815]">
                {isCs ? 'Vstup a jazyk' : 'Access & Language'}
              </p>
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="block text-left font-medium transition-colors hover:text-[#0e3b2c]"
              >
                {isCs ? 'Přihlásit se do třídy' : 'Sign in to classroom'}
              </button>
              <LayoutGroup id={footerLangGroupId}>
                <div className="mt-2 inline-flex items-center gap-1 rounded-full border border-[#e2e6e3] bg-[#f5f6f4] p-0.5">
                  <button
                    type="button"
                    onClick={() => onChangeLanguage('cs')}
                    aria-pressed={language === 'cs'}
                    className={`relative inline-flex min-h-[40px] min-w-[46px] items-center justify-center overflow-hidden rounded-full px-3.5 text-xs font-semibold transition-colors ${
                      language === 'cs'
                        ? 'text-[#bef264]'
                        : 'text-[#5f6b65] hover:text-[#111815]'
                    }`}
                  >
                    {language === 'cs' && (
                      <SlidingPill
                        layoutId={`${footerLangGroupId}-pill`}
                        className="rounded-full bg-[#0e3b2c]"
                      />
                    )}
                    <span className="relative z-10">CZ</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeLanguage('en')}
                    aria-pressed={language === 'en'}
                    className={`relative inline-flex min-h-[40px] min-w-[46px] items-center justify-center overflow-hidden rounded-full px-3.5 text-xs font-semibold transition-colors ${
                      language === 'en'
                        ? 'text-[#bef264]'
                        : 'text-[#5f6b65] hover:text-[#111815]'
                    }`}
                  >
                    {language === 'en' && (
                      <SlidingPill
                        layoutId={`${footerLangGroupId}-pill`}
                        className="rounded-full bg-[#0e3b2c]"
                      />
                    )}
                    <span className="relative z-10">EN</span>
                  </button>
                </div>
              </LayoutGroup>
            </div>
          </div>

          <div className="mt-10 flex flex-wrap items-center justify-between gap-2 border-t border-[#e2e6e3] pt-6 text-xs text-[#5f6b65]">
            <span>
              © 2026 Avox. {isCs ? 'Všechna práva vyhrazena.' : 'All rights reserved.'}
            </span>
            <span>
              {isCs
                ? 'Školní třídy · Samouci · Live Aréna'
                : 'Classrooms · Self-Learners · Live Arena'}
            </span>
          </div>
        </footer>
      </main>

      {/* Auth Modal */}
      <AnimatePresence>
        {authModalOpen && (
          <motion.div
            key="auth-modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            role="dialog"
            aria-modal="true"
            aria-label={t.auth.signIn}
            onClick={(e) => {
              if (e.target === e.currentTarget) setAuthModalOpen(false);
            }}
            className="perspective-1200 fixed inset-0 z-[180] flex items-center justify-center overflow-y-auto bg-[#0e3b2c]/60 p-4 backdrop-blur-sm"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, rotateX: 8, y: 14 }}
              animate={{ opacity: 1, scale: 1, rotateX: 0, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, rotateX: 6, y: 8 }}
              transition={{ type: 'spring', stiffness: 310, damping: 26 }}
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
            transition={{ duration: 0.18 }}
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
