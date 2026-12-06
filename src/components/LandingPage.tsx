import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import Lenis from 'lenis';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Layers,
  Menu,
  Volume2,
} from 'lucide-react';
import {
  AnimatePresence,
  LayoutGroup,
  motion,
} from 'motion/react';
import type { Translations } from '../i18n/translations';
import type { AppLanguage } from '../types';
import { cancelSmoothScroll, smoothScrollToId } from '../utils/smoothScroll';
import { speakWord } from '../utils/sound';
import { AuthScreen } from './AuthScreen';
import { AvoxLogo } from './AvoxLogo';
import { IntroCurtain } from './IntroCurtain';
import { LandingMenuOverlay } from './LandingMenuOverlay';
import { CONTENT_SLIDE_TRANSITION, SLIDE_SPRING, SlidingPill } from './SlidingControls';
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
  isRemoteSupabase: boolean;
  t: Translations;
}

const HERO_SLIDES = [
  {
    tag: 'REŽIM 1 BOD',
    tagEn: '1 PT MODE',
    title: 'Výběr, pexeso, doplňování i vizuální nápovědy.',
    titleEn: 'Multiple choice, matching pairs, letter fill & visual cues.',
    metric: '6 typů cvičení',
    metricEn: '6 exercise modes',
  },
  {
    tag: 'REŽIM 2 BODY',
    tagEn: '2 PTS MODE',
    title: 'Psaní překladu na klávesnici a diktát rodilým hlasem.',
    titleEn: 'Active translation typing and native-voice dictation.',
    metric: '2× bodový zisk',
    metricEn: '2× score multiplier',
  },
  {
    tag: 'STREAK BONUSY',
    tagEn: 'STREAK MILESTONES',
    title: 'Každých 5 správných odpovědí v řadě násobí tvé skóre.',
    titleEn: 'Every 5 consecutive answers multiplies your session score.',
    metric: '+5 až +480+ b.',
    metricEn: '+5 to +480+ pts',
  },
];

const SHOWCASE_SLIDES = [
  {
    index: '#01',
    title: 'Učení formou hry',
    titleEn: 'Playful Recall',
    desc: 'Střídej pexeso, chytáky s pravopisem, doplňování písmen i poslechové diktáty bez stereotypu.',
    descEn: 'Rotate matching pairs, spelling traps, letter hints, and dictation with zero friction.',
    badge: '100%',
    badgeLabel: 'Výslovnost rodilým hlasem (TTS)',
    badgeLabelEn: 'Native-voice pronunciation (TTS)',
    word: 'el café',
    ttsLang: 'es-ES',
    meaning: 'káva · +2 body',
    meaningEn: 'coffee · +2 pts',
    gradient: 'from-[#0e3b2c] via-[#15803d] to-[#4c1d95]',
  },
  {
    index: '#02',
    title: 'Poslech i psaní',
    titleEn: 'Listen & Type',
    desc: 'Každý reproduktor vysloví cizojazyčné slovíčko správným přízvukem — nikdy ne český překlad.',
    descEn: 'Every audio trigger speaks the target-language term directly — never the translation.',
    badge: '2×',
    badgeLabel: 'Rychlejší postup za psaní',
    badgeLabelEn: 'Faster progression for typing',
    word: 'la moneda',
    ttsLang: 'es-ES',
    meaning: 'mince · +2 body',
    meaningEn: 'coin · +2 pts',
    gradient: 'from-[#15803d] via-[#0e3b2c] to-[#7c3aed]',
  },
  {
    index: '#03',
    title: 'Žebříček a série',
    titleEn: 'Rankings & Streaks',
    desc: 'Sbírej AvoxPoints do třídního pódia a chraň svou sérii při cestě za rekordním bonusem.',
    descEn: 'Climb your classroom podium with AvoxPoints and protect your streak to unlock bonuses.',
    badge: '∞',
    badgeLabel: 'Neomezené opakování balíků',
    badgeLabelEn: 'Unlimited deck replays',
    word: 'le billet',
    ttsLang: 'fr-FR',
    meaning: 'jízdenka · série +20 b.',
    meaningEn: 'ticket · streak +20 pts',
    gradient: 'from-[#4c1d95] via-[#7c3aed] to-[#0e3b2c]',
  },
];

