import React from 'react';
import { Check } from 'lucide-react';
import type { PackageMasteryState } from '../types';

interface HexagonMasteryRowProps {
  state: PackageMasteryState;
  progressPct?: number;
}

export const SingleHexagon: React.FC<{
  tone: 'gray' | 'amber' | 'green';
  checked?: boolean;
  size?: 'sm' | 'md';
}> = ({ tone, checked = false, size = 'md' }) => {
  const fill =
    tone === 'green'
      ? '#dcfce7'
      : tone === 'amber'
        ? '#ede9fe'
        : '#f5f6f4';

  const stroke =
    tone === 'green'
      ? '#15803d'
      : tone === 'amber'
        ? '#7c3aed'
        : '#cbd5d1';

  const checkColor =
    tone === 'green'
      ? 'text-[#15803d]'
      : tone === 'amber'
        ? 'text-[#7c3aed]'
        : 'text-[#94a3b8]';

  const dims = size === 'sm' ? 'h-4 w-4' : 'h-5 w-5';

  return (
    <span
      className={`relative inline-flex items-center justify-center ${dims}`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" className="h-full w-full">
        <polygon
          points="12,2 21,7 21,17 12,22 3,17 3,7"
          fill={fill}
          stroke={stroke}
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
      </svg>
      {checked && (
        <Check className={`absolute h-2.5 w-2.5 stroke-[2.8] ${checkColor}`} />
      )}
    </span>
  );
};

export const HexagonMasteryRow: React.FC<HexagonMasteryRowProps> = ({
  state,
  progressPct = 0,
}) => {
  if (state === 'completed') {
    return (
      <div className="inline-flex items-center gap-1" title="Splněno (100%)">
        <SingleHexagon tone="green" checked />
        <SingleHexagon tone="green" checked />
        <SingleHexagon tone="green" checked />
      </div>
    );
  }
  if (state === 'in_progress') {
    if (progressPct >= 50) {
      return (
        <div className="inline-flex items-center gap-1" title="Rozpracované (50%+)">
          <SingleHexagon tone="amber" checked />
          <SingleHexagon tone="amber" checked />
          <SingleHexagon tone="amber" />
        </div>
      );
    }
    if (progressPct >= 25) {
      return (
        <div className="inline-flex items-center gap-1" title="Rozpracované (25%+)">
          <SingleHexagon tone="amber" checked />
          <SingleHexagon tone="amber" />
          <SingleHexagon tone="gray" />
        </div>
      );
    }
    return (
      <div className="inline-flex items-center gap-1" title="Rozpracované">
        <SingleHexagon tone="amber" checked />
        <SingleHexagon tone="gray" />
        <SingleHexagon tone="gray" />
      </div>
    );
  }
  return (
    <div className="inline-flex items-center gap-1" title="Nezačaté">
      <SingleHexagon tone="gray" />
      <SingleHexagon tone="gray" />
      <SingleHexagon tone="gray" />
    </div>
  );
};
