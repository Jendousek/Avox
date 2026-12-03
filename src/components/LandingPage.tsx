import React, { useEffect, useRef, useState } from 'react';
import Lenis from 'lenis';
import {
  ArrowLeft,
  ArrowRight,
  Menu,
  Volume2,
} from 'lucide-react';
import {
  AnimatePresence,
  motion,
  useScroll,
  useTransform,
} from 'motion/react';
import type { Translations } from '../i18n/translations';
import type { AppLanguage } from '../types';
import { AuthScreen } from './AuthScreen';
import { IntroCurtain, LexiFlowLogoMark } from './IntroCurtain';
import { LandingMenuOverlay } from './LandingMenuOverlay';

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
    title: 'Výběr, pexeso, doplňování i vizuální nápovědy.',
    metric: '6 typů cvičení',
  },
  {
    tag: 'REŽIM 2 BODY',
    title: 'Psaní překladu na klávesnici a diktát rodilým hlasem.',
    metric: '2× bodový zisk',
  },
  {
    tag: 'STREAK BONUSY',
    title: 'Každých 5 správných odpovědí v řadě násobí tvé skóre.',
    metric: '+5 až +1920 b.',
  },
];

const SHOWCASE_SLIDES = [
  {
    index: '#01',
    title: 'Učení formou hry',
    desc: 'Střídej pexeso, chytáky s pravopisem, doplňování písmen i poslechové diktáty bez stereotypu.',
    badge: '100%',
    badgeLabel: 'Výslovnost rodilým hlasem (TTS)',
    word: 'el café',
    meaning: 'káva · +2 body',
    image: '/src/assets/images/showcase_learning_card_1796287682530.jpg',
    ghostTop: ['CHYTRÉ', 'RYCHLÉ-'],
    ghostBottom: ['EFEKTIVNÍ', 'UČENÍ'],
  },
  {
    index: '#02',
    title: 'Poslech i psaní',
    desc: 'Každý reproduktor vysloví cizojazyčné slovíčko správným přízvukem — nikdy ne český překlad.',
    badge: '2×',
    badgeLabel: 'Rychlejší postup za psaní',
    word: 'la moneda',
    meaning: 'mince · +2 body',
    image: '/src/assets/images/classroom_decks_card_1796287682300.jpg',
    ghostTop: ['SLYŠÍŠ', 'PÍŠEŠ'],
    ghostBottom: ['MLUVÍŠ', 'CHÁPEŠ'],
  },
  {
    index: '#03',
    title: 'Žebříček a série',
    desc: 'Sbírej LexiPoints do třídního pódia a chraň svou sérii při cestě za rekordním bonusem.',
    badge: '∞',
    badgeLabel: 'Neomezené opakování balíků',
    word: 'le billet',
    meaning: 'jízdenka · série +20 b.',
    image: '/src/assets/images/leaderboard_podium_card_1796287682744.jpg',
    ghostTop: ['TVOJE', 'TŘÍDA'],
    ghostBottom: ['TVŮJ', 'POKROK'],
  },
];

