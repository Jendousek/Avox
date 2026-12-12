import React, { useEffect, useState } from 'react';
import { ArrowRight, Radio, Volume2 } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import type { AppLanguage } from '../types';
import { playTone, speakWord } from '../utils/sound';
import { MagneticButton } from './LandingInteractiveWidgets';
import { TextScramble } from './TextScramble';

interface LanguageFlagSpec {
  id: string;
  code: string;
  ttsLang: string;
  nameCs: string;
  nameEn: string;
  sampleWord: string;
  sampleMeaningCs: string;
  sampleMeaningEn: string;
  desktopPosClass: string;
  baseRotateDeg: number;
  depth: number;
  floatDelay: number;
  floatDuration: number;
  zIndexClass: string;
}

const LANGUAGE_FLAGS: LanguageFlagSpec[] = [
  {
    id: 'en',
    code: 'EN',
    ttsLang: 'en-GB',
    nameCs: 'Angličtina',
    nameEn: 'English',
    sampleWord: 'the summit',
    sampleMeaningCs: 'vrchol',
    sampleMeaningEn: 'the summit',
    desktopPosClass: 'md:left-[4%] md:top-[6%] md:w-[202px]',
    baseRotateDeg: -4,
    depth: 1.15,
    floatDelay: 0,
    floatDuration: 5.2,
    zIndexClass: 'z-20',
  },
  {
    id: 'es',
    code: 'ES',
    ttsLang: 'es-ES',
    nameCs: 'Španělština',
    nameEn: 'Spanish',
    sampleWord: 'el café',
    sampleMeaningCs: 'káva',
    sampleMeaningEn: 'coffee',
    desktopPosClass: 'md:left-[36%] md:top-[3%] md:w-[216px]',
    baseRotateDeg: 2.5,
    depth: 1.45,
    floatDelay: 0.6,
    floatDuration: 4.8,
    zIndexClass: 'z-30',
  },
  {
    id: 'de',
    code: 'DE',
    ttsLang: 'de-DE',
    nameCs: 'Němčina',
    nameEn: 'German',
    sampleWord: 'der Bahnhof',
    sampleMeaningCs: 'nádraží',
    sampleMeaningEn: 'train station',
    desktopPosClass: 'md:right-[4%] md:top-[8%] md:w-[198px]',
    baseRotateDeg: 5,
    depth: 0.9,
    floatDelay: 1.1,
    floatDuration: 5.8,
    zIndexClass: 'z-10',
  },
  {
    id: 'fr',
    code: 'FR',
    ttsLang: 'fr-FR',
    nameCs: 'Francouzština',
    nameEn: 'French',
    sampleWord: 'la lumière',
    sampleMeaningCs: 'světlo',
    sampleMeaningEn: 'light',
    desktopPosClass: 'md:left-[6%] md:top-[46%] md:w-[208px]',
    baseRotateDeg: 2,
    depth: 1.55,
    floatDelay: 0.3,
    floatDuration: 5.0,
    zIndexClass: 'z-20',
  },
  {
    id: 'it',
    code: 'IT',
    ttsLang: 'it-IT',
    nameCs: 'Italština',
    nameEn: 'Italian',
    sampleWord: 'il treno',
    sampleMeaningCs: 'vlak',
    sampleMeaningEn: 'train',
    desktopPosClass: 'md:left-[41%] md:top-[33%] md:w-[204px]',
    baseRotateDeg: -3,
    depth: 1.25,
    floatDelay: 1.4,
    floatDuration: 5.5,
    zIndexClass: 'z-10',
  },
  {
    id: 'jp',
    code: 'JP',
    ttsLang: 'ja-JP',
    nameCs: 'Japonština',
    nameEn: 'Japanese',
    sampleWord: 'さくら',
    sampleMeaningCs: 'sakura',
    sampleMeaningEn: 'cherry blossom',
    desktopPosClass: 'md:right-[4%] md:top-[51%] md:w-[196px]',
    baseRotateDeg: -4.5,
    depth: 1.0,
    floatDelay: 0.9,
    floatDuration: 6.0,
    zIndexClass: 'z-20',
  },
  {
    id: 'cz',
    code: 'CZ',
    ttsLang: 'cs-CZ',
    nameCs: 'Čeština',
    nameEn: 'Czech',
    sampleWord: 'přátelství',
    sampleMeaningCs: 'rodný základ',
    sampleMeaningEn: 'friendship',
    desktopPosClass: 'md:left-[34%] md:bottom-[5%] md:w-[204px]',
    baseRotateDeg: 1.5,
    depth: 1.3,
    floatDelay: 1.7,
    floatDuration: 5.4,
    zIndexClass: 'z-30',
  },
];

