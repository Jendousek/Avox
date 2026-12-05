import React from 'react';
import {
  Apple,
  BookOpen,
  Bus,
  Car,
  Cat,
  Clock,
  CornerUpLeft,
  Dog,
  Globe,
  Heart,
  KeyRound,
  Languages,
  Library,
  Lightbulb,
  Luggage,
  Map as MapIcon,
  Moon,
  Mountain,
  Plane,
  Sparkles,
  Sunrise,
  TrainFront,
  Trees,
  Utensils,
} from 'lucide-react';
import { isSafeImageUrl, type VisualAssetId } from '../utils/learningEngine';

interface VisualAssetCardProps {
  assetId: VisualAssetId;
  customImageUrl?: string | null;
  categoryLabel: string;
  meaningLabel: string;
  hasConcreteVisual: boolean;
  revealHint: boolean;
  onToggleHint?: () => void;
  showHintButtonLabel?: string;
}

function renderIllustrationSvg(assetId: VisualAssetId, label: string) {
  switch (assetId) {
    case 'coffee':
      return (
        <svg viewBox="0 0 120 120" className="h-24 w-24 sm:h-28 sm:w-28" role="img" aria-label={label}>
          <circle cx="60" cy="60" r="52" fill="#dcfce7" />
          <path d="M44 28c0-6 5-9 5-14M58 26c0-6 5-9 5-14M72 28c0-6 5-9 5-14" stroke="#7c3aed" strokeWidth="3.5" strokeLinecap="round" fill="none" />
          <path d="M30 44h50v26c0 14-11 24-25 24S30 84 30 70V44z" fill="#0e3b2c" />
          <path d="M80 50h10a10 10 0 010 20H80" fill="none" stroke="#0e3b2c" strokeWidth="6" strokeLinecap="round" />
          <ellipse cx="55" cy="44" rx="25" ry="6" fill="#bef264" />
          <rect x="24" y="96" width="64" height="7" rx="3.5" fill="#15803d" />
        </svg>
      );
    case 'water':
      return (
        <svg viewBox="0 0 120 120" className="h-24 w-24 sm:h-28 sm:w-28" role="img" aria-label={label}>
          <circle cx="60" cy="60" r="52" fill="#ede9fe" />
          <path d="M60 20C44 42 34 57 34 73a26 26 0 0052 0c0-16-10-31-26-53z" fill="#0e3b2c" />
          <path d="M48 72c0 8 5 14 12 16" stroke="#bef264" strokeWidth="4.5" strokeLinecap="round" fill="none" />
          <circle cx="71" cy="64" r="3.5" fill="#bef264" />
          <circle cx="65" cy="54" r="2.2" fill="#ffffff" />
        </svg>
      );
    case 'bread':
      return (
        <svg viewBox="0 0 120 120" className="h-24 w-24 sm:h-28 sm:w-28" role="img" aria-label={label}>
          <circle cx="60" cy="60" r="52" fill="#dcfce7" />
          <g transform="rotate(-18 60 62)">
            <rect x="18" y="45" width="84" height="32" rx="16" fill="#d97706" />
            <path d="M36 47l10 12M54 46l10 13M72 47l10 12" stroke="#fef3c7" strokeWidth="4" strokeLinecap="round" />
          </g>
        </svg>
      );
    case 'house':
      return (
        <svg viewBox="0 0 120 120" className="h-24 w-24 sm:h-28 sm:w-28" role="img" aria-label={label}>
          <circle cx="60" cy="60" r="52" fill="#dcfce7" />
          <path d="M22 58L60 26l38 32" fill="none" stroke="#0e3b2c" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="31" y="56" width="58" height="38" rx="4" fill="#ffffff" stroke="#0e3b2c" strokeWidth="4" />
          <rect x="52" y="68" width="16" height="26" rx="2" fill="#15803d" />
          <rect x="37" y="65" width="10" height="10" rx="2" fill="#bef264" stroke="#0e3b2c" strokeWidth="2" />
          <rect x="73" y="65" width="10" height="10" rx="2" fill="#bef264" stroke="#0e3b2c" strokeWidth="2" />
        </svg>
      );
    case 'sun':
      return (
        <svg viewBox="0 0 120 120" className="h-24 w-24 sm:h-28 sm:w-28" role="img" aria-label={label}>
          <circle cx="60" cy="60" r="52" fill="#dcfce7" />
          <g stroke="#d97706" strokeWidth="5" strokeLinecap="round">
            <line x1="60" y1="18" x2="60" y2="28" />
            <line x1="60" y1="92" x2="60" y2="102" />
            <line x1="18" y1="60" x2="28" y2="60" />
            <line x1="92" y1="60" x2="102" y2="60" />
            <line x1="30" y1="30" x2="37" y2="37" />
            <line x1="83" y1="83" x2="90" y2="90" />
            <line x1="90" y1="30" x2="83" y2="37" />
            <line x1="37" y1="83" x2="30" y2="90" />
          </g>
          <circle cx="60" cy="60" r="23" fill="#f59e0b" />
          <circle cx="53" cy="53" r="6" fill="#fef3c7" opacity="0.7" />
        </svg>
      );
    case 'moon':
      return (
        <svg viewBox="0 0 120 120" className="h-24 w-24 sm:h-28 sm:w-28" role="img" aria-label={label}>
          <circle cx="60" cy="60" r="52" fill="#0e3b2c" />
          <path d="M72 30a28 28 0 1020 48A22 22 0 0172 30z" fill="#bef264" />
          <circle cx="82" cy="36" r="3" fill="#ffffff" />
          <circle cx="92" cy="52" r="2" fill="#ffffff" />
          <circle cx="38" cy="40" r="2.2" fill="#ede9fe" />
        </svg>
      );
    case 'book':
      return (
        <svg viewBox="0 0 120 120" className="h-24 w-24 sm:h-28 sm:w-28" role="img" aria-label={label}>
          <circle cx="60" cy="60" r="52" fill="#ede9fe" />
          <path d="M24 38c14-4 28-1 36 6v48c-8-6-22-9-36-5V38z" fill="#ffffff" stroke="#0e3b2c" strokeWidth="3.5" strokeLinejoin="round" />
          <path d="M96 38c-14-4-28-1-36 6v48c8-6 22-9 36-5V38z" fill="#dcfce7" stroke="#0e3b2c" strokeWidth="3.5" strokeLinejoin="round" />
          <line x1="33" y1="52" x2="50" y2="54" stroke="#7c3aed" strokeWidth="3" strokeLinecap="round" />
          <line x1="33" y1="63" x2="50" y2="65" stroke="#5f6b65" strokeWidth="3" strokeLinecap="round" />
          <line x1="70" y1="54" x2="87" y2="52" stroke="#15803d" strokeWidth="3" strokeLinecap="round" />
          <line x1="70" y1="65" x2="87" y2="63" stroke="#5f6b65" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );
    case 'coin':
      return (
        <svg viewBox="0 0 120 120" className="h-24 w-24 sm:h-28 sm:w-28" role="img" aria-label={label}>
          <circle cx="60" cy="60" r="52" fill="#dcfce7" />
          <circle cx="60" cy="60" r="30" fill="#f59e0b" stroke="#0e3b2c" strokeWidth="4" />
          <circle cx="60" cy="60" r="21" fill="none" stroke="#fef3c7" strokeWidth="2.5" strokeDasharray="5 4" />
          <circle cx="60" cy="60" r="7" fill="#fef3c7" />
        </svg>
      );
    case 'table':
      return (
        <svg viewBox="0 0 120 120" className="h-24 w-24 sm:h-28 sm:w-28" role="img" aria-label={label}>
          <circle cx="60" cy="60" r="52" fill="#dcfce7" />
          <rect x="22" y="48" width="76" height="10" rx="4" fill="#0e3b2c" />
          <rect x="30" y="58" width="8" height="34" rx="2" fill="#15803d" />
          <rect x="82" y="58" width="8" height="34" rx="2" fill="#15803d" />
          <rect x="48" y="38" width="24" height="10" rx="3" fill="#7c3aed" />
        </svg>
      );
    case 'statue':
      return (
        <svg viewBox="0 0 120 120" className="h-24 w-24 sm:h-28 sm:w-28" role="img" aria-label={label}>
          <circle cx="60" cy="60" r="52" fill="#ede9fe" />
          <rect x="34" y="84" width="52" height="12" rx="3" fill="#0e3b2c" />
          <rect x="42" y="72" width="36" height="12" rx="2" fill="#15803d" />
          <path d="M46 72V50c0-8 6-14 14-14s14 6 14 14v22H46z" fill="#ffffff" stroke="#0e3b2c" strokeWidth="3.5" />
          <circle cx="60" cy="28" r="9" fill="#ffffff" stroke="#0e3b2c" strokeWidth="3.5" />
        </svg>
      );
    case 'train':
      return <div className="flex h-24 w-24 items-center justify-center rounded-full bg-[#dcfce7] text-[#0e3b2c] sm:h-28 sm:w-28"><TrainFront className="h-12 w-12" /></div>;
    case 'turn_left':
      return <div className="flex h-24 w-24 items-center justify-center rounded-full bg-[#ede9fe] text-[#4c1d95] sm:h-28 sm:w-28"><CornerUpLeft className="h-12 w-12" /></div>;
    case 'bus_stop':
      return <div className="flex h-24 w-24 items-center justify-center rounded-full bg-[#dcfce7] text-[#0e3b2c] sm:h-28 sm:w-28"><Bus className="h-12 w-12" /></div>;
    case 'map':
      return <div className="flex h-24 w-24 items-center justify-center rounded-full bg-[#dcfce7] text-[#0e3b2c] sm:h-28 sm:w-28"><MapIcon className="h-12 w-12" /></div>;
    case 'menu':
      return <div className="flex h-24 w-24 items-center justify-center rounded-full bg-[#ede9fe] text-[#4c1d95] sm:h-28 sm:w-28"><Utensils className="h-12 w-12" /></div>;
    case 'clock':
      return <div className="flex h-24 w-24 items-center justify-center rounded-full bg-[#ede9fe] text-[#4c1d95] sm:h-28 sm:w-28"><Clock className="h-12 w-12" /></div>;
    case 'sunrise':
      return <div className="flex h-24 w-24 items-center justify-center rounded-full bg-[#dcfce7] text-[#15803d] sm:h-28 sm:w-28"><Sunrise className="h-12 w-12" /></div>;
    case 'idea':
      return <div className="flex h-24 w-24 items-center justify-center rounded-full bg-[#ede9fe] text-[#7c3aed] sm:h-28 sm:w-28"><Lightbulb className="h-12 w-12" /></div>;
    case 'language':
      return <div className="flex h-24 w-24 items-center justify-center rounded-full bg-[#dcfce7] text-[#0e3b2c] sm:h-28 sm:w-28"><Languages className="h-12 w-12" /></div>;
    case 'library':
      return <div className="flex h-24 w-24 items-center justify-center rounded-full bg-[#ede9fe] text-[#4c1d95] sm:h-28 sm:w-28"><Library className="h-12 w-12" /></div>;
    case 'travel':
      return <div className="flex h-24 w-24 items-center justify-center rounded-full bg-[#dcfce7] text-[#0e3b2c] sm:h-28 sm:w-28"><Luggage className="h-12 w-12" /></div>;
    case 'key':
      return <div className="flex h-24 w-24 items-center justify-center rounded-full bg-[#ede9fe] text-[#4c1d95] sm:h-28 sm:w-28"><KeyRound className="h-12 w-12" /></div>;
    case 'apple':
      return <div className="flex h-24 w-24 items-center justify-center rounded-full bg-[#dcfce7] text-[#15803d] sm:h-28 sm:w-28"><Apple className="h-12 w-12" /></div>;
    case 'cat':
      return <div className="flex h-24 w-24 items-center justify-center rounded-full bg-[#ede9fe] text-[#4c1d95] sm:h-28 sm:w-28"><Cat className="h-12 w-12" /></div>;
    case 'dog':
      return <div className="flex h-24 w-24 items-center justify-center rounded-full bg-[#dcfce7] text-[#0e3b2c] sm:h-28 sm:w-28"><Dog className="h-12 w-12" /></div>;
    case 'tree':
      return <div className="flex h-24 w-24 items-center justify-center rounded-full bg-[#dcfce7] text-[#15803d] sm:h-28 sm:w-28"><Trees className="h-12 w-12" /></div>;
    case 'car':
      return <div className="flex h-24 w-24 items-center justify-center rounded-full bg-[#ede9fe] text-[#4c1d95] sm:h-28 sm:w-28"><Car className="h-12 w-12" /></div>;
    case 'plane':
      return <div className="flex h-24 w-24 items-center justify-center rounded-full bg-[#dcfce7] text-[#0e3b2c] sm:h-28 sm:w-28"><Plane className="h-12 w-12" /></div>;
    case 'mountain':
      return <div className="flex h-24 w-24 items-center justify-center rounded-full bg-[#dcfce7] text-[#0e3b2c] sm:h-28 sm:w-28"><Mountain className="h-12 w-12" /></div>;
    case 'heart':
      return <div className="flex h-24 w-24 items-center justify-center rounded-full bg-[#fee2e2] text-[#dc2626] sm:h-28 sm:w-28"><Heart className="h-12 w-12" /></div>;
    case 'country':
      return <div className="flex h-24 w-24 items-center justify-center rounded-full bg-[#dcfce7] text-[#0e3b2c] sm:h-28 sm:w-28"><Globe className="h-12 w-12" /></div>;
    default:
      return (
        <div className="flex h-24 w-24 items-center justify-center rounded-full bg-[#ede9fe] text-[#4c1d95] sm:h-28 sm:w-28">
          <BookOpen className="h-11 w-11" />
        </div>
      );
  }
}