const PROGRAM_ROWS = [
  {
    num: '01',
    title: 'Režim 1 Bod — Výběr, pexeso & chytáky',
    titleEn: '1 Pt Mode — Choice, Pairs & Spelling Traps',
    detail:
      'Šest hravých forem: výběr z možností, pravopisné chytáky, pexeso, párování, doplňování písmen i obrázky.',
    detailEn:
      'Six interactive formats: multiple choice, spelling traps, memory match, pairs, letter fill, and visual prompts.',
    tag: '+1 bod',
    tagEn: '+1 pt',
  },
  {
    num: '02',
    title: 'Režim 2 Body — Psaní & poslech rodilého hlasu',
    titleEn: '2 Pts Mode — Typing & Native Audio',
    detail:
      'Plné aktivní vybavení slovíčka psaním na klávesnici nebo čistým poslechem cizojazyčného TTS hlasu.',
    detailEn:
      'Active keyboard recall and audio-first target pronunciation exercises.',
    tag: '+2 body',
    tagEn: '+2 pts',
  },
  {
    num: '03',
    title: 'Série & Bonusy — Násobící se odměny za sérii',
    titleEn: 'Streaks & Milestones — Escalating Bonuses',
    detail:
      'Při 5, 10, 15, 20… správných odpovědích v řadě přičítáš okamžitý jednorázový bonus od +5 až po stovky bodů.',
    detailEn:
      'Hit 5, 10, 15, 20… correct answers in a row to unlock escalating milestone rewards.',
    tag: 'Streak bonus',
    tagEn: 'Streak bonus',
  },
  {
    num: '04',
    title: 'Spaced Repetition — Chytré opakování chyb',
    titleEn: 'Spaced Repetition — Smart Mistake Recovery',
    detail:
      'Chybná slovíčka se automaticky vrací v lekci i ve speciálním balíku chyb, dokud je bezpečně neovládneš.',
    detailEn:
      'Missed words automatically resurface inside your session and error deck until mastered.',
    tag: 'Adaptivní paměť',
    tagEn: 'Adaptive memory',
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
  isRemoteSupabase,
  t,
}) => {
  const [showCurtain, setShowCurtain] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1' || params.get('join')) return false;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
    return true;
  });

  const [menuOpen, setMenuOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(Boolean(pendingJoinCode));
  const [heroSlide, setHeroSlide] = useState(0);
  const [showcaseSlide, setShowcaseSlide] = useState(0);
  const [activeProgram, setActiveProgram] = useState(0);
  const lenisRef = useRef<Lenis | null>(null);
  const topLangGroupId = useId();
  const footerLangGroupId = useId();
  const heroDotGroupId = useId();
  const showcaseDotGroupId = useId();
  const programsGroupId = useId();

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      lenisRef.current = null;
      return;
    }

    const lenis = new Lenis({
      duration: 1.0,
      smoothWheel: true,
    });
    lenisRef.current = lenis;

    let rafId = 0;
    const raf = (time: number) => {
      lenis.raf(time);
      rafId = requestAnimationFrame(raf);
    };
    rafId = requestAnimationFrame(raf);

    return () => {
      cancelAnimationFrame(rafId);
      lenisRef.current = null;
      lenis.destroy();
      cancelSmoothScroll();
    };
  }, []);

  const scrollToLandingSection = useCallback((hrefOrId: string) => {
    const cleanId = hrefOrId.startsWith('#') ? hrefOrId.slice(1) : hrefOrId;
    const target = document.getElementById(cleanId);
    if (!target) return;

    if (lenisRef.current) {
      lenisRef.current.scrollTo(target, { offset: -16, duration: 0.95 });
      return;
    }

    smoothScrollToId(cleanId, { extraGapPx: 16, ignoreStickyHeader: true });
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setHeroSlide((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 3800);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!authModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAuthModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [authModalOpen]);

  const isCs = language === 'cs';
  const currentShowcase = SHOWCASE_SLIDES[showcaseSlide];
  const currentHeroSlide = HERO_SLIDES[heroSlide];

  return (
    <div className="editorial-stage pb-safe-lg min-h-[100dvh] overflow-x-clip p-2 sm:p-3 selection:bg-[#bef264] selection:text-[#0e3b2c]">
      <IntroCurtain
        visible={showCurtain}
        onFinish={() => setShowCurtain(false)}
      />

      <LandingMenuOverlay
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        onOpenAuth={() => setAuthModalOpen(true)}
        onNavigateSection={scrollToLandingSection}
        language={language}
        onChangeLanguage={onChangeLanguage}
      />

      <main className="mx-auto max-w-[1440px] space-y-6 sm:space-y-8">
        {/* HERO CARD (#0e3b2c forest green framed card) */}
        <section className="editorial-hero-gradient relative flex min-h-[calc(100dvh-1.25rem)] flex-col justify-between overflow-hidden rounded-[1.5rem] px-4 py-4 text-[#ffffff] sm:min-h-[calc(100svh-1.5rem)] sm:rounded-[2rem] sm:px-10 sm:py-8">
          {/* Top Transparent Header inside Hero */}
          <header className="relative z-20 flex items-center justify-between gap-2 sm:gap-4">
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
                className="whitespace-nowrap transition-colors hover:text-[#ffffff]"
              >
                {isCs ? 'Režimy učení' : 'Learning Modes'}
              </a>
              <a
                href="#facilities"
                onClick={(e) => {
                  e.preventDefault();
                  scrollToLandingSection('#facilities');
                }}
                className="whitespace-nowrap transition-colors hover:text-[#ffffff]"
              >
                {isCs ? 'Třídy a balíčky' : 'Classes & Decks'}
              </a>
              <a
                href="#testimonials"
                onClick={(e) => {
                  e.preventDefault();
                  scrollToLandingSection('#testimonials');
                }}
                className="whitespace-nowrap transition-colors hover:text-[#ffffff]"
              >
                {isCs ? 'Jak to funguje' : 'How It Works'}
              </a>
            </nav>

            <a
              href="#hero-title"
              onClick={(e) => {
                e.preventDefault();
                scrollToLandingSection('#hero-title');
              }}
              className="flex min-w-0 shrink-0 items-center gap-1.5 text-[#ffffff] min-[380px]:gap-2.5 lg:absolute lg:left-1/2 lg:-translate-x-1/2"
            >
              <AvoxLogo variant="light" mood="happy" className="h-7 w-7 shrink-0 min-[380px]:h-8 min-[380px]:w-8" />
              <span className="text-[11px] font-bold uppercase tracking-[0.12em] min-[380px]:text-sm min-[380px]:tracking-[0.2em]">
                AVOX
              </span>
            </a>

            <div className="flex shrink-0 items-center gap-1.5 min-[380px]:gap-2">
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
                onClick={() => setAuthModalOpen(true)}
                data-testid="landing-login-btn"
                className="inline-flex h-11 items-center rounded-full border border-white/20 bg-white/15 px-3 text-xs font-semibold text-[#ffffff] backdrop-blur-md transition-colors hover:bg-[#ffffff] hover:text-[#0e3b2c] active:scale-[0.98] whitespace-nowrap min-[380px]:px-4 sm:px-5 sm:text-sm"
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

          {/* Center Monumental Display Headline */}
          <div className="relative z-10 my-auto py-10 sm:py-14">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#bef264]">
              {isCs
                ? 'INTERAKTIVNÍ TRÉNINK SLOVNÍ ZÁSOBY'
                : 'INTERACTIVE VOCABULARY TRAINING'}
            </p>
            <h1
              id="hero-title"
              className="mt-4 text-[clamp(2.4rem,9.5vw,8.5rem)] font-bold uppercase leading-[0.92] tracking-[-0.04em] text-[#ffffff] [word-break:keep-all]"
            >
              {isCs ? 'OVLÁDNI JAZYK' : 'MASTER WORDS'}
            </h1>
          </div>

          {/* Bottom Split Row: Subtitle + Lime CTA left | 2 Frosted Glass Cards right */}
          <div className="relative z-10 grid grid-cols-1 items-end gap-6 border-t border-white/15 pt-6 md:gap-8 lg:grid-cols-12 lg:pt-7">
            <div className="space-y-5 lg:col-span-5">
              <p className="text-xl font-semibold leading-snug text-[#ffffff] sm:text-2xl">
                {isCs ? 'Uč se přirozeně,' : 'Learn naturally,'}
                <br />
                <span className="text-[#bef264]">
                  {isCs ? 'Sbírej body.' : 'Collect points.'}
                </span>
              </p>

              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                data-testid="landing-start-cta"
                className="btn-pill-lime inline-flex h-12 items-center gap-2.5 px-7 text-sm font-semibold whitespace-nowrap"
              >
                <span>{isCs ? 'Začít procvičovat' : 'Start Practicing'}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:col-span-7 lg:grid-cols-[1.2fr_0.8fr]">
              {/* Auto-Rotating Feature Card */}
              <div className="flex flex-col justify-between rounded-[1.5rem] border border-white/15 bg-white/10 p-4 backdrop-blur-md sm:p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#bef264]">
                    {isCs ? currentHeroSlide.tag : currentHeroSlide.tagEn}
                  </span>
                  <LayoutGroup id={heroDotGroupId}>
                    <div className="flex items-center">
                      {HERO_SLIDES.map((s, idx) => {
                        const isActive = idx === heroSlide;
                        return (
                          <button
                            key={s.tag}
                            type="button"
                            onClick={() => setHeroSlide(idx)}
                            aria-label={isCs ? s.tag : s.tagEn}
                            aria-pressed={isActive}
                            className="inline-flex h-11 min-w-[26px] items-center justify-center px-1"
                          >
                            <span
                              className={`relative block h-1.5 rounded-full transition-[width] duration-200 ${
                                isActive ? 'w-5 bg-white/20' : 'w-1.5 bg-white/30'
                              }`}
                            >
                              {isActive && (
                                <motion.span
                                  layoutId={`${heroDotGroupId}-dot`}
                                  transition={SLIDE_SPRING}
                                  className="absolute inset-0 rounded-full bg-[#bef264]"
                                />
                              )}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </LayoutGroup>
                </div>

                <AnimatePresence mode="wait">
                  <motion.div
                    key={currentHeroSlide.tag}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.22 }}
                    className="mt-2 space-y-2"
                  >
                    <p className="text-base font-medium leading-snug text-[#ffffff]">
                      {isCs ? currentHeroSlide.title : currentHeroSlide.titleEn}
                    </p>
                    <p className="tabular-nums text-xs font-semibold text-white/70">
                      {isCs ? currentHeroSlide.metric : currentHeroSlide.metricEn}
                    </p>
                  </motion.div>
                </AnimatePresence>
              </div>

              {/* 8+ Modes Metric Card */}
              <div className="flex items-center justify-between gap-4 rounded-[1.5rem] border border-white/15 bg-white/10 p-4 backdrop-blur-md sm:p-5">
                <div className="space-y-1.5">
                  <div className="flex items-baseline gap-2">
                    <span className="tabular-nums text-4xl font-bold text-[#ffffff]">
                      8+
                    </span>
                    <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#bef264]">
                      {isCs ? 'REŽIMŮ' : 'MODES'}
                    </span>
                  </div>
                  <p className="text-sm leading-snug text-white/75">
                    {isCs
                      ? 'Herních režimů v jedné aplikaci'
                      : 'Interactive training modes in one flow'}
                  </p>
                </div>

                <div className="flex shrink-0 -space-x-2.5" aria-hidden="true">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-full border-2 border-[#0e3b2c] bg-[#7c3aed] text-xs font-bold text-white">
                    A
                  </span>
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-full border-2 border-[#0e3b2c] bg-[#bef264] text-xs font-bold text-[#0e3b2c]">
                    B
                  </span>
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-full border-2 border-[#0e3b2c] bg-[#ffffff] text-xs font-bold text-[#0e3b2c]">
                    C
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* INTERACTIVE VOCABULARY SHOWCASE & KINETIC TYPOGRAPHY */}
        <section className="rounded-[2rem] bg-[#ffffff] px-4 py-12 sm:px-10 sm:py-20">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-2">
              <span className="inline-flex rounded-full bg-[#ede9fe] px-3.5 py-1 text-xs font-semibold text-[#4c1d95]">
                {isCs ? 'NAVRŽENO PRO RYCHLÉ ZAPAMATOVÁNÍ' : 'BUILT FOR FAST RECALL'}
              </span>
              <h2 className="text-3xl font-bold leading-tight tracking-tight text-[#111815] sm:text-5xl">
                {isCs ? 'Osm cest ke slovíčku,' : 'Eight paths to mastery,'}
                <br />
                <span className="text-[#15803d]">
                  {isCs ? 'jeden plynulý rytmus' : 'one focused rhythm'}
                </span>
              </h2>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() =>
                  setShowcaseSlide(
                    (prev) => (prev - 1 + SHOWCASE_SLIDES.length) % SHOWCASE_SLIDES.length
                  )
                }
                aria-label={isCs ? 'Předchozí karta' : 'Previous card'}
                className="btn-pill-outline inline-flex h-11 w-11 items-center justify-center"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>

              <LayoutGroup id={showcaseDotGroupId}>
                <div className="flex items-center px-1">
                  {SHOWCASE_SLIDES.map((s, idx) => {
                    const isActive = idx === showcaseSlide;
                    return (
                      <button
                        key={s.index}
                        type="button"
                        onClick={() => setShowcaseSlide(idx)}
                        aria-label={s.index}
                        aria-pressed={isActive}
                        className="inline-flex h-11 min-w-[28px] items-center justify-center px-1"
                      >
                        <span
                          className={`relative block h-2 rounded-full transition-[width] duration-200 ${
                            isActive ? 'w-7 bg-[#e2e6e3]' : 'w-2 bg-[#e2e6e3]'
                          }`}
                        >
                          {isActive && (
                            <motion.span
                              layoutId={`${showcaseDotGroupId}-dot`}
                              transition={SLIDE_SPRING}
                              className="absolute inset-0 rounded-full bg-[#15803d]"
                            />
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </LayoutGroup>

              <button
                type="button"
                onClick={() =>
                  setShowcaseSlide((prev) => (prev + 1) % SHOWCASE_SLIDES.length)
                }
                aria-label={isCs ? 'Další karta' : 'Next card'}
                className="btn-pill-outline inline-flex h-11 w-11 items-center justify-center"
              >
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="relative mt-12 overflow-hidden rounded-[2rem] border border-[#e2e6e3] bg-[#f5f6f4] px-5 py-12 sm:px-10 sm:py-16">
            {/* Giant Kinetic Typography Backdrop */}
            <div
              aria-hidden="true"
              className="pointer-events-none select-none overflow-hidden whitespace-nowrap text-center text-[clamp(2.5rem,7.5vw,6.5rem)] font-bold uppercase tracking-tight text-[#111815]/[0.05]"
            >
              {isCs
                ? 'CHYTRÉ · PŘIROZENÉ · EFEKTIVNÍ · UČENÍ'
                : 'SMART · NATURAL · FOCUSED · LEARNING'}
            </div>

            <div className="relative z-10 -mt-8 grid grid-cols-1 items-center gap-8 sm:-mt-12 lg:grid-cols-12">
              {/* Circular Badge Left */}
              <div className="flex flex-col items-start gap-4 lg:col-span-4">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={currentShowcase.index}
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 10 }}
                    transition={CONTENT_SLIDE_TRANSITION}
                    className="flex flex-col items-start gap-4"
                  >
                    <div className="flex h-28 w-28 flex-col items-center justify-center rounded-full bg-[#0e3b2c] text-center shadow-lg">
                      <span className="tabular-nums text-3xl font-bold text-[#bef264]">
                        {currentShowcase.badge}
                      </span>
                    </div>
                    <p className="max-w-[240px] text-sm font-medium text-[#5f6b65]">
                      {isCs ? currentShowcase.badgeLabel : currentShowcase.badgeLabelEn}
                    </p>
                  </motion.div>
                </AnimatePresence>
              </div>

              {/* Tilted Botanical-Violet Flashcard Center */}
              <div className="flex justify-center lg:col-span-4">
                <Tilt3D
                  maxTilt={6}
                  liftY={-4}
                  baseRotateDeg={2.5}
                  className="w-full max-w-[280px]"
                >
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={currentShowcase.index}
                      initial={{ opacity: 0, rotateY: -65, scale: 0.94 }}
                      animate={{ opacity: 1, rotateY: 0, scale: 1 }}
                      exit={{ opacity: 0, rotateY: 65, scale: 0.94 }}
                      transition={{ duration: 0.34, ease: [0.16, 1, 0.3, 1] }}
                      className={`flex aspect-[3/4] w-full flex-col justify-between rounded-[1.75rem] bg-gradient-to-br ${currentShowcase.gradient} p-6 text-[#ffffff] shadow-2xl shadow-[#0e3b2c]/25`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-[#bef264]">
                          {currentShowcase.ttsLang}
                        </span>
                        <button
                          type="button"
                          onClick={() => speakWord(currentShowcase.word, currentShowcase.ttsLang)}
                          aria-label={isCs ? 'Přehrát výslovnost' : 'Play pronunciation'}
                          className="relative z-10 inline-flex h-11 w-11 items-center justify-center rounded-full bg-[#ffffff] text-[#0e3b2c] shadow-sm transition-transform hover:scale-105"
                        >
                          <Volume2 className="h-5 w-5" />
                        </button>
                      </div>

                      <div className="flex justify-center py-2">
                        <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-white/20 bg-white/10 backdrop-blur-sm">
                          <BookOpen className="h-8 w-8 text-[#bef264]" aria-hidden="true" />
                        </div>
                      </div>

                      <div className="border-t border-white/20 pt-4">
                        <p className="text-3xl font-bold tracking-tight text-[#ffffff]">
                          {currentShowcase.word}
                        </p>
                        <p className="mt-1.5 text-sm font-medium text-white/80">
                          {isCs ? currentShowcase.meaning : currentShowcase.meaningEn}
                        </p>
                      </div>
                    </motion.div>
                  </AnimatePresence>
                </Tilt3D>
              </div>

              {/* Lavender Chip & Details Right */}
              <div className="rounded-[1.5rem] border border-[#e2e6e3] bg-[#ffffff] p-6 lg:col-span-4">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={currentShowcase.index}
                    initial={{ opacity: 0, x: 12 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -12 }}
                    transition={CONTENT_SLIDE_TRANSITION}
                  >
                    <span className="inline-flex rounded-full bg-[#ede9fe] px-3 py-1 text-xs font-bold text-[#4c1d95]">
                      {currentShowcase.index}
                    </span>
                    <h3 className="mt-4 text-xl font-bold text-[#111815]">
                      {isCs ? currentShowcase.title : currentShowcase.titleEn}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#5f6b65]">
                      {isCs ? currentShowcase.desc : currentShowcase.descEn}
                    </p>
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>
          </div>
        </section>

        {/* LEARNING MODES (#programs) */}
        <section
          id="programs"
          className="rounded-[2rem] bg-[#f5f6f4] px-5 py-14 sm:px-10 sm:py-20"
        >
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-4">
              <span className="inline-flex rounded-full bg-[#dcfce7] px-3.5 py-1 text-xs font-semibold text-[#0e3b2c]">
                {isCs ? 'HERNÍ REŽIMY' : 'LEARNING MODES'}
              </span>
              <h2 className="text-3xl font-bold leading-tight tracking-tight text-[#111815] sm:text-5xl">
                {isCs ? 'Postaveno pro každé slovíčko' : 'Built for every word'}
              </h2>
            </div>

            <LayoutGroup id={programsGroupId}>
              <div className="divide-y divide-[#e2e6e3] border-y border-[#e2e6e3] lg:col-span-8">
                {PROGRAM_ROWS.map((row, idx) => {
                  const isActive = activeProgram === idx;
                  return (
                    <button
                      key={row.num}
                      type="button"
                      onClick={() => setActiveProgram(idx)}
                      aria-pressed={isActive}
                      className="group relative flex w-full flex-col gap-3 py-6 pl-4 text-left transition-colors sm:flex-row sm:items-center sm:justify-between"
                    >
                      {isActive && (
                        <motion.span
                          layoutId={`${programsGroupId}-bar`}
                          transition={SLIDE_SPRING}
                          aria-hidden="true"
                          className="absolute bottom-5 left-0 top-5 w-1 rounded-full bg-[#7c3aed]"
                        />
                      )}
                      <div className="flex items-start gap-5">
                        <span
                          className={`tabular-nums pt-0.5 text-sm font-bold transition-colors ${
                            isActive ? 'text-[#7c3aed]' : 'text-[#5f6b65]/60'
                          }`}
                        >
                          {row.num}
                        </span>
                        <div>
                          <h3 className="text-lg font-bold text-[#111815] transition-colors group-hover:text-[#0e3b2c] sm:text-xl">
                            {isCs ? row.title : row.titleEn}
                          </h3>
                          <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-[#5f6b65]">
                            {isCs ? row.detail : row.detailEn}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 self-start sm:self-center">
                        <span
                          className={`relative inline-flex items-center overflow-hidden rounded-full px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                            isActive
                              ? 'text-[#ffffff]'
                              : 'border border-[#e2e6e3] bg-[#ffffff] text-[#5f6b65]'
                          }`}
                        >
                          {isActive && (
                            <SlidingPill
                              layoutId={`${programsGroupId}-tag`}
                              className="rounded-full bg-[#0e3b2c]"
                            />
                          )}
                          <span className="relative z-10">{isCs ? row.tag : row.tagEn}</span>
                        </span>
                        <ArrowRight className="h-4 w-4 text-[#5f6b65] transition-transform group-hover:translate-x-1 group-hover:text-[#0e3b2c]" />
                      </div>
                    </button>
                  );
                })}
              </div>
            </LayoutGroup>
          </div>
        </section>

        {/* CLASSES & PACKAGES (#facilities) */}
        <section
          id="facilities"
          className="rounded-[2rem] bg-[#ffffff] px-4 py-12 sm:px-10 sm:py-20"
        >
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-5">
              <span className="inline-flex rounded-full bg-[#ede9fe] px-3.5 py-1 text-xs font-semibold text-[#4c1d95]">
                {isCs ? 'TŘÍDY & BALÍČKY' : 'CLASSES & DECKS'}
              </span>
              <h2 className="text-3xl font-bold leading-tight tracking-tight text-[#111815] sm:text-5xl">
                {isCs ? 'Tvoje třídy a vlastní balíčky' : 'Your classes and custom decks'}
              </h2>
              <p className="max-w-md text-base leading-relaxed text-[#5f6b65]">
                {isCs
                  ? 'Připoj se kódem do své třídy, procvičuj zadané balíčky kolikrát chceš a sleduj svůj posun na přehledném žebříčku třídy.'
                  : 'Join your classroom by code, replay completed decks without limits, and track your live rank among classmates.'}
              </p>
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="btn-pill-forest inline-flex h-12 items-center gap-2.5 px-7 text-sm font-semibold whitespace-nowrap"
              >
                <span>{isCs ? 'Vstoupit do třídy' : 'Enter Classroom'}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:col-span-7">
              <Tilt3D maxTilt={5} liftY={-4} className="h-full" innerClassName="h-full">
                <div className="flex h-full min-h-[280px] flex-col justify-between rounded-[1.75rem] bg-[#0e3b2c] p-7 text-[#ffffff] shadow-lg shadow-[#0e3b2c]/15">
                  <div className="flex items-center justify-between">
                    <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-[#bef264]">
                      {isCs ? '01 · BALÍČKY' : '01 · DECKS'}
                    </span>
                    <Layers className="h-6 w-6 text-[#bef264]" aria-hidden="true" />
                  </div>
                  <div className="pt-8">
                    <h3 className="text-2xl font-bold">
                      {isCs ? 'Třídní balíčky' : 'Classroom Decks'}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-white/75">
                      {isCs
                        ? 'Přehled slovíček s výslovností, filtr i mixování více balíků najednou.'
                        : 'Word lists with pronunciation, search, and multi-deck custom mixes.'}
                    </p>
                  </div>
                </div>
              </Tilt3D>

              <Tilt3D maxTilt={5} liftY={-4} className="h-full sm:mt-8" innerClassName="h-full">
                <div className="flex h-full min-h-[280px] flex-col justify-between rounded-[1.75rem] bg-[#4c1d95] p-7 text-[#ffffff] shadow-lg shadow-[#4c1d95]/15">
                  <div className="flex items-center justify-between">
                    <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-[#ede9fe]">
                      {isCs ? '02 · PÓDIUM' : '02 · PODIUM'}
                    </span>
                    <span className="tabular-nums text-2xl font-bold text-[#bef264]">
                      #1
                    </span>
                  </div>
                  <div className="pt-8">
                    <h3 className="text-2xl font-bold">
                      {isCs ? 'Žebříček a série' : 'Leaderboard & Streaks'}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-white/80">
                      {isCs
                        ? 'Stupně vítězů v každé třídě, aktivní stav online a okamžitý přehled bodů.'
                        : 'Live classroom podium, online presence indicators, and real-time scores.'}
                    </p>
                  </div>
                </div>
              </Tilt3D>
            </div>
          </div>
        </section>

        {/* STATS BAND (#0e3b2c rounded card) */}
        <section className="rounded-[2rem] bg-[#0e3b2c] px-5 py-14 text-[#ffffff] sm:px-10 sm:py-16">
          <div className="flex flex-col gap-4 border-b border-white/15 pb-8 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <span className="text-xs font-bold uppercase tracking-[0.16em] text-[#bef264]">
                {isCs ? 'V ČÍSLECH' : 'BY THE NUMBERS'}
              </span>
              <h2 className="mt-2 text-3xl font-bold leading-tight sm:text-5xl">
                {isCs ? 'Systém, který drží skóre' : 'Precision scoring built in'}
              </h2>
            </div>
            <p className="max-w-sm text-sm text-white/75">
              {isCs
                ? 'Přesné přičítání bodů za každou odpověď a plynulé přepínání obtížnosti kdykoli během lekce.'
                : 'Exact point accounting per response with seamless mode switching during practice.'}
            </p>
          </div>

          <div className="mt-8 grid grid-cols-2 gap-6 lg:grid-cols-4">
            {[
              {
                value: '8',
                label: isCs ? 'Herních režimů cvičení' : 'Interactive exercise modes',
              },
              {
                value: '2×',
                label: isCs ? 'Body za psaní překladu' : 'Points for active typing',
              },
              {
                value: '∞',
                label: isCs ? 'Opakování splněných balíků' : 'Replays on completed decks',
              },
              {
                value: '480+',
                label: isCs ? 'Bonus za sérii 40 odpovědí' : 'Bonus for 40-answer streak',
              },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-[1.5rem] border border-white/15 bg-white/5 p-6"
              >
                <p className="tabular-nums text-4xl font-bold text-[#bef264] sm:text-5xl">
                  {stat.value}
                </p>
                <p className="mt-2 text-sm text-white/80">{stat.label}</p>
              </div>
            ))}
          </div>
        </section>

        {/* TESTIMONIALS (#testimonials) */}
        <section
          id="testimonials"
          className="rounded-[2rem] bg-[#ffffff] px-4 py-12 sm:px-10 sm:py-20"
        >
          <div className="space-y-2">
            <span className="inline-flex rounded-full bg-[#dcfce7] px-3.5 py-1 text-xs font-semibold text-[#0e3b2c]">
              {isCs ? 'JAK TO FUNGUJE V PRAXI' : 'IN PRACTICE'}
            </span>
            <h2 className="text-3xl font-bold leading-tight tracking-tight text-[#111815] sm:text-5xl">
              {isCs ? 'Oblíbené u studentů i samouků' : 'Loved by students and self-learners'}
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-3">
            {[
              {
                name: 'Honza',
                role: isCs ? 'Gymnázium · Španělština' : 'High School · Spanish',
                quote: isCs
                  ? 'Přepínání mezi pexesem za 1 bod a psaním za 2 body mě konečně přimělo dotáhnout sérii až na 30 odpovědí v řadě.'
                  : 'Switching between 1-pt games and 2-pt typing finally pushed me to hit a 30-answer streak.',
              },
              {
                name: 'Mamka',
                role: isCs ? 'Samouk · Francouzština' : 'Self-Learner · French',
                quote: isCs
                  ? 'Tlačítko poslechu vždy přečte přesně francouzské slovo a když zrovna nemůžu mít zvuk, jedním kliknutím pokračuji dál.'
                  : 'The audio button always pronounces the French word cleanly, and I can skip audio whenever needed.',
              },
              {
                name: 'Třída Trupky',
                role: isCs ? 'Třídní žebříček' : 'Classroom Leaderboard',
                quote: isCs
                  ? 'Díky neomezenému procvičování splněných balíků si můžeme před testem kdykoli spojit více lekcí do jednoho mixu.'
                  : 'Unlimited replays on completed decks let us combine multiple units into one review mix before tests.',
              },
            ].map((item) => (
              <article
                key={item.name}
                className="flex flex-col justify-between rounded-[1.5rem] border border-[#e2e6e3] bg-[#f5f6f4] p-7 transition-colors hover:border-[#15803d]"
              >
                <p className="text-base leading-relaxed text-[#111815]">
                  „{item.quote}“
                </p>
                <div className="mt-7 border-t border-[#e2e6e3] pt-4">
                  <p className="text-sm font-bold text-[#0e3b2c]">{item.name}</p>
                  <p className="text-xs font-medium text-[#5f6b65]">{item.role}</p>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* FOOTER (#0e3b2c rounded card) */}
        <footer
          id="contact"
          className="rounded-[2rem] bg-[#0e3b2c] px-5 py-12 text-[#ffffff] sm:px-10 sm:py-16"
        >
          <div className="flex flex-col gap-8 border-b border-white/15 pb-10 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <span className="text-xs font-bold uppercase tracking-[0.16em] text-[#bef264]">
                {isCs ? 'ZAČNI HNED' : 'START NOW'}
              </span>
              <h2 className="mt-2 text-4xl font-bold leading-tight sm:text-6xl">
                {isCs ? 'Připraveni procvičovat?' : 'Ready to practice?'}
              </h2>
            </div>

            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="btn-pill-lime inline-flex h-12 items-center gap-2.5 self-start px-7 text-sm font-semibold whitespace-nowrap lg:self-end"
            >
              <span>{isCs ? 'Otevřít aplikaci' : 'Open App'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-8 text-sm sm:grid-cols-3">
            <div className="space-y-3">
              <div className="flex items-center gap-2.5">
                <AvoxLogo variant="light" className="h-7 w-7" />
                <span className="text-xs font-bold uppercase tracking-[0.2em]">
                  AVOX
                </span>
              </div>
              <p className="max-w-xs text-white/75">
                {isCs
                  ? 'Moderní trénink slovní zásoby pro školní třídy i samostatné učení jazyků.'
                  : 'Editorial vocabulary training for classrooms and independent learners.'}
              </p>
            </div>

            <div className="space-y-2 text-white/75">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-white/50">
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
                    className="transition-colors hover:text-[#ffffff]"
                  >
                    {isCs ? 'Režimy učení' : 'Learning Modes'}
                  </a>
                </li>
                <li>
                  <a
                    href="#facilities"
                    onClick={(e) => {
                      e.preventDefault();
                      scrollToLandingSection('#facilities');
                    }}
                    className="transition-colors hover:text-[#ffffff]"
                  >
                    {isCs ? 'Třídy a balíčky' : 'Classes & Decks'}
                  </a>
                </li>
                <li>
                  <a
                    href="#testimonials"
                    onClick={(e) => {
                      e.preventDefault();
                      scrollToLandingSection('#testimonials');
                    }}
                    className="transition-colors hover:text-[#ffffff]"
                  >
                    {isCs ? 'Jak to funguje' : 'How It Works'}
                  </a>
                </li>
              </ul>
            </div>

            <div className="space-y-2 text-white/75">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-white/50">
                {isCs ? 'Vstup a jazyk' : 'Access & Language'}
              </p>
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="block text-left transition-colors hover:text-[#ffffff]"
              >
                {isCs ? 'Přihlásit se do třídy' : 'Sign in to classroom'}
              </button>
              <LayoutGroup id={footerLangGroupId}>
                <div className="mt-2 inline-flex items-center gap-1 rounded-full border border-white/20 bg-white/5 p-0.5">
                  <button
                    type="button"
                    onClick={() => onChangeLanguage('cs')}
                    aria-pressed={language === 'cs'}
                    className={`relative inline-flex min-h-[42px] min-w-[48px] items-center justify-center overflow-hidden rounded-full px-4 text-xs font-semibold transition-colors ${
                      language === 'cs'
                        ? 'text-[#0e3b2c]'
                        : 'text-white/75 hover:text-[#ffffff]'
                    }`}
                  >
                    {language === 'cs' && (
                      <SlidingPill
                        layoutId={`${footerLangGroupId}-pill`}
                        className="rounded-full bg-[#bef264]"
                      />
                    )}
                    <span className="relative z-10">CZ</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeLanguage('en')}
                    aria-pressed={language === 'en'}
                    className={`relative inline-flex min-h-[42px] min-w-[48px] items-center justify-center overflow-hidden rounded-full px-4 text-xs font-semibold transition-colors ${
                      language === 'en'
                        ? 'text-[#0e3b2c]'
                        : 'text-white/75 hover:text-[#ffffff]'
                    }`}
                  >
                    {language === 'en' && (
                      <SlidingPill
                        layoutId={`${footerLangGroupId}-pill`}
                        className="rounded-full bg-[#bef264]"
                      />
                    )}
                    <span className="relative z-10">EN</span>
                  </button>
                </div>
              </LayoutGroup>
            </div>
          </div>

          <div className="mt-10 border-t border-white/15 pt-6 text-xs text-white/55">
            © 2026 Avox. {isCs ? 'Všechna práva vyhrazena.' : 'All rights reserved.'}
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
    </div>
  );
};