const FlagVectorGraphic: React.FC<{ id: string }> = ({ id }) => {
  switch (id) {
    case 'en':
      return (
        <svg viewBox="0 0 60 40" className="h-full w-full" aria-hidden="true">
          <rect width="60" height="40" fill="#012169" />
          <path d="M0 0L60 40M60 0L0 40" stroke="#ffffff" strokeWidth="7" />
          <path d="M0 0L60 40M60 0L0 40" stroke="#C8102E" strokeWidth="3.2" />
          <path d="M30 0V40M0 20H60" stroke="#ffffff" strokeWidth="11" />
          <path d="M30 0V40M0 20H60" stroke="#C8102E" strokeWidth="6.5" />
        </svg>
      );
    case 'es':
      return (
        <svg viewBox="0 0 60 40" className="h-full w-full" aria-hidden="true">
          <rect width="60" height="40" fill="#AA151B" />
          <rect y="10" width="60" height="20" fill="#F1BF00" />
          <g transform="translate(15, 14)">
            <rect x="0" y="2" width="8" height="9" rx="2.5" fill="#AA151B" />
            <rect x="1.5" y="0" width="5" height="2.2" rx="1" fill="#F1BF00" stroke="#AA151B" strokeWidth="0.6" />
            <circle cx="4" cy="6.5" r="1.5" fill="#F1BF00" />
          </g>
        </svg>
      );
    case 'de':
      return (
        <svg viewBox="0 0 60 40" className="h-full w-full" aria-hidden="true">
          <rect width="60" height="13.34" fill="#111111" />
          <rect y="13.33" width="60" height="13.34" fill="#DD0000" />
          <rect y="26.66" width="60" height="13.34" fill="#FFCE00" />
        </svg>
      );
    case 'fr':
      return (
        <svg viewBox="0 0 60 40" className="h-full w-full" aria-hidden="true">
          <rect width="20" height="40" fill="#002395" />
          <rect x="20" width="20" height="40" fill="#FFFFFF" />
          <rect x="40" width="20" height="40" fill="#ED2939" />
        </svg>
      );
    case 'it':
      return (
        <svg viewBox="0 0 60 40" className="h-full w-full" aria-hidden="true">
          <rect width="20" height="40" fill="#009246" />
          <rect x="20" width="20" height="40" fill="#FFFFFF" />
          <rect x="40" width="20" height="40" fill="#CE2B37" />
        </svg>
      );
    case 'jp':
      return (
        <svg viewBox="0 0 60 40" className="h-full w-full" aria-hidden="true">
          <rect width="60" height="40" fill="#FFFFFF" />
          <circle cx="30" cy="20" r="10.5" fill="#BC002D" />
        </svg>
      );
    case 'cz':
    default:
      return (
        <svg viewBox="0 0 60 40" className="h-full w-full" aria-hidden="true">
          <rect width="60" height="20" fill="#FFFFFF" />
          <rect y="20" width="60" height="20" fill="#D7141A" />
          <polygon points="0,0 30,20 0,40" fill="#11457E" />
        </svg>
      );
  }
};

interface FloatingFlagCardProps {
  spec: LanguageFlagSpec;
  language: AppLanguage;
  active: boolean;
  clusterParallax: { x: number; y: number };
  finePointer: boolean;
  prefersReduced: boolean;
  onSelect: (spec: LanguageFlagSpec) => void;
}