export const VisualAssetCard: React.FC<VisualAssetCardProps> = ({
  assetId,
  customImageUrl,
  categoryLabel,
  meaningLabel,
  hasConcreteVisual,
  revealHint,
  onToggleHint,
  showHintButtonLabel,
}) => {
  const safeCustomUrl = isSafeImageUrl(customImageUrl) ? customImageUrl!.trim() : null;
  const showMeaningCaption = (!safeCustomUrl && !hasConcreteVisual) || revealHint;

  return (
    <div
      data-testid="visual-asset-card"
      data-visual-asset={safeCustomUrl ? 'custom-image' : assetId}
      className="flex flex-col items-center justify-center rounded-2xl border border-[#e2e6e3] bg-[#f5f6f4] p-5 text-center sm:p-7"
    >
      <div className="flex items-center justify-center">
        {safeCustomUrl ? (
          <img
            src={safeCustomUrl}
            alt={categoryLabel}
            data-testid="visual-custom-image"
            className="h-44 w-full max-w-[260px] rounded-2xl border border-[#e2e6e3] bg-[#ffffff] object-cover shadow-xs sm:h-52 sm:max-w-[320px]"
          />
        ) : (
          renderIllustrationSvg(assetId, categoryLabel)
        )}
      </div>

      <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#ffffff] px-3 py-1 text-[11px] font-bold uppercase tracking-[0.08em] text-[#5f6b65] border border-[#e2e6e3]">
        <span>{categoryLabel}</span>
      </span>

      {showMeaningCaption ? (
        <p className="mt-3 break-words text-lg font-bold text-[#111815] sm:text-2xl">
          {meaningLabel}
        </p>
      ) : (
        onToggleHint &&
        showHintButtonLabel && (
          <button
            type="button"
            onClick={onToggleHint}
            className="mt-3 inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-[#e2e6e3] bg-[#ffffff] px-3.5 py-1 text-xs font-semibold text-[#5f6b65] transition-colors hover:border-[#7c3aed] hover:text-[#4c1d95]"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#7c3aed]" aria-hidden="true" />
            <span>{showHintButtonLabel}</span>
          </button>
        )
      )}
    </div>
  );
};