const PROGRAM_ROWS = [
  {
    num: '01',
    title: 'Režim 1 Bod — Výběr, pexeso & chytáky',
    detail: 'Šest hravých forem: výběr z 5 možností, pravopisné chytáky, pexeso, párování, doplňování písmen i obrázky.',
    tag: '+1 bod',
  },
  {
    num: '02',
    title: 'Režim 2 Body — Psaní & poslech rodilého hlasu',
    detail: 'Plné aktivní vybavení slovíčka psaním na klávesnici nebo čistým poslechem cizojazyčného TTS hlasu.',
    tag: '+2 body',
  },
  {
    num: '03',
    title: 'Série & Bonusy — Násobící se odměny za sérii',
    detail: 'Při 5, 10, 15, 20… správných odpovědích v řadě přičítáš okamžitý jednorázový bonus od +5 až po tisíce bodů.',
    tag: 'Streak bonus',
  },
  {
    num: '04',
    title: 'Spaced Repetition — Chytré opakování chyb',
    detail: 'Chybná slovíčka se automaticky vrací v lekci i ve speciálním balíku chyb, dokud je bezpečně neovládneš.',
    tag: 'Adaptivní paměť',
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

  const heroSectionRef = useRef<HTMLElement | null>(null);
  const showcaseRef = useRef<HTMLElement | null>(null);

  const { scrollYProgress: heroScroll } = useScroll({
    target: heroSectionRef,
    offset: ['start start', 'end start'],
  });
  const heroBgY = useTransform(heroScroll, [0, 1], ['0%', '14%']);

  const { scrollYProgress: showcaseScroll } = useScroll({
    target: showcaseRef,
    offset: ['start end', 'end start'],
  });
  const ghostLeftX = useTransform(showcaseScroll, [0, 1], ['-4%', '5%']);
  const ghostRightX = useTransform(showcaseScroll, [0, 1], ['5%', '-4%']);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const lenis = new Lenis({
      duration: 1.05,
      smoothWheel: true,
    });

    let rafId = 0;
    const raf = (time: number) => {
      lenis.raf(time);
      rafId = requestAnimationFrame(raf);
    };
    rafId = requestAnimationFrame(raf);

    return () => {
      cancelAnimationFrame(rafId);
      lenis.destroy();
    };
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setHeroSlide((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 3800);
    return () => clearInterval(timer);
  }, []);

  const currentShowcase = SHOWCASE_SLIDES[showcaseSlide];
  const currentHeroSlide = HERO_SLIDES[heroSlide];

  return (
    <div className="min-h-screen bg-[#ffffff] text-[#0a0a0a] selection:bg-[#2563c9]/15 selection:text-[#0f2f63]">
      <IntroCurtain
        visible={showCurtain}
        onFinish={() => setShowCurtain(false)}
      />

      <LandingMenuOverlay
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        onOpenAuth={() => setAuthModalOpen(true)}
        language={language}
        onChangeLanguage={onChangeLanguage}
      />

      {/* Outer white architectural frame */}
      <main className="p-2 sm:p-3 space-y-2 sm:space-y-3 overflow-x-clip">
        {/* A + B) HERO SECTION & HEADER */}
        <section
          ref={heroSectionRef}
          className="relative flex min-h-[calc(100svh-1rem)] sm:min-h-[calc(100svh-1.5rem)] flex-col justify-between overflow-hidden rounded-[1.5rem] sm:rounded-[2rem] bg-[#0f2f63] text-white"
        >
          {/* Parallax Background Visual Plate */}
          <motion.div
            style={{ y: heroBgY }}
            className="pointer-events-none absolute inset-0"
            aria-hidden="true"
          >
            <img
              src="/src/assets/images/hero_study_plate_1796287681544.jpg"
              alt=""
              referrerPolicy="no-referrer"
              className="h-[112%] w-full object-cover opacity-55"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-[#0f2f63]/85 via-[#0f2f63]/55 to-[#0f2f63]/95" />
          </motion.div>

          {/* A) Site Header inside Hero */}
          <header className="relative z-20 flex items-center justify-between px-5 pt-5 sm:px-9 sm:pt-7">
            <nav
              aria-label="Hlavní navigace"
              className="hidden lg:flex items-center gap-7 text-sm font-medium text-white/85"
            >
              <a
                href="#programs"
                className="transition-colors hover:text-white"
              >
                Režimy učení
              </a>
              <a
                href="#facilities"
                className="transition-colors hover:text-white"
              >
                Třídy a balíčky
              </a>
            </nav>

            <a
              href="#hero-title"
              className="flex items-center gap-2.5 lg:absolute lg:left-1/2 lg:-translate-x-1/2"
            >
              <LexiFlowLogoMark className="h-6 w-6 text-white" />
              <span className="text-xs sm:text-sm font-medium tracking-[0.2em] uppercase text-white">
                LEXIFLOW
              </span>
            </a>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                data-testid="landing-login-btn"
                className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-white px-4 py-2 text-xs sm:text-sm font-medium text-[#0f2f63] transition-transform hover:scale-[1.02] active:scale-[0.98]"
              >
                <span>Přihlásit se</span>
              </button>

              <button
                type="button"
                onClick={() => setMenuOpen(true)}
                aria-label="Otevřít menu"
                className="inline-flex h-[42px] w-[42px] items-center justify-center rounded-full bg-white/15 text-white backdrop-blur-md transition-colors hover:bg-white/25"
              >
                <Menu className="h-4 w-4" />
              </button>
            </div>
          </header>

          {/* Center Oversized Editorial Title */}
          <div className="relative z-10 px-5 py-8 sm:px-9 sm:py-12">
            <div className="mb-4 flex items-center gap-3">
              <span className="inline-block h-2 w-2 rounded-full bg-[#c2e029]" />
              <span className="font-mono-tabular text-xs uppercase tracking-[0.18em] text-white/75">
                Interaktivní trénink slovní zásoby
              </span>
            </div>

            <h1
              id="hero-title"
              className="font-medium uppercase tracking-[-0.04em] text-white leading-[1.02] text-[clamp(3.15rem,11.5vw,11.5rem)]"
            >
              <span className="block overflow-hidden pt-[0.06em]">
                <motion.span
                  initial={{ y: '105%' }}
                  animate={{ y: '0%' }}
                  transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1], delay: showCurtain ? 1.15 : 0.05 }}
                  className="block"
                >
                  OVLÁDNI
                </motion.span>
              </span>
              <span className="block overflow-hidden pt-[0.04em]">
                <motion.span
                  initial={{ y: '105%' }}
                  animate={{ y: '0%' }}
                  transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1], delay: showCurtain ? 1.28 : 0.14 }}
                  className="block text-[#5790e6]"
                >
                  JAZYK
                </motion.span>
              </span>
            </h1>
          </div>

          {/* Bottom Split: Tagline + CTA on Left, Feature Slider + Community Card on Right */}
          <div className="relative z-10 grid grid-cols-1 items-end gap-6 px-5 pb-6 sm:px-9 sm:pb-9 lg:grid-cols-12">
            <div className="lg:col-span-5 space-y-5">
              <p className="text-2xl sm:text-3xl font-medium leading-[1.15] tracking-tight text-white">
                Uč se chytře,
                <br />
                Sbírej body
              </p>

              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                data-testid="landing-start-cta"
                className="inline-flex min-h-[50px] items-center gap-3 rounded-full bg-[#c2e029] px-7 py-3 text-sm font-medium text-[#0a0a0a] transition-transform hover:scale-[1.02] active:scale-[0.98]"
              >
                <span>Začít procvičovat</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>

            <div className="lg:col-span-7 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {/* Auto-advancing Glass Feature Slider */}
              <div className="flex flex-col justify-between rounded-[1.5rem] border border-white/15 bg-white/10 p-5 backdrop-blur-md">
                <div className="flex items-center justify-end">
                  <div className="flex items-center gap-1.5">
                    {HERO_SLIDES.map((s, idx) => (
                      <button
                        key={s.tag}
                        type="button"
                        onClick={() => setHeroSlide(idx)}
                        aria-label={s.tag}
                        className={`h-1.5 rounded-full transition-all ${
                          idx === heroSlide ? 'w-5 bg-white' : 'w-1.5 bg-white/35'
                        }`}
                      />
                    ))}
                  </div>
                </div>

                <AnimatePresence mode="wait">
                  <motion.div
                    key={currentHeroSlide.tag}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.25 }}
                    className="mt-2 space-y-2"
                  >
                    <span className="block font-mono-tabular text-[11px] font-medium tracking-[0.16em] text-[#c2e029]">
                      {currentHeroSlide.tag}
                    </span>
                    <p className="text-base font-medium leading-snug text-white">
                      {currentHeroSlide.title}
                    </p>
                    <p className="font-mono-tabular text-xs text-white/70">
                      {currentHeroSlide.metric}
                    </p>
                  </motion.div>
                </AnimatePresence>
              </div>

              {/* Community / 8+ Card */}
              <div className="flex items-center justify-between gap-4 rounded-[1.5rem] border border-white/15 bg-white/10 p-5 backdrop-blur-md">
                <div className="space-y-3">
                  <div className="flex items-center">
                    <span className="font-mono-tabular text-3xl font-medium tracking-tight text-white">
                      8+
                    </span>
                    <div className="ml-3 flex -space-x-2" aria-hidden="true">
                      <span className="h-6 w-6 rounded-full border-2 border-[#0f2f63] bg-[#5790e6]" />
                      <span className="h-6 w-6 rounded-full border-2 border-[#0f2f63] bg-[#c2e029]" />
                      <span className="h-6 w-6 rounded-full border-2 border-[#0f2f63] bg-[#0b6e97]" />
                      <span className="h-6 w-6 rounded-full border-2 border-[#0f2f63] bg-[#ffffff]" />
                    </div>
                  </div>
                  <p className="text-sm font-medium leading-snug text-white/85">
                    Herních režimů v jedné aplikaci
                  </p>
                </div>

                <div className="h-20 w-20 shrink-0 overflow-hidden rounded-2xl border border-white/20 bg-[#2563c9]/40">
                  <img
                    src="/src/assets/images/hero_community_thumb_1796287683910.jpg"
                    alt="Ukázka herních režimů"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* C) CAROUSEL SHOWCASE */}
        <section
          ref={showcaseRef}
          className="relative overflow-hidden rounded-[1.5rem] sm:rounded-[2rem] bg-[#ffffff] px-5 py-16 sm:px-10 sm:py-24 border border-[#e6e8ec]"
        >
          <div className="mx-auto max-w-6xl">
            <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
              <div className="space-y-2">
                <span className="font-mono-tabular text-xs uppercase tracking-[0.16em] text-[#717784]">
                  Navrženo pro rychlé zapamatování
                </span>
                <h2 className="text-3xl sm:text-5xl font-medium tracking-tight text-[#0a0a0a]">
                  Osm cest ke slovíčku,
                  <br />
                  jeden plynulý rytmus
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
                  aria-label="Předchozí karta"
                  className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#e6e8ec] bg-white text-[#0a0a0a] transition-colors hover:bg-[#f4f4f4]"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
                <div className="flex items-center gap-1.5 px-1">
                  {SHOWCASE_SLIDES.map((s, idx) => (
                    <button
                      key={s.index}
                      type="button"
                      onClick={() => setShowcaseSlide(idx)}
                      aria-label={`Ukázka ${s.index}`}
                      className={`h-2 rounded-full transition-all ${
                        idx === showcaseSlide ? 'w-7 bg-[#2563c9]' : 'w-2 bg-[#d7dae1]'
                      }`}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setShowcaseSlide((prev) => (prev + 1) % SHOWCASE_SLIDES.length)
                  }
                  aria-label="Další karta"
                  className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#e6e8ec] bg-white text-[#0a0a0a] transition-colors hover:bg-[#f4f4f4]"
                >
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Opposing Parallax Ghost Typography + Tilted Center Card */}
            <div className="relative mt-14 flex min-h-[430px] sm:min-h-[500px] items-center justify-center overflow-hidden rounded-[1.5rem] bg-[#f4f4f4] px-4 py-10">
              {/* Background ghost text layers */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 flex flex-col justify-between py-6 select-none overflow-hidden"
              >
                <motion.div
                  style={{ x: ghostLeftX }}
                  className="whitespace-nowrap text-[clamp(3.2rem,9vw,7.5rem)] font-medium leading-[0.88] tracking-[-0.04em] text-[#d7dae1]"
                >
                  {currentShowcase.ghostTop[0]} · {currentShowcase.ghostTop[1]}
                </motion.div>
                <motion.div
                  style={{ x: ghostRightX }}
                  className="whitespace-nowrap text-right text-[clamp(3.2rem,9vw,7.5rem)] font-medium leading-[0.88] tracking-[-0.04em] text-[#d7dae1]"
                >
                  {currentShowcase.ghostBottom[0]} · {currentShowcase.ghostBottom[1]}
                </motion.div>
              </div>

              {/* Left TTS badge */}
              <div className="relative z-10 grid w-full max-w-5xl grid-cols-1 items-center gap-8 lg:grid-cols-12">
                <div className="lg:col-span-4 flex flex-col items-start gap-4">
                  <div className="flex h-24 w-24 flex-col items-center justify-center rounded-full border border-[#e6e8ec] bg-white shadow-sm">
                    <span className="font-mono-tabular text-2xl font-medium text-[#2563c9]">
                      {currentShowcase.badge}
                    </span>
                  </div>
                  <p className="max-w-[210px] text-sm font-medium text-[#0a0a0a]">
                    {currentShowcase.badgeLabel}
                  </p>
                </div>

                {/* Tilted Center Feature Card */}
                <div className="lg:col-span-4 flex justify-center">
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={currentShowcase.index}
                      initial={{ opacity: 0, rotate: 2, scale: 0.96 }}
                      animate={{ opacity: 1, rotate: 6, scale: 1 }}
                      exit={{ opacity: 0, rotate: 9, scale: 0.96 }}
                      transition={{ duration: 0.35 }}
                      className="relative aspect-[3/4] w-64 sm:w-72 overflow-hidden rounded-[1.5rem] bg-[#2563c9] p-5 text-white shadow-2xl"
                    >
                      <img
                        src={currentShowcase.image}
                        alt={currentShowcase.title}
                        referrerPolicy="no-referrer"
                        className="absolute inset-0 h-full w-full object-cover opacity-35"
                      />
                      <div className="relative z-10 flex h-full flex-col justify-between">
                        <div className="flex items-center justify-between">
                          <span className="font-mono-tabular text-xs uppercase tracking-[0.14em] text-white/80">
                            {currentShowcase.index}
                          </span>
                          <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/20 backdrop-blur-sm">
                            <Volume2 className="h-4 w-4" />
                          </span>
                        </div>

                        <div className="rounded-2xl bg-white/15 p-4 backdrop-blur-md">
                          <p className="text-2xl font-medium tracking-tight">
                            {currentShowcase.word}
                          </p>
                          <p className="mt-1 text-xs text-white/85">
                            {currentShowcase.meaning}
                          </p>
                        </div>
                      </div>
                    </motion.div>
                  </AnimatePresence>
                </div>

                {/* Right #01 Info Card */}
                <div className="lg:col-span-4">
                  <div className="rounded-[1.5rem] border border-[#e6e8ec] bg-white p-6">
                    <span className="font-mono-tabular text-xs font-medium text-[#2563c9]">
                      {currentShowcase.index}
                    </span>
                    <h3 className="mt-2 text-xl font-medium text-[#0a0a0a]">
                      {currentShowcase.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#717784]">
                      {currentShowcase.desc}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* D) LEARNING MODES (#programs) */}
        <section
          id="programs"
          className="rounded-[1.5rem] sm:rounded-[2rem] bg-[#f4f4f4] px-5 py-16 sm:px-10 sm:py-24"
        >
          <div className="mx-auto max-w-6xl">
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
              <div className="lg:col-span-4 space-y-3">
                <span className="font-mono-tabular text-xs uppercase tracking-[0.16em] text-[#717784]">
                  Herní režimy
                </span>
                <h2 className="text-3xl sm:text-5xl font-medium leading-[1.05] text-[#0a0a0a]">
                  Postaveno pro
                  <br />
                  každou úroveň
                </h2>
              </div>

              <div className="lg:col-span-8 divide-y divide-[#e6e8ec] border-y border-[#e6e8ec]">
                {PROGRAM_ROWS.map((row, idx) => {
                  const isActive = activeProgram === idx;
                  return (
                    <button
                      key={row.num}
                      type="button"
                      onClick={() => setActiveProgram(idx)}
                      className="group flex w-full flex-col gap-3 py-6 text-left transition-colors sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex items-start gap-5">
                        <span
                          className={`font-mono-tabular pt-1 text-sm font-medium transition-colors ${
                            isActive ? 'text-[#2563c9]' : 'text-[#717784]'
                          }`}
                        >
                          {row.num}
                        </span>
                        <div>
                          <h3 className="text-lg sm:text-xl font-medium text-[#0a0a0a] group-hover:text-[#2563c9] transition-colors">
                            {row.title}
                          </h3>
                          <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-[#717784]">
                            {row.detail}
                          </p>
                        </div>
                      </div>

                      <span
                        className={`font-mono-tabular self-start sm:self-center shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                          isActive
                            ? 'bg-[#0f2f63] text-white'
                            : 'bg-white text-[#0a0a0a] border border-[#e6e8ec]'
                        }`}
                      >
                        {row.tag}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* E) CLASSES & PACKAGES (#facilities) */}
        <section
          id="facilities"
          className="relative -mt-6 sm:-mt-10 rounded-[1.5rem] sm:rounded-[2rem] bg-[#ffffff] px-5 py-16 sm:px-10 sm:py-24 border border-[#e6e8ec]"
        >
          <div className="mx-auto max-w-6xl">
            <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12">
              <div className="lg:col-span-5 space-y-5">
                <span className="font-mono-tabular text-xs uppercase tracking-[0.16em] text-[#717784]">
                  Třídy & balíčky
                </span>
                <h2 className="text-3xl sm:text-5xl font-medium leading-[1.03] text-[#0a0a0a]">
                  Tvoje třídy
                  <br />
                  a vlastní
                  <br />
                  balíčky
                </h2>
                <p className="max-w-md text-base leading-relaxed text-[#717784]">
                  Připoj se kódem do své třídy, procvičuj zadané balíčky kolikrát chceš a sleduj svůj posun na přehledném žebříčku třídy.
                </p>
                <button
                  type="button"
                  onClick={() => setAuthModalOpen(true)}
                  className="inline-flex min-h-[46px] items-center gap-2.5 rounded-full bg-[#0f2f63] px-6 py-2.5 text-sm font-medium text-white transition-transform hover:scale-[1.02]"
                >
                  <span>Vstoupit do třídy</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>

              <div className="lg:col-span-7 grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div className="group relative aspect-[3/4] overflow-hidden rounded-[1.5rem] bg-[#f4f4f4]">
                  <img
                    src="/src/assets/images/classroom_decks_card_1796287682300.jpg"
                    alt="Třídní balíčky"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0a0a0a]/80 via-[#0a0a0a]/15 to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 p-6 text-white">
                    <span className="font-mono-tabular text-[11px] uppercase tracking-[0.16em] text-[#c2e029]">
                      01 · Učitelské studio
                    </span>
                    <h3 className="mt-1.5 text-2xl font-medium">Třídní balíčky</h3>
                    <p className="mt-1 text-sm text-white/80">
                      Přehled slovíček s výslovností, filtr i mixování více balíků najednou.
                    </p>
                  </div>
                </div>

                <div className="group relative aspect-[3/4] overflow-hidden rounded-[1.5rem] bg-[#f4f4f4] sm:mt-10">
                  <img
                    src="/src/assets/images/leaderboard_podium_card_1796287682744.jpg"
                    alt="Žebříček a série"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0f2f63]/85 via-[#0f2f63]/15 to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 p-6 text-white">
                    <span className="font-mono-tabular text-[11px] uppercase tracking-[0.16em] text-[#c2e029]">
                      02 · Živé pódium
                    </span>
                    <h3 className="mt-1.5 text-2xl font-medium">Žebříček a série</h3>
                    <p className="mt-1 text-sm text-white/80">
                      Stupně vítězů v každé třídě, aktivní dny a okamžitý přehled bodů.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* F) STATS BAND */}
        <section className="rounded-[1.5rem] sm:rounded-[2rem] bg-[#0f2f63] px-5 py-16 text-white sm:px-10 sm:py-20">
          <div className="mx-auto max-w-6xl">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-white/15 pb-8">
              <div>
                <span className="font-mono-tabular text-xs uppercase tracking-[0.16em] text-[#c2e029]">
                  V číslech
                </span>
                <h2 className="mt-2 text-3xl sm:text-5xl font-medium leading-tight">
                  Systém, který
                  <br />
                  drží skóre
                </h2>
              </div>
              <p className="max-w-sm text-sm text-white/75">
                Přesné přičítání bodů za každou odpověď a plynulé přepínání obtížnosti kdykoli během lekce.
              </p>
            </div>

            <div className="mt-10 grid grid-cols-2 gap-8 lg:grid-cols-4">
              {[
                { value: '8', label: 'Herních režimů cvičení' },
                { value: '2×', label: 'Body za psaní překladu' },
                { value: '∞', label: 'Opakování splněných balíků' },
                { value: '480+', label: 'Bonus za sérii 40 odpovědí' },
              ].map((stat) => (
                <div key={stat.label} className="space-y-2">
                  <p className="font-mono-tabular text-4xl sm:text-6xl font-medium tracking-tight text-white">
                    {stat.value}
                  </p>
                  <p className="text-sm text-white/70">{stat.label}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* G) TESTIMONIALS */}
        <section
          id="testimonials"
          className="rounded-[1.5rem] sm:rounded-[2rem] bg-[#ffffff] px-5 py-16 sm:px-10 sm:py-24 border border-[#e6e8ec]"
        >
          <div className="mx-auto max-w-6xl">
            <div className="space-y-2">
              <span className="font-mono-tabular text-xs uppercase tracking-[0.16em] text-[#717784]">
                Jak to funguje v praxi
              </span>
              <h2 className="text-3xl sm:text-5xl font-medium leading-[1.08] text-[#0a0a0a]">
                Oblíbené u
                <br />
                studentů i samouků
              </h2>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-3">
              {[
                {
                  name: 'Honza',
                  role: 'Gymnázium · Španělština',
                  quote:
                    'Přepínání mezi pexesem za 1 bod a psaním za 2 body mě konečně přimělo dotáhnout sérii až na 30 odpovědí v řadě.',
                },
                {
                  name: 'Mamka',
                  role: 'Samouk · Francouzština',
                  quote:
                    'Tlačítko poslechu vždy přečte přesně francouzské slovo a když zrovna nemůžu mít zvuk, jedním kliknutím pokračuji dál.',
                },
                {
                  name: 'Třída Trupky',
                  role: 'Třídní žebříček',
                  quote:
                    'Díky neomezenému procvičování splněných balíků si můžeme před testem kdykoli spojit více lekcí do jednoho mixu.',
                },
              ].map((item) => (
                <article
                  key={item.name}
                  className="flex flex-col justify-between rounded-[1.5rem] border border-[#e6e8ec] bg-[#f4f4f4] p-7 transition-transform duration-300 hover:-translate-y-1.5"
                >
                  <p className="text-base leading-relaxed text-[#0a0a0a]">
                    „{item.quote}“
                  </p>
                  <div className="mt-7 border-t border-[#e6e8ec] pt-4">
                    <p className="text-sm font-medium text-[#0a0a0a]">{item.name}</p>
                    <p className="text-xs text-[#717784]">{item.role}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* H) FOOTER */}
        <footer
          id="contact"
          className="rounded-[1.5rem] sm:rounded-[2rem] bg-[#0f2f63] px-5 py-14 text-white sm:px-10 sm:py-20"
        >
          <div className="mx-auto max-w-6xl">
            <div className="flex flex-col gap-8 border-b border-white/15 pb-12 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <span className="font-mono-tabular text-xs uppercase tracking-[0.16em] text-[#c2e029]">
                  Začni hned
                </span>
                <h2 className="mt-2 text-4xl sm:text-6xl font-medium leading-[1.02]">
                  Připraveni
                  <br />
                  procvičovat?
                </h2>
              </div>

              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="inline-flex min-h-[52px] self-start lg:self-end items-center gap-3 rounded-full bg-[#c2e029] px-7 py-3 text-sm font-medium text-[#0a0a0a] transition-transform hover:scale-[1.02] active:scale-[0.98]"
              >
                <span>Otevřít aplikaci</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-8 sm:grid-cols-3 text-sm">
              <div className="space-y-3">
                <div className="flex items-center gap-2.5">
                  <LexiFlowLogoMark className="h-6 w-6 text-white" />
                  <span className="font-medium tracking-[0.18em] uppercase">LEXIFLOW</span>
                </div>
                <p className="max-w-xs text-white/65">
                  Moderní trénink slovní zásoby pro školní třídy i samostatné učení jazyků.
                </p>
              </div>

              <div className="space-y-2 text-white/75">
                <p className="font-mono-tabular text-xs uppercase tracking-[0.14em] text-white/45">
                  Navigace
                </p>
                <ul className="space-y-1.5">
                  <li>
                    <a href="#programs" className="hover:text-white">
                      Režimy učení
                    </a>
                  </li>
                  <li>
                    <a href="#facilities" className="hover:text-white">
                      Třídy a balíčky
                    </a>
                  </li>
                  <li>
                    <a href="#testimonials" className="hover:text-white">
                      Recenze
                    </a>
                  </li>
                </ul>
              </div>

              <div className="space-y-2 text-white/75">
                <p className="font-mono-tabular text-xs uppercase tracking-[0.14em] text-white/45">
                  Vstup
                </p>
                <button
                  type="button"
                  onClick={() => setAuthModalOpen(true)}
                  className="block text-left hover:text-white"
                >
                  Přihlásit se do třídy
                </button>
                <div className="pt-2 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onChangeLanguage('cs')}
                    className={`rounded-full px-2.5 py-0.5 text-xs ${
                      language === 'cs' ? 'bg-white text-[#0f2f63] font-medium' : 'text-white/70'
                    }`}
                  >
                    CZ
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeLanguage('en')}
                    className={`rounded-full px-2.5 py-0.5 text-xs ${
                      language === 'en' ? 'bg-white text-[#0f2f63] font-medium' : 'text-white/70'
                    }`}
                  >
                    EN
                  </button>
                </div>
              </div>
            </div>

            <div className="mt-12 border-t border-white/10 pt-6 text-xs text-white/50">
              © 2026 LexiFlow. Všechna práva vyhrazena.
            </div>
          </div>
        </footer>
      </main>

      {/* Auth Modal triggered from Login / CTA buttons */}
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
            className="fixed inset-0 z-[180] flex items-center justify-center bg-[#0f2f63]/70 p-4 backdrop-blur-sm overflow-y-auto"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.97, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 10 }}
              transition={{ duration: 0.2 }}
              className="w-full max-w-md"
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