const FloatingFlagCard: React.FC<FloatingFlagCardProps> = ({
  spec,
  language,
  active,
  clusterParallax,
  finePointer,
  prefersReduced,
  onSelect,
}) => {
  const isCs = language === 'cs';
  const [hovered, setHovered] = useState(false);
  const [cardTilt, setCardTilt] = useState({ rx: 0, ry: 0 });

  const handleMouseMove = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (!finePointer || prefersReduced) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setCardTilt({
      rx: Number((-ny * 16).toFixed(2)),
      ry: Number((nx * 18).toFixed(2)),
    });
  };

  const handleMouseLeave = () => {
    setHovered(false);
    setCardTilt({ rx: 0, ry: 0 });
  };

  const parallaxX = finePointer && !prefersReduced ? clusterParallax.x * spec.depth * 14 : 0;
  const parallaxY = finePointer && !prefersReduced ? clusterParallax.y * spec.depth * 11 : 0;

  return (
    <motion.div
      animate={
        prefersReduced
          ? undefined
          : {
              y: [0, -7, 0],
            }
      }
      transition={
        prefersReduced
          ? undefined
          : {
              duration: spec.floatDuration,
              delay: spec.floatDelay,
              repeat: Infinity,
              ease: 'easeInOut',
            }
      }
      style={{
        transformStyle: 'preserve-3d',
      }}
      className={`md:absolute ${
        spec.id === 'cz'
          ? 'col-span-2 mx-auto w-[calc(50%-0.4375rem)] sm:col-span-1 sm:w-full'
          : ''
      } ${spec.desktopPosClass} ${
        hovered || active ? 'z-40' : spec.zIndexClass
      }`}
    >
      <motion.button
        type="button"
        data-testid={`flag-card-${spec.id}`}
        onClick={() => onSelect(spec)}
        onMouseEnter={() => finePointer && setHovered(true)}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        aria-pressed={active}
        aria-label={`${isCs ? spec.nameCs : spec.nameEn} (${spec.ttsLang}) — ${spec.sampleWord}`}
        animate={
          prefersReduced
            ? undefined
            : {
                x: parallaxX,
                y: parallaxY,
                rotateZ: hovered ? 0 : spec.baseRotateDeg,
                rotateX: hovered ? cardTilt.rx : 0,
                rotateY: hovered ? cardTilt.ry : 0,
                z: hovered ? 24 : active ? 10 : 0,
                scale: hovered ? 1.05 : active ? 1.02 : 1,
              }
        }
        whileTap={prefersReduced ? undefined : { scale: 0.97 }}
        transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
        style={{
          transformStyle: 'preserve-3d',
        }}
        className={`group relative w-full rounded-[1.1rem] border p-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-[#0f2e24] ${
          active || hovered
            ? 'border-[#10352a] bg-[#ffffff] shadow-[0_22px_40px_-18px_rgba(13,43,34,0.28)]'
            : 'border-[#10352a]/12 bg-[#ffffff]/92 shadow-[0_14px_28px_-18px_rgba(13,43,34,0.16)]'
        }`}
      >
        {/* Crisp Vector SVG Flag Canvas */}
        <div className="relative aspect-[3/2] w-full overflow-hidden rounded-[0.72rem] border border-[#10352a]/10 bg-[#f2f7f4]">
          <FlagVectorGraphic id={spec.id} />

          {/* Subtle clean language label pill on hover / active */}
          <div
            className={`absolute inset-x-2 bottom-2 flex items-center justify-between gap-2 rounded-full border border-[#10352a]/15 bg-[#ffffff]/94 px-2.5 py-1 backdrop-blur-sm transition-all duration-200 ${
              hovered || active
                ? 'translate-y-0 opacity-100'
                : 'translate-y-1.5 opacity-0'
            }`}
          >
            <span className="truncate text-[11px] font-semibold text-[#0f2e24]">
              {isCs ? spec.nameCs : spec.nameEn}
            </span>
            <Volume2 className="h-3 w-3 shrink-0 text-[#1d5645]" aria-hidden="true" />
          </div>
        </div>

        {/* Hairline Caption Row */}
        <div className="mt-2 flex items-center justify-between px-1">
          <span className="font-mono-meta text-[11px] font-semibold tracking-[0.08em] text-[#0f2e24]">
            {spec.code}
          </span>
          <span className="truncate text-[11px] font-medium text-[#466358]">
            {spec.sampleWord}
          </span>
        </div>
      </motion.button>
    </motion.div>
  );
};

interface LanguageFlagsClusterProps {
  language: AppLanguage;
  uiSoundEnabled?: boolean;
  onOpenAuth: () => void;
  onOpenLiveGuest: () => void;
}

export const LanguageFlagsCluster: React.FC<LanguageFlagsClusterProps> = ({
  language,
  uiSoundEnabled = false,
  onOpenAuth,
  onOpenLiveGuest,
}) => {
  const isCs = language === 'cs';
  const prefersReduced = Boolean(useReducedMotion());
  const [finePointer, setFinePointer] = useState(false);
  const [selectedLangId, setSelectedLangId] = useState<string>('es');
  const [clusterParallax, setClusterParallax] = useState({ x: 0, y: 0 });
  const [ctaHovered, setCtaHovered] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(hover: hover) and (pointer: fine)');
    const sync = () => setFinePointer(mq.matches);
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);

  const selectedSpec =
    LANGUAGE_FLAGS.find((f) => f.id === selectedLangId) ?? LANGUAGE_FLAGS[1];

  const handleSelectFlag = (spec: LanguageFlagSpec) => {
    setSelectedLangId(spec.id);
    playTone('pop', uiSoundEnabled);
    speakWord(spec.sampleWord, spec.ttsLang);
  };

  const handleStageMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!finePointer || prefersReduced) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setClusterParallax({ x: nx, y: ny });
  };

  const handleStageMouseLeave = () => {
    setClusterParallax({ x: 0, y: 0 });
  };

  return (
    <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
      {/* Left Column: Bold Editorial Copy & Action */}
      <div className="space-y-6 lg:col-span-5">
        <div>
          <h2 className="editorial-display text-3xl font-bold text-[#0f2e24] sm:text-5xl">
            {isCs ? (
              <>
                Těmito všemi jazyky se můžeš učit.{' '}
                <span className="text-[#1d5645]">A to ještě není všechno.</span>
              </>
            ) : (
              <>
                You can learn with all of these languages.{' '}
                <span className="text-[#1d5645]">And that’s still not all.</span>
              </>
            )}
          </h2>
        </div>

        <p className="max-w-lg text-base leading-relaxed text-[#466358]">
          {isCs
            ? 'Od angličtiny a španělštiny až po japonštinu nebo vlastní odbornou terminologii. Založ si vlastní sadu v jakémkoli jazykovém páru s rodilým přízvukem.'
            : 'From English and Spanish to Japanese or specialized classroom terminology. Create custom decks in any language pair with native BCP-47 speech voices.'}
        </p>

        {/* Quiet Interactive Flag Readout (No pill clutter — crisp hairline surface) */}
        <div
          data-testid="flag-active-readout"
          className="flex items-center justify-between gap-4 rounded-2xl border border-[#10352a]/12 bg-[#e6f0ec]/70 px-4 py-3"
        >
          <div className="min-w-0">
            <p className="font-mono-meta text-[11px] uppercase tracking-[0.08em] text-[#466358]">
              {selectedSpec.ttsLang} · {isCs ? selectedSpec.nameCs : selectedSpec.nameEn}
            </p>
            <p className="mt-0.5 truncate text-sm font-semibold text-[#0f2e24]">
              {selectedSpec.sampleWord}{' '}
              <span className="font-normal text-[#466358]">
                — {isCs ? selectedSpec.sampleMeaningCs : selectedSpec.sampleMeaningEn}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => handleSelectFlag(selectedSpec)}
            aria-label={isCs ? `Poslechnout ${selectedSpec.sampleWord}` : `Listen ${selectedSpec.sampleWord}`}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#10352a]/14 bg-white/85 text-[#0f2e24] transition-colors hover:border-[#0d2b22] hover:bg-[#0d2b22] hover:text-[#b8e946]"
          >
            <Volume2 className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-col gap-3 pt-1 min-[460px]:flex-row min-[460px]:flex-wrap min-[460px]:items-center">
          <MagneticButton
            type="button"
            onClick={onOpenAuth}
            onPointerEnter={(e) => {
              if (e.pointerType !== 'touch') setCtaHovered(true);
            }}
            onPointerLeave={() => setCtaHovered(false)}
            uiSoundEnabled={uiSoundEnabled}
            data-testid="flags-showcase-cta"
            className="btn-pill-lime group inline-flex min-h-[48px] items-center justify-center gap-2.5 px-7 text-sm font-semibold shadow-[0_12px_28px_-12px_rgba(16,53,42,0.28)] hover:bg-[#c4f052] whitespace-nowrap"
          >
            <TextScramble
              text={isCs ? 'Vybrat jazyk a začít' : 'Pick a Language'}
              trigger={false}
              hovered={ctaHovered}
              hoverDurationMs={240}
            />
            <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5" />
          </MagneticButton>

          <MagneticButton
            type="button"
            onClick={onOpenLiveGuest}
            uiSoundEnabled={uiSoundEnabled}
            className="btn-pill-outline inline-flex min-h-[48px] items-center justify-center gap-2 px-6 text-sm font-semibold whitespace-nowrap"
          >
            <Radio className="h-4 w-4 text-[#1d5645]" aria-hidden="true" />
            <span>{isCs ? 'Live Aréna (PIN)' : 'Live Arena (PIN)'}</span>
          </MagneticButton>
        </div>
      </div>

      {/* Right Column: Layered 3D Floating Flag Cards Cluster */}
      <div
        data-testid="language-flags-cluster"
        onMouseMove={handleStageMouseMove}
        onMouseLeave={handleStageMouseLeave}
        style={{ perspective: '1000px' }}
        className="relative rounded-[1.5rem] border border-[#10352a]/12 bg-[#e6f0ec]/65 p-4 sm:p-6 md:h-[530px] md:p-0 lg:col-span-7"
      >
        {/* Subtle hairline structural crosshairs on desktop stage */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-6 hidden rounded-[1.1rem] border border-dashed border-[#10352a]/12 md:block"
        />

        <div
          style={{ transformStyle: 'preserve-3d' }}
          className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:block md:h-full md:w-full"
        >
          {LANGUAGE_FLAGS.map((spec) => (
            <FloatingFlagCard
              key={spec.id}
              spec={spec}
              language={language}
              active={selectedLangId === spec.id}
              clusterParallax={clusterParallax}
              finePointer={finePointer}
              prefersReduced={prefersReduced}
              onSelect={handleSelectFlag}
            />
          ))}
        </div>
      </div>
    </div>
  );
};
